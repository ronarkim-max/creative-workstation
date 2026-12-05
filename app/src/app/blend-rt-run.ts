/**
 * RT-VIEW-01 · RT3 실행기: 내장 Blender 장면의 **시간**을 실시간 화면으로. 순수 계산은 blend-rt-time.ts.
 *  - 장면이 열리면(그리고 편집 뒤) `tracks`(RT1 계약)를 장면 프레임 범위로 조각마다 받아 둠 — 지금 프레임이 든 조각부터.
 *  - 매 화면 틱: 월드 시간 → 프레임 → 트랙 표본(물체·빛·카메라 행렬 · 빛 세기·색 · 재질·세계 값) · 지오메트리 물체는 GeoScheduler(늦은 것-이김 · 미리 받기 · LRU).
 *  - 편집(작품 기록 · 실시간 값)은 열쇠를 바꿈 → 지오메트리 줄 맨 앞 · 트랙 다시 받기. 실행 취소로 같은 열쇠면 받아 둔 것이 그대로 맞음.
 * 사이드카와 이야기하는 다른 곳(blend-client)과 세대 번호가 섞이지 않게 work = `<노드>:rt`(사이드카는 open·edit의 세대만 따짐 — evaluate·frame·tracks는 읽기).
 * 지오메트리 평가는 `evaluate {frame, objects}` 한 요청(사이드카가 그 프레임으로 평가하고 되돌림 — 맞춤 바퀴의 프레임을 건드리지 않음).
 * 사이드카가 frame을 모르면(옛 판: 답에 frame 없음) 그 답은 지금 장면 프레임의 것이라 **그 프레임으로** 캐시함(지어내지 않음).
 */
import { rtDiagSnapshot } from './blend-rt-debug.ts'
import type { EvaluatedMesh, SameMesh } from '../loop/blend-sidecar.ts'
import type { NodeId, Project } from '../model/types.ts'
import { isBlendNode } from '../model/blend.ts'
import { blendBridge, mergeMeshes } from './blend-bridge.ts'
import { blendSync } from './blend-client.ts'
import { fnv } from './blend-anim.ts'
import { GeoScheduler, frameAtSeconds, sampleTracks, timePreview, withGeometry, type GeoJob, type RtSample, type RtTrack, type RtTracksReply } from './blend-rt-time.ts'

/**
 * 조각 크기(프레임) — 큰 장면(조수정 5120프레임)도 지금 자리 조각이 먼저 와서 끌기가 바로 됨(조수정 VM: 512프레임 7.9 s → 256 → 64) · 쉴 때 이웃 조각을 하나씩 미리.
 * RT-PLAYGEO-01: 사이드카는 하나라 tracks 한 요청이 도는 동안 지오메트리 평가가 줄을 섬 — 64프레임(VM ≈ 0.3~1 s)이면 재생 중에도 지오메트리가 그 사이사이 들어감.
 * 재생 중에는 다음 조각 하나만 미리(한 번에 tracks 요청 하나 — 사이드카를 길게 잡지 않음).
 */
export const TRACK_CHUNK = 64
const TRACK_AHEAD = 1
const TRACK_KEYS = 4

type Req = Record<string, unknown> & { type: string }
interface TrackSet { key: string; fps: number; start: number; end: number; chunks: Map<number, RtTrack[]>; geometry: string[]; loading: Set<number>; failed: string | null; unsupported: boolean }
export interface RtStatus { /** 지금 프레임의 트랙 표본이 있나(조각을 받는 중이면 false — 그동안은 평가 메시 그대로) */ sampled: boolean; tracks: 'none' | 'loading' | 'ready' | 'unsupported' | 'error'; why: string; frame: number | null; geoFrame: number | null; geoTargets: number; fps: number; cached: number; key: string }

