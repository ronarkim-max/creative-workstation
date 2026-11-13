/**
 * PK-09 — 조각의 **경계 궤적**과 상태: 뜯은 조각을 원본 없이 단독으로 돌렸을 때 "원래 출력과 정말 같은가"를 **구간별로 재서** 말한다
 * (BUILD_SPEC §12.1·12.2 · §9 시계 · §21 근거 등급 · DEF-06).
 *
 * 사용자 결정(원문은 DESIGN_CLAUDE_20261103.md·Issue #40 표):
 *  - CUT-01 정밀화: Closure = Fragment + Interface + Bindings + Lineage. **Capture·Trace·Evidence는 Closure 밖의 독립 객체(0..n 참조)** —
 *    그래서 이 궤적은 Closure 안에 넣지 않고 따로 두며, Closure의 소켓·목록에는 참조(해시·구간)만 단다(REJ-CAPTURE-INSIDE-CLOSURE).
 *  - 경계 궤적: "컷을 가로지르는 값의 시계열 + 시작 시점 조각 상태를 저장 → 원본 없이 조각 단독 재생. 고친 뒤에는 '원본 환경으로 구동하기' 입력원".
 *  - TRAJ-01(+확장): 라벨은 **출력별 × 시간 구간별**, Exact는 미리 약속하지 않고 측정으로만, Equivalent는 지표·허용치 동반, Diverged는 시작 시각.
 *    여기 이름: EXACT(비트까지 같음) · BOUNDED(= Equivalent, 최대 차 ≤ 허용치 — 지표·허용치를 같이 냄) · DIVERGED(시작 시각) · UNVERIFIED(비교할 원래 값·입력이 없음).
 *  - TRAJ-01 "체크포인트는 진실이 아니라 캐시" · 전체 상태 링버퍼 금지(REJ-FULL-STATE-RINGBUFFER): 바퀴마다 남기는 것은 **경계 입력 값·바깥 입력·상태 노드의 출력 숫자**뿐,
 *    상태 배열은 1초마다 체크포인트(고리 길이만큼).
 *  - 계산형 Replay Contract(작성형 REJECTED): 무엇이 재현되는지는 노드의 effect 선언·기록 정책·실제 비교에서 **계산**한다 — 노드가 따로 쓰는 계약 없음.
 *  - STATE-01: 상태는 타입 붙은 슬롯 + 슬롯 판(version). 여기 기록은 슬롯마다 판·열쇠(seed·크기)·숨은 상태(난수 위치 등)를 붙인다.
 *  - BIND-01 "분리할 때 고를 것 없음": 궤적은 뜯을 때 자동으로 붙는다(사람에게 묻지 않음). "그 순간 상태 담기" 기본값(object-ui 기본 '안 담음')은 **바꾸지 않았다** —
 *    이 기록은 Closure의 Binding(꽂을 때 상태를 넣나)과 별개로, 재현 검사·원래 입력으로 구동하기에 쓰는 독립 기록(보고서 질문 STATE-DEFAULT-Q).
 *
 * 정직(지어내지 않음):
 *  - 소켓 값: 상태 노드가 실제로 받은 값(그 바퀴에 계산한 그대로)이면 'recorded', 기록에서 같은 함수로 다시 계산했으면 'reconstructed',
 *    그림·상태·소리처럼 숫자 하나가 아닌 입력은 'not-available'(단독 실행에서 비어 있음 → 0 대체 경고).
 *  - 바깥 입력(센서·Live·MIDI): 받은 그대로, 그 바퀴에 값이 없었으면 null(0이 아님). 시각은 결과 시계 — 장치 발생 시각이라고 하지 않음(§9).
 *  - 숨은 상태: 입자 난수 위치는 "뽑은 수"로 기록하고 같은 seed로 다시 뽑아 되살린다(공개된 step만 씀). 입자 lag 기록(지난 방향)은 꺼낼 길이 없어 숨은 상태로 남김.
 *  - 옛 StateSnapshot(1e-4 반올림)에서 시작하면 같아 보여도 EXACT라고 하지 않는다(§12.1).
 *
 * ASSUMPTION(Claude 2026-11-09, 사용자 승인 아님 — 측정 후 바꿀 값): 고리 30초 · 체크포인트 1초 · BOUNDED 허용치 1e-6(절대) · 난수 되살리기 예산 1.5e6 뽑기(작품 1 입자 300개면 약 83초 분량·이 기계 약 1.5초 — 넘으면 숨은 상태로 알림, 요청 PK-09-rng-state) ·
 * 소리 비교 칸 2048샘플 · 저장 상한 숫자 60000개.
 */
import type { EffectKind, GraphNode, NodeId, Project } from '../model/types.ts'
import { replayOf, type ReplayGrade } from '../model/replay.ts'
import type { EvidenceGrade } from './executor-contract.ts'
import type { AudioWindow } from './selection-contract.ts'
import { controlAt, isExternalInput, isStatefulExpr } from './control-graph.ts'
import { isJsBox } from './js-box.ts'
import { fnv1a, type Closure, type Socket } from './closure.ts'
import { extractRule } from './object.ts'
import { applyState, fragmentProject, socketKey, type FragmentEdits, type StateSnapshot } from './cut.ts'
import { SimLive, applyStateEvent, type StateEvent, type StepRecorder } from './sim-live.ts'
import { restoreStateRecord } from './port-state.ts'
import { probeProject, probeValues, type PortProbe } from './port-run.ts'
import { isSimNode, simSettings } from './particles.ts'
import { isFormNode } from './form3d.ts'
import { isOscNode } from './oscillators.ts'
import { isExprVoice, renderExprVoice } from './expr-voice.ts'
import { exprParsed } from '../model/expr.ts'
import type { AudioTapStore, ExprVoiceState } from './audio-selection.ts'

export const TRAJECTORY_KIND = 'cw-fragment-trajectory'
export const TRAJECTORY_VERSION = 1
export const TRAJECTORY_SECONDS = 30
export const CHECKPOINT_SECONDS = 1
export const DEFAULT_TOLERANCE = 1e-6
export const RNG_BUDGET = 1.5e6
export const AUDIO_BLOCK = 2048
export const MAX_TRAJECTORY_NUMBERS = 60000

// ───────────────────────────── 모양 ─────────────────────────────

/** §9 ClockDomain — 그 기록이 어느 시계로 적혔나 */
export interface ClockDomain { id: string; unit: 's' | 'samples' | 'ms'; rate?: number; source: string; note: string }
/** §9 ClockSync — 잰 대응(짝), 불확실 */
export interface ClockSync { from: string; to: string; pairs: [number, number][]; method: string; uncertainty: number }
export type SocketStatus = 'recorded' | 'reconstructed' | 'not-available'
/** 경계 입력 하나(소켓)의 바퀴별 값. values[i] = ticks.t[i] 바퀴에 그 입력으로 들어온 값(null = 그 바퀴에 없음) */
export interface SocketTrack { key: string; nodeId: NodeId; portId: string; label: string; domain: string; from: string; status: SocketStatus; why: string; values: (number | null)[] }
/** 조각 안의 바깥 입력 노드(센서·Live·MIDI)가 받은 그대로 값 — null = 그 바퀴에 값 없음(원래도 0으로 계산됨) */
/** js = 자유 코드 노드의 기록(JS-BOX-REPLAY-01): 그 글의 지문. 다시 돌릴 때 코드를 다시 실행하지 않고 그때 실제로 나간 값을 쓴다 — 글이 바뀌었으면 안 씀(0) */
export interface ExternalTrack { nodeId: NodeId; label: string; values: (number | null)[]; js?: string }
/** 상태 슬롯 하나의 그 순간 기록(STATE-01 슬롯 판 · 열쇠 · 숨은 상태) — 반올림 없음 */
export interface StateRecord {
  nodeId: NodeId; slot: string; kind: 'sim' | 'form' | 'osc' | 'expr'
  slotVersion: number; key: string; seed?: number; clockId: 'result'; t: number
  data: number[][]; scalars: Record<string, number>; rounding: 0
  /** 담지 못한 숨은 상태(있으면 그 노드는 같은 출력을 보장 못 함 — 비교가 말함) */
  hidden: string[]
}
/** 원래 출력(상태 노드가 그 바퀴에 낸 값, 결과 바퀴 live 열쇠 "id" / "id:port") */
export interface OutputTrack { key: string; nodeId: NodeId; label: string; values: (number | null)[] }
/** effect·자원 선언(노드 선언에서 계산 — 작성형 계약 아님) */
export interface EffectDecl { nodeId: NodeId; label: string; effects: EffectKind[] | null; replay: ReplayGrade; resources: string[] }
export type Grade = 'EXACT' | 'BOUNDED' | 'DIVERGED' | 'UNVERIFIED'
export interface Segment { from: number; to: number; ticks: number; grade: Grade; maxAbs: number | null; rms: number | null; evidence: EvidenceGrade; warnings: string[] }
export interface AudioSegment { fromSample: number; toSample: number; grade: Grade; maxAbs: number | null; rms: number | null; evidence: EvidenceGrade; warnings: string[] }
export interface AudioFidelity {
  voiceId: string; window: AudioWindow; segments: AudioSegment[]
  original: { rms: number; peak: number }; replay: { rms: number; peak: number }
  /** 최소제곱 세기 비(원래 ≈ gain × 다시 그린 것). 모양은 같은데 세기만 다를 때 알림 */
  gain: number | null
  lag: { lag: number; correlation: number } | null
  why: string[]
}
/** 소리 쪽 궤적(PK-08 탭 재료): 그 목소리의 고른 샘플 구간 · 끊김 · 그때 넣은 규칙 값 · 출발 상태 · 같은 샘플 대조 결과. PCM 자체는 저장하지 않음(크기) */
export interface AudioTrack {
  voiceId: string; window: AudioWindow; covered: number
  gaps: [number, number][]; disconnected: [number, number][]
  controls: { frame: number; x?: number; index?: number }[]
  start?: ExprVoiceState
  fidelity?: AudioFidelity
}
export interface FragmentTrajectory {
  kind: typeof TRAJECTORY_KIND; version: number; id: string; createdAt: number
  fragment: { nodes: NodeId[]; fingerprint: string }
  origin: { projectId: string; revision: number }
  clocks: ClockDomain[]; clockMaps: ClockSync[]
  /** 실제로 담은 구간(결과 시계) · 사람이 원한 구간 */
  window: { from: number; to: number; requested: [number, number] }
  ticks: { t: number[]; dt: number[] }
  sockets: SocketTrack[]; externals: ExternalTrack[]
  state: StateRecord[]; outputs: OutputTrack[]; events: StateEvent[]
  effects: EffectDecl[]; audio: AudioTrack[]
  /** 원한 구간 중 담지 못한 곳과 이유(옛 판·다시 시작·기록 끊김) */
  unknown: { from: number; to: number; why: string }[]
  invalidations: { t: number; nodeId?: NodeId; why: string }[]
  /** 이 기록이 담지 않는 것(정직) */
  limits: string[]
  /**
   * PK-10: 뜯는 **그 순간**의 상태(반올림 없음 · 난수 위치 포함) — 다른 작품에 붙일 때 "뜯은 순간 상태에서 시작"을 고르면 이것을 넣는다(BIND-01 '포착 시점 스냅샷').
   * 옛 궤적(PK-09)에는 없음. 넣을지는 붙일 때 정함(기본 = port-state.ts PORT_STATE_DEFAULT, STATE-DEFAULT-Q).
   */
  end?: { t: number; state: StateRecord[] }
  hash: string
}

