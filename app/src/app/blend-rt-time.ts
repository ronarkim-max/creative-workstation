/**
 * RT-VIEW-01 · RT3(시간·편집) 순수 계산 — 사용자 원문(11-22 22:53): "렌더가 된 상태로 왔다 갔다 하면서 구경도 하고 보면서 수정하고".
 * 팀 계약: docs/working/RT_VIEW_CONTRACT_20261122.md(tracks 칸은 RT1 정본 — 여기는 그 모양을 읽기만).
 *  - 트랙 표본: 사이드카가 프레임마다 **실제로 평가해 구운 값**을 그 프레임 그대로(지어낸 보간 없음).
 *    월드 시간 → 프레임 = 시작 + 반올림(초 × fps)(사이드카 frame·blend-anim과 같은 규칙) · 구간 밖은 끝 값(Blender도 마지막 키 값을 유지).
 *    ASSUMPTION RT-TIME-PICK: 정수 프레임 사이는 반올림한 그 프레임 — 사이드카가 부분 프레임 표본을 주지 않는 동안. 주면 그것을 쓰고, 그래도 지어낸 보간은 안 함.
 *  - 지오메트리 시간표(GeoScheduler): 지금 프레임 먼저(늦은 것-이김 — 도는 동안 쌓인 옛 프레임은 건너뜀) · 재생 중에는 앞을 미리(정해진 수만) ·
 *    프레임마다 평가한 메시를 LRU에 (편집 상태 열쇠 | 프레임)로 · 편집 = 줄 맨 앞(미리 받기를 버리고 지금 프레임을 새 열쇠로).
 *  - 열쇠 = `장면~실시간 값`(RT-PLAYGEO-01): 장면(사본·편집 기록)이 바뀌면 편집 — 옛 답은 버림. 재생 중 잇기가 노출 입력을 박마다 바꾸는 것(실시간 값만 바뀜)은
 *    편집이 아니라 시간처럼 흐르는 값 — 그 답은 그때 값으로 평가한 진짜 메시라 받아 두고, 같은 장면의 가장 가까운 지난 프레임을 보임(예전: 0.2 s마다 열쇠가 바뀌어
 *    250 ms 평가가 모두 버려져 PC 재생 중 지오메트리가 한 장도 안 옴). 멈춰 있을 때 실시간 값이 바뀌면(손으로 값 바꿈) 그대로 줄 맨 앞 · 그 값의 메시만.
 * 행렬: 사이드카는 행 우선 16(물체 세계 행렬 — EvaluatedMesh.xform.matrix와 같은 모양) · 그리기 미리보기는 열 우선(blend-gl GlFrame.preview).
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'

/** 계약의 트랙(RT1 정본 — 여기 다시 적은 것은 읽는 쪽 모양) */
export interface RtTrack { target: string; path: string; frames: [number, number]; values: number[]; /** 표본 간격(프레임 — 없으면 1) · 한 표본 길이 */ step?: number; size?: number; why?: string | string[] }
export interface RtTracksReply { type: 'tracks'; fps: number; tracks: RtTrack[] }

/** 한 프레임의 표본 — 그리기(RT2)가 쓰는 값 */
export interface RtSample {
  frame: number
  /** 물체·빛·카메라 이름 → 세계 행렬(행 우선 16) */
  matrices: Map<string, number[]>
  /** 빛 이름 → 세기 · 색 */
  energy: Map<string, number>
  color: Map<string, number[]>
  /** 재질 이름 → 칸 → 값(숫자 또는 벡터) */
  materials: Map<string, Record<string, number | number[]>>
  /** 세계 칸 → 값 */
  world: Record<string, number | number[]>
  /** 모양이 시간에 따라 바뀌는 물체(트랙 path 'geometry') */
  geometry: string[]
  /** 그 밖의 갈래('대상|path' → 값 — 예: 스폿 크기 spot · 카메라 frame·lens) */
  other: Map<string, number[]>
}

/** 월드 초 → 장면 프레임(사이드카 frame과 같은 규칙) */
export const frameAtSeconds = (seconds: number, fps: number, start: number) => start + Math.round(Math.max(0, Number.isFinite(seconds) ? seconds : 0) * (fps > 0 ? fps : 24))

