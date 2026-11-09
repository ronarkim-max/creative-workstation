/**
 * PK-08 — 실제 소리의 **시점·구간(·주파수 대역)** 을 골라 "그 소리를 실제로 낸 것"을 찾는다(BUILD_SPEC §11 Max/MSP·오디오, §20 PK-08, DEF-05).
 * 순수 로직(node 시험). 엔진(audio-engine.ts)이 목소리마다 **섞기 전** 탭에서 PCM 덩어리를 보내면 여기 고리 버퍼에 샘플 시계 그대로 쌓는다.
 *
 * 시계(§9, WEB-06): 주인은 AudioWorklet의 `currentFrame`(소리 장치 샘플 번호). 덩어리마다 "그 덩어리 첫 샘플의 번호"가 붙어 오고,
 * 받은 시각(메인 스레드)은 따로 둔다 — 받은 시각으로 샘플 위치를 정하지 않는다. 블록 길이는 실제 길이(128 하드코딩 없음).
 * 결과 시계(초)와의 대응은 결과 바퀴가 부를 때마다 (샘플 번호, 결과 시각) 짝으로 **잰 것**이며, 간격·부드럽게 따라가기(GLIDE)만큼 불확실하다고 적는다.
 *
 * 나누기(왜 이렇게 했나 — 근거와 한계):
 *  - 섞기(AUDIO-MIX-Q `audio-sum`)는 더하기다: 들린 것(리미터 앞) M = Σ 목소리 vᵢ. 그래서 선택 구간·대역에서 목소리 몫을
 *    **사영(projection)** 으로 정확히 나눌 수 있다: 몫ᵢ = Re Σ Vᵢ(k)·conj(M(k)) / Σ |M(k)|² (STFT, Hann 창). 몫의 합은 정확히 1.
 *    같은 주파수에서 서로 보강·상쇄하면 몫이 1을 넘거나 음수가 될 수 있다(그렇다고 적음 — 0..1로 자른 것은 weight만).
 *    차용: 음원 분리 평가의 사영 분해(BSS Eval, Vincent·Gribonval·Févotte 2006)의 "목표 사영" 생각을, 실제 각 목소리 신호가 있으니 그대로.
 *  - 목소리 **안**(FM·식 소리)은 비선형이다: 옆띠 에너지를 반송파·변조파·깊이(또는 식의 항) 몫으로 **하나로 나눌 수 없다**.
 *    그 목소리까지는 관찰(RUNTIME_OBSERVED), 그 안의 법칙은 실제 규칙(식·FM 값)을 열어 보여 줄 뿐 몫을 지어내지 않는다.
 *  - 목소리별 탭이 없고 들린 소리만 있으면: 들린 것만으로는 FM과 링 변조처럼 같은 옆띠를 만드는 다른 법칙을 가를 수 없다 →
 *    그때 소리를 내던 노드를 **가설(HYPOTHESIS, 역추정)** 로만 둔다(관찰한 분해와 섞지 않음).
 *  - 리미터(DynamicsCompressor)는 섞은 뒤의 비선형 단계 — 목소리 몫은 리미터 **앞** 기준, 리미터가 얼마나 눌렀는지는 따로 잰다.
 *  - 주파수 해상도 = 샘플률/창 길이. 대역이 그보다 좁으면 그렇다고 적는다. 긴 구간은 고르게 MAX_FRAMES칸만 본다(근사라고 적음).
 *
 * ASSUMPTION(Claude 2026-11-09, 사용자 승인 아님): 고리 버퍼 12초(HISTORY_SECONDS와 같게) · 겹침 판정 몫 ≥ 0.1 · 무음 −80 dBFS ·
 * 갑작스런 변화 = 64샘플 칸 에너지가 앞 4칸 평균의 8배(+9 dB) 넘음 · 창 1024(짧은 구간은 줄임). 측정 뒤 바꿀 값.
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import type { OwnerRef } from './executor-contract.ts'
import type { AudioWindow, SelectionCandidate, SelectionReply } from './selection-contract.ts'
import { isFmNode } from './fm.ts'
import { isExprVoice } from './expr-voice.ts'
import { cutFragment } from './cut.ts'
import { audioTrajectory, lagOf } from './trajectory.ts'
import { autoName, downsample, measureTraits, recordFrames, type CaptureRecord } from './capture.ts'
import type { LibraryItem } from './library.ts'
import { serializeProject } from '../model/format.ts'

export const TAP_HEARD = '@heard'
export const RING_SECONDS = 12
export const AMBIG_SHARE = 0.1
export const SILENCE_RMS = 1e-4
export const MAX_FRAMES = 256
export const GLIDE_SECONDS = 0.03

// ───────────────────────────── 엔진 → 저장(탭 듣는 쪽) ─────────────────────────────

export interface TapInfo { /** 그 덩어리 동안 탭 입력에 연결이 없었음(소리 원천 끊김) */ disconnected?: boolean; /** 탭이 버퍼가 모자라 버린 샘플 수(이 덩어리 앞) */ dropped?: number; /** 받은 시각(메인, performance.now ms) — 샘플 위치가 아님 */ receivedAt?: number }
export interface FmNow { active: boolean; carrier: number; modFreq: number; index: number; depth: number }
export interface ExprNow { source: string; x: number; level: number }
/** 결과 바퀴가 엔진을 부를 때마다: 그 순간 샘플 번호 + 결과 시각 + 그때 실제로 넣은 규칙 값 */
export interface ControlNow { frame: number; resultT?: number; fm: ReadonlyMap<string, FmNow>; expr: ReadonlyMap<string, ExprNow>; audible: readonly string[]; volume: number }
/**
 * PK-09: 식 소리 처리기가 0.25초마다 보고하는 그 순간 상태 — at = 소리 장치 샘플 번호(그 다음 샘플), own = 그 목소리 자기 시계 샘플 번호(t = own/샘플률),
 * prev·px·이름 붙인 상태(vars)·그 덩어리의 x(32비트 AudioParam 값). 이 상태에서 renderExprVoice로 이어 그리면 같은 샘플을 다시 낼 수 있다(x가 같으면).
 */
export interface ExprVoiceState { at: number; own: number; prev: number; px: number; x: number; vars: number[] }
/** audio-engine.ts가 부르는 모양(엔진은 이 파일을 실행 시점에 불러오지 않는다 — 타입만) */
export interface TapListener {
  context(clockId: string, sampleRate: number): void
  chunk(id: string, frame: number, data: Float32Array, n: number, info: TapInfo): void
  control(now: ControlNow): void
  device(state: string): void
  /** PK-09 식 소리 상태 보고(없는 엔진·옛 엔진은 안 부름) */
  exprState?(id: string, s: ExprVoiceState): void
}