const statefulKind = (n: GraphNode | undefined): StateRecord['kind'] | null => isSimNode(n) ? 'sim' : isFormNode(n) ? 'form' : isOscNode(n) ? 'osc' : isStatefulExpr(n) ? 'expr' : null
const slotOf = (n: GraphNode, fallback: string) => { const s = n.state?.[0]; return { slot: s?.id ?? fallback, version: s?.version ?? 0 } }

/** 지금 장부의 그 노드들 상태를 **반올림 없이** 꺼낸다(숨은 상태는 hidden에) */
export function captureState(book: SimLive, p: Project, ids: Iterable<NodeId> = p.composition.nodeOrder, t = book.lastT): StateRecord[] {
  const out: StateRecord[] = []
  for (const id of ids) {
    const n = p.composition.nodes[id], kind = statefulKind(n)
    if (!n || !kind) continue
    if (kind === 'sim') {
      const e = book.entries.get(id); if (!e) continue
      const st = simSettings(n), { slot, version } = slotOf(n, 'particles')
      out.push({ nodeId: id, slot, kind, slotVersion: version, key: e.key, seed: st.seed, clockId: 'result', t, data: [Array.from(e.sim.x), Array.from(e.sim.y), Array.from(e.sim.a)], scalars: { t: e.sim.t, draws: e.draws, lastSpeed: e.sim.lastSpeed }, rounding: 0,
        hidden: st.lag > 0 ? [`지난 방향 기록(lag ${st.lag}단계) — 꺼낼 길이 없음`] : [] })
    } else if (kind === 'form') {
      const e = book.forms.get(id); if (!e) continue
      const { slot, version } = slotOf(n, 'surface')
      out.push({ nodeId: id, slot, kind, slotVersion: version, key: e.key, seed: e.form.seed, clockId: 'result', t, data: [Array.from(e.form.d), Array.from(e.form.v)], scalars: { angle: e.form.angle, t: e.form.t }, rounding: 0, hidden: [] })
    } else if (kind === 'osc') {
      const e = book.oscs.get(id); if (!e) continue
      const { slot, version } = slotOf(n, 'phases')
      out.push({ nodeId: id, slot, kind, slotVersion: version, key: e.key, seed: e.osc.seed, clockId: 'result', t, data: [Array.from(e.osc.phase)], scalars: { draws: e.draws }, rounding: 0, hidden: [] })
    } else {
      const e = book.exprs.get(id); if (!e) continue
      const { slot, version } = slotOf(n, 'expr')
      out.push({ nodeId: id, slot, kind, slotVersion: version, key: fnv1a(e.src ?? n.code?.source ?? ''), clockId: 'result', t, data: [Array.from(e.vars ?? [])], scalars: { prev: e.prev, px: e.px, finite: e.finite ? 1 : 0 }, rounding: 0, hidden: [] })
    }
  }
  return out
}

// ───────────────────────────── 기록기(결과 바퀴에 붙음) ─────────────────────────────

interface Tick { seq: number; t: number; dt: number; doc: Project; inputs: Map<string, number>; ext: Map<NodeId, number | null>; live: Map<NodeId, number> }
interface Checkpoint { seq: number; t: number; state: StateRecord[] }

/**
 * 결과 바퀴(SimLive.step)가 실제로 한 계산을 바퀴마다 적는다 — 새로 계산하지 않음(DEDUP). 고리 seconds초, 체크포인트 every초.
 * 상태 노드의 장부가 새로 만들어지면(멈춤·다시 시작·열쇠 변경) 그 바퀴를 무효 경계로 적고 곧바로 체크포인트를 남긴다.
 */
export class TrajectoryRecorder implements StepRecorder {
  readonly ticks: Tick[] = []
  readonly checkpoints: Checkpoint[] = []
  readonly invalidations: { seq: number; t: number; nodeId: NodeId; why: string }[] = []
  private cur: Tick | null = null
  private seq = 0
  private lastCheckpointT = -Infinity
  private objs = new Map<NodeId, object>()
  readonly seconds: number
  readonly every: number
  constructor(seconds = TRAJECTORY_SECONDS, every = CHECKPOINT_SECONDS) { this.seconds = seconds; this.every = every }

  begin(p: Project, t: number, dt: number): void { this.cur = { seq: ++this.seq, t, dt, doc: p, inputs: new Map(), ext: new Map(), live: new Map() } }
  input(nodeId: NodeId, portId: string, value: number): void { this.cur?.inputs.set(`${nodeId}.${portId}`, value) }
  external(nodeId: NodeId, raw: number | undefined): void { this.cur?.ext.set(nodeId, raw === undefined ? null : raw) }
  /** 기록을 놓쳤다(기록기가 떨어져 있던 동안 결과가 돌았음 등) — 다음 바퀴와 이어지지 않음 */
  gap(): void { this.seq++; this.cur = null; this.lastCheckpointT = -Infinity }
  end(book: SimLive, live: ReadonlyMap<NodeId, number>): void {
    const tick = this.cur
    if (!tick) return
    this.cur = null
    tick.live = new Map(live)
    this.ticks.push(tick)
    // 장부가 새로 만들어졌나(같은 노드의 상태 객체가 바뀜 = 처음부터 다시 생김)
    let fresh = false
    const now = new Map<NodeId, object>()
    for (const [id, e] of book.entries) now.set(id, e.sim)
    for (const [id, e] of book.forms) now.set(id, e.form)
    for (const [id, e] of book.oscs) now.set(id, e.osc)
    for (const [id, o] of now) { const was = this.objs.get(id); if (was !== o) { fresh = true; if (was) this.invalidations.push({ seq: tick.seq, t: tick.t, nodeId: id, why: '상태가 처음부터 다시 생김(멈춤·다시 시작·열쇠 변경)' }) } }
    for (const id of this.objs.keys()) if (!now.has(id)) this.invalidations.push({ seq: tick.seq, t: tick.t, nodeId: id, why: '상태 노드가 결과에서 빠짐' })
    this.objs = now
    if (fresh || tick.t - this.lastCheckpointT >= this.every - 1e-9 || !this.checkpoints.length) {
      this.checkpoints.push({ seq: tick.seq, t: tick.t, state: captureState(book, tick.doc, undefined, tick.t) })
      this.lastCheckpointT = tick.t
    }
    const keep = tick.t - this.seconds
    while (this.ticks.length && this.ticks[0]!.t < keep) this.ticks.shift()
    while (this.checkpoints.length > 1 && this.checkpoints[1]!.t <= keep) this.checkpoints.shift()
    while (this.invalidations.length && this.invalidations[0]!.t < keep) this.invalidations.shift()
  }
  latestT(): number | null { return this.ticks.length ? this.ticks[this.ticks.length - 1]!.t : null }
}

// ───────────────────────────── 뜯을 때: 궤적 만들기 ─────────────────────────────

export interface FragmentLike { nodes: NodeId[]; ruleJson: string; closure: Closure }
export interface BuildOptions { seconds?: number; revision?: number; events?: readonly StateEvent[]; store?: AudioTapStore | null; at?: Date }