/** 트랙 한 줄의 그 프레임 값(구간 밖은 끝 값 · 모양이 틀리면 null) */
export function trackValue(t: RtTrack, frame: number): number[] | null {
  const [a, b] = t.frames, step = Math.max(1, Math.round(t.step ?? 1)), n = Math.floor((b - a) / step) + 1
  if (!Number.isFinite(a) || !Number.isFinite(b) || n <= 0 || !t.values.length || t.values.length % n) return null
  // step > 1: 사이드카가 그 간격으로만 평가함 → 가장 가까운 **평가한** 프레임(사이 값을 지어내지 않음)
  const stride = t.values.length / n, i = Math.max(0, Math.min(n - 1, Math.round((Math.round(frame) - a) / step)))
  return t.values.slice(i * stride, (i + 1) * stride)
}

/** 트랙들 → 그 프레임의 표본 */
export function sampleTracks(tracks: readonly RtTrack[], frame: number): RtSample {
  const s: RtSample = { frame, matrices: new Map(), energy: new Map(), color: new Map(), materials: new Map(), world: {}, geometry: [], other: new Map() }
  for (const t of tracks) {
    if (t.path === 'geometry') { if (!s.geometry.includes(t.target)) s.geometry.push(t.target); continue }
    const v = trackValue(t, frame); if (!v) continue
    const one = v.length === 1 ? v[0]! : v
    if (t.path === 'matrix') { if (v.length === 16) s.matrices.set(t.target, v) }
    else if (t.path === 'energy') s.energy.set(t.target, v[0]!)
    else if (t.path === 'color') s.color.set(t.target, v)
    else if (t.path.startsWith('world:')) s.world[t.path.slice(6)] = one
    else if (t.path.startsWith('material:')) {
      const rest = t.path.slice(9), k = rest.lastIndexOf(':'); if (k <= 0) continue
      const name = rest.slice(0, k), field = rest.slice(k + 1)
      const m = s.materials.get(name) ?? {}; m[field] = one; s.materials.set(name, m)
    } else s.other.set(`${t.target}|${t.path}`, v)
  }
  return s
}

/** 트랙들이 덮는 프레임 범위(없으면 null) */
export function tracksSpan(tracks: readonly RtTrack[]): [number, number] | null {
  let lo = Infinity, hi = -Infinity
  for (const t of tracks) { lo = Math.min(lo, t.frames[0]); hi = Math.max(hi, t.frames[1]) }
  return Number.isFinite(lo) ? [lo, hi] : null
}