let rid = 2_000_000_000
const ask = async (nodeId: NodeId, seq: number, body: Req): Promise<Record<string, unknown> | null> => {
  const b = blendBridge(); if (!b?.blendRequest) return null
  try {
    const r = await (b.blendRequest as unknown as (q: unknown) => Promise<Record<string, unknown>>)({ ...body, id: ++rid, gen: { work: `${nodeId}:rt`, seq } })
    return r && r.ok === true ? r : null
  } catch { return null }
}

class NodeRt {
  seq = Date.now()
  /** 지오메트리 열쇠(사본 · 편집 기록 · 노출 입력 지금 값) */
  key = ''
  /** 트랙 열쇠(사본 · 편집 기록) — ASSUMPTION RT-TRACK-KEY: 노출 입력 값(박마다 잇기가 바꿈)은 트랙을 바꾸지 않는다고 봄(키프레임·드라이버가 GN 입력을 읽는 장면이면 틀림 — 그때는 편집 뒤처럼 다시 받기) */
  tkey = ''
  sets = new Map<string, TrackSet>()
  geo: GeoScheduler
  /** 지오메트리 메시의 지문(같으면 사이드카가 '같음'만 → 같은 객체를 다시 씀 · GPU 버퍼도) */
  lastGeo = new Map<string, EvaluatedMesh>()
  geoCount = new Map<string, number>()
  /** 들어온 지오메트리 프레임(차례대로 · 시험·진단 — 재생 중 몇 장 왔나) */
  arrived: number[] = []
  status: RtStatus = { sampled: false, tracks: 'none', why: '', frame: null, geoFrame: null, geoTargets: 0, fps: 0, cached: 0, key: '' }
  draws: number[] = []
  /** 편집 직후 사이드카가 그 편집을 받을 때까지(맞춤 바퀴) 기다리는 중 */
  settling: Promise<void> | null = null
  readonly nodeId: NodeId; private emit: () => void
  constructor(nodeId: NodeId, emit: () => void) {
    this.nodeId = nodeId; this.emit = emit
    this.geo = new GeoScheduler({ evaluate: (j) => this.evalGeo(j), capacity: 96, ahead: 12, onFrame: (f) => { this.arrived.push(f); if (this.arrived.length > 256) this.arrived.shift(); this.emit() } })
  }
  get set(): TrackSet | null { return this.sets.get(this.tkey) ?? null }

  /** 작품이 바뀜 → 열쇠(사본 · 편집 기록 · 노출 입력에 지금 들어간 값). 바뀌면 지오메트리 줄 맨 앞 + 트랙 다시 */
  doc: Project | null = null
  ensure(p: Project) {
    const n = p.composition.nodes[this.nodeId]; if (!isBlendNode(n)) return
    this.doc = p
    const now = blendSync.inputsNow(p, this.nodeId)
    const tkey = fnv(JSON.stringify([n.blend.asset.copy, n.blend.edits]))
    // 열쇠 = 장면~실시간 값(GeoScheduler sceneOf) — 재생 중 잇기가 값을 흘리는 것은 편집이 아님(RT-PLAYGEO-01)
    const key = `${tkey}~${fnv(JSON.stringify(now ? [...now.inputs] : null))}`
    if (key === this.key) return
    const first = !this.key, sceneChanged = tkey !== this.tkey
    this.key = key; this.tkey = tkey
    // 편집은 맞춤 바퀴가 사이드카에 넣음 — 그 바퀴가 끝날 때까지(최대 0.8 s) 기다렸다가 새 열쇠로 평가(옛 장면을 새 열쇠로 캐시하지 않게).
    // 실시간 값만 바뀌면 기다리지 않음: 잇기가 모는 동안 맞춤 바퀴는 쉬지 않아(박마다) 0.2 s마다 0.8 s씩 평가가 밀려 재생 중 지오메트리가 안 오던 까닭 하나(PC P37)
    if (first || sceneChanged) this.settling = first ? null : Promise.race([blendSync.idle(this.nodeId), new Promise<void>((r) => setTimeout(r, 800))]).then(() => { this.settling = null })
    this.geo.edit(key)
    if (this.sets.has(tkey)) { const s = this.sets.get(tkey)!; this.sets.delete(tkey); this.sets.set(tkey, s) } // 실행 취소 = 같은 열쇠 → 받아 둔 트랙 그대로
    this.emit()
  }