const sameSockets = (a: readonly Socket[], b: readonly Socket[]) => a.length === b.length && a.every((s) => b.some((x) => x.nodeId === s.nodeId && x.portId === s.portId))

/** 뜯은 조각의 궤적을 기록기에서 만든다. 담을 바퀴가 없으면 null(기록 없음 — 지어내지 않음) */
export function buildTrajectory(rec: TrajectoryRecorder, p: Project, frag: FragmentLike, opts: BuildOptions = {}): FragmentTrajectory | null {
  const ticks = rec.ticks
  if (!ticks.length) return null
  const end = ticks[ticks.length - 1]!, seconds = opts.seconds ?? 10, want: [number, number] = [end.t - seconds, end.t]
  const nodes = frag.nodes.filter((id) => p.composition.nodes[id]), inside = new Set(nodes)
  const unknown: FragmentTrajectory['unknown'] = []
  // 1) 판: 그 바퀴의 작품에서 같은 조각(같은 규칙 JSON·같은 소켓)이었나 — 다르면 그 앞은 옛 판
  const same = new Map<Project, boolean>()
  const fits = (doc: Project) => { let v = same.get(doc); if (v === undefined) { v = extractRule(doc, nodes) === frag.ruleJson && nodes.every((id) => doc.composition.nodes[id]); if (v) { const s = socketsOf(doc, inside); v = sameSockets(s, frag.closure.sockets) } same.set(doc, v) } return v }
  let boundary = -1 // 이 seq 이하 바퀴는 쓸 수 없음
  for (const tk of ticks) if (!fits(tk.doc)) boundary = Math.max(boundary, tk.seq)
  if (boundary >= 0) { const last = ticks.find((x) => x.seq === boundary)!; unknown.push({ from: Math.max(want[0], ticks[0]!.t), to: last.t, why: '그때는 조각이 지금과 달랐음(옛 판 — 값·식·연결이 바뀜)' }) }
  for (let i = 1; i < ticks.length; i++) if (ticks[i]!.seq !== ticks[i - 1]!.seq + 1 && ticks[i]!.t > want[0]) { boundary = Math.max(boundary, ticks[i]!.seq - 1); unknown.push({ from: Math.max(want[0], ticks[0]!.t), to: ticks[i]!.t, why: '기록이 끊겼음(바퀴를 놓침) — 끊긴 뒤부터 담음' }) }
  for (const inv of rec.invalidations) if (inside.has(inv.nodeId) && inv.seq > boundary && inv.t >= want[0]) { boundary = Math.max(boundary, inv.seq - 1); unknown.push({ from: Math.max(want[0], ticks[0]!.t), to: inv.t, why: `${p.composition.nodes[inv.nodeId]?.label ?? inv.nodeId}: ${inv.why}` }) }
  // 2) 출발 체크포인트: 상태 노드가 있으면 그 상태를 가진 것 중 원한 시작 이전의 마지막(없으면 그 뒤 첫 것)
  const statefulIds = nodes.filter((id) => statefulKind(p.composition.nodes[id]))
  const usable = rec.checkpoints.filter((c) => c.seq > boundary && statefulIds.every((id) => c.state.some((s) => s.nodeId === id)))
  let startSeq: number, startState: StateRecord[] = []
  if (statefulIds.length) {
    const before = usable.filter((c) => c.t <= want[0] + 1e-9), cp = before.length ? before[before.length - 1]! : usable[0]
    if (!cp) return null
    startSeq = cp.seq; startState = cp.state.filter((s) => inside.has(s.nodeId))
  } else {
    const first = ticks.find((x) => x.seq > boundary && x.t > want[0] - 1e-9)
    if (!first) return null
    startSeq = first.seq - 1
  }
  // 3) 그 뒤 바퀴(끊김이 있으면 거기서 멈춤)
  const take: Tick[] = []
  for (const tk of ticks) {
    if (tk.seq <= startSeq) continue
    const prev = take[take.length - 1]
    if ((prev && tk.seq !== prev.seq + 1) || (!prev && tk.seq !== startSeq + 1)) { unknown.push({ from: prev?.t ?? tk.t, to: end.t, why: '기록이 끊겼음(바퀴를 놓침) — 그 뒤는 이어서 다시 돌릴 수 없음' }); break }
    take.push(tk)
  }
  if (!take.length) return null
  const startT = statefulIds.length ? rec.checkpoints.find((c) => c.seq === startSeq)!.t : take[0]!.t - take[0]!.dt
  if (startT > want[0] + 1e-9 && !unknown.some((u) => u.from <= want[0])) unknown.push({ from: want[0], to: startT, why: '기록이 그보다 짧음(그 앞 체크포인트 없음)' })
  // 4) 소켓 값
  const sockets: SocketTrack[] = frag.closure.sockets.map((s) => socketTrack(s, take, inside))
  const externals: ExternalTrack[] = nodes.filter((id) => isExternalInput(p.composition.nodes[id]) || isJsBox(p.composition.nodes[id])).map((id) => ({ nodeId: id, label: p.composition.nodes[id]!.label, ...(isJsBox(p.composition.nodes[id]) ? { js: fnv1a(p.composition.nodes[id]!.js!.source) } : {}), values: take.map((tk) => (tk.ext.has(id) ? tk.ext.get(id)! : null)) }))
  // 5) 원래 출력(조각 안 상태 노드의 live 값)
  const keys: string[] = []
  for (const tk of take) for (const k of tk.live.keys()) { const id = k.includes(':') ? k.slice(0, k.indexOf(':')) : k; if (inside.has(id) && statefulKind(p.composition.nodes[id]) && !keys.includes(k)) keys.push(k) }
  const outputs: OutputTrack[] = keys.map((k) => { const id = k.includes(':') ? k.slice(0, k.indexOf(':')) : k; return { key: k, nodeId: id, label: `${p.composition.nodes[id]?.label ?? id}${k.includes(':') ? ` · ${k.slice(k.indexOf(':') + 1)}` : ''}`, values: take.map((tk) => { const v = tk.live.get(k); return typeof v === 'number' && Number.isFinite(v) ? v : null }) } })
  const events = (opts.events ?? []).filter((e) => inside.has(e.nodeId) && e.t >= startT - 1e-9 && e.t <= end.t + 1e-9).map((e) => ({ ...e, indices: [...e.indices] }))
  const effects: EffectDecl[] = nodes.map((id) => effectDecl(p.composition.nodes[id]!))
  const clocks: ClockDomain[] = [{ id: 'result', unit: 's', source: '결과 바퀴(화면 프레임마다 — 간격이 들쭉날쭉, 간격까지 그대로 기록)', note: '조각 단독 실행은 같은 시각·같은 간격으로 돈다' }]
  if (externals.length) clocks.push({ id: 'received', unit: 's', source: '바깥 입력을 받은 결과 바퀴', note: '장치가 값을 만든 시각이 아니라 앱이 그 바퀴에 가진 값(§9)' })
  const clockMaps: ClockSync[] = []
  const audio: AudioTrack[] = []
  const store = opts.store
  if (store && store.sampleRate) {
    clocks.push({ id: store.clockId || 'app-audio', unit: 'samples', rate: store.sampleRate, source: 'AudioWorklet currentFrame(소리 장치 샘플 번호)', note: '탭은 섞기 전 목소리마다' })
    const pairs = store.clockPairs.filter((x) => x.resultT >= startT - 0.1 && x.resultT <= end.t + 0.1).map((x) => [x.frame, x.resultT] as [number, number])
    if (pairs.length) clockMaps.push({ from: store.clockId, to: 'result', pairs, method: '결과 바퀴가 소리 엔진을 부를 때 (샘플 번호, 결과 시각) 짝을 잼', uncertainty: 0.03 })
    for (const id of nodes) {
      if (!store.rings.has(id)) continue
      const a = pairs.length ? frameAt(pairs, startT) : null, z = pairs.length ? frameAt(pairs, end.t) : null
      if (a === null || z === null || z <= a) continue
      const tr = audioTrack(store, id, { clockId: store.clockId, sampleRate: store.sampleRate, startSample: a, endSample: z }, p.composition.nodes[id])
      if (tr) audio.push(tr)
    }
  }
  const limits = [
    '그림·상태로 들어오던 입력(입자 자리·위상 그래프)은 바퀴마다 담지 않음 — 조각 단독 실행에서는 비어 있음',
    '상태 없는 계산(바람·Mapper·순수 식)의 출력은 따로 재지 않음 — 입력이 같으면 같은 함수',
    ...(audio.length ? ['소리 파형(PCM) 자체는 저장하지 않음 — 뜯을 때 탭과 대조한 결과만'] : []),
  ]
  const t: FragmentTrajectory = {
    kind: TRAJECTORY_KIND, version: TRAJECTORY_VERSION, id: `traj-${(opts.at ?? new Date()).getTime()}-${fnv1a(frag.ruleJson + startT)}`, createdAt: (opts.at ?? new Date()).getTime(),
    fragment: { nodes, fingerprint: fnv1a(frag.ruleJson) }, origin: { projectId: p.id, revision: opts.revision ?? frag.closure.lineage.revision },
    clocks, clockMaps, window: { from: startT, to: end.t, requested: want }, ticks: { t: take.map((x) => x.t), dt: take.map((x) => x.dt) },
    sockets, externals, state: startState, outputs, events, effects, audio, unknown, invalidations: rec.invalidations.filter((x) => inside.has(x.nodeId) && x.t >= want[0]).map((x) => ({ t: x.t, nodeId: x.nodeId, why: x.why })), limits, hash: '',
  }
  fitTrajectoryBudget(t)
  t.hash = hashOf(t)
  return t
}