// ── 행렬
/** 행 우선 16 → 열 우선 Float32Array */
export function colMajor(r: readonly number[]): Float32Array {
  const c = new Float32Array(16)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c[j * 4 + i] = r[i * 4 + j]!
  return c
}
/** 4×4 역행렬(행 우선 · 어느 우선이든 같은 식) — 특이하면 null */
export function invert4(m: readonly number[]): number[] | null {
  const a = m, o = new Array<number>(16)
  o[0] = a[5]! * a[10]! * a[15]! - a[5]! * a[11]! * a[14]! - a[9]! * a[6]! * a[15]! + a[9]! * a[7]! * a[14]! + a[13]! * a[6]! * a[11]! - a[13]! * a[7]! * a[10]!
  o[4] = -a[4]! * a[10]! * a[15]! + a[4]! * a[11]! * a[14]! + a[8]! * a[6]! * a[15]! - a[8]! * a[7]! * a[14]! - a[12]! * a[6]! * a[11]! + a[12]! * a[7]! * a[10]!
  o[8] = a[4]! * a[9]! * a[15]! - a[4]! * a[11]! * a[13]! - a[8]! * a[5]! * a[15]! + a[8]! * a[7]! * a[13]! + a[12]! * a[5]! * a[11]! - a[12]! * a[7]! * a[9]!
  o[12] = -a[4]! * a[9]! * a[14]! + a[4]! * a[10]! * a[13]! + a[8]! * a[5]! * a[14]! - a[8]! * a[6]! * a[13]! - a[12]! * a[5]! * a[10]! + a[12]! * a[6]! * a[9]!
  o[1] = -a[1]! * a[10]! * a[15]! + a[1]! * a[11]! * a[14]! + a[9]! * a[2]! * a[15]! - a[9]! * a[3]! * a[14]! - a[13]! * a[2]! * a[11]! + a[13]! * a[3]! * a[10]!
  o[5] = a[0]! * a[10]! * a[15]! - a[0]! * a[11]! * a[14]! - a[8]! * a[2]! * a[15]! + a[8]! * a[3]! * a[14]! + a[12]! * a[2]! * a[11]! - a[12]! * a[3]! * a[10]!
  o[9] = -a[0]! * a[9]! * a[15]! + a[0]! * a[11]! * a[13]! + a[8]! * a[1]! * a[15]! - a[8]! * a[3]! * a[13]! - a[12]! * a[1]! * a[11]! + a[12]! * a[3]! * a[9]!
  o[13] = a[0]! * a[9]! * a[14]! - a[0]! * a[10]! * a[13]! - a[8]! * a[1]! * a[14]! + a[8]! * a[2]! * a[13]! + a[12]! * a[1]! * a[10]! - a[12]! * a[2]! * a[9]!
  o[2] = a[1]! * a[6]! * a[15]! - a[1]! * a[7]! * a[14]! - a[5]! * a[2]! * a[15]! + a[5]! * a[3]! * a[14]! + a[13]! * a[2]! * a[7]! - a[13]! * a[3]! * a[6]!
  o[6] = -a[0]! * a[6]! * a[15]! + a[0]! * a[7]! * a[14]! + a[4]! * a[2]! * a[15]! - a[4]! * a[3]! * a[14]! - a[12]! * a[2]! * a[7]! + a[12]! * a[3]! * a[6]!
  o[10] = a[0]! * a[5]! * a[15]! - a[0]! * a[7]! * a[13]! - a[4]! * a[1]! * a[15]! + a[4]! * a[3]! * a[13]! + a[12]! * a[1]! * a[7]! - a[12]! * a[3]! * a[5]!
  o[14] = -a[0]! * a[5]! * a[14]! + a[0]! * a[6]! * a[13]! + a[4]! * a[1]! * a[14]! - a[4]! * a[2]! * a[13]! - a[12]! * a[1]! * a[6]! + a[12]! * a[2]! * a[5]!
  o[3] = -a[1]! * a[6]! * a[11]! + a[1]! * a[7]! * a[10]! + a[5]! * a[2]! * a[11]! - a[5]! * a[3]! * a[10]! - a[9]! * a[2]! * a[7]! + a[9]! * a[3]! * a[6]!
  o[7] = a[0]! * a[6]! * a[11]! - a[0]! * a[7]! * a[10]! - a[4]! * a[2]! * a[11]! + a[4]! * a[3]! * a[10]! + a[8]! * a[2]! * a[7]! - a[8]! * a[3]! * a[6]!
  o[11] = -a[0]! * a[5]! * a[11]! + a[0]! * a[7]! * a[9]! + a[4]! * a[1]! * a[11]! - a[4]! * a[3]! * a[9]! - a[8]! * a[1]! * a[7]! + a[8]! * a[3]! * a[5]!
  o[15] = a[0]! * a[5]! * a[10]! - a[0]! * a[6]! * a[9]! - a[4]! * a[1]! * a[10]! + a[4]! * a[2]! * a[9]! + a[8]! * a[1]! * a[6]! - a[8]! * a[2]! * a[5]!
  const det = a[0]! * o[0]! + a[1]! * o[4]! + a[2]! * o[8]! + a[3]! * o[12]!
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null
  for (let i = 0; i < 16; i++) o[i] = o[i]! / det
  return o
}
/** 행 우선 곱 a·b */
export function mul4(a: readonly number[], b: readonly number[]): number[] {
  const o = new Array<number>(16).fill(0)
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[i * 4 + k]! * b[k * 4 + j]!; o[i * 4 + j] = s }
  return o
}
const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]!) < 1e-7)

