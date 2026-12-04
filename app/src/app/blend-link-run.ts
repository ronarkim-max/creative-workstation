/**
 * BLEND-EMBED-01(#112) 합침 — 내장 Blender 장면 ⇄ 음악 잇기를 앱에서 돌리는 곳(잇기 계층 loop/blend-link.ts + 사이드카 맞춤 blend-client.ts + 음악 재생기).
 * 사용자 원문(2026-11-17 08:52): "시퀀서 박으로 Geometry Nodes 입력을 움직이고, 3D에서 계산된 값을 다시 신스 파라미터에 연결하는 예제 …
 * 3D 계산이 늦어져도 오디오가 계속 도는지 확인".
 *
 * 흐름(음악이 재생 중일 때만 · 타이머 33ms — 창이 가려져도 돎):
 *   들리는 위치(heardTick)의 박 봉우리 → 잇기 계층(한 번에 하나·마지막 값만) → blendSync.driveEval(노출 입력을 실시간 값으로 + 그 값의 **실제 평가**)
 *   → 평가된 대표 값(작품 노드의 출력 포트 `m:<물체>:<값>`과 같은 것) → 범위 맵 → 음악 **연주 값**(작품 문서는 그대로 · Undo 기록을 늘리지 않음) → transport.update
 * 사이드카와 이야기하는 곳은 blend-client 하나(여기는 그 위) — 뷰포트도 같은 평가로 갱신된다.
 * 소리 처리기는 이 계층을 기다리지 않는다: 3D 답이 늦으면 음악은 받은 마지막 값으로 계속 돈다.
 * 잇기 줄이 가리키는 것(노출 입력·출력 포트·트랙·모듈)이 작품에 없으면 그 줄만 쉬고 이유를 보인다(지어내지 않음).
 */
import { soundBands } from './sound-bands-run.ts'
import { BAND_NAMES, bandBlendLabel } from '../loop/sound-bands.ts'
import { PD_LINK_MODULE, PD_RECEIVE_NAME } from '../model/music-pd.ts'
import { playMusicOf } from '../loop/play-music.ts'
import { BlendLink, mapRange, musicPerformCopy, type BlendLinks, type BlendLinkStats, type BlendOutputLink } from '../loop/blend-link.ts'
import { seqOutRun } from './seq-out-run.ts'
import type { SidecarReply, SidecarRequest } from '../loop/blend-sidecar.ts'
import { isBlendNode, measurePort, type BlendSpec } from '../model/blend.ts'
import type { MusicSection } from '../model/music.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { blendSync } from './blend-client.ts'
import { resolveGnInput } from '../loop/target-resolve.ts'
import type { BlendScene } from '../loop/blend-sidecar.ts'
import { musicTransport } from './music-shared.ts'

type Override = { trackId: string; moduleId: string; param: string; value: number }
export interface BlendLinkView {
  nodeId: NodeId | null
  running: boolean
  /** 잇기 줄 id → 지금 보낸 값(들어가는 쪽: GN 입력 값 · 나오는 쪽: 3D 계산 값과 음악에 넣은 값) */
  inputs: Record<string, number>
  outputs: Record<string, { measured: number; value: number }>
  /** 쉬는 줄과 이유 */
  idle: Record<string, string>
  stats: BlendLinkStats | null
  /** 왕복으로 추정한 오차(±ms) — 실제 실행 시각이 아님 */
  estimatedErrorMs: number | null
}
const EMPTY: BlendLinkView = { nodeId: null, running: false, inputs: {}, outputs: {}, idle: {}, stats: null, estimatedErrorMs: null }

/** 작품의 재생용 음악 — 정본은 loop/play-music.ts(음악 편집 화면·WAV와 같은 식) */
export { playMusicOf }