function socketsOf(doc: Project, inside: ReadonlySet<NodeId>): Socket[] {
  const { nodes, edges, edgeOrder } = doc.composition, out: Socket[] = []
  for (const eid of edgeOrder) { const e = edges[eid]; if (e && inside.has(e.target.nodeId) && !inside.has(e.source.nodeId) && !out.some((s) => s.nodeId === e.target.nodeId && s.portId === e.target.portId)) out.push({ nodeId: e.target.nodeId, portId: e.target.portId, label: '', domain: nodes[e.target.nodeId]?.ports.find((q) => q.id === e.target.portId)?.domain ?? '?', from: '' }) }
  return out
}

function socketTrack(s: Socket, take: readonly Tick[], inside: ReadonlySet<NodeId>): SocketTrack {
  const base = { key: socketKey(s.nodeId, s.portId), nodeId: s.nodeId, portId: s.portId, label: s.label, domain: s.domain, from: s.from }
  if (s.domain !== 'control') return { ...base, status: 'not-available', why: `${s.domain} 입력(숫자 하나가 아님)은 바퀴마다 담지 않음 — 단독 실행에서는 비어 있음(0)`, values: take.map(() => null) }
  const onlyOutside = new Map<Project, boolean>()
  const outsideOnly = (doc: Project) => { let v = onlyOutside.get(doc); if (v === undefined) { const { edges, edgeOrder } = doc.composition; v = edgeOrder.every((id) => { const e = edges[id]; return !e || e.target.nodeId !== s.nodeId || e.target.portId !== s.portId || !inside.has(e.source.nodeId) }); onlyOutside.set(doc, v) } return v }
  let recorded = 0
  const values = take.map((tk) => {
    const k = `${s.nodeId}.${s.portId}`
    if (tk.inputs.has(k) && outsideOnly(tk.doc)) { recorded++; return tk.inputs.get(k)! }
    const v = controlAt(tk.doc, s.nodeId, s.portId, tk.t, inside, tk.live)
    return Number.isFinite(v) ? v : null
  })
  const status: SocketStatus = recorded === take.length ? 'recorded' : 'reconstructed'
  return { ...base, status, why: status === 'recorded' ? '상태 노드가 그 바퀴에 실제로 받은 값' : recorded ? `${recorded}/${take.length}바퀴는 받은 값, 나머지는 기록(그 바퀴 작품·값)에서 같은 함수로 다시 계산` : '기록(그 바퀴 작품·상태 값)에서 같은 함수로 다시 계산 — 받은 값을 직접 본 것은 아님', values }
}

function effectDecl(n: GraphNode): EffectDecl {
  const resources: string[] = []
  if (n.effects?.includes('device-output')) resources.push('장치 출력(소리·화면)')
  if (n.effects?.includes('external-write')) resources.push('바깥 프로그램 쓰기')
  if (n.effects?.includes('external-read')) resources.push(n.external ? `바깥 입력 ${n.external.program}:${n.external.path}` : '바깥 입력')
  if (n.external && !n.effects?.includes('external-read')) resources.push(`바깥 ${n.external.program}:${n.external.path}`)
  return { nodeId: n.id, label: n.label, effects: n.effects ? [...n.effects] : null, replay: replayOf(n).grade, resources }
}

const frameAt = (pairs: readonly [number, number][], t: number): number | null => {
  if (!pairs.length) return null
  let i = pairs.findIndex((x) => x[1] >= t)
  if (i <= 0) i = i === 0 ? 1 : pairs.length - 1
  const a = pairs[Math.max(0, i - 1)]!, b = pairs[Math.min(pairs.length - 1, i)]!
  if (b[1] === a[1]) return Math.round(a[0])
  return Math.round(a[0] + ((t - a[1]) / (b[1] - a[1])) * (b[0] - a[0]))
}

const numbersOf = (t: FragmentTrajectory) => t.ticks.t.length * 4 + [...t.state, ...(t.end?.state ?? [])].reduce((n, s) => n + s.data.reduce((m, a) => m + a.length, 0), 0)
/** 저장 상한: 넘치면 상태 배열을 빼고(숨은 상태로 적음) 그래도 넘치면 원래 출력부터 줄인다 — 줄였다고 적음 */
export function fitTrajectoryBudget(t: FragmentTrajectory) {
  const count = () => t.ticks.t.length * (2 + t.sockets.length + t.externals.length + t.outputs.length) + t.state.reduce((n, s) => n + s.data.reduce((m, a) => m + a.length, 0), 0)
  if (count() <= MAX_TRAJECTORY_NUMBERS) return
  for (const s of [...t.state].sort((a, b) => b.data[0]!.length - a.data[0]!.length)) {
    if (count() <= MAX_TRAJECTORY_NUMBERS) break
    s.data = []; s.hidden.push('상태가 너무 커서 저장하지 않음(상한) — 처음부터 시작')
  }
  if (count() > MAX_TRAJECTORY_NUMBERS) {
    const per = 2 + t.sockets.length + t.externals.length + t.outputs.length, keep = Math.max(2, Math.floor(MAX_TRAJECTORY_NUMBERS / per))
    if (t.ticks.t.length > keep) {
      // 앞(출발 상태가 있는 쪽)을 남기고 뒤를 버린다 — 출발 상태에서 이어 돌려야 하므로. 버린 것은 뒷부분(PK-10에서 바로잡음: 전에는 "앞부분"이라고 잘못 적었다)
      const oldTo = t.window.to
      t.unknown.push({ from: t.ticks.t[keep]!, to: oldTo, why: '저장 상한 때문에 뒷부분을 담지 않음' })
      t.ticks.t = t.ticks.t.slice(0, keep); t.ticks.dt = t.ticks.dt.slice(0, keep)
      t.window.to = t.ticks.t[t.ticks.t.length - 1]!
      for (const s of t.sockets) s.values = s.values.slice(0, keep)
      for (const s of t.externals) s.values = s.values.slice(0, keep)
      for (const s of t.outputs) s.values = s.values.slice(0, keep)
      t.limits.push('저장 상한으로 구간 앞쪽만 담음(뒤쪽은 버림)')
    }
  }
}

export const hashOf = (t: FragmentTrajectory): string => fnv1a(JSON.stringify({ ...t, hash: '' }))

/** 뜯을 때 부름: 기록기에서 궤적을 만들고, Closure 소켓에 기록 상태·구간·해시를 **참조로** 단다(궤적 자체는 Closure 밖). 기록기가 없으면 null */
export function tearTrajectory(book: SimLive, p: Project, frag: FragmentLike, opts: BuildOptions = {}): { trajectory: FragmentTrajectory; closure: Closure } | null {
  const rec = book.recorder
  if (!(rec instanceof TrajectoryRecorder)) return null
  const trajectory = buildTrajectory(rec, p, frag, { ...opts, events: opts.events ?? book.events })
  if (!trajectory) return null
  // PK-10: 뜯는 그 순간 상태(반올림 없음). 장부에 지금 있는 것 = 마지막 바퀴 뒤 상태. 너무 크면 그 노드만 빼고 이유
  const end = captureState(book, p, trajectory.fragment.nodes)
  let used = numbersOf(trajectory)
  for (const s of [...end].sort((a, b) => (b.data[0]?.length ?? 0) - (a.data[0]?.length ?? 0))) {
    const n = s.data.reduce((m, a) => m + a.length, 0)
    if (used + n > MAX_TRAJECTORY_NUMBERS * 2 - MAX_TRAJECTORY_NUMBERS / 2) { s.data = []; s.hidden.push('뜯은 순간 상태가 너무 커서 저장하지 않음(상한) — 붙이면 처음부터') } else used += n
  }
  trajectory.end = { t: rec.latestT() ?? trajectory.window.to, state: end }
  trajectory.hash = hashOf(trajectory)
  return { trajectory, closure: annotateClosure(frag.closure, trajectory) }
}
export function annotateClosure(c: Closure, t: FragmentTrajectory): Closure {
  return {
    ...c,
    sockets: c.sockets.map((s) => { const tr = t.sockets.find((x) => x.nodeId === s.nodeId && x.portId === s.portId); return tr ? { ...s, record: { status: tr.status, why: tr.why, from: t.window.from, to: t.window.to, trajectory: t.hash } } : s }),
    trajectories: [...(c.trajectories ?? []).filter((x) => x.id !== t.id), { id: t.id, hash: t.hash, from: t.window.from, to: t.window.to }],
  }
}

// ───────────────────────────── 저장·읽기(깨진 파일·옛 판) ─────────────────────────────

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isNumOrNull = (v: unknown) => v === null || isNum(v)
const isStr = (v: unknown): v is string => typeof v === 'string'