/**
 * 시간 미리보기: 메시는 평가한 그때의 세계 좌표(xform.matrix = 그때의 세계 행렬 E) → 지금 프레임 세계 행렬 M을 보이려면 M·E⁻¹을 곱함.
 * 그 물체의 메시가 이미 지금 프레임의 것이면(지오메트리 프레임 = 지금) 같은 행렬이라 빠짐. 변환 값을 모르는 메시는 건드리지 않음(지어내지 않음).
 */
export function timePreview(meshes: readonly EvaluatedMesh[], s: RtSample | null): Map<string, Float32Array> {
  const out = new Map<string, Float32Array>(); if (!s) return out
  for (const m of meshes) {
    const M = s.matrices.get(m.object), E = m.xform?.matrix
    if (!M || !E || E.length !== 16 || out.has(m.object) || near(M, E)) continue
    const inv = invert4(E); if (!inv) continue
    out.set(m.object, colMajor(mul4(M, inv)))
  }
  return out
}

// ── 지오메트리 시간표
export interface GeoJob { frame: number; key: string; why: 'now' | 'ahead' | 'edit' }
export interface GeoOptions {
  /** 그 프레임·열쇠로 평가(사이드카) — 실패·늦음이면 null */
  evaluate(job: GeoJob): Promise<EvaluatedMesh[] | null>
  /** 캐시 프레임 수(LRU) */
  capacity?: number
  /** 재생 중 미리 받을 프레임 수 */
  ahead?: number
  /** 지금 시각(ms — 시험이 바꿈) */
  now?: () => number
  /** 새 메시가 캐시에 들어감(화면이 다시 그림) */
  onFrame?: (frame: number, key: string) => void
  /** RT-GEO-SPIN-01: 못 받은 뒤 다시 물을 때(기본 setTimeout — 시험이 바꿈) */
  later?: (ms: number, f: () => void) => void
}
/** RT-GEO-SPIN-01: 못 받은(null·실패) 뒤 다시 묻기까지 */
export const GEO_RETRY_MS = 250
export interface GeoStats { evaluated: number; skipped: number; prefetched: number; hits: number; dropped: number; avgMs: number }

/** 열쇠의 장면 몫(`장면~실시간 값`의 앞 — '~'가 없으면 전부) */
export const sceneOf = (key: string) => { const i = key.indexOf('~'); return i < 0 ? key : key.slice(0, i) }