/** 한 탭의 고리 버퍼: 절대 샘플 번호로 쓰고 읽는다. 쓴 구간·끊긴 구간을 따로 기억(0으로 채운 곳을 소리라고 하지 않음). */
export class PcmRing {
  readonly capacity: number
  private readonly buf: Float32Array
  /** 실제로 쓴 구간 [from, to) — 겹치지 않게 합침 */
  written: [number, number][] = []
  /** 입력 연결이 없던 구간 */
  disconnected: [number, number][] = []
  /** 처음 받은 샘플(이전 = 이 탭이 아직 없었음 — 끊김과 다름) */
  firstFrame: number | null = null
  dropped = 0
  constructor(capacity: number) { this.capacity = Math.max(1, Math.floor(capacity)); this.buf = new Float32Array(this.capacity) }
  get end(): number | null { return this.written.length ? this.written[this.written.length - 1]![1] : null }
  get start(): number | null { return this.written.length ? this.written[0]![0] : null }

  push(frame: number, data: ArrayLike<number>, n: number, info: TapInfo = {}): void {
    // 덩어리 없이 "버린 수"만 온 알림도 센다(처리기가 덩어리가 떨어진 순간 곧바로 알림 — 그 뒤 덩어리가 끝내 안 와도 0으로 남지 않게)
    if (!(n > 0)) { const d = info.dropped ?? 0; if (Number.isFinite(d) && d > 0) this.dropped += d; return }
    if (!Number.isInteger(frame) || frame < 0) return
    n = Math.min(n, data.length)
    if (this.firstFrame === null) this.firstFrame = frame
    const cap = this.capacity
    for (let i = 0; i < n; i++) { const v = data[i]!; this.buf[(frame + i) % cap] = Number.isFinite(v) ? v : 0 }
    this.dropped += info.dropped ?? 0
    addInterval(this.written, frame, frame + n)
    if (info.disconnected) addInterval(this.disconnected, frame, frame + n)
    const keep = this.end! - cap
    trim(this.written, keep); trim(this.disconnected, keep)
  }

  /** [start, end) 읽기 — 없는 곳은 0이고 gaps에 적힌다. covered = 실제로 쓴 샘플 수 */
  read(start: number, end: number): { pcm: Float32Array; covered: number; gaps: [number, number][] } {
    const len = Math.max(0, end - start), pcm = new Float32Array(len), gaps: [number, number][] = []
    let covered = 0, cur = start
    for (const [a, b] of this.written) {
      if (b <= start || a >= end) continue
      const s = Math.max(a, start), e = Math.min(b, end)
      if (s > cur) gaps.push([cur, s])
      for (let f = s; f < e; f++) pcm[f - start] = this.buf[f % this.capacity]!
      covered += e - s; cur = e
    }
    if (cur < end) gaps.push([cur, end])
    return { pcm, covered, gaps }
  }
}
function addInterval(list: [number, number][], a: number, b: number) {
  const last = list[list.length - 1]
  if (last && a <= last[1]) { last[1] = Math.max(last[1], b); return }
  list.push([a, b])
}
function trim(list: [number, number][], keep: number) {
  while (list.length && list[0]![1] <= keep) list.shift()
  if (list.length && list[0]![0] < keep) list[0]![0] = keep
}

interface ControlEntry { frame: number; resultT?: number; fm?: FmNow; expr?: ExprNow; audible: boolean; volume: number }

/** 탭 저장: 목소리마다 고리 버퍼 + 들린 소리(리미터 뒤) + 규칙 값 기록 + 시계 짝. 앱에 하나(엔진 하나에 붙음). */
export class AudioTapStore implements TapListener {
  clockId = ''
  sampleRate = 0
  deviceState = 'unknown'
  readonly rings = new Map<string, PcmRing>()
  readonly controls = new Map<string, ControlEntry[]>()
  /** PK-09: 식 소리마다 처리기가 보고한 상태(샘플 번호 순, 고리 길이만큼) — 그 샘플부터 같은 소리를 다시 그릴 출발점 */
  readonly exprStates = new Map<string, ExprVoiceState[]>()
  /** (샘플 번호, 결과 시각) 짝 — 잰 대응 */
  readonly clockPairs: { frame: number; resultT: number }[] = []
  private readonly seconds: number
  private listeners = new Set<() => void>()
  version = 0
  constructor(seconds = RING_SECONDS) { this.seconds = seconds }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getVersion = () => this.version
  private emit() { this.version++; this.listeners.forEach((f) => f()) }

  context(clockId: string, sampleRate: number): void {
    if (clockId === this.clockId && sampleRate === this.sampleRate) return
    this.clockId = clockId; this.sampleRate = sampleRate
    this.rings.clear(); this.controls.clear(); this.exprStates.clear(); this.clockPairs.length = 0 // 다른 시계의 샘플 번호는 섞지 않는다
    this.emit()
  }
  chunk(id: string, frame: number, data: Float32Array, n: number, info: TapInfo): void {
    if (!this.sampleRate) return
    let r = this.rings.get(id)
    if (!r) { r = new PcmRing(Math.round(this.seconds * this.sampleRate)); this.rings.set(id, r) }
    r.push(frame, data, n, info)
    // 오래돼 다 지나간 목소리는 버린다(지금 끝에서 고리 길이보다 오래)
    const latest = this.latestFrame()
    if (latest !== null) for (const [k, ring] of this.rings) if (ring.end !== null && ring.end < latest - ring.capacity) { this.rings.delete(k); this.controls.delete(k) }
  }
  control(now: ControlNow): void {
    if (!Number.isInteger(now.frame)) return
    const keepFrom = now.frame - Math.round(this.seconds * (this.sampleRate || 48000))
    const push = (id: string, e: ControlEntry) => { const a = this.controls.get(id) ?? []; a.push(e); while (a.length && a[0]!.frame < keepFrom) a.shift(); this.controls.set(id, a) }
    for (const [id, fm] of now.fm) push(id, { frame: now.frame, ...(now.resultT !== undefined ? { resultT: now.resultT } : {}), fm: { ...fm }, audible: now.audible.includes(id), volume: now.volume })
    for (const [id, ex] of now.expr) push(id, { frame: now.frame, ...(now.resultT !== undefined ? { resultT: now.resultT } : {}), expr: { ...ex }, audible: now.audible.includes(id), volume: now.volume })
    if (now.resultT !== undefined && Number.isFinite(now.resultT)) {
      const last = this.clockPairs[this.clockPairs.length - 1]
      if (last && now.frame < last.frame) this.clockPairs.length = 0
      this.clockPairs.push({ frame: now.frame, resultT: now.resultT })
      while (this.clockPairs.length && this.clockPairs[0]!.frame < keepFrom) this.clockPairs.shift()
    }
  }
  device(state: string): void { if (state !== this.deviceState) { this.deviceState = state; this.emit() } }
  exprState(id: string, st: ExprVoiceState): void {
    if (!Number.isInteger(st.at) || st.at < 0 || !Number.isInteger(st.own) || st.own < 0 || !Number.isFinite(st.prev) || !Number.isFinite(st.px) || !Array.isArray(st.vars)) return
    const a = this.exprStates.get(id) ?? []
    if (a.length && st.at <= a[a.length - 1]!.at) a.length = 0 // 시계가 되돌아감(새 처리기) — 섞지 않음
    a.push({ at: st.at, own: st.own, prev: st.prev, px: st.px, x: Number.isFinite(st.x) ? st.x : 0, vars: st.vars.map((v) => (Number.isFinite(v) ? v : 0)) })
    const keep = st.at - Math.round(this.seconds * (this.sampleRate || 48000))
    while (a.length && a[0]!.at < keep) a.shift()
    this.exprStates.set(id, a)
  }
  /** 화면이 "고르기"를 열 때 부름: 지금까지의 판(바뀐 것 알림) */
  touch() { this.emit() }