/** 모양 검사 + 해시 대조. 문제가 하나라도 있으면 쓰지 않는다(조용히 고쳐 쓰지 않음) */
export function trajectoryProblems(v: unknown): string[] {
  if (typeof v !== 'object' || v === null) return ['궤적이 아님(객체가 아님)']
  const o = v as Record<string, unknown>, out: string[] = []
  if (o.kind !== TRAJECTORY_KIND) return ['궤적이 아님(종류 표시가 다름)']
  if (!isNum(o.version)) return ['판 번호가 없음']
  if (o.version > TRAJECTORY_VERSION) return [`새 판(${o.version})의 궤적 — 이 앱(판 ${TRAJECTORY_VERSION})은 읽는 법을 모름`]
  if (o.version < 1 || !Number.isInteger(o.version)) return [`옛 판(${o.version})의 궤적 — 옮기는 방법이 없음`]
  const ticks = o.ticks as { t?: unknown; dt?: unknown } | undefined
  if (!ticks || !Array.isArray(ticks.t) || !Array.isArray(ticks.dt) || ticks.t.length !== ticks.dt.length || !ticks.t.every(isNum) || !ticks.dt.every(isNum)) out.push('바퀴 시각(ticks)이 깨짐')
  const n = Array.isArray(ticks?.t) ? ticks.t.length : -1
  for (let i = 1; i < n; i++) if (!((ticks!.t as number[])[i]! > (ticks!.t as number[])[i - 1]!)) { out.push('바퀴 시각이 앞으로 가지 않음'); break }
  const tracks = (name: string, arr: unknown, extra: (x: Record<string, unknown>) => boolean = () => true) => {
    if (!Array.isArray(arr)) { out.push(`${name}가 없음`); return }
    for (const x of arr) if (typeof x !== 'object' || x === null || !Array.isArray((x as { values?: unknown }).values) || (x as { values: unknown[] }).values.length !== n || !(x as { values: unknown[] }).values.every(isNumOrNull) || !extra(x as Record<string, unknown>)) { out.push(`${name} 값이 깨짐(바퀴 수·숫자)`); return }
  }
  tracks('소켓 기록', o.sockets, (x) => isStr(x.nodeId) && isStr(x.portId) && ['recorded', 'reconstructed', 'not-available'].includes(x.status as string))
  tracks('바깥 입력 기록', o.externals, (x) => isStr(x.nodeId))
  tracks('원래 출력', o.outputs, (x) => isStr(x.key) && isStr(x.nodeId))
  const stateOk = (arr: unknown) => Array.isArray(arr) && arr.every((s) => typeof s === 'object' && s !== null && isStr((s as StateRecord).nodeId) && ['sim', 'form', 'osc', 'expr'].includes((s as StateRecord).kind) && isStr((s as StateRecord).key) && Array.isArray((s as StateRecord).data) && (s as StateRecord).data.every((a) => Array.isArray(a) && a.every(isNum)) && typeof (s as StateRecord).scalars === 'object' && Object.values((s as StateRecord).scalars ?? {}).every(isNum) && Array.isArray((s as StateRecord).hidden))
  if (!stateOk(o.state)) out.push('상태 기록이 깨짐')
  if (o.end !== undefined) { const e = o.end as { t?: unknown; state?: unknown } | null; if (!e || typeof e !== 'object' || !isNum(e.t) || !stateOk(e.state)) out.push('뜯은 순간 상태 기록이 깨짐') }
  const frag = o.fragment as { nodes?: unknown; fingerprint?: unknown } | undefined
  if (!frag || !Array.isArray(frag.nodes) || !frag.nodes.every(isStr) || !isStr(frag.fingerprint)) out.push('조각 정보가 깨짐')
  if (!Array.isArray(o.events) || !Array.isArray(o.effects) || !Array.isArray(o.audio) || !Array.isArray(o.unknown) || !Array.isArray(o.clocks)) out.push('목록이 깨짐')
  const w = o.window as { from?: unknown; to?: unknown } | undefined
  if (!w || !isNum(w.from) || !isNum(w.to)) out.push('구간이 깨짐')
  let size = n * 4
  const endState = (o.end as { state?: unknown } | undefined)?.state
  for (const s of [...(Array.isArray(o.state) ? o.state as StateRecord[] : []), ...(Array.isArray(endState) ? endState as StateRecord[] : [])]) for (const a of Array.isArray(s?.data) ? s.data : []) size += Array.isArray(a) ? a.length : 0
  if (size > MAX_TRAJECTORY_NUMBERS * 2) out.push('너무 큼(상한 넘음)')
  if (!out.length && (!isStr(o.hash) || o.hash !== hashOf(o as unknown as FragmentTrajectory))) out.push('해시가 맞지 않음(파일이 바뀌었거나 깨짐)')
  return out
}
/** 라이브러리가 읽을 때: 멀쩡하면 복사본, 아니면 이유 */
export function cleanTrajectory(v: unknown): { ok: true; trajectory: FragmentTrajectory } | { ok: false; problems: string[] } {
  const problems = trajectoryProblems(v)
  return problems.length ? { ok: false, problems } : { ok: true, trajectory: JSON.parse(JSON.stringify(v)) as FragmentTrajectory }
}
export const serializeTrajectory = (t: FragmentTrajectory): string => JSON.stringify(t)
export function parseTrajectory(text: string): { ok: true; trajectory: FragmentTrajectory } | { ok: false; problems: string[] } {
  let v: unknown
  try { v = JSON.parse(text) } catch { return { ok: false, problems: ['궤적 파일을 읽을 수 없음(JSON이 아님)'] } }
  return cleanTrajectory(v)
}

// ───────────────────────────── 조각 단독 실행 + 구간별 비교 ─────────────────────────────

export interface ReplayOptions {
  edits?: FragmentEdits
  tolerance?: number
  /** 궤적에 상태가 없을 때 옛 담은 상태(1e-4 반올림)로 시작 — 같아 보여도 EXACT 아님 */
  legacyState?: readonly StateSnapshot[]
  rngBudget?: number
  /** PK-10: 이 상태 노드만 기록된 출발 상태에서 시작(나머지는 처음부터). 없으면 전부(useState와 같음) */
  stateNodes?: ReadonlySet<NodeId>
  /** PK-10: 바퀴마다 이 출력 포트의 값도 잰다(조각의 출력 → 다른 작품으로 낼 값의 원래 범위) — 같은 controlAt, 작품은 안 바뀜 */
  probes?: readonly PortProbe[]
}
export interface OutputFidelity { key: string; nodeId: NodeId; label: string; segments: Segment[]; worst: Grade; exactUntil: number | null; divergedAt: number | null }
export interface TrajectoryReplay {
  /** check = 고치지 않은 같은 조각의 재현 검사 · drive = 고친 조각(또는 다른 판)을 원래 입력으로 구동 — 이때 차이는 "고쳐서 달라진 것"이지 재현 실패가 아님 */
  mode: 'check' | 'drive'
  t: number[]
  outputs: OutputFidelity[]
  series: { key: string; original: (number | null)[]; replay: (number | null)[] }[]
  state: { nodeId: NodeId; result: 'restored' | 'partial' | 'failed' | 'rounded'; why: string }[]
  warnings: string[]
  problems: string[]
  tolerance: number
  /** PK-10: 요청한 출력 포트의 바퀴별 값(probes 순서) */
  probes?: { key: string; values: (number | null)[] }[]
}

const restoreRecord = (book: SimLive, s: StateRecord, budget: { left: number }) => restoreStateRecord(book, s, budget)

/**
 * 궤적으로 조각을 단독 실행해 원래 출력과 구간별로 비교한다. 같은 시각·같은 간격·같은 경계 입력·같은 출발 상태·같은 상태 사건.
 * 고치지 않았고 같은 판이면 'check'(재현 검사) — 다르면 'drive'(원래 입력으로 구동, 등급 대신 차이).
 */