/** 잇기 줄 가운데 지금 작품에서 실제로 돌릴 수 있는 것만 + 못 돌리는 이유 */
export function usableLinks(node: GraphNode & { blend: BlendSpec }, music: MusicSection, scene?: BlendScene | null): { links: BlendLinks; idle: Record<string, string>; paramOf: Map<string, string> } {
  const all = node.blend.links ?? { inputs: [], outputs: [] }, idle: Record<string, string> = {}, paramOf = new Map<string, string>()
  const inputs = all.inputs.flatMap((l) => {
    const x = node.blend.exposed.find((e) => e.input === l.input && e.ref.object === l.ref.object && e.ref.modifier === l.ref.modifier && e.ref.group === l.ref.group)
    if (!x) { idle[l.id] = `이 장면에 노출 입력 '${l.input}'(${l.ref.object})이 없어요`; return [] }
    if (l.source.kind === 'step-envelope') { const id = l.source.trackId; if (!music.tracks.some((t) => t.id === id)) { idle[l.id] = '그 시퀀서 트랙이 없어요'; return [] } }
    // I119-B: 읽은 장면과 대조 — 같은 소켓 ID면 이름이 바뀌어도 그 입력으로, 모호하거나 다른 소켓이면 쉬고 이유(고르지 않음)
    const r = resolveGnInput(l, scene)
    if (r.state === 'unresolved') { idle[l.id] = `미해결 — ${r.why}${r.candidates.length ? ` · 후보 ${r.candidates.join(', ')}` : ''} · 잇기를 다시 고르세요`; return [] }
    const input = r.state === 'moved' ? r.input : l.input
    paramOf.set(`${l.ref.object}\u0000${l.ref.modifier}\u0000${input}`, x.param)
    return [input === l.input ? l : { ...l, input }]
  })
  const outputs = all.outputs.filter((o) => {
    if (!node.ports.some((p) => p.direction === 'out' && p.id === measurePort(o.object, o.measure))) { idle[o.id] = `이 장면에 출력 '${measurePort(o.object, o.measure)}'이 없어요`; return false }
    const mods = o.target.trackId === 'ret' ? music.ret?.chain : music.tracks.find((t) => t.id === o.target.trackId)?.chain
    if (o.target.moduleId === PD_LINK_MODULE) { // PD-LITE-01: 면적 등 → 그 트랙 Pd의 [r 이름](연주 값 — 작품 글은 그대로)
      if (!music.tracks.find((t) => t.id === o.target.trackId)?.pd) { idle[o.id] = '그 트랙에 Pd가 없어요'; return false }
      if (!PD_RECEIVE_NAME.test(o.target.param)) { idle[o.id] = `Pd 받는 이름 '${o.target.param}'이 알맞지 않아요`; return false }
      return true
    }
    if (!mods?.some((m) => m.id === o.target.moduleId)) { idle[o.id] = '그 음악 모듈이 없어요'; return false }
    return true
  })
  return { links: { inputs, outputs }, idle, paramOf }
}

class BlendLinkRun {
  private project: Project | null = null
  private base: MusicSection | null = null
  private nodeId: NodeId | null = null
  private key = ''
  private link: BlendLink | null = null
  private links: BlendLinks = { inputs: [], outputs: [] }
  private paramOf = new Map<string, string>()
  private staged = new Map<string, number>()
  private overrides = new Map<string, Override>()
  private timer: ReturnType<typeof setInterval> | null = null
  private unsub: (() => void) | null = null
  private unsubScene: (() => void) | null = null
  private sceneSeen: BlendScene | null = null
  private listeners = new Set<() => void>()
  private lastEmit = 0
  view: BlendLinkView = EMPTY
  private seenEval = -1
  private quiet: Partial<BlendLinkView> = {}

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getView = () => this.view
  /** 시험·검증: 모아 둔 값까지 합친 지금 상태 */
  now = (): BlendLinkView => ({ ...this.view, ...this.quiet })
  private set(p: Partial<BlendLinkView>, force = true) {
    const now = performance.now()
    if (!force && now - this.lastEmit < 200) { this.quiet = { ...this.quiet, ...p }; return } // 화면은 초당 5번까지만 다시 그림(값은 모아 둠)
    this.lastEmit = now; this.view = { ...this.view, ...this.quiet, ...p }; this.quiet = {}; for (const f of this.listeners) f()
  }

  /** 음악 편집 화면·재생이 엔진에 보낼 음악에 지금 연주 값을 입힘(없으면 그대로) */
  perform = (m: MusicSection): MusicSection => (this.overrides.size ? musicPerformCopy(m, this.overrides) : m)