/** 지오메트리 프레임 시간표 — 한 번에 하나만 사이드카에(실행기가 하나) */
export class GeoScheduler {
  private cache = new Map<string, { frame: number; key: string; meshes: EvaluatedMesh[]; at: number }>()
  private done = 0
  private target: { frame: number; key: string; playing: boolean; dir: 1 | -1 } | null = null
  private inflight: GeoJob | null = null
  private priority = false
  readonly stats: GeoStats = { evaluated: 0, skipped: 0, prefetched: 0, hits: 0, dropped: 0, avgMs: 0 }
  private readonly cap: number; private readonly ahead: number; private readonly now: () => number
  private span: [number, number] | null = null
  private o: GeoOptions
  constructor(o: GeoOptions) { this.o = o; this.cap = Math.max(2, o.capacity ?? 96); this.ahead = Math.max(0, o.ahead ?? 12); this.now = o.now ?? (() => performance.now()) }
  /** 장면 프레임 범위(미리 받기가 넘지 않게) */
  setSpan(span: [number, number] | null) { this.span = span }
  private id = (key: string, frame: number) => `${key}|${frame}`
  has(frame: number, key: string): boolean { return this.cache.has(this.id(key, frame)) }
  busy(): GeoJob | null { return this.inflight }
  /**
   * 보일 메시: 지금 열쇠의 그 프레임 · 없으면 같은 열쇠의 가장 가까운 아래(재생 방향 쪽) 프레임 · 그것도 없으면 가장 가까운 것 — 무엇을 보였는지 프레임 번호로 돌려줌.
   * 지금 값의 메시가 아직 없으면 같은 장면의 다른 실시간 값 메시도(잇기가 값을 흘리는 동안 · 손으로 값을 끄는 동안 — 프레임 거리가 같으면 지금 값 것, 그다음 나중에 온 것 = 늦은 것-이김).
   * 다른 장면(편집 전·후) 메시는 섞지 않음.
   */
  pick(frame: number, key: string): { frame: number; meshes: EvaluatedMesh[] } | null {
    const hit = this.cache.get(this.id(key, frame))
    if (hit) { this.touch(hit); this.stats.hits++; return hit }
    type E = { frame: number; key: string; meshes: EvaluatedMesh[]; at: number }
    let below: E | null = null, any: E | null = null
    const dir = this.target?.dir ?? 1, scene = sceneOf(key)
    const better = (e: E, o: E | null) => !o || Math.abs(e.frame - frame) < Math.abs(o.frame - frame) || (Math.abs(e.frame - frame) === Math.abs(o.frame - frame) && (e.key === key) >= (o.key === key) && e.at > o.at)
    for (const e of this.cache.values()) {
      if (e.key !== key && sceneOf(e.key) !== scene) continue
      if ((e.frame - frame) * dir <= 0 && better(e, below)) below = e
      if (better(e, any)) any = e
    }
    return below ?? any
  }
  private touch(e: { frame: number; key: string; meshes: EvaluatedMesh[]; at: number }) { const k = this.id(e.key, e.frame); this.cache.delete(k); this.cache.set(k, e) }
  /** 지금 보고 싶은 프레임(매 화면 틱) — 바뀐 것만 일을 만듦 */
  want(frame: number, key: string, playing: boolean) {
    const t = this.target
    const dir: 1 | -1 = t && frame < t.frame ? -1 : t && frame > t.frame ? 1 : t?.dir ?? 1
    if (t && t.frame === frame && t.key === key && t.playing === playing) return
    if (t && this.isEdit(t.key, key, playing)) this.priority = true // 열쇠가 바뀜 = 편집(또는 실행 취소) — 줄 맨 앞
    this.target = { frame, key, playing, dir }
    this.pump()
  }
  /** 편집(작품 기록·실시간 값이 바뀜): 미리 받기를 버리고 지금 프레임을 새 열쇠로 먼저. 같은 열쇠로 되돌아오면(실행 취소) 캐시가 그대로 맞음 */
  edit(key: string) { const t = this.target; if (t && t.key !== key) { if (this.isEdit(t.key, key, t.playing)) this.priority = true; this.target = { ...t, key }; this.pump() } }
  /** 줄 맨 앞인가: 장면이 바뀜(편집·실행 취소) · 멈춰 있는데 실시간 값이 바뀜. 재생 중 실시간 값만 흐르는 것은 아님(미리 받기를 계속) */
  private isEdit(from: string, to: string, playing: boolean) { return from !== to && (sceneOf(from) !== sceneOf(to) || !playing) }
  /** 다음 일: 지금 프레임 → (재생 중) 앞 프레임들 — 도는 동안 바뀐 지금 프레임만 따라감(그 사이 프레임은 건너뜀 = 늦은 것-이김) */
  private next(): GeoJob | null {
    const t = this.target; if (!t) return null
    // 재생 중: 한 번 평가에 걸리는 시간만큼 앞(답이 올 때 지금이 될 프레임)부터 — 지금 프레임을 쫓으면 늘 늦어 아무것도 안 맞음
    // 앞 = 1 s 넘게 잡지 않음(RT-PLAYGEO-01: 사이드카가 tracks로 4 s 잡힌 한 번이 앞을 100프레임 넘게 밀어, 받은 메시가 한참 앞이라 보이지 않던 것)
    const fps = this.fps || 24, lead = Math.max(1, Math.min(Math.ceil(fps), Math.ceil(this.stats.avgMs / 1000 * fps)))
    const inSpan = (f: number) => !this.span || (f >= this.span[0] && f <= this.span[1])
    if (t.playing && !this.priority && this.stats.evaluated > 0 && lead > 1 && !this.has(t.frame, t.key)) {
      for (let i = 0; i < Math.max(1, this.ahead); i++) { const f = t.frame + t.dir * (lead + i); if (!inSpan(f)) break; if (!this.has(f, t.key)) return { frame: f, key: t.key, why: 'ahead' } }
      return null
    }
    if (!this.has(t.frame, t.key)) return { frame: t.frame, key: t.key, why: this.priority ? 'edit' : 'now' }
    if (!t.playing || this.priority) return null
    for (let i = 0; i < this.ahead; i++) {
      const f = t.frame + t.dir * (lead + i)
      if (!inSpan(f)) break
      if (!this.has(f, t.key)) return { frame: f, key: t.key, why: 'ahead' }
    }
    return null
  }
  fps = 24
  private pump() {
    if (this.inflight) return
    const job = this.next(); if (!job) return
    this.inflight = job
    if (job.why === 'edit') this.priority = false
    const t0 = this.now()
    void this.o.evaluate(job).then((meshes) => {
      this.inflight = null
      const ms = this.now() - t0
      // 한 번 크게 늦은 것(사이드카가 다른 일로 잡힘)은 평균을 두 배까지만 끌어올림 — 계속 늦으면 몇 번 안에 따라감
      this.stats.avgMs = this.stats.evaluated ? this.stats.avgMs * 0.7 + Math.min(ms, this.stats.avgMs * 2) * 0.3 : ms
      // 늦은 답: 그사이 장면이 바뀌었으면(편집) 그 메시는 옛 장면 것 — 버림(캐시에도 안 넣음). 실시간 값만 흘렀으면(재생 중 잇기) 그때 값의 진짜 메시 — 제 열쇠로 받아 둠
      const t0k = this.target?.key
      // RT-GEO-SPIN-01: 못 받음(null)은 곧바로 다시 묻지 않음 — evaluate가 바로 null을 주면(새 열쇠의 트랙이 아직 없음 등) 마이크로태스크만 끝없이 돌아 화면 스레드가 멈췄음(PC P59 · VM TIDE-ANIM-01)
      if (!meshes) { this.stats.dropped++; this.retry(); return }
      if (!t0k || sceneOf(job.key) !== sceneOf(t0k)) { this.stats.dropped++; this.pump(); return }
      this.stats.evaluated++; if (job.why === 'ahead') this.stats.prefetched++
      this.cache.set(this.id(job.key, job.frame), { frame: job.frame, key: job.key, meshes, at: ++this.done })
      while (this.cache.size > this.cap) this.cache.delete(this.cache.keys().next().value!)
      // 도는 동안 지금 프레임이 지나갔으면 그 사이 프레임은 안 받음(건너뜀 셈)
      const t = this.target; if (t && job.why !== 'ahead' && t.frame !== job.frame) this.stats.skipped += Math.max(0, Math.abs(t.frame - job.frame) - 1)
      this.o.onFrame?.(job.frame, job.key)
      this.pump()
    }, () => { this.inflight = null; this.stats.dropped++; this.retry() })
  }
  private retrying = false
  /** 잠시 뒤 다시(그사이 want·edit가 새 일을 주면 그것이 먼저 돎 — 한 번에 하나) */
  private retry() {
    if (this.retrying) return
    this.retrying = true
    ;(this.o.later ?? ((ms, f) => { setTimeout(f, ms) }))(GEO_RETRY_MS, () => { this.retrying = false; this.pump() })
  }
  /** 모든 캐시 비움(장면 사본이 바뀜 등) */
  clear() { this.cache.clear(); this.target = null }
  get size() { return this.cache.size }
}

/** 보일 메시 목록: 평가 메시(맞춤 바퀴의 것)에서 지오메트리 물체만 그 프레임의 메시로 바꿈 · 같은 물체 목록이면 같은 객체 그대로(GPU 버퍼 재사용) */
export function withGeometry(base: readonly EvaluatedMesh[], geo: readonly EvaluatedMesh[] | null, targets: readonly string[]): EvaluatedMesh[] {
  if (!geo || !targets.length) return base as EvaluatedMesh[]
  const set = new Set(targets), by = new Map<string, EvaluatedMesh[]>()
  for (const m of geo) if (set.has(m.object)) { const l = by.get(m.object) ?? []; l.push(m); by.set(m.object, l) }
  const out: EvaluatedMesh[] = [], done = new Set<string>()
  for (const m of base) {
    const rep = by.get(m.object)
    if (!rep) { out.push(m); continue }
    if (!done.has(m.object)) { done.add(m.object); out.push(...rep) }
  }
  for (const [o, l] of by) if (!done.has(o)) out.push(...l)
  return out
}