export function replayTrajectory(traj: FragmentTrajectory, ruleJson: string, closure: Pick<Closure, 'sockets'>, opts: ReplayOptions = {}): TrajectoryReplay {
  const tol = opts.tolerance ?? DEFAULT_TOLERANCE, problems: string[] = [], warnings: string[] = []
  const edits = opts.edits ?? {}
  const partialState = !!opts.stateNodes && traj.state.some((s) => !opts.stateNodes!.has(s.nodeId))
  const edited = Object.values(edits.params ?? {}).some((x) => Object.keys(x).length) || Object.keys(edits.code ?? {}).length > 0 || Object.keys(edits.sockets ?? {}).length > 0 || edits.useState === false || partialState
  const sameRule = fnv1a(ruleJson) === traj.fragment.fingerprint
  if (!sameRule) warnings.push('이 궤적은 다른 판의 조각에서 기록됨(규칙 지문이 다름) — 재현 검사가 아니라 원래 입력으로 구동한 결과')
  const mode: TrajectoryReplay['mode'] = edited || !sameRule ? 'drive' : 'check'
  const players = new Map<string, NodeId>(), playerTrack = new Map<NodeId, SocketTrack>()
  traj.sockets.forEach((s, i) => { if (s.status !== 'not-available' && closure.sockets.some((x) => x.nodeId === s.nodeId && x.portId === s.portId)) { const id = `traj-in-${i}`; players.set(s.key, id); playerTrack.set(id, s) } })
  const { project, problems: pp } = fragmentProject(ruleJson, closure, edits, players)
  problems.push(...pp)
  const n = traj.ticks.t.length, t = traj.ticks.t, dt = traj.ticks.dt
  const empty: TrajectoryReplay = { mode, t, outputs: [], series: [], state: [], warnings, problems, tolerance: tol }
  if (Object.keys(project.composition.nodes).length <= 1) return empty
  for (const s of closure.sockets) {
    const tr = traj.sockets.find((x) => x.nodeId === s.nodeId && x.portId === s.portId)
    if (edits.sockets?.[socketKey(s.nodeId, s.portId)] !== undefined) continue
    if (!tr) warnings.push(`${s.label}: 이 입력의 기록이 없어 0으로 대체`)
    else if (tr.status === 'not-available') warnings.push(`${s.label}: ${tr.why}`)
  }
  const extTrack = new Map(traj.externals.map((e) => [e.nodeId, e]))
  let k = 0
  const book = new SimLive()
  book.externalInput = (id) => { const s = playerTrack.get(id); if (s) return s.values[k] ?? undefined; const e = extTrack.get(id); return e ? (e.values[k] ?? undefined) : undefined }
  const jsOk = (id: NodeId, src: string) => extTrack.get(id)?.js === fnv1a(src)
  book.jsBox = { read: (id, src) => (jsOk(id, src) ? extTrack.get(id)!.values[k] ?? 0 : 0), send: () => {} }
  for (const e of traj.externals) if (e.js) {
    const n = project.composition.nodes[e.nodeId], nonzero = e.values.filter((v) => v !== 0).length
    // 기록의 모습도 말한다: 안 본 글이었으면 0뿐 — "재현됐다"가 "값이 있었다"로 읽히지 않게
    const shape = `기록 ${e.values.length}바퀴 중 0이 아닌 값 ${nonzero}개${nonzero === 0 ? '(그때 안 본 글이라 모두 0 — 읽고 승인한 뒤 다시 뜯으면 값이 담겨요)' : ''}`
    warnings.push(n?.js && jsOk(e.nodeId, n.js.source) ? `${e.label}: 자유 코드는 다시 실행하지 않고 그때 실제로 나간 값(기록)으로 돌림 — ${shape}` : `${e.label}: 자유 코드 글이 바뀌어(또는 없어) 기록된 값을 쓸 수 없음 — 0으로(다시 계산하지 않음 · ${shape})`)
  }
  book.prepare(project)
  const budget = { left: opts.rngBudget ?? RNG_BUDGET }
  const stateRes: TrajectoryReplay['state'] = []
  const useState = edits.useState !== false
  const wanted = (s: { nodeId: NodeId }) => !opts.stateNodes || opts.stateNodes.has(s.nodeId)
  for (const s of useState ? traj.state.filter((x) => x.kind !== 'expr' && wanted(x)) : []) { const r = restoreRecord(book, s, budget); stateRes.push({ nodeId: s.nodeId, ...r }) }
  // 식 상태(장부는 첫 바퀴에 만들어짐 → 미리 넣어 둠: step이 같은 식 글이면 이어받음)
  for (const s of useState ? traj.state.filter((x) => x.kind === 'expr' && wanted(x)) : []) {
    const node = project.composition.nodes[s.nodeId], src = node?.code?.source
    const r = !node || !src ? { result: 'failed' as const, why: '조각에 이 식 노드가 없음' } : fnv1a(src) !== s.key ? { result: 'failed' as const, why: '식 글이 바뀜 — 이름 붙인 상태는 처음부터' } : (book.exprs.set(s.nodeId, { prev: s.scalars.prev ?? 0, px: s.scalars.px ?? 0, finite: s.scalars.finite !== 0, vars: Float64Array.from(s.data[0] ?? []), src }), { result: 'restored' as const, why: '앞 값·앞 입력·이름 붙인 상태' })
    stateRes.push({ nodeId: s.nodeId, ...r })
  }
  let rounded = false
  if (useState) for (const s of opts.legacyState ?? []) if (!traj.state.some((x) => x.nodeId === s.nodeId)) { const ok = applyState(book, s.nodeId, s); rounded ||= ok; stateRes.push({ nodeId: s.nodeId, result: ok ? 'rounded' : 'failed', why: ok ? '옛 담은 상태(0.0001 단위 반올림)에서 시작 — EXACT라고 하지 않음' : '옛 담은 상태를 넣지 못함(열쇠·크기 다름)' }) }
  for (const s of stateRes) if (s.result !== 'restored') warnings.push(`${project.composition.nodes[s.nodeId]?.label ?? s.nodeId}: ${s.why}`)
  const statefulIds = traj.fragment.nodes.filter((id) => statefulKind(project.composition.nodes[id]))
  for (const id of statefulIds) if (useState && wanted({ nodeId: id }) && !traj.state.some((s) => s.nodeId === id) && !(opts.legacyState ?? []).some((s) => s.nodeId === id)) warnings.push(`${project.composition.nodes[id]?.label ?? id}: 출발 상태 기록이 없어 처음부터`)
  // 상태 사건(한 번의 힘): 그 바퀴 뒤, 다음 바퀴 전에 — 원래와 같은 순서
  const events = [...traj.events].sort((a, b) => a.t - b.t)
  let ev = 0
  const applyUntil = (limit: number) => { while (ev < events.length && events[ev]!.t < limit - 1e-12) { if (!applyStateEvent(book, events[ev]!)) warnings.push(`상태 사건(${events[ev]!.op}, ${events[ev]!.t.toFixed(2)}초)을 넣지 못함 — 열쇠가 다름`); ev++ } }
  applyUntil(t[0] ?? Infinity)
  const rep = new Map<string, (number | null)[]>(traj.outputs.map((o) => [o.key, []]))
  const probe = opts.probes?.length ? probeProject(project, opts.probes) : null
  const probed = (opts.probes ?? []).map((q) => ({ key: q.key, values: [] as (number | null)[] }))
  for (k = 0; k < n; k++) {
    const live = book.step(project, t[k]!, dt[k]!)
    for (const [key, arr] of rep) { const v = live.get(key); arr.push(typeof v === 'number' && Number.isFinite(v) ? v : null) }
    if (probe) probeValues(probe, live, t[k]!).forEach((v, i) => probed[i]!.values.push(v))
    applyUntil(k + 1 < n ? t[k + 1]! : Infinity)
  }
  // 바퀴별 경고: 그 바퀴에 0으로 대체된 경계 입력
  const zeroAt = (i: number): string[] => {
    const w: string[] = []
    for (const s of closure.sockets) {
      if (edits.sockets?.[socketKey(s.nodeId, s.portId)] !== undefined) continue
      const tr = traj.sockets.find((x) => x.nodeId === s.nodeId && x.portId === s.portId)
      if (!tr || tr.status === 'not-available') w.push(`0 대체: ${s.label}(기록 없음)`)
      else if (tr.values[i] === null) w.push(`0 대체: ${s.label}(그 바퀴 값 없음)`)
    }
    for (const e of traj.externals) if (e.values[i] === null) w.push(`0 대체: ${e.label}(원래도 그 바퀴에 값이 없어 0으로 계산됨)`)
    return w
  }
  const tickWarn = Array.from({ length: n }, (_, i) => zeroAt(i))
  const outputs: OutputFidelity[] = traj.outputs.map((o) => {
    const r = rep.get(o.key)!
    const segs = segmentsOf(t, dt, o.values, r, tol, tickWarn, mode, rounded, stateRes.some((s) => s.nodeId === o.nodeId && s.result !== 'restored' && s.result !== 'rounded') || (useState && wanted(o) && !stateRes.some((s) => s.nodeId === o.nodeId) && statefulIds.includes(o.nodeId)), traj.sockets.some((s) => s.status === 'reconstructed'))
    const ex = segs.find((s) => s.grade !== 'EXACT'), dv = segs.find((s) => s.grade === 'DIVERGED')
    const order: Grade[] = ['EXACT', 'BOUNDED', 'UNVERIFIED', 'DIVERGED']
    return { key: o.key, nodeId: o.nodeId, label: o.label, segments: segs, worst: segs.reduce<Grade>((w, s) => (order.indexOf(s.grade) > order.indexOf(w) ? s.grade : w), 'EXACT'),
      exactUntil: segs[0]?.grade === 'EXACT' ? (ex ? ex.from : t[n - 1] ?? null) : null, divergedAt: dv ? dv.from : null }
  })
  if (!traj.outputs.length && !traj.audio.length) warnings.push('비교할 원래 출력이 없음(이 조각에 상태 노드 출력이 기록되지 않음) — 미검증')
  if (mode === 'drive' && edited) warnings.push('고친 조각을 원래 입력으로 돌림 — 아래 차이는 고쳐서 생긴 것(재현 검사 아님)')
  return { mode, t, outputs, series: traj.outputs.map((o) => ({ key: o.key, original: o.values, replay: rep.get(o.key)! })), state: stateRes, warnings: [...new Set(warnings)], problems, tolerance: tol, ...(opts.probes ? { probes: probed } : {}) }
}