  private range(): { fps: number; start: number; end: number } | null {
    const s = this.set; if (s && s.fps > 0) return { fps: s.fps, start: s.start, end: s.end }
    return blendSync.range(this.nodeId)
  }

  /** 그 프레임이 든 조각을 받음(받는 중이면 그대로) */
  private loadChunk(frame: number) {
    const r = blendSync.range(this.nodeId); if (!r || !this.tkey || blendSync.owner() !== this.nodeId) return
    let s = this.sets.get(this.tkey)
    if (!s) {
      s = { key: this.tkey, fps: r.fps, start: r.start, end: r.end, chunks: new Map(), geometry: [], loading: new Set(), failed: null, unsupported: false }
      this.sets.set(this.tkey, s)
      while (this.sets.size > TRACK_KEYS) this.sets.delete(this.sets.keys().next().value!)
    }
    if (s.unsupported) return
    const c = Math.floor((Math.max(s.start, Math.min(s.end, frame)) - s.start) / TRACK_CHUNK)
    if (s.chunks.has(c) || s.loading.has(c)) return
    s.loading.add(c)
    const a = s.start + c * TRACK_CHUNK, b = Math.min(s.end, a + TRACK_CHUNK - 1), set = s
    void (async () => {
      if (this.settling) await this.settling
      const rep = await ask(this.nodeId, this.seq, { type: 'tracks', frames: [a, b] }) as (RtTracksReply & Record<string, unknown>) | null
      set.loading.delete(c)
      if (!rep || rep.type !== 'tracks' || !Array.isArray(rep.tracks)) {
        // 사이드카가 tracks를 모름(옛 판) — 다시 조르지 않음 · 화면은 맞춤 바퀴의 메시 그대로(정직)
        set.unsupported = true; set.failed = '사이드카가 아직 tracks를 몰라요(옛 판)'; this.emit(); return
      }
      if (typeof rep.fps === 'number' && rep.fps > 0) set.fps = rep.fps
      set.chunks.set(c, rep.tracks)
      for (const t of rep.tracks) if (t.path === 'geometry' && !set.geometry.includes(t.target)) set.geometry.push(t.target)
      this.emit()
    })()
  }

  private async evalGeo(j: GeoJob): Promise<EvaluatedMesh[] | null> {
    if (this.settling) await this.settling
    const targets = this.set?.geometry ?? []; if (!targets.length) return null
    const known: Record<string, string> = {}, knownTopo: Record<string, string> = {}
    for (const o of targets) {
      const m = this.lastGeo.get(o); if (m?.fp) known[o] = m.fp
      // RT1 knownTopo: 삼각형이 같으면 점·법선만 옴(수면처럼 점만 움직이는 물체) — 물체 하나에 메시 하나일 때만(인스턴스 여럿이면 어느 것인지 모름)
      const topo = (m as { topo?: string } | undefined)?.topo; if (topo && this.geoCount.get(o) === 1) knownTopo[o] = topo
    }
    // rt: false — 지오메트리 프레임에는 재질·빛·세계 칸이 필요 없음(그 값은 트랙 · 맞춤 바퀴의 평가)
    const rep = await ask(this.nodeId, this.seq, { type: 'evaluate', frame: j.frame, objects: targets, measures: [], known, knownTopo, rt: false })
    if (!rep || rep.type !== 'evaluated' || !Array.isArray(rep.meshes)) return null
    // 옛 사이드카(frame을 모름)면 그 답은 지금 장면 프레임의 것 — 다른 프레임 이름으로 캐시하지 않음
    if (rep.frame !== j.frame) return null
    const list = rep.meshes as (EvaluatedMesh & { topoSame?: boolean } | SameMesh)[]
    for (const m of list) if ((m as { topoSame?: boolean }).topoSame) { const had = this.lastGeo.get(m.object); if (!had) { this.lastGeo.clear(); return null } (m as EvaluatedMesh).indices = had.indices }
    const merged = mergeMeshes(list, this.lastGeo)
    if (!merged) { this.lastGeo.clear(); return null }
    this.geoCount.clear()
    for (const m of merged) { this.lastGeo.set(m.object, m); this.geoCount.set(m.object, (this.geoCount.get(m.object) ?? 0) + 1) }
    return merged
  }