  latestFrame(): number | null {
    let m: number | null = null
    for (const r of this.rings.values()) if (r.end !== null && (m === null || r.end > m)) m = r.end
    return m
  }
  earliestFrame(): number | null {
    let m: number | null = null
    for (const r of this.rings.values()) if (r.start !== null && (m === null || r.start < m)) m = r.start
    return m
  }
  voiceIds(): string[] { return [...this.rings.keys()].filter((k) => k !== TAP_HEARD) }

  /** 샘플 번호 → 결과 시각(잰 짝 사이 직선). 불확실 = 가까운 짝까지 간격 + GLIDE */
  resultTimeAt(frame: number): { t: number; uncertainty: number } | null {
    const p = this.clockPairs, sr = this.sampleRate
    if (!p.length || !sr) return null
    let i = p.findIndex((x) => x.frame >= frame)
    if (i === -1) { const a = p[p.length - 1]!; return { t: a.resultT + (frame - a.frame) / sr, uncertainty: (frame - a.frame) / sr + GLIDE_SECONDS } }
    if (i === 0) { const a = p[0]!; return { t: a.resultT - (a.frame - frame) / sr, uncertainty: (a.frame - frame) / sr + GLIDE_SECONDS } }
    const a = p[i - 1]!, b = p[i]!, u = b.frame === a.frame ? 0 : (frame - a.frame) / (b.frame - a.frame)
    return { t: a.resultT + (b.resultT - a.resultT) * u, uncertainty: (b.frame - a.frame) / sr / 2 + GLIDE_SECONDS }
  }
  /** 그 구간 동안 그 목소리에 실제로 넣은 규칙 값(제어 속도 — 결과 바퀴 간격) */
  controlsIn(id: string, start: number, end: number): ControlEntry[] {
    const a = this.controls.get(id) ?? []
    const before = [...a].reverse().find((e) => e.frame <= start)
    return [...(before ? [before] : []), ...a.filter((e) => e.frame > start && e.frame < end)]
  }
}

/** 엔진(FmVoice)이 가진 탭 붙이기 — 구조적 타입(이 파일이 엔진을 불러오지 않게) */
export interface TapHost { getTaps(): TapListener | null; setTaps(l: TapListener | null): void }
const stores = new WeakMap<TapHost, AudioTapStore>()
/** 엔진 하나에 탭 저장 하나(다시 그려도·다시 붙여도 같은 것 — 지난 소리를 잃지 않음). 붙이지는 않음 */
export function tapStoreOf(host: TapHost): AudioTapStore {
  let s = stores.get(host)
  if (!s) { const have = host.getTaps(); s = have instanceof AudioTapStore ? have : new AudioTapStore(); stores.set(host, s) }
  return s
}
/** 탭을 그 저장에 붙인다(앱이 시작할 때 한 번 부르면 단추를 열기 전 소리도 기록됨 — 소급 고르기) */
export function tapStoreFor(host: TapHost): AudioTapStore {
  const s = tapStoreOf(host)
  if (host.getTaps() !== s) host.setTaps(s)
  return s
}

// ───────────────────────────── 작품 그래프 → 목소리의 규칙 ─────────────────────────────

export interface VoiceRule { nodeId: NodeId; label: string; kind: 'fm' | 'expr' | 'audio'; exists: boolean; mock: boolean; code?: string; upstream: { nodeId: NodeId; label: string }[] }

/** 목소리(= 소리 노드 id)마다 그 규칙: 종류·식·위쪽(그 목소리를 만드는 데 들어가는) 노드. 지금 작품에 없으면 exists=false */
export function voiceRule(p: Project, id: string): VoiceRule {
  const n: GraphNode | undefined = p.composition.nodes[id]
  if (!n) return { nodeId: id, label: id, kind: 'audio', exists: false, mock: false, upstream: [] }
  const { nodes, edges, edgeOrder } = p.composition, seen = new Set([id]), q = [id]
  while (q.length) {
    const cur = q.shift()!
    for (const eid of edgeOrder) { const e = edges[eid]; if (e && e.target.nodeId === cur && nodes[e.source.nodeId] && !seen.has(e.source.nodeId)) { seen.add(e.source.nodeId); q.push(e.source.nodeId) } }
  }
  const upstream = p.composition.nodeOrder.filter((x) => x !== id && seen.has(x)).map((x) => ({ nodeId: x, label: nodes[x]!.label }))
  return { nodeId: id, label: n.label, kind: isExprVoice(n) ? 'expr' : isFmNode(n) ? 'fm' : 'audio', exists: true, mock: !!n.mock, ...(n.code ? { code: n.code.source } : {}), upstream }
}

// ───────────────────────────── 분석(STFT·사영) ─────────────────────────────

/** 제자리 radix-2 FFT(길이 2의 거듭제곱) */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) { let t = re[i]!; re[i] = re[j]!; re[j] = t; t = im[i]!; im[i] = im[j]!; im[j] = t }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang)
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2
        const xr = re[b]! * cr - im[b]! * ci, xi = re[b]! * ci + im[b]! * cr
        re[b] = re[a]! - xr; im[b] = im[a]! - xi; re[a] = re[a]! + xr; im[a] = im[a]! + xi
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr
      }
    }
  }
}
const pow2Below = (x: number) => { let p = 1; while (p * 2 <= x) p *= 2; return p }