  /** 작품이 바뀔 때마다(편집·실행 취소·다른 작품) */
  setProject(p: Project) {
    const baseChanged = !this.project || this.project.music !== p.music || this.project.timeline !== p.timeline
    this.project = p
    if (baseChanged) this.base = playMusicOf(p)
    const id = [...p.composition.nodeOrder].reverse().find((n) => { const x = p.composition.nodes[n]; return isBlendNode(x) && !!x.blend.links && x.blend.links.inputs.length + x.blend.links.outputs.length > 0 }) ?? null
    const node = id ? p.composition.nodes[id] : undefined
    if (!id || !isBlendNode(node)) { if (this.key) this.clear(); return }
    const u = usableLinks(node, this.base!, blendSync.live(id)?.scene)
    const key = id + '\u0000' + JSON.stringify(u.links)
    this.paramOf = u.paramOf
    if (key !== this.key) {
      if (this.nodeId && this.nodeId !== id) this.clear()
      this.key = key; this.nodeId = id; this.links = u.links
      this.staged.clear()
      const kept = new Set(u.links.outputs.map((o) => outKey(o)))
      for (const k of [...this.overrides.keys()]) if (!kept.has(k)) this.overrides.delete(k)
      if (this.link) this.link.setLinks(u.links)
      else this.link = new BlendLink(u.links, {
        send: (req) => this.send(req), nowMs: () => performance.now(), gen: () => ({ work: id, seq: 0 }),
        onMusicParam: (target, value, m) => this.onMusic(target, value, m.value),
      }, { minIntervalMs: 33, staleMs: 4000, musicMinIntervalMs: 50 })
      this.set({ nodeId: id, idle: u.idle, inputs: {}, outputs: {}, stats: { ...this.link.stats }, estimatedErrorMs: null })
    } else if (JSON.stringify(u.idle) !== JSON.stringify(this.view.idle)) this.set({ idle: u.idle })
    this.unsub ??= musicTransport.subscribe(() => this.watch())
    // I119-B: 장면을 (다시) 읽으면 잇기를 다시 대조 — 장면 객체가 바뀔 때만
    this.sceneSeen = blendSync.live(id)?.scene ?? null
    this.unsubScene ??= blendSync.subscribe(() => { const sc = this.nodeId ? blendSync.live(this.nodeId)?.scene ?? null : null; if (sc !== this.sceneSeen && this.project) this.setProject(this.project) })
    this.watch()
  }
  private clear() {
    this.stopTimer(true)
    this.key = ''; this.nodeId = null; this.link = null; this.links = { inputs: [], outputs: [] }; this.overrides.clear(); this.staged.clear()
    this.set({ ...EMPTY })
  }
  dispose() { this.clear(); this.unsub?.(); this.unsub = null; this.unsubScene?.(); this.unsubScene = null; this.project = null; this.base = null }

  private watch() {
    const want = !!this.link && musicTransport.state === 'playing'
    if (want && !this.timer) { this.timer = setInterval(() => this.frame(), 33); this.set({ running: true }) }
    else if (!want && this.timer) this.stopTimer(false)
  }
  captureGateLoop(id: string, beat: number) { return this.link?.captureGateLoop(id, beat) ?? null }
  /** MOMENT-01: 지금 음악에 들어간 연주 값(3D → 음악) — 순간 잡기가 씀. 재생 중이 아니면 빈 목록 */
  musicNow(): { trackId: string; moduleId: string; param: string; value: number }[] { return this.timer ? [...this.overrides.values()].map((o) => ({ ...o })) : [] }
  private stopTimer(silent: boolean) {
    this.link?.clearHistory()
    if (this.timer) { clearInterval(this.timer); this.timer = null }
    // 멈추면 실시간 값을 떼어 장면·음악을 작품 값으로 되돌림(연주 값은 작품에 남지 않음)
    if (this.project && this.nodeId) blendSync.release(this.project, this.nodeId)
    const had = this.overrides.size; this.overrides.clear(); this.staged.clear()
    if (had && this.base && musicTransport.current) musicTransport.update(this.base)
    if (!silent) this.set({ running: false })
  }
  private frame() {
    const link = this.link, base = this.base; if (!link || !base) return
    link.feedMusic(base, musicTransport.heardTick())
    for (const [label, v] of seqOutRun.blenderValues()) link.feedValue(label, v) // SEQ-OUT-01: 시퀀서 출력(Blender) — 라벨 seq:<출력 ID>
    { const b = soundBands.values(); for (const n of BAND_NAMES) link.feedValue(bandBlendLabel(n), b[n]) } // BAND-LINK-01: 소리 크기·대역 — 라벨 band:<이름>
    link.tick()
    // SEMPORT-05: 다른 길이 몬 평가(그물 Pd → 장면 입력 등)의 실제 값도 나오는 잇기로 — 새 평가가 있을 때만
    const lv = this.nodeId ? blendSync.live(this.nodeId) : null
    if (lv && lv.evalSeq !== this.seenEval && (lv.state === 'ready' || lv.state === 'busy')) { this.seenEval = lv.evalSeq; if (this.links.outputs.length) link.feedEvaluated(lv.measures) }
    this.set({ stats: { ...link.stats }, estimatedErrorMs: link.estimatedErrorMs() }, false)
  }