  /** 그 시각의 모습: 표본 · 보일 메시(지오메트리 바꿈) · 시간 미리보기 행렬 */
  view(seconds: number, playing: boolean, base: readonly EvaluatedMesh[]): { frame: number | null; sample: RtSample | null; meshes: EvaluatedMesh[]; preview: Map<string, Float32Array>; geoFrame: number | null } {
    const r = this.range()
    if (!r) return { frame: null, sample: null, meshes: base as EvaluatedMesh[], preview: new Map(), geoFrame: null }
    const frame = frameAtSeconds(seconds, r.fps, r.start)
    this.loadChunk(frame)
    const s = this.set
    const chunk = s?.chunks.get(Math.floor((Math.max(s.start, Math.min(s.end, frame)) - s.start) / TRACK_CHUNK))
    const sample = chunk ? sampleTracks(chunk, frame) : null
    // 재생 중: 앞 조각을 하나씩 차례로(받는 것이 없을 때만 — 지오메트리 평가가 그 사이에 들어감)
    if (playing && chunk && s) for (let i = 1; i <= TRACK_AHEAD && !s.loading.size; i++) this.loadChunk(frame + i * TRACK_CHUNK)
    // 쉴 때(멈춤 · 지오메트리 평가가 없고 받는 조각이 없을 때) 이웃 조각을 하나씩 — 끌어 옆 장으로 가도 트랙이 이미 있게
    if (!playing && chunk && s && !s.loading.size && !this.geo.busy()) { this.loadChunk(frame + TRACK_CHUNK); if (!s.loading.size) this.loadChunk(frame - TRACK_CHUNK) }
    let meshes = base as EvaluatedMesh[], geoFrame: number | null = null
    const targets = s?.geometry ?? []
    if (targets.length && this.key) {
      this.geo.fps = r.fps; this.geo.setSpan([r.start, r.end])
      this.geo.want(frame, this.key, playing)
      const got = this.geo.pick(frame, this.key)
      if (got) { meshes = withGeometry(base, got.meshes, targets); geoFrame = got.frame }
    }
    const out = { frame, sample, meshes, preview: timePreview(meshes, sample), geoFrame }
    this.last = out
    return out
  }
  last: { frame: number | null; sample: RtSample | null; meshes: EvaluatedMesh[]; preview: Map<string, Float32Array>; geoFrame: number | null } | null = null

  noteDraw(now: number) { this.draws.push(now); while (this.draws.length && now - this.draws[0]! > 1000) this.draws.shift() }
  refresh(frame: number | null, geoFrame: number | null, now: number) {
    const sampled = this.last?.sample?.frame === frame && frame !== null
    const s = this.set
    const tracks: RtStatus['tracks'] = !s ? 'none' : s.unsupported ? 'unsupported' : s.chunks.size ? 'ready' : s.loading.size ? 'loading' : 'none'
    while (this.draws.length && now - this.draws[0]! > 1000) this.draws.shift()
    const next: RtStatus = { sampled, tracks, why: s?.failed ?? '', frame, geoFrame, geoTargets: s?.geometry.length ?? 0, fps: this.draws.length, cached: this.geo.size, key: this.key }
    const o = this.status
    if (o.sampled !== next.sampled || o.tracks !== next.tracks || o.frame !== next.frame || o.geoFrame !== next.geoFrame || o.fps !== next.fps || o.geoTargets !== next.geoTargets || o.cached !== next.cached || o.key !== next.key) { this.status = next; this.emit() }
  }
}