export interface BandPlan { size: number; hop: number; starts: number[]; kFrom: number; kTo: number; fMin: number; fMax: number; resolutionHz: number; strided: boolean; window: Float64Array; wsum2: number }
/** 구간 길이·대역 → STFT 칸(창 크기·칸 시작들·대역 빈). 긴 구간은 MAX_FRAMES칸만 고르게 */
export function bandPlan(len: number, sampleRate: number, fMin = 0, fMax = sampleRate / 2): BandPlan {
  const size = Math.max(32, Math.min(1024, pow2Below(Math.max(32, len)))), hop = size / 2
  let starts: number[] = []
  if (len <= size) starts = [0]
  else for (let s = 0; s + size <= len; s += hop) starts.push(s)
  let strided = false
  if (starts.length > MAX_FRAMES) { const st = starts; starts = Array.from({ length: MAX_FRAMES }, (_, i) => st[Math.floor((i * st.length) / MAX_FRAMES)]!); strided = true }
  const lo = Math.max(0, Math.min(fMin, sampleRate / 2)), hi = Math.max(lo, Math.min(fMax, sampleRate / 2))
  let kFrom = Math.ceil((lo * size) / sampleRate), kTo = Math.floor((hi * size) / sampleRate)
  if (kTo < kFrom) { const k = Math.round(((lo + hi) / 2) * size / sampleRate); kFrom = kTo = Math.min(size / 2, k) } // 빈보다 좁은 대역 → 가장 가까운 빈 하나
  kTo = Math.min(kTo, size / 2)
  const window = new Float64Array(size); let wsum2 = 0
  for (let i = 0; i < size; i++) { window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size); wsum2 += window[i]! ** 2 }
  return { size, hop, starts, kFrom, kTo, fMin: lo, fMax: hi, resolutionHz: sampleRate / size, strided, window, wsum2 }
}

/** 한 칸의 대역 스펙트럼(빈 kFrom..kTo의 실수·허수) */
function bandSpectrum(pcm: Float32Array, start: number, plan: BandPlan, re: Float64Array, im: Float64Array): void {
  const { size, window } = plan
  for (let i = 0; i < size; i++) { const v = pcm[start + i]; re[i] = (v ?? 0) * window[i]!; im[i] = 0 }
  fft(re, im)
}

export interface AudioEvent { frame: number; voiceId: string; jumpDb: number }
/** 갑작스런 변화(transient): 64샘플 칸 에너지가 앞 4칸 평균의 8배를 넘는 곳 — 그 칸 안에서 가장 크게 튄 샘플 */
export function transients(pcm: Float32Array, offset: number, voiceId: string, block = 64): AudioEvent[] {
  const out: AudioEvent[] = [], e: number[] = []
  for (let s = 0; s + block <= pcm.length; s += block) { let q = 0; for (let i = s; i < s + block; i++) q += pcm[i]! ** 2; e.push(q / block) }
  for (let b = 1; b < e.length; b++) {
    const prev = e.slice(Math.max(0, b - 4), b), mean = prev.reduce((a, x) => a + x, 0) / prev.length
    if (e[b]! > SILENCE_RMS ** 2 && e[b]! > 8 * mean + 1e-12) {
      if (out.length && out[out.length - 1]!.frame >= offset + (b - 1) * block) continue // 이어진 칸은 한 번만
      let best = b * block, jump = -1
      for (let i = Math.max(1, b * block); i < (b + 1) * block; i++) { const d = Math.abs(pcm[i]! - pcm[i - 1]!); if (d > jump) { jump = d; best = i } }
      out.push({ frame: offset + best, voiceId, jumpDb: 10 * Math.log10(e[b]! / Math.max(mean, 1e-12)) })
      if (out.length >= 32) break
    }
  }
  return out
}

export interface VoicePart {
  id: string
  label: string
  /** 사영 몫(합 = 1). 보강·상쇄가 있으면 0..1 밖일 수 있음 */
  share: number
  /** 자기 에너지 몫(|Vᵢ|²/|M|²) */
  own: number
  /** 이 구간의 갑작스런 에너지 증가 중 이 목소리 몫 */
  change: number
  /** 구간 중 실제로 기록이 있는 몫 */
  coverage: number
  silent: boolean
  disconnected: boolean
  rule: VoiceRule | null
  /** 그 구간 동안 실제로 넣은 규칙 값(제어 속도) */
  params: string | null
}
export interface AudioSelection {
  reply: SelectionReply
  window: AudioWindow
  band: { fMin: number; fMax: number; resolutionHz: number; frames: number; strided: boolean; windowSize: number }
  voices: VoicePart[]
  events: AudioEvent[]
  gaps: { from: number; to: number; why: string }[]
  heard: { lagSamples: number | null; correlation: number | null; limiterDb: number | null } | null
  resultTime: { from: number; to: number; uncertainty: number } | null
  notes: string[]
}

const owner = (id: string): OwnerRef => ({ engineId: 'app-audio', objectPath: `voice:${id}`, access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true })
const pct = (v: number) => `${Math.round(v * 100)}%`
const fmtParams = (es: ControlEntry[]): string | null => {
  if (!es.length) return null
  const range = (xs: number[], d = 1) => { const lo = Math.min(...xs), hi = Math.max(...xs); return Math.abs(hi - lo) < 10 ** -d ? lo.toFixed(d) : `${lo.toFixed(d)}~${hi.toFixed(d)}` }
  const fm = es.map((e) => e.fm).filter((x): x is FmNow => !!x), ex = es.map((e) => e.expr).filter((x): x is ExprNow => !!x)
  const muted = es.some((e) => !e.audible) ? ' · 그 사이 끄기/이것만 듣기로 안 들린 때 있음' : ''
  if (fm.length) return `FM 실제 값: Carrier ${range(fm.map((f) => f.carrier), 0)}Hz · 변조파 ${range(fm.map((f) => f.modFreq), 0)}Hz · 변조 지수 ${range(fm.map((f) => f.index), 2)} · 깊이 ${range(fm.map((f) => f.depth), 0)}Hz${fm.some((f) => !f.active) ? ' · 꺼진 때 있음' : ''}${muted}`
  if (ex.length) return `식 실제 값: x ${range(ex.map((e) => e.x), 3)} · Level ${range(ex.map((e) => e.level), 2)}${new Set(ex.map((e) => e.source)).size > 1 ? ' · 그 사이 식이 바뀜' : ''}${muted}`
  return null
}
const ruleWhy = (r: VoiceRule | null): string => {
  if (!r) return '지금 작품에서 이 목소리의 노드를 찾을 수 없어요'
  const up = r.upstream.length ? ` · 위쪽 규칙 ${r.upstream.map((u) => u.label).join(', ')}` : ''
  const gone = r.exists ? '' : ' · 지금 작품에는 없음(그 뒤 지워짐 — 그때 소리는 실제 기록)'
  if (r.kind === 'fm') return `주파수 변조(FM, 비선형): 이 대역은 반송파·변조파·깊이가 함께 만든 옆띠 — 어느 값 몫인지 하나로 나눌 수 없어 규칙째 열어요${up}${gone}`
  if (r.kind === 'expr') return `식 소리(샘플마다 계산): 사람이 쓴 법칙 그대로 — 식 안의 어느 항 몫인지는 나누지 않아요(곱·되먹임은 비선형)${up}${gone}`
  return `소리 노드${up}${gone}`
}