  /** 잇기 계층의 요청을 blend-client의 한 바퀴(편집 + 실제 평가)로 — 사이드카와 직접 이야기하지 않음 */
  private async send(req: SidecarRequest): Promise<SidecarReply> {
    const base = { id: req.id, gen: req.gen }
    if (!this.timer) return { ...base, ok: false, code: 'stale', error: '잇기가 멈췄어요' } // 멈춘 뒤 남은 요청은 장면에 보내지 않음
    if (req.type === 'edit') {
      const shown: Record<string, number> = {}
      for (const e of req.edits) {
        if (e.op !== 'set-interface' || typeof e.value !== 'number') continue
        const pid = this.paramOf.get(`${e.ref.object}\u0000${e.ref.modifier}\u0000${e.input}`); if (!pid) continue
        this.staged.set(pid, e.value)
        for (const l of this.links.inputs) if (l.input === e.input && l.ref.object === e.ref.object) shown[l.id] = e.value
      }
      this.set({ inputs: { ...this.view.inputs, ...this.quiet.inputs, ...shown } }, false)
      return { ...base, ok: true, type: 'done' }
    }
    if (req.type === 'evaluate') {
      const p = this.project, id = this.nodeId
      if (!p || !id) return { ...base, ok: false, code: 'not-found', error: '장면이 없어요' }
      const vals = new Map(this.staged); this.staged.clear()
      const r = await blendSync.driveEval(p, id, vals)
      if (!r) return { ...base, ok: false, code: 'blender-error', error: blendSync.live(id)?.error ?? '평가하지 못했어요(늦은 답이거나 오류)' }
      return { ...base, ok: true, type: 'evaluated', meshes: [], measures: r.measures, ms: r.ms }
    }
    return { ...base, ok: true, type: 'done' }
  }
  private onMusic(target: BlendOutputLink['target'], value: number, measured: number) {
    if (!this.timer) return // 멈춘 뒤 도착한 늦은 답은 음악에 넣지 않음(작품 값으로 돌아간 상태를 덮지 않음)
    const k = `${target.trackId}:${target.moduleId}:${target.param}`
    if (target.moduleId === PD_LINK_MODULE) { // Pd [r 이름]에 바로 — 트랙 소리 처리기 안 Pd가 받음(WAV 내보내기에는 안 들어감 — ASSUMPTION PD-LINK-LIVE)
      musicTransport.pdSend(target.trackId, target.param, value)
      const shown: Record<string, { measured: number; value: number }> = {}
      for (const o of this.links.outputs) if (outKey(o) === k) shown[o.id] = { measured, value }
      this.set({ outputs: { ...this.view.outputs, ...this.quiet.outputs, ...shown } }, false)
      return
    }
    this.overrides.set(k, { ...target, value })
    const shown: Record<string, { measured: number; value: number }> = {}
    for (const o of this.links.outputs) if (outKey(o) === k) shown[o.id] = { measured, value }
    this.set({ outputs: { ...this.view.outputs, ...this.quiet.outputs, ...shown } }, false)
    if (this.base && musicTransport.current) musicTransport.update(this.perform(this.base))
  }
}
const outKey = (o: BlendOutputLink) => `${o.target.trackId}:${o.target.moduleId}:${o.target.param}`

export const blendLinkRun = new BlendLinkRun()
export { mapRange }
// 시험·검증 손잡이(읽기 위주 — __cwMusic과 같은 뜻)
;(globalThis as unknown as { __cwBlendLink?: unknown }).__cwBlendLink = blendLinkRun