/** 출력 하나의 바퀴별 비교 → 같은 등급·같은 경고끼리 이은 구간 */
function segmentsOf(t: readonly number[], dt: readonly number[], orig: readonly (number | null)[], rep: readonly (number | null)[], tol: number, tickWarn: readonly string[][], mode: 'check' | 'drive', rounded: boolean, stateIncomplete: boolean, reconstructed: boolean): Segment[] {
  const out: Segment[] = []
  for (let i = 0; i < t.length; i++) {
    const a = orig[i], b = rep[i]
    let grade: Grade, d: number | null = null
    if (a === null || a === undefined || b === null || b === undefined) grade = 'UNVERIFIED'
    else { d = Math.abs(a - b); grade = a === b ? 'EXACT' : d <= tol ? 'BOUNDED' : 'DIVERGED' }
    const warnings = [...tickWarn[i]!]
    if (rounded) { if (grade === 'EXACT') grade = 'BOUNDED'; warnings.push('출발 상태가 0.0001 단위로 반올림됨 — 같아도 EXACT라고 하지 않음') }
    if (stateIncomplete) warnings.push('출발 상태를 다 넣지 못함(숨은 상태·열쇠 다름)')
    if (mode === 'drive') warnings.push('고친 조각·다른 판 — 원래와의 차이')
    const evidence: EvidenceGrade = grade === 'UNVERIFIED' ? 'UNAVAILABLE' : reconstructed ? 'RECONSTRUCTED' : 'RUNTIME_OBSERVED'
    const last = out[out.length - 1]
    if (last && last.grade === grade && last.warnings.join('|') === warnings.join('|')) {
      last.to = t[i]!; last.ticks++
      if (d !== null) { last.maxAbs = Math.max(last.maxAbs ?? 0, d); last.rms = (last.rms ?? 0) + d * d }
    } else {
      if (last && last.rms !== null) last.rms = Math.sqrt(last.rms / last.ticks)
      out.push({ from: t[i]! - (dt[i] ?? 0), to: t[i]!, ticks: 1, grade, maxAbs: d, rms: d === null ? null : d * d, evidence, warnings })
    }
  }
  const last = out[out.length - 1]
  if (last && last.rms !== null) last.rms = Math.sqrt(last.rms / last.ticks)
  return out
}

// ───────────────────────────── 소리: 같은 샘플 구간 대조(PK-08 탭) ─────────────────────────────

/** 탭에서 그 목소리의 고른 구간 궤적 재료 + (식 소리면) 출발 상태에서 다시 그려 같은 샘플을 대조 */
export function audioTrack(store: AudioTapStore, voiceId: string, w: AudioWindow, node?: GraphNode): AudioTrack | null {
  const ring = store.rings.get(voiceId)
  if (!ring || !(w.endSample > w.startSample)) return null
  const { covered, gaps } = ring.read(w.startSample, w.endSample)
  const disconnected = ring.disconnected.filter(([a, b]) => b > w.startSample && a < w.endSample).map(([a, b]) => [Math.max(a, w.startSample), Math.min(b, w.endSample)] as [number, number])
  const controls = store.controlsIn(voiceId, w.startSample, w.endSample).map((c) => ({ frame: c.frame, ...(c.expr ? { x: c.expr.x } : {}), ...(c.fm ? { index: c.fm.index } : {}) }))
  const states = store.exprStates.get(voiceId) ?? []
  const start = [...states].reverse().find((s) => s.at <= w.startSample)
  const tr: AudioTrack = { voiceId, window: { ...w }, covered, gaps, disconnected, controls, ...(start ? { start: { ...start, vars: [...start.vars] } } : {}) }
  tr.fidelity = audioFidelity(store, tr, node)
  return tr
}

/** 원래 탭 PCM과 다시 그린 PCM을 같은 샘플 번호 칸마다 비교 */
export function compareAudio(original: Float32Array, gaps: readonly [number, number][], replay: Float32Array | null, startSample: number, tol = DEFAULT_TOLERANCE, block = AUDIO_BLOCK, why: string[] = []): AudioSegment[] {
  const segs: AudioSegment[] = []
  for (let a = 0; a < original.length; a += block) {
    const b = Math.min(original.length, a + block), fromS = startSample + a, toS = startSample + b
    const gap = gaps.some(([g0, g1]) => g1 > fromS && g0 < toS)
    let grade: Grade, maxAbs: number | null = null, rms: number | null = null
    const warnings: string[] = []
    if (gap) { grade = 'UNVERIFIED'; warnings.push('원래 기록에 끊김(이 칸의 원래 소리를 모름)') }
    else if (!replay) { grade = 'UNVERIFIED'; warnings.push(...why) }
    else {
      let m = 0, q = 0, same = true
      for (let i = a; i < b; i++) { const d = Math.abs(original[i]! - replay[i]!); if (original[i] !== replay[i]) same = false; m = Math.max(m, d); q += d * d }
      maxAbs = m; rms = Math.sqrt(q / (b - a)); grade = same ? 'EXACT' : m <= tol ? 'BOUNDED' : 'DIVERGED'
    }
    const evidence: EvidenceGrade = grade === 'UNVERIFIED' ? 'UNAVAILABLE' : 'RUNTIME_OBSERVED'
    const last = segs[segs.length - 1]
    if (last && last.grade === grade && last.warnings.join('|') === warnings.join('|')) { last.toSample = toS; if (maxAbs !== null) { last.maxAbs = Math.max(last.maxAbs ?? 0, maxAbs); last.rms = Math.max(last.rms ?? 0, rms ?? 0) } }
    else segs.push({ fromSample: fromS, toSample: toS, grade, maxAbs, rms, evidence, warnings })
  }
  return segs
}

const stats = (x: Float32Array) => { let q = 0, p = 0; for (const v of x) { q += v * v; p = Math.max(p, Math.abs(v)) } return { rms: Math.sqrt(q / Math.max(1, x.length)), peak: p } }

/**
 * 식 소리: 처리기 보고 상태(그 구간 시작 이전 마지막) → 그 샘플부터 renderExprVoice로 이어 그려 원래 탭과 비교.
 * x는 결과 바퀴마다 넣은 목표값(계단)이다 — 실제 처리기는 GLIDE로 부드럽게 따라가고 문(gate)·세기도 부드럽게 바뀌므로, 그 동안은 같지 않을 수 있다(재서 말함).
 * FM 소리는 Web Audio가 그려 앱 안에서 샘플 단위로 다시 그리지 않음 → UNVERIFIED.
 */
export function audioFidelity(store: AudioTapStore, tr: AudioTrack, node?: GraphNode): AudioFidelity {
  const ring = store.rings.get(tr.voiceId)!, w = tr.window, sr = store.sampleRate
  const { pcm, gaps } = ring.read(w.startSample, w.endSample)
  const why: string[] = []
  let replay: Float32Array | null = null
  if (!node || !isExprVoice(node)) why.push(node ? 'FM·Web Audio 소리는 앱 안에서 샘플 단위로 다시 그리지 않음(근거 없음)' : '이 목소리의 노드가 없음')
  else if (!tr.start) why.push('그 구간 앞의 처리기 상태 보고가 없음(자기 시계·앞 값을 모름)')
  else {
    const st = tr.start, len = w.endSample - st.at
    const ctl = tr.controls
    const xAtFrame = (f: number) => { let x = st.x; for (const c of ctl) if (c.frame <= f && c.x !== undefined) x = c.x; return Math.fround(x) }
    const offset = st.at - st.own
    const r = renderExprVoice(node.code!.source, len / sr, sr, (tt) => xAtFrame(Math.round(tt * sr) + offset), 1, { own: st.own, prev: st.prev, px: st.px, vars: st.vars })
    replay = r.pcm.subarray(w.startSample - st.at, w.startSample - st.at + pcm.length)
    if (replay.length !== pcm.length) { why.push('다시 그린 길이가 맞지 않음'); replay = null }
    // EXPR-MEMORY-01: 처리기 상태 보고에는 지연 기억(delay 버퍼)이 없다 → 다시 그리기는 빈 기억에서 시작해 원래와 다를 수 있음(재서 등급을 매기고 이유를 말함)
    const pr = exprParsed(node.code!.source)
    if (pr.ok && pr.delays > 0) why.push(`delay 기억 ${pr.delays}자리는 출발 상태에 담기지 않음 — 다시 그리기는 빈 기억에서 시작해 원래와 다를 수 있음`)
    if (ctl.some((c) => c.x !== undefined && c.x !== st.x)) why.push('x가 구간 안에서 바뀜 — 처리기는 부드럽게 따라가고(GLIDE) 여기는 계단이라 그 동안 다를 수 있음')
  }
  const segments = compareAudio(pcm, gaps, replay, w.startSample, DEFAULT_TOLERANCE, AUDIO_BLOCK, why)
  let gain: number | null = null
  if (replay) { let num = 0, den = 0; for (let i = 0; i < pcm.length; i++) { num += pcm[i]! * replay[i]!; den += replay[i]! * replay[i]! } gain = den > 0 ? num / den : null }
  if (gain !== null && Math.abs(gain - 1) > 1e-3 && segments.some((s) => s.grade === 'DIVERGED')) why.push(`세기 비 ×${gain.toFixed(3)} — 문(gate)·Level이 원래 소리를 키우거나 줄였을 수 있음(모양 비교는 lag·닮음)`)
  return { voiceId: tr.voiceId, window: { ...w }, segments, original: stats(pcm), replay: replay ? stats(replay) : { rms: 0, peak: 0 }, gain, lag: replay ? lagOf(pcm, replay, 256) : null, why }
}