/** 들린 소리(리미터 뒤)와 리미터 앞 합의 지연·닮음 — 함수 본문은 trajectory.ts(PK-09가 같은 대조에 씀, import 고리를 만들지 않게 그쪽에 둠) */
export { lagOf }

/**
 * 고른 구간·대역 → 누가 그 소리를 냈나. rules(id) = 목소리의 그래프 규칙(voiceRule로). 탭이 없으면 들린 소리만으로 가설만.
 */
export function selectAudio(store: AudioTapStore, win: AudioWindow, rules: (id: string) => VoiceRule | null): AudioSelection {
  const query = { kind: 'audio-window' as const, window: win }
  const notes: string[] = [], gaps: AudioSelection['gaps'] = []
  const sr = store.sampleRate
  const empty = (unknown: string): AudioSelection => ({ reply: { query, candidates: [], unknown }, window: win, band: { fMin: win.fMin ?? 0, fMax: win.fMax ?? sr / 2, resolutionHz: 0, frames: 0, strided: false, windowSize: 0 }, voices: [], events: [], gaps, heard: null, resultTime: null, notes })
  if (!(win.startSample < win.endSample)) return empty('고른 구간이 비었어요(시작 ≥ 끝)')
  if (!store.clockId || !sr) return empty('소리를 아직 켠 적이 없어 기록이 없어요(소리 켜기 뒤 흐른 소리만 고를 수 있어요)')
  if (win.clockId !== store.clockId) return empty('다른 소리 시계의 구간이에요(소리를 다시 켰거나 장치가 바뀌어 샘플 번호가 달라짐)')
  if (win.sampleRate !== sr) return empty(`샘플률이 달라요(고른 것 ${win.sampleRate}Hz · 지금 ${sr}Hz)`)
  const latest = store.latestFrame(), earliest = store.earliestFrame()
  const suspended = store.deviceState !== 'running'
  if (latest === null || earliest === null) return empty(suspended ? `소리 장치가 멈춰 있어요(${store.deviceState}) — 기록된 소리가 없어요` : '아직 기록된 소리가 없어요')
  if (win.startSample >= latest) return empty(suspended ? `소리 장치가 멈춰 있어요(${store.deviceState}) — 샘플 ${latest} 뒤로는 소리가 나지 않았어요` : '아직 오지 않은 샘플이에요')
  if (win.endSample <= earliest) return empty(`이미 지나 고리 버퍼(${RING_SECONDS}초)에서 덮어쓴 구간이에요`)
  if (suspended) notes.push(`소리 장치 상태: ${store.deviceState} — 지금은 새 소리가 없고, 고른 것은 그 전에 실제로 나간 기록이에요`)
  const start = win.startSample, end = win.endSample, len = end - start
  const ids = store.voiceIds()
  const plan = bandPlan(len, sr, win.fMin, win.fMax)
  const band = { fMin: plan.fMin, fMax: plan.fMax, resolutionHz: plan.resolutionHz, frames: plan.starts.length, strided: plan.strided, windowSize: plan.size }
  if (win.fMin !== undefined || win.fMax !== undefined) {
    if (plan.fMax - plan.fMin < plan.resolutionHz) notes.push(`대역(${plan.fMin.toFixed(0)}~${plan.fMax.toFixed(0)}Hz)이 이 구간의 주파수 해상도(${plan.resolutionHz.toFixed(1)}Hz)보다 좁아 가장 가까운 빈 하나로 봤어요`)
  }
  if (len < plan.size) notes.push(`구간이 짧아(${len}샘플) 창 ${plan.size}에 0을 채워 봤어요 — 주파수 해상도 ${plan.resolutionHz.toFixed(1)}Hz`)
  if (plan.strided) notes.push(`긴 구간이라 ${MAX_FRAMES}칸만 고르게 봤어요(근사)`)
  const rt0 = store.resultTimeAt(start), rt1 = store.resultTimeAt(end)
  const resultTime = rt0 && rt1 ? { from: rt0.t, to: rt1.t, uncertainty: Math.max(rt0.uncertainty, rt1.uncertainty) } : null

  const heardRing = store.rings.get(TAP_HEARD)
  if (!ids.length) {
    // 목소리별 탭 없음 — 들린 소리만: 그때 소리를 내던 노드를 가설로
    const h = heardRing?.read(start, end)
    if (!h || !h.covered) return empty('이 구간의 소리 기록이 없어요(끊김)')
    let sq = 0; for (const v of h.pcm) sq += v * v
    if (Math.sqrt(sq / Math.max(1, h.covered)) < SILENCE_RMS) return empty('이 구간에 소리가 없어요(무음)')
    const sounding = [...store.controls.entries()].filter(([, es]) => es.some((e) => e.frame < end && e.audible)).map(([id]) => id)
    const candidates: SelectionCandidate[] = sounding.map((id) => ({ owner: owner(id), nodeId: id, evidence: 'HYPOTHESIS', why: `목소리별 기록 없음 — 그때 소리를 내던 노드(역추정 가설). ${ruleWhy(rules(id))}` }))
    if (!candidates.length) return empty('목소리별 기록도, 그때 소리를 내던 노드 기록도 없어요')
    return { reply: { query, candidates, ...(candidates.length > 1 ? { ambiguous: '들린 소리만으로는 나눌 수 없어요 — 같은 옆띠를 FM·링 변조 등 다른 법칙이 만들 수 있어 관찰만으로 고유한 답이 없음(가설)' } : {}) }, window: win, band, voices: [], events: [], gaps, heard: null, resultTime, notes: [...notes, '목소리별(섞기 전) 탭이 없어 관찰한 분해가 아니에요'] }
  }

  // 목소리 PCM(섞기 전) 읽기 · 리미터 앞 합 = Σ
  const reads = ids.map((id) => ({ id, r: store.rings.get(id)!, ...store.rings.get(id)!.read(start, end) }))
  const sum = new Float32Array(len)
  for (const x of reads) for (let i = 0; i < len; i++) sum[i] = sum[i]! + x.pcm[i]!
  const anyCovered = reads.some((x) => x.covered > 0)
  if (!anyCovered) return empty('이 구간의 소리 기록이 끊겼어요(그 사이 기록이 오지 않음)')
  // 끊김: 어느 목소리든 처음 받은 뒤에 빈 곳(처음 받기 전은 "그때 없던 목소리")
  for (const x of reads) {
    const first = x.r.firstFrame ?? Infinity
    for (const [a, b] of x.gaps) { const s = Math.max(a, first); if (s < b) gaps.push({ from: s, to: b, why: `${x.id}: 기록 끊김${x.r.dropped ? `(탭이 넘쳐 버린 샘플 ${x.r.dropped}개)` : ''}` }) }
    for (const [a, b] of x.r.disconnected) if (b > start && a < end) gaps.push({ from: Math.max(a, start), to: Math.min(b, end), why: `${x.id}: 입력 연결 없음(소리 원천 끊김)` })
  }

  // STFT 사영
  const re = new Float64Array(plan.size), im = new Float64Array(plan.size), mre = new Float64Array(plan.size), mim = new Float64Array(plan.size)
  const cross = new Float64Array(ids.length), own = new Float64Array(ids.length)
  const frameE: number[][] = ids.map(() => [])
  let eM = 0
  for (const s0 of plan.starts) {
    bandSpectrum(sum, s0, plan, mre, mim)
    for (let k = plan.kFrom; k <= plan.kTo; k++) eM += mre[k]! ** 2 + mim[k]! ** 2
    reads.forEach((x, v) => {
      bandSpectrum(x.pcm, s0, plan, re, im)
      let c = 0, o = 0
      for (let k = plan.kFrom; k <= plan.kTo; k++) { c += re[k]! * mre[k]! + im[k]! * mim[k]!; o += re[k]! ** 2 + im[k]! ** 2 }
      cross[v] = cross[v]! + c; own[v] = own[v]! + o; frameE[v]!.push(o)
    })
  }
  // 대역 평균 제곱(시간 영역 단위, Parseval): 2·Σ|X|² / (N·Σw²) 칸 평균
  const bandRms = Math.sqrt((2 * eM) / (plan.size * plan.wsum2 * plan.starts.length))
  // 변화 몫: 칸마다 에너지 증가(양수만)
  const change = new Float64Array(ids.length)
  frameE.forEach((es, v) => { for (let f = 1; f < es.length; f++) change[v] = change[v]! + Math.max(0, es[f]! - es[f - 1]!) })
  const changeSum = change.reduce((a, b) => a + b, 0)
  // 갑작스런 변화(샘플 정확)
  const events = reads.flatMap((x) => transients(x.pcm, start, x.id)).sort((a, b) => a.frame - b.frame).slice(0, 32)

  const parts: VoicePart[] = reads.map((x, v) => {
    const rule = rules(x.id), es = store.controlsIn(x.id, start, end)
    let sq = 0; for (const s of x.pcm) sq += s * s
    return {
      id: x.id, label: rule?.label ?? x.id,
      share: eM > 0 ? cross[v]! / eM : 0, own: eM > 0 ? own[v]! / eM : 0, change: changeSum > 0 ? change[v]! / changeSum : 0,
      coverage: x.covered / len, silent: Math.sqrt(sq / Math.max(1, x.covered)) < SILENCE_RMS,
      disconnected: x.r.disconnected.some(([a, b]) => b > start && a < end), rule, params: fmtParams(es),
    }
  })

  // 들린 소리(리미터 뒤)와 대조
  let heard: AudioSelection['heard'] = null
  if (heardRing) {
    const extra = 512, h = heardRing.read(start, Math.min(end + extra, heardRing.end ?? end))
    if (h.covered > 64) {
      const lg = lagOf(h.pcm, sum, Math.min(extra, Math.max(0, h.pcm.length - 64)))
      let limiterDb: number | null = null
      const vol = (store.controlsIn(ids[0]!, start, end).at(-1)?.volume) ?? null
      if (lg && lg.correlation > 0.9 && vol && vol > 0) {
        let a2 = 0, b2 = 0
        for (let i = 0; i + lg.lag < h.pcm.length && i < len; i++) { a2 += h.pcm[i + lg.lag]! ** 2; b2 += (sum[i]! * vol) ** 2 }
        limiterDb = b2 > 0 && a2 > 0 ? 10 * Math.log10(a2 / b2) : null
        if (limiterDb !== null && limiterDb < -1) notes.push(`리미터(비선형)가 이 구간을 ${(-limiterDb).toFixed(1)}dB 눌렀어요 — 목소리 몫은 리미터 앞 기준`)
      }
      if (lg) heard = { lagSamples: lg.lag, correlation: lg.correlation, limiterDb }
      if (lg && lg.correlation <= 0.9) notes.push(`들린 소리와 목소리 합의 닮음이 낮아요(${lg.correlation.toFixed(2)}) — 리미터가 세게 눌렀거나 기록이 엇갈림`)
    }
  }

  if (bandRms < SILENCE_RMS) {
    const r = empty(`이 구간·대역에 소리가 없어요(무음, ${plan.fMin.toFixed(0)}~${plan.fMax.toFixed(0)}Hz)`)
    return { ...r, band, voices: parts, events, gaps, heard, resultTime }
  }

  const heardParts = parts.filter((p) => !p.silent && p.coverage > 0)
  const candidates: SelectionCandidate[] = heardParts
    .map((p) => {
      const cut = p.share > 1.05 ? ` · 다른 목소리와 상쇄(사영 몫 ${pct(p.share)})` : p.share < -0.02 ? ` · 다른 목소리를 상쇄함(사영 몫 ${pct(p.share)})` : ''
      const ev = events.filter((e) => e.voiceId === p.id)
      const evText = ev.length ? ` · 갑작스런 변화 ${ev.length}번(첫 샘플 ${ev[0]!.frame}, +${ev[0]!.jumpDb.toFixed(0)}dB)` : ''
      const chg = changeSum > 0 && p.change > 0.05 ? ` · 이 구간의 커지는 변화 중 ${pct(p.change)}` : ''
      const cov = p.coverage < 0.999 ? ` · 기록 ${pct(p.coverage)}만 있음` : ''
      return { p, c: { owner: owner(p.id), nodeId: p.id, evidence: 'RUNTIME_OBSERVED' as const, weight: Math.min(1, Math.max(0, p.share)), why: `섞기 전 탭에서 잰 몫 ${pct(Math.min(1, Math.max(0, p.share)))}${cut}${evText}${chg}${cov}. ${p.params ? `${p.params}. ` : ''}${ruleWhy(p.rule)}` } }
    })
    .sort((a, b) => (b.c.weight ?? 0) - (a.c.weight ?? 0))
    .map((x) => x.c)
  const silentNames = parts.filter((p) => p.silent).map((p) => p.label)
  if (silentNames.length) notes.push(`이 구간에 조용한 목소리: ${silentNames.join(', ')}`)
  const strong = candidates.filter((c) => (c.weight ?? 0) >= AMBIG_SHARE)
  const ownSum = parts.reduce((a, p) => a + p.own, 0)
  let ambiguous: string | undefined
  if (strong.length > 1) {
    ambiguous = `소리가 겹쳐요: ${strong.map((c) => `${parts.find((p) => p.id === c.nodeId)!.label} ${pct(c.weight ?? 0)}`).join(' · ')} — 하나로 정하지 않아요`
    if (Math.abs(1 - ownSum) > 0.2) ambiguous += ` · 같은 주파수에서 서로 ${ownSum > 1 ? '상쇄' : '보강'}해 몫이 위상에 따라 달라짐`
  } else if (heardParts.some((p) => p.share > 1.05 || p.share < -0.02)) {
    ambiguous = `같은 주파수에서 목소리들이 서로 상쇄해요(${heardParts.map((p) => `${p.label} 사영 몫 ${pct(p.share)}`).join(' · ')}) — 들린 소리는 남은 차이라 하나로 정하지 않아요`
  }
  const sameBlock = events.filter((e, i) => events.some((o, j) => j !== i && o.voiceId !== e.voiceId && Math.abs(o.frame - e.frame) < 64))
  if (sameBlock.length) notes.push(`같은 순간(64샘플 안)에 둘 이상 목소리가 갑자기 변했어요: ${[...new Set(sameBlock.map((e) => e.voiceId))].join(', ')}`)
  if (gaps.length) notes.push(`이 구간에 기록이 끊긴 곳 ${gaps.length}군데 — 0으로 채워 소리라고 하지 않음`)
  const reply: SelectionReply = { query, candidates, ...(ambiguous ? { ambiguous } : {}), ...(!candidates.length ? { unknown: '들린 목소리가 없어요' } : {}) }
  return { reply, window: win, band, voices: parts, events, gaps, heard, resultTime, notes }
}