const nodes = new Map<NodeId, NodeRt>()
const subs = new Set<() => void>()
let ver = 0
const emit = () => { ver++; subs.forEach((f) => f()) }
const rt = (id: NodeId) => { let s = nodes.get(id); if (!s) { s = new NodeRt(id, emit); nodes.set(id, s) } return s }

export const blendRt = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  version: () => ver,
  status: (id: NodeId): RtStatus | null => nodes.get(id)?.status ?? null,
  ensure(p: Project, id: NodeId) { rt(id).ensure(p) },
  view(id: NodeId, seconds: number, playing: boolean, base: readonly EvaluatedMesh[]) { return rt(id).view(seconds, playing, base) },
  noteDraw(id: NodeId, now = performance.now()) { rt(id).noteDraw(now) },
  refresh(id: NodeId, frame: number | null, geoFrame: number | null, now = performance.now()) { rt(id).refresh(frame, geoFrame, now) },
  /** 시험·진단 */
  /** RT-TDR-01: id 없이 부르면 실시간 렌더러 진단(문맥 잃음 횟수·지금/잃은 때 길·내려간 까닭·차례별 GPU ms·줄인 것·시험 설정) · id면 그 물체 칸 수 + gpu */
  stats: (id?: NodeId) => { if (id === undefined) return rtDiagSnapshot(); const s = nodes.get(id); return s ? { gpu: rtDiagSnapshot(), ...s.geo.stats, arrived: s.arrived, cached: s.geo.size, key: s.key, sets: s.sets.size, geometry: s.set?.geometry ?? [], chunks: s.set ? [...s.set.chunks.keys()] : [] } : null },
  /** 장면 프레임 범위·fps(시험·진단) */
  range: (id: NodeId) => blendSync.range(id),
  /** 시험: 마지막으로 보인 모습(물체 → 첫 꼭짓점 x + 시간 미리보기 이동 x = 지금 보이는 세계 x) */
  shownX: (id: NodeId): Record<string, number> => {
    const l = nodes.get(id)?.last; const out: Record<string, number> = {}; if (!l) return out
    for (const m of l.meshes) if (!(m.object in out)) out[m.object] = Number(m.positions[0]) + (l.preview.get(m.object)?.[12] ?? 0)
    return out
  },
  /** 시험(RT-Q4): 마지막으로 보인 메시마다 그리기 칸이 다 왔나 — 점 수 · 법선 · 재질 칸 · 삼각형마다 칸 · 점마다 방출 길이(재생 중 도착 메시 = 맞춤 바퀴 메시와 같은 칸인지) */
  shownFields: (id: NodeId): Record<string, { nv: number; normals: number; materials: number; faceMaterial: number; vertexEmission: number; tris: number }> => {
    const l = nodes.get(id)?.last, out: Record<string, { nv: number; normals: number; materials: number; faceMaterial: number; vertexEmission: number; tris: number }> = {}; if (!l) return out
    for (const m of l.meshes) { if (m.object in out) continue; const x = m as EvaluatedMesh & { materials?: unknown[]; faceMaterial?: { length: number }; vertexEmission?: { length: number } }
      out[m.object] = { nv: m.positions.length / 3, normals: m.normals?.length ?? 0, materials: x.materials?.length ?? 0, faceMaterial: x.faceMaterial?.length ?? 0, vertexEmission: x.vertexEmission?.length ?? 0, tris: m.indices.length / 3 } }
    return out
  },
  /** 시험(RT-PLAYGEO-01 e2e): 잇기처럼 노출 입력 하나를 실시간 값으로(작품 기록은 그대로 — blendSync.drive) · param이 없으면 첫 노출 입력 */
  drive(id: NodeId, value: number, param?: string) {
    const p = nodes.get(id)?.doc, n = p?.composition.nodes[id]; if (!p || !isBlendNode(n)) return false
    const pid = param ?? n.blend.exposed[0]?.param; if (!pid) return false
    blendSync.drive(p, id, pid, value); return true
  },
  reset() { nodes.clear(); emit() },
}
;(globalThis as unknown as { __cwRt?: unknown }).__cwRt = blendRt