/**
 * 소리 구간에서 뜯은 조각(PK-08 audioTearItem)의 궤적: 바퀴 기록 없이 소리 쪽만 — 고른 구간(AudioWindow, 샘플 시계)·끊김·그때 넣은 규칙 값·
 * 처리기 출발 상태·같은 샘플 대조 결과를 **숫자로** 남긴다(PK-08-library-audio 요청의 "고른 구간을 타입으로"). PCM 자체는 담지 않음(크기).
 */
export function audioTrajectory(store: AudioTapStore, p: Project, frag: FragmentLike, voiceId: string, w: AudioWindow, revision: number, at = new Date()): FragmentTrajectory | null {
  const tr = audioTrack(store, voiceId, w, p.composition.nodes[voiceId])
  if (!tr) return null
  const pairs = store.clockPairs.map((x) => [x.frame, x.resultT] as [number, number]).filter(([f]) => f >= w.startSample - store.sampleRate && f <= w.endSample + store.sampleRate)
  const t: FragmentTrajectory = {
    kind: TRAJECTORY_KIND, version: TRAJECTORY_VERSION, id: `traj-${at.getTime()}-${fnv1a(frag.ruleJson + w.startSample)}`, createdAt: at.getTime(),
    fragment: { nodes: frag.nodes, fingerprint: fnv1a(frag.ruleJson) }, origin: { projectId: p.id, revision },
    clocks: [{ id: w.clockId, unit: 'samples', rate: w.sampleRate, source: 'AudioWorklet currentFrame(소리 장치 샘플 번호)', note: '탭은 섞기 전 목소리마다' }],
    clockMaps: pairs.length ? [{ from: w.clockId, to: 'result', pairs, method: '결과 바퀴가 소리 엔진을 부를 때 (샘플 번호, 결과 시각) 짝을 잼', uncertainty: 0.03 }] : [],
    window: { from: w.startSample / w.sampleRate, to: w.endSample / w.sampleRate, requested: [w.startSample / w.sampleRate, w.endSample / w.sampleRate] },
    ticks: { t: [], dt: [] }, sockets: [], externals: [], state: [], outputs: [], events: [],
    effects: frag.nodes.filter((id) => p.composition.nodes[id]).map((id) => effectDecl(p.composition.nodes[id]!)), audio: [tr], unknown: [], invalidations: [],
    limits: ['소리 파형(PCM) 자체는 저장하지 않음 — 뜯을 때 탭과 대조한 결과만', '조절 쪽(결과 바퀴) 경계 입력은 이 소리 조각에 담지 않음'], hash: '',
  }
  t.hash = hashOf(t)
  return t
}

/** 두 소리의 지연·닮음(정규화 교차상관, 0..maxLag 샘플) — PK-08 들린 소리 대 리미터 앞 합, PK-09 원래 대 다시 그린 것 */
export function lagOf(heard: Float32Array, sum: Float32Array, maxLag = 512): { lag: number; correlation: number } | null {
  let best = -2, lag = 0
  const n = Math.min(heard.length, sum.length) - maxLag
  if (n < 64) return null
  for (let l = 0; l <= maxLag; l++) {
    let c = 0, a2 = 0, b2 = 0
    for (let i = 0; i < n; i++) { const a = heard[i + l]!, b = sum[i]!; c += a * b; a2 += a * a; b2 += b * b }
    const r = a2 > 0 && b2 > 0 ? c / Math.sqrt(a2 * b2) : 0
    if (r > best) { best = r; lag = l }
  }
  return best > -2 ? { lag, correlation: best } : null
}

/** 한 줄 요약(화면·라이브러리) */
export function fidelityLine(o: Pick<OutputFidelity, 'segments' | 'label'>): string {
  const name: Record<Grade, string> = { EXACT: '정확 재현', BOUNDED: '근사(허용치 안)', DIVERGED: '달라짐', UNVERIFIED: '미검증' }
  return `${o.label}: ${o.segments.map((s) => `${name[s.grade]} ${s.from.toFixed(2)}–${s.to.toFixed(2)}초${s.maxAbs !== null && s.grade !== 'EXACT' ? `(최대 차 ${s.maxAbs.toExponential(1)})` : ''}`).join(' · ')}`
}

// ───────────────────────────── PK-10: 이식 뒤 — ID 대응표로 궤적 열쇠 옮기기 ─────────────────────────────

/** 규칙 둘이 이름(라벨)·출처 태그·연결 ID만 다르고 같은 계산인가(노드 ID는 idOf로 맞춤) */
function sameRuleUnder(oldRule: string, newRule: string, idOf: ReadonlyMap<NodeId, NodeId>): boolean {
  try {
    const a = JSON.parse(oldRule) as { nodes: GraphNode[]; edges: { source: { nodeId: string; portId: string }; target: { nodeId: string; portId: string } }[] }
    const b = JSON.parse(newRule) as typeof a
    const norm = (n: GraphNode, id: string) => JSON.stringify({ ...n, id, label: '', tags: (n.tags ?? []).filter((t) => !t.startsWith('lineage:')) })
    if (a.nodes.length !== b.nodes.length || a.edges.length !== b.edges.length) return false
    const bn = new Map(b.nodes.map((n) => [n.id, n]))
    for (const n of a.nodes) { const to = idOf.get(n.id), m = to ? bn.get(to) : undefined; if (!m || norm(n, to!) !== norm(m, to!)) return false }
    const e = (x: (typeof a.edges)[number], map: (s: string) => string | undefined) => `${map(x.source.nodeId)}.${x.source.portId}>${map(x.target.nodeId)}.${x.target.portId}`
    const ea = new Set(a.edges.map((x) => e(x, (s) => idOf.get(s)))), eb = b.edges.map((x) => e(x, (s) => s))
    return eb.every((x) => ea.has(x))
  } catch { return false }
}

/**
 * 붙이면 노드 ID가 바뀐다(원래 ID-붙임표시). 궤적의 열쇠(소켓·바깥 입력·상태·출력·사건·effect·소리)를 대응표로 옮겨, B 안에 붙은 그 조각을 **같은 기록으로** 다시 잴 수 있게 한다.
 * newRuleJson(B에서 그 노드들로 다시 뽑은 규칙)이 라벨·태그·연결 ID 말고 같은 계산이면 지문도 새 규칙 것으로(→ 재현 검사 'check'), 아니면 옛 지문 그대로(→ 'drive' — 고쳐 붙였음).
 */
/** 조각의 잘린 입력(소켓)도 같은 대응표로 — B 안에 붙은 조각을 **원래 인터페이스**(A에서 잘린 그대로)로 다시 잴 때. B에서 실제로 이은 것과는 별개 */
export const remapSockets = <S extends { nodeId: NodeId }>(sockets: readonly S[], idOf: ReadonlyMap<NodeId, NodeId>): S[] => sockets.map((s) => ({ ...s, nodeId: idOf.get(s.nodeId) ?? s.nodeId }))
export function remapTrajectory(t: FragmentTrajectory, idOf: ReadonlyMap<NodeId, NodeId>, newRuleJson?: string, oldRuleJson?: string): { trajectory: FragmentTrajectory; sameRule: boolean } {
  const id = (x: NodeId) => idOf.get(x) ?? x
  const key = (k: string) => { const i = k.indexOf(':'); return i < 0 ? id(k) : `${id(k.slice(0, i))}${k.slice(i)}` }
  const sock = (k: string) => { const i = k.lastIndexOf('.'); return `${id(k.slice(0, i))}${k.slice(i)}` }
  const same = !!newRuleJson && !!oldRuleJson && fnv1a(oldRuleJson) === t.fragment.fingerprint && sameRuleUnder(oldRuleJson, newRuleJson, idOf)
  const st = (s: StateRecord): StateRecord => ({ ...s, nodeId: id(s.nodeId), data: s.data.map((a) => [...a]), scalars: { ...s.scalars }, hidden: [...s.hidden] })
  const out: FragmentTrajectory = {
    ...t,
    fragment: { nodes: t.fragment.nodes.map(id), fingerprint: same ? fnv1a(newRuleJson!) : t.fragment.fingerprint },
    sockets: t.sockets.map((s) => ({ ...s, key: sock(s.key), nodeId: id(s.nodeId), values: [...s.values] })),
    externals: t.externals.map((s) => ({ ...s, nodeId: id(s.nodeId), values: [...s.values] })),
    state: t.state.map(st),
    outputs: t.outputs.map((o) => ({ ...o, key: key(o.key), nodeId: id(o.nodeId), values: [...o.values] })),
    events: t.events.map((e) => ({ ...e, nodeId: id(e.nodeId), indices: [...e.indices] })),
    effects: t.effects.map((e) => ({ ...e, nodeId: id(e.nodeId) })),
    audio: t.audio.map((a) => ({ ...a, voiceId: id(a.voiceId) })),
    invalidations: t.invalidations.map((x) => ({ ...x, ...(x.nodeId ? { nodeId: id(x.nodeId) } : {}) })),
    ...(t.end ? { end: { t: t.end.t, state: t.end.state.map(st) } } : {}),
    hash: '',
  }
  out.hash = hashOf(out)
  return { trajectory: out, sameRule: same }
}