// ───────────────────────────── 화면 도우미(순수) ─────────────────────────────

/** 화면 x(0..width) → 샘플 번호(보이는 범위 [from, to)) */
export const sampleAtX = (x: number, width: number, from: number, to: number): number => Math.max(from, Math.min(to, Math.round(from + (Math.max(0, Math.min(width, x)) / Math.max(1, width)) * (to - from))))
/** 샘플 번호 → 화면 x */
export const xAtSample = (s: number, width: number, from: number, to: number): number => ((s - from) / Math.max(1, to - from)) * width
/** 화면 y(0 = 위 = 높은 소리) ↔ Hz — 로그 눈금 LOW_HZ..나이퀴스트 */
export const LOW_HZ = 20
export const hzAtY = (y: number, height: number, sampleRate: number): number => { const hi = sampleRate / 2, u = 1 - Math.max(0, Math.min(height, y)) / Math.max(1, height); return LOW_HZ * (hi / LOW_HZ) ** u }
export const yAtHz = (hz: number, height: number, sampleRate: number): number => { const hi = sampleRate / 2, u = Math.log(Math.max(LOW_HZ, Math.min(hi, hz)) / LOW_HZ) / Math.log(hi / LOW_HZ); return (1 - u) * height }

/** 파형 개요: 칸마다 최소·최대 */
export function overview(pcm: Float32Array, columns: number): { min: Float32Array; max: Float32Array } {
  const min = new Float32Array(columns), max = new Float32Array(columns), per = pcm.length / Math.max(1, columns)
  for (let c = 0; c < columns; c++) {
    let lo = 0, hi = 0
    for (let i = Math.floor(c * per); i < Math.min(pcm.length, Math.floor((c + 1) * per) || 1); i++) { const v = pcm[i]!; if (v < lo) lo = v; if (v > hi) hi = v }
    min[c] = lo; max[c] = hi
  }
  return { min, max }
}
/** 스펙트로그램(칸 × 로그 주파수 줄, dB −100..0) — 화면 그리기용(고르기 계산은 selectAudio가 따로 정확히) */
export function spectrogram(pcm: Float32Array, sampleRate: number, columns: number, rows: number, size = 512): Float32Array {
  const out = new Float32Array(columns * rows).fill(-100), re = new Float64Array(size), im = new Float64Array(size)
  const w = new Float64Array(size); for (let i = 0; i < size; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
  for (let c = 0; c < columns; c++) {
    const s0 = Math.floor((c / columns) * Math.max(0, pcm.length - size))
    for (let i = 0; i < size; i++) { re[i] = (pcm[s0 + i] ?? 0) * w[i]!; im[i] = 0 }
    fft(re, im)
    for (let r = 0; r < rows; r++) {
      const fHi = hzAtY(r, rows, sampleRate), fLo = hzAtY(r + 1, rows, sampleRate)
      const k0 = Math.max(0, Math.floor((fLo * size) / sampleRate)), k1 = Math.min(size / 2, Math.max(k0, Math.ceil((fHi * size) / sampleRate)))
      let m = 0; for (let k = k0; k <= k1; k++) m = Math.max(m, re[k]! ** 2 + im[k]! ** 2)
      out[r * columns + c] = Math.max(-100, 10 * Math.log10(m / (size * size / 16) + 1e-12))
    }
  }
  return out
}

/** 고른 목소리의 대역 세기 곡선(hop 샘플마다 RMS) — 뜯을 때 "이 순간 소리의 실제 움직임"(특성 신호, FRAG-01) */
export function bandEnvelope(pcm: Float32Array, sampleRate: number, fMin?: number, fMax?: number, points = 200): { rms: number[]; hop: number } {
  const len = pcm.length
  if (len < 2) return { rms: [], hop: 1 }
  const hop = Math.max(1, Math.floor(len / Math.max(2, points)))
  const whole = fMin === undefined && fMax === undefined
  const out: number[] = []
  if (whole) { for (let s = 0; s + hop <= len; s += hop) { let q = 0; for (let i = s; i < s + hop; i++) q += pcm[i]! ** 2; out.push(Math.sqrt(q / hop)) } return { rms: out, hop } }
  const size = Math.max(32, Math.min(1024, pow2Below(Math.max(32, hop * 2)))), plan = bandPlan(size, sampleRate, fMin, fMax), re = new Float64Array(size), im = new Float64Array(size)
  for (let s = 0; s + hop <= len; s += hop) {
    const c = s + hop / 2 - size / 2
    for (let i = 0; i < size; i++) { const v = pcm[Math.round(c) + i]; re[i] = (v ?? 0) * plan.window[i]!; im[i] = 0 }
    fft(re, im)
    let e = 0; for (let k = plan.kFrom; k <= plan.kTo; k++) e += re[k]! ** 2 + im[k]! ** 2
    out.push(Math.sqrt((2 * e) / (size * plan.wsum2)))
  }
  return { rms: out, hop }
}

export const windowLabel = (w: AudioWindow): string => `샘플 ${w.startSample}–${w.endSample}(${((w.endSample - w.startSample) / w.sampleRate * 1000).toFixed(1)}ms @${w.sampleRate}Hz)${w.fMin !== undefined || w.fMax !== undefined ? ` · ${(w.fMin ?? 0).toFixed(0)}~${(w.fMax ?? w.sampleRate / 2).toFixed(0)}Hz` : ''}`

// ───────────────────────────── 뜯기(기존 cut/라이브러리 흐름 재사용) ─────────────────────────────

export interface AudioTear { item: LibraryItem; notes: string[] }
/**
 * 고른 소리 구간에서 그 목소리를 뜯는다 — 새 체계 없이 기존 `cutFragment`(규칙 = 그 소리 노드 + 위쪽, Closure·Lineage)와 라이브러리 항목 모양 그대로.
 *  - 움직임(record.speed) = **그 목소리가 그 구간·대역에서 실제로 낸 세기 곡선**(섞기 전 탭 PCM에서 잰 것 — 특성 신호, FRAG-01).
 *    다른 소리·물체·입자에 꽂으면(기존 꽂기) 이 순간 소리가 커지고 작아진 대로 움직인다.
 *  - 규칙(object.ruleJson·closure) = 그 소리를 만드는 실제 그래프 부분 → 조각 작업대에서 고치고 다른 소리의 입력에 잇기(기존 PD-05 잇기).
 *  - 시각: record.t는 결과 시계로 잰 대응(있으면), 없으면 0부터의 초 — 어느 쪽인지 media에 적음. 고른 샘플 구간·시계 id도 media에.
 *  - 담지 않는 것(정직): 소리 PCM 자체(구운 소리 조각은 아직 저장 모양이 없음 — requests/PK-08-library-audio.md) · 식 소리의 샘플 상태(prev 등).
 */
export function audioTearItem(p: Project, revision: number, store: AudioTapStore, sel: AudioSelection, voiceId: string, at = new Date()): AudioTear | { error: string } {
  const ring = store.rings.get(voiceId)
  if (!ring) return { error: '이 목소리의 기록이 없어요' }
  if (!p.composition.nodes[voiceId]) return { error: '이 목소리의 노드가 지금 작품에 없어요(지워짐) — 규칙을 뜯을 수 없어요. 그때 소리 기록만 남아 있음' }
  const w = sel.window, { pcm, covered } = ring.read(w.startSample, w.endSample)
  if (!covered) return { error: '이 구간에 이 목소리의 기록이 없어요' }
  const env = bandEnvelope(pcm, store.sampleRate, w.fMin, w.fMax)
  if (env.rms.length < 2) return { error: '구간이 너무 짧아 움직임을 잴 수 없어요(두 칸 이상 필요)' }
  const rule = voiceRule(p, voiceId)
  const ruleNodes = [voiceId, ...rule.upstream.map((u) => u.nodeId)]
  const frag = cutFragment(p, [voiceId], ruleNodes, [], { cutOut: [], carry: [] }, revision)
  // PK-09: 고른 구간을 숫자로(샘플 시계) + 처리기 출발 상태에서 다시 그려 같은 샘플 대조 — 궤적은 Closure 밖 독립 기록(참조만)
  const traj = audioTrajectory(store, p, frag, voiceId, w, revision, at)
  const t0 = sel.resultTime?.from
  const r4 = (v: number) => Math.round(v * 10000) / 10000
  const t = env.rms.map((_, i) => r4((t0 ?? 0) + (i * env.hop) / store.sampleRate))
  const ctl = store.controlsIn(voiceId, w.startSample, w.endSample)
  const ctlAt = (i: number) => { const f = w.startSample + i * env.hop; let best: ControlEntry | undefined; for (const e of ctl) if (e.frame <= f) best = e; const c = best ?? ctl[0]; return c?.fm ? c.fm.index : c?.expr ? c.expr.x : 0 }
  const record: CaptureRecord = { t, wind: env.rms.map((_, i) => r4(ctlAt(i))), speed: env.rms.map(r4), gaps: [], truncated: covered < w.endSample - w.startSample, projectJson: serializeProject(p), revision }
  const frames = recordFrames(record), traits = measureTraits(frames), seconds = (w.endSample - w.startSample) / store.sampleRate
  const media = [`소리 ${rule.label}`, `고른 구간 ${windowLabel(w)}`, `시계 ${w.clockId}`, t0 !== undefined ? `결과 시계 ${t0.toFixed(3)}초부터(±${(sel.resultTime!.uncertainty * 1000).toFixed(0)}ms 잰 대응)` : '결과 시계 대응 없음(0부터 초)']
  const item: LibraryItem = {
    id: `aud-${at.getTime()}-${Math.random().toString(36).slice(2, 7)}`, kind: 'capture', name: autoName(traits, seconds, [`소리 ${rule.label} 구간`], at), nameEdited: false, folder: '', tags: ['소리', '소리 구간'], createdAt: at.getTime(), seconds, media, traits, preview: downsample(record.speed, 48), record,
    object: { particles: [], shapes: [], path: [], ruleNodeIds: frag.nodes, includedIds: [], ruleJson: frag.ruleJson, closure: traj ? { ...frag.closure, trajectories: [{ id: traj.id, hash: traj.hash, from: traj.window.from, to: traj.window.to }] } : frag.closure, ...(traj ? { trajectory: traj } : {}) },
  }
  const notes = [
    `움직임 = ${rule.label}가 ${windowLabel(w)}에서 실제로 낸 세기(섞기 전 탭) · ${env.rms.length}칸`,
    `규칙 = ${frag.nodes.map((id) => p.composition.nodes[id]?.label ?? id).join(', ')}`,
    ...(rule.kind === 'expr' ? ['식 소리의 샘플 상태(prev·이름 붙인 상태)는 꽂을 때 담지 않아요 — 꽂아 돌리면 처음부터(재현 대조에 쓴 출발 상태는 궤적에 기록)'] : []),
    '소리 파형 자체(구운 조각)는 아직 담지 않아요',
    ...(traj?.audio[0]?.fidelity ? [`같은 샘플 대조: ${traj.audio[0].fidelity.segments.map((s) => s.grade).join('·')}${traj.audio[0].fidelity.why.length ? ` — ${traj.audio[0].fidelity.why[0]}` : ''}`] : []),
  ]
  return { item, notes }
}
