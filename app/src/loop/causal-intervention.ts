/**
 * PK-14 기여·인과 검증 — 앱 안 그래프(우리 구조)에서 **개입 실험**으로 "누가 이 결과를 만들었나"를 잰다(BUILD_SPEC PK-14 · §11 ③~⑤ · §21).
 *
 * 왜 개입인가: 같은 때 같이 움직인 값(관찰 상관)은 원인이 아닐 수 있다(거울처럼 같은 신호가 두 길로 흐르는데 하나만 결과에 닿는 경우 등).
 * 그래서 후보마다 **복제본에서** 빼 보기(remove)·고정해 보기(hold)·바꿔 보기(set-param)·기억 지우기(reset-state)·한 번의 힘 빼기(drop-events)를 하고,
 * PK-09 궤적 재생(`replayTrajectory` — 같은 시각·간격·입력·출발 상태·상태 사건)으로 다시 돌려 **기준 재생과의 차이**만 잰다.
 * 원래 작품·궤적·라이브러리 항목은 읽기만 한다(재생은 늘 새 조각 작품 — fragmentProject; 궤적은 고칠 때마다 사본).
 *
 * 근거 등급(executor-contract EvidenceGrade, §21):
 *  - EXPERIMENT_SUPPORTED: 실제로 개입해 다시 돌렸더니 고른 구간의 값이 바뀜(바닥값 위) — **그리고** 기준 재생이 원래 출력을 그 구간에서
 *    EXACT/BOUNDED로 다시 만들고(우리가 다시 돌린 것이 원래 계산과 같음) 두 번 돌려 같음(결정적). 둘 중 하나라도 아니면 HYPOTHESIS + 이유.
 *  - 관찰 상관(correlation)은 따로 적고 **등급을 올리지 않는다**. 구조상 길이 없는 것은 원인 후보에 넣지 않고 "같이 움직임"으로만.
 *  - 실험할 수 없는 후보(그림·상태 입력처럼 바퀴마다 숫자로 기록되지 않은 경계 입력): UNAVAILABLE + 이유.
 * 하나로 정하지 않음(§11 실패 수용):
 *  - 두 후보를 함께 빼 본다(쌍): 더한 효과와 같으면 'additive', 다르면 'interaction'(몫으로 나눌 수 없음), 혼자는 안 바뀌는데 함께 빼면 바뀌면 'redundant'
 *    (겹친 원인 — 하나만 있어도 됨). 몫(share)은 **모든 쌍이 더하기로 맞고, 모두 뺀 결과까지 식(합)이 맞을 때만** 재구성(RECONSTRUCTED)으로 낸다.
 *  - 되먹임 고리 안 후보·결과 자신의 기억(출발 상태)·바뀌면 처음부터 다시 생기는 값(열쇠)은 따로 표시.
 * 취향 아님: '기여 있음'은 차이가 측정 바닥값(floor)보다 큰가로만 정한다. 크기를 점수·순위로 쓰지 않는다(후보 순서 = 그래프 거리).
 *
 * 범위(정직): 대상은 상태 노드의 출력 하나(live 열쇠, 예: 'node-form3d' = 표면 출렁임 energy) 또는 포트 값(probe, 예: 소리 목소리의 mod 입력).
 * 한 꼭짓점·한 입자처럼 "그 자리"의 값은 재생 중 장부를 볼 길이 없어 아직 못 잼(requests/PK-14-causal.md §2 — trajectory.ts 관찰 고리 요청).
 * 소리는 목소리의 조절 입력까지 — PCM을 다시 그려 비교하지 않음(FM은 조절 값의 결정적 함수라 조절이 같으면 같음, 크기는 소리에서 재지 않음).
 * 외부 프로그램(TD·Blender) 개입은 causal-external.ts — 설계·판정만, 지금 켜지 않음(PK-18 실기기 T1~T6 전).
 *
 * ASSUMPTION(Claude 2026-11-09, 사용자 승인 아님 — 측정 뒤 바꿀 값): 바닥값 = max(1e-9, 1e-6 × 기준 RMS, 4 × 두 번 돌린 차) · 바꿔 보기 폭 = 값 범위의 5%
 * (범위 끝이면 한쪽만, 정수 값은 정수 걸음) · 더하기 판정 잔차 ≤ 1%(그리고 바닥값) · 실험 예산 기본 48번 재생 · 쌍은 빼 보기가 되는 후보 6개까지.
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import type { EvidenceGrade } from './executor-contract.ts'
import type { AudioWindow, SelectionCandidate, SelectionQuery, SelectionReply } from './selection-contract.ts'
import type { Closure } from './closure.ts'
import { cutFragment, type FragmentEdits } from './cut.ts'
import { isExternalInput, isStatefulExpr } from './control-graph.ts'
import { isSimNode } from './particles.ts'
import { isFormNode } from './form3d.ts'
import { isOscNode } from './oscillators.ts'
import { buildTrajectory, replayTrajectory, type FragmentLike, type FragmentTrajectory, type TrajectoryRecorder, type TrajectoryReplay } from './trajectory.ts'
import type { PortProbe } from './port-run.ts'
import type { StateEvent } from './sim-live.ts'

export const CAUSAL_ABS_FLOOR = 1e-9
export const CAUSAL_REL_FLOOR = 1e-6
export const CAUSAL_REPEAT_FACTOR = 4
export const CAUSAL_PARAM_STEP = 0.05
export const CAUSAL_ADDITIVE_TOL = 0.01
export const CAUSAL_BUDGET = 48
export const CAUSAL_MAX_PAIR_CANDIDATES = 6

/** 무엇의 원인을 찾나: 상태 노드 출력(live 열쇠) 또는 포트 값(상태 없는 계산·소리 조절 입력) */
export type CausalTarget = { kind: 'output'; key: string } | { kind: 'probe'; probe: PortProbe; label?: string }
export type CauseKind = 'node' | 'socket' | 'external' | 'state' | 'events' | 'law'
export type InterventionKind = 'remove' | 'hold' | 'set-param' | 'reset-state' | 'drop-events'
export interface Intervention {
  kind: InterventionKind
  /** 후보 id(아래 CauseCandidate.id) */
  cause: string
  nodeId?: NodeId
  socketKey?: string
  paramId?: string
  value?: number
  /** 이 시간 동안만(결과 시계 초) — 기록된 입력(소켓·바깥 입력)에만. 없으면 재생 전체 */
  during?: [number, number]
  label: string
}
export interface WindowStats { ticks: number; meanAbs: number; maxAbs: number; meanSigned: number; rel: number }
export interface Effect {
  inWindow: WindowStats
  before: WindowStats | null
  after: WindowStats | null
  /** 개입 시작부터 처음으로 바닥값을 넘은 시각(초) · 최대 차의 절반에 닿은 시각 — 늦게 나타나는 효과를 잼 */
  onset: number | null
  t50: number | null
  /** during 개입: 개입이 끝난 뒤에도 차이가 남나(기억·되먹임) — 전체 개입이면 null */
  persistsAfter: boolean | null
  /** 목표 구간 평균(개입한 재생) — 바꿔 보기 기울기에 씀 */
  meanTarget: number
}
export interface ExperimentResult {
  intervention: Intervention
  ran: boolean
  /** 재생이 문제를 말함(조각을 못 만듦 등) */
  problems: string[]
  /** 비교를 섞는 것(바꾸면 상태가 처음부터 다시 생김 등) — 있으면 이 실험으로 판정하지 않음 */
  confounded?: string
  effect: Effect | null
  /** 바닥값 위로 바뀜 */
  changed: boolean | null
}
export interface Control { nodeId: NodeId; paramId: string; label: string; base: number; tried: [number, number]; slope: number | null; shape: 'linear' | 'nonlinear' | 'flat' | 'one-sided' | null; confounded?: string }
export interface CauseCandidate {
  id: string
  kind: CauseKind
  nodeId?: NodeId
  socketKey?: string
  label: string
  /** 그래프에서 목표까지 몇 단계 위(0 = 목표 자신의 기억·법칙) */
  distance: number
  /** 되먹임 고리 안(목표가 다시 이 후보로 돌아옴) */
  inLoop: boolean
  mock: boolean
  /** 같은 때 같이 움직였나(관찰 — 등급에 쓰지 않음). 값을 잴 수 없으면 null */
  correlation: number | null
  experiments: ExperimentResult[]
  verdict: 'contributes' | 'no-effect-alone' | 'untestable' | 'untested'
  evidence: EvidenceGrade
  confidence: 'consistent' | 'condition-dependent' | 'single-condition' | null
  why: string
  controls: Control[]
}
export interface Interaction { a: string; b: string; kind: 'additive' | 'interaction' | 'redundant' | 'series' | 'none'; residual: number | null; why: string }
export interface CoMoving { key: string; label: string; correlation: number; why: string }
export interface CausalReport {
  target: { label: string; key: string; nodeId: NodeId | null }
  window: [number, number]
  baseline: { reproduced: boolean; deterministic: boolean; why: string[] }
  floor: number
  candidates: CauseCandidate[]
  coMoving: CoMoving[]
  interactions: Interaction[]
  shares: { cause: string; share: number }[] | null
  sharesWhy: string
  nonIdentifiable: string[]
  limits: string[]
  replays: number
  budgetExhausted: boolean
  problems: string[]
}
export interface CausalInput { traj: FragmentTrajectory; ruleJson: string; closure: Pick<Closure, 'sockets'>; target: CausalTarget }
export interface CausalOptions {
  /** 목표 구간(결과 시계 초) — 없으면 궤적 전체 */
  window?: [number, number]
  /** 기록된 입력(소켓·바깥 입력)을 이 시간 동안만 고정해 보는 실험도(늦은 반응·남는 효과) */
  pulse?: [number, number]
  /** 바꿔 보기를 할 노드: 'effective'(기여한 노드 + 목표 자신, 기본) · 'none' · 노드 목록 */
  params?: 'effective' | 'none' | readonly NodeId[]
  pairs?: boolean
  budget?: number
}

// ───────────────────────────── 조각 만들기(결과에서 고른 노드 → 그 위 전부) ─────────────────────────────

const isStateful = (n: GraphNode | undefined) => isSimNode(n) || isFormNode(n) || isOscNode(n) || isStatefulExpr(n)

/** 목표 노드와 그 위(연결을 거슬러 닿는 전부 — 상태·그림 입력 포함)를 한 조각으로. 바깥 입력·잘린 입력은 궤적이 기록한 그대로 재생된다 */
export function causalFragment(p: Project, targetNodeId: NodeId, revision = 0): FragmentLike & { upstream: NodeId[] } {
  const up = upstreamDistances(p.composition.edgeOrder.map((id) => p.composition.edges[id]).filter((e): e is NonNullable<typeof e> => !!e && !!p.composition.nodes[e.source.nodeId] && !!p.composition.nodes[e.target.nodeId]), targetNodeId)
  const nodes = p.composition.nodeOrder.filter((id) => up.has(id) && p.composition.nodes[id]?.kind !== 'output')
  const frag = cutFragment(p, [targetNodeId], nodes, [], { cutOut: [], carry: [] }, revision)
  return { nodes: frag.nodes, ruleJson: frag.ruleJson, closure: frag.closure, upstream: nodes }
}
/** 결과 바퀴 기록기에서 그 조각의 궤적(PK-09 buildTrajectory 그대로) */
export function causalTrajectory(rec: TrajectoryRecorder, p: Project, frag: FragmentLike, o: { seconds?: number; revision?: number; events?: readonly StateEvent[] } = {}): FragmentTrajectory | null {
  return buildTrajectory(rec, p, frag, { seconds: o.seconds ?? 10, ...(o.revision !== undefined ? { revision: o.revision } : {}), ...(o.events ? { events: o.events } : {}) })
}

type Edge = { id: string; source: { nodeId: NodeId; portId: string }; target: { nodeId: NodeId; portId: string } }
function upstreamDistances(edges: readonly Edge[], start: NodeId): Map<NodeId, number> {
  const d = new Map<NodeId, number>([[start, 0]]), q = [start]
  while (q.length) { const cur = q.shift()!; for (const e of edges) if (e.target.nodeId === cur && !d.has(e.source.nodeId)) { d.set(e.source.nodeId, d.get(cur)! + 1); q.push(e.source.nodeId) } }
  return d
}
function reaches(edges: readonly Edge[], from: NodeId, to: NodeId, without?: NodeId): boolean {
  const seen = new Set([from]), q = [from]
  while (q.length) { const cur = q.shift()!; for (const e of edges) if (e.source.nodeId === cur && e.target.nodeId !== without && !seen.has(e.target.nodeId)) { if (e.target.nodeId === to) return true; seen.add(e.target.nodeId); q.push(e.target.nodeId) } }
  return false
}

// ───────────────────────────── 개입 적용(늘 사본) ─────────────────────────────

interface Run { traj: FragmentTrajectory; ruleJson: string; edits: FragmentEdits; stateNodes?: Set<NodeId> }
function applyAll(base: CausalInput, list: readonly Intervention[], statefulIds: readonly NodeId[]): Run {
  let traj = base.traj, rule: { nodes: GraphNode[]; edges: Edge[] } | null = null
  const edits: FragmentEdits = {}
  let stateNodes: Set<NodeId> | undefined
  const copyTraj = () => { if (traj === base.traj) traj = structuredClone(base.traj) }
  const inside = (k: number, d?: [number, number]) => !d || (traj.ticks.t[k]! >= d[0] - 1e-12 && traj.ticks.t[k]! <= d[1] + 1e-12)
  const startIdx = (d?: [number, number]) => { if (!d) return 0; const i = traj.ticks.t.findIndex((x) => x >= d[0] - 1e-12); return i < 0 ? traj.ticks.t.length : i }
  for (const iv of list) {
    if (iv.kind === 'remove' && iv.nodeId && !iv.socketKey) {
      rule ??= JSON.parse(base.ruleJson) as { nodes: GraphNode[]; edges: Edge[] }
      rule.edges = rule.edges.filter((e) => e.source.nodeId !== iv.nodeId)
    } else if ((iv.kind === 'remove' || iv.kind === 'hold') && iv.socketKey) {
      copyTraj()
      const tr = traj.sockets.find((s) => s.key === iv.socketKey) ?? traj.externals.find((e) => e.nodeId === iv.socketKey)
      if (!tr) continue
      const hold = tr.values[startIdx(iv.during)] ?? tr.values.find((v) => v !== null) ?? 0
      tr.values = tr.values.map((v, k) => (inside(k, iv.during) ? (iv.kind === 'remove' ? ('portId' in tr ? 0 : null) : hold) : v))
    } else if (iv.kind === 'set-param' && iv.nodeId && iv.paramId && iv.value !== undefined) {
      ;((edits.params ??= {})[iv.nodeId] ??= {})[iv.paramId] = iv.value
    } else if (iv.kind === 'reset-state' && iv.nodeId) {
      stateNodes ??= new Set(statefulIds)
      stateNodes.delete(iv.nodeId)
    } else if (iv.kind === 'drop-events') {
      copyTraj()
      traj.events = iv.nodeId ? traj.events.filter((e) => e.nodeId !== iv.nodeId) : []
    }
  }
  return { traj, ruleJson: rule ? JSON.stringify(rule) : base.ruleJson, edits, ...(stateNodes ? { stateNodes } : {}) }
}

// ───────────────────────────── 재기 ─────────────────────────────

const stats = (d: readonly number[], base: readonly number[]): WindowStats => {
  let a = 0, m = 0, s = 0, b = 0
  for (let i = 0; i < d.length; i++) { const x = d[i]!; a += Math.abs(x); m = Math.max(m, Math.abs(x)); s += x; b += Math.abs(base[i]!) }
  const n = Math.max(1, d.length)
  return { ticks: d.length, meanAbs: a / n, maxAbs: m, meanSigned: s / n, rel: b > 0 ? a / b : a > 0 ? Infinity : 0 }
}
export function correlation(a: readonly (number | null)[], b: readonly (number | null)[]): number | null {
  const xs: number[] = [], ys: number[] = []
  for (let i = 0; i < Math.min(a.length, b.length); i++) { const x = a[i], y = b[i]; if (typeof x === 'number' && typeof y === 'number') { xs.push(x); ys.push(y) } }
  if (xs.length < 3) return null
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < xs.length; i++) { const dx = xs[i]! - mx, dy = ys[i]! - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy }
  return sxx > 1e-24 && syy > 1e-24 ? sxy / Math.sqrt(sxx * syy) : null
}

// ───────────────────────────── 본 실험 ─────────────────────────────

export function causalExperiment(input: CausalInput, opts: CausalOptions = {}): CausalReport {
  const { traj, closure, target } = input
  const t = traj.ticks.t, n = t.length
  const window: [number, number] = opts.window ?? [t[0] ?? 0, t[n - 1] ?? 0]
  const inW = (k: number) => t[k]! >= window[0] - 1e-12 && t[k]! <= window[1] + 1e-12
  const problems: string[] = [], limits: string[] = [], nonIdentifiable: string[] = []
  let rule: { nodes: GraphNode[]; edges: Edge[] }
  try { rule = JSON.parse(input.ruleJson) } catch { return emptyReport(target, window, ['조각을 읽을 수 없어요']) }
  const nodes = new Map(rule.nodes.map((x) => [x.id, x]))
  const targetNodeId = target.kind === 'output' ? (traj.outputs.find((o) => o.key === target.key)?.nodeId ?? null) : target.probe.nodeId
  const targetKey = target.kind === 'output' ? target.key : target.probe.key
  const targetLabel = target.kind === 'output' ? (traj.outputs.find((o) => o.key === target.key)?.label ?? target.key) : (target.label ?? `${nodes.get(target.probe.nodeId)?.label ?? target.probe.nodeId} · ${target.probe.portId}`)
  if (!targetNodeId || !nodes.has(targetNodeId)) return emptyReport(target, window, [target.kind === 'output' ? `궤적에 ${target.key} 출력 기록이 없어요(상태 노드 출력만 기록됨 — 포트 값은 probe로)` : '조각에 그 노드가 없어요'])
  if (!t.some((_, k) => inW(k))) return emptyReport(target, window, ['고른 구간이 기록된 바퀴 밖이에요'])
  const statefulIds = traj.state.map((s) => s.nodeId)
  const dist = upstreamDistances(rule.edges, targetNodeId)

  // 관찰용 probe: 목표(포트면) + 상태 없는 후보 노드의 조절 출력(같이 움직였나 — 등급에 쓰지 않음)
  const probes: PortProbe[] = []
  if (target.kind === 'probe') probes.push(target.probe)
  for (const [id] of dist) { const nd = nodes.get(id); if (!nd || id === targetNodeId || isStateful(nd)) continue; const out = nd.ports.find((q) => q.direction === 'out' && q.domain === 'control'); if (out) probes.push({ key: `obs:${id}`, nodeId: id, portId: out.id, direction: 'out' }) }

  let replays = 0
  const budget = opts.budget ?? CAUSAL_BUDGET
  const seriesOf = (r: TrajectoryReplay, key: string): (number | null)[] | null => r.series.find((s) => s.key === key)?.replay ?? r.probes?.find((p) => p.key === key)?.values ?? null
  const run = (list: readonly Intervention[]): TrajectoryReplay | null => {
    if (replays >= budget) return null
    replays++
    const r = applyAll(input, list, statefulIds)
    return replayTrajectory(r.traj, r.ruleJson, closure, { edits: r.edits, probes, ...(r.stateNodes ? { stateNodes: r.stateNodes } : {}) })
  }

  // 1) 기준 재생 두 번(결정적인가) + 원래와 같은가(그 구간)
  const b1 = run([]), b2 = run([])
  if (!b1 || !b2) return emptyReport(target, window, ['실험 예산이 기준 재생에도 모자라요'])
  problems.push(...b1.problems)
  const base = seriesOf(b1, targetKey), base2 = seriesOf(b2, targetKey)
  if (!base || !base2) return emptyReport(target, window, ['기준 재생에서 목표 값을 읽지 못했어요', ...b1.problems])
  let repeatDiff = 0
  for (let k = 0; k < n; k++) { const a = base[k], b = base2[k]; if (a === null || b === null || a === undefined || b === undefined) { if (a !== b) repeatDiff = Infinity } else repeatDiff = Math.max(repeatDiff, Math.abs(a - b)) }
  const deterministic = repeatDiff === 0
  const baseW = t.map((_, k) => k).filter(inW).map((k) => base[k] ?? 0)
  const rms = Math.sqrt(baseW.reduce((s, v) => s + v * v, 0) / Math.max(1, baseW.length))
  const floor = Math.max(CAUSAL_ABS_FLOOR, CAUSAL_REL_FLOOR * rms, Number.isFinite(repeatDiff) ? CAUSAL_REPEAT_FACTOR * repeatDiff : Infinity)
  const why: string[] = []
  const outs = b1.outputs.filter((o) => target.kind === 'probe' || o.key === targetKey)
  const badSeg = outs.flatMap((o) => o.segments.filter((s) => s.to >= window[0] && s.from <= window[1] && s.grade !== 'EXACT' && s.grade !== 'BOUNDED').map((s) => `${o.label}: ${s.from.toFixed(2)}~${s.to.toFixed(2)}초 ${s.grade}${s.warnings[0] ? ` (${s.warnings[0]})` : ''}`))
  const noOriginal = target.kind === 'probe' && !outs.length
  const unrecorded = closure.sockets.filter((s) => dist.has(s.nodeId) && traj.sockets.find((x) => x.nodeId === s.nodeId && x.portId === s.portId)?.status !== 'recorded' && traj.sockets.find((x) => x.nodeId === s.nodeId && x.portId === s.portId)?.status !== 'reconstructed')
  let reproduced = !badSeg.length && !b1.problems.length
  if (badSeg.length) why.push(`다시 돌린 조각이 원래와 그 구간에서 다름 — ${badSeg.slice(0, 3).join(' · ')}`)
  if (noOriginal) { reproduced &&= !unrecorded.length; why.push(unrecorded.length ? `원래 출력 기록이 없고 잘린 입력 ${unrecorded.map((s) => s.label).join(', ')}이 기록되지 않음` : '상태 없는 계산이라 원래 출력은 따로 기록하지 않음 — 같은 시각·같은 기록 입력이면 같은 함수(코드 확인)') }
  if (!deterministic) why.push(`같은 기준 재생을 두 번 돌려 달랐음(최대 차 ${repeatDiff}) — 바닥값을 그만큼 올림`)
  if (b1.problems.length) why.push(...b1.problems)
  if (reproduced && deterministic && !noOriginal) why.push('기준 재생이 원래 출력을 그 구간에서 다시 만듦(EXACT/BOUNDED) · 두 번 돌려 같음')
  const expOk = reproduced && Number.isFinite(repeatDiff)

  // 2) 후보(그래프 거리 순) — 구조상 위에 있는 것만. 목표 자신의 기억·법칙도 후보
  const candidates: CauseCandidate[] = []
  const mk = (c: Omit<CauseCandidate, 'experiments' | 'verdict' | 'evidence' | 'confidence' | 'why' | 'controls'>): CauseCandidate => ({ ...c, experiments: [], verdict: 'untested', evidence: 'UNAVAILABLE', confidence: null, why: '', controls: [] })
  const corrWith = (vals: readonly (number | null)[] | null) => vals ? correlation(t.map((_, k) => k).filter(inW).map((k) => vals[k] ?? null), t.map((_, k) => k).filter(inW).map((k) => base[k] ?? null)) : null
  const order = [...dist.entries()].sort((a, b) => a[1] - b[1] || rule.nodes.findIndex((x) => x.id === a[0]) - rule.nodes.findIndex((x) => x.id === b[0]))
  for (const [id, d] of order) {
    const nd = nodes.get(id)
    if (!nd) continue
    const inLoop = id !== targetNodeId && reaches(rule.edges, targetNodeId, id)
    if (id === targetNodeId) {
      candidates.push(mk({ id: `law:${id}`, kind: 'law', nodeId: id, label: `${nd.label} — 자기 법칙(값)`, distance: 0, inLoop: false, mock: !!nd.mock, correlation: null }))
      if (isStateful(nd) && statefulIds.includes(id)) candidates.push(mk({ id: `state:${id}`, kind: 'state', nodeId: id, label: `${nd.label} — 출발 상태(기억)`, distance: 0, inLoop: false, mock: !!nd.mock, correlation: null }))
      continue
    }
    if (isExternalInput(nd)) {
      const ex = traj.externals.find((e) => e.nodeId === id)
      candidates.push(mk({ id: `external:${id}`, kind: 'external', nodeId: id, socketKey: id, label: `${nd.label} — 받은 그대로 기록한 바깥 입력`, distance: d, inLoop, mock: !!nd.mock, correlation: corrWith(ex?.values ?? null) }))
      continue
    }
    const obs = isStateful(nd) ? (b1.series.find((s) => s.key === id)?.replay ?? null) : seriesOf(b1, `obs:${id}`)
    candidates.push(mk({ id: `node:${id}`, kind: 'node', nodeId: id, label: nd.label, distance: d, inLoop, mock: !!nd.mock, correlation: corrWith(obs) }))
    if (isStateful(nd) && statefulIds.includes(id)) candidates.push(mk({ id: `state:${id}`, kind: 'state', nodeId: id, label: `${nd.label} — 출발 상태(기억)`, distance: d, inLoop, mock: !!nd.mock, correlation: null }))
  }
  for (const s of closure.sockets) {
    if (!dist.has(s.nodeId)) continue
    const tr = traj.sockets.find((x) => x.nodeId === s.nodeId && x.portId === s.portId), d = (dist.get(s.nodeId) ?? 0) + 1
    const c = mk({ id: `socket:${s.nodeId}.${s.portId}`, kind: 'socket', nodeId: s.nodeId, socketKey: tr?.key ?? `${s.nodeId}.${s.portId}`, label: `${s.label} ← ${s.from}(조각 밖 — 기록된 경계 입력)`, distance: d, inLoop: false, mock: false, correlation: corrWith(tr && tr.status !== 'not-available' ? tr.values : null) })
    if (!tr || tr.status === 'not-available') { c.verdict = 'untestable'; c.evidence = 'UNAVAILABLE'; c.why = tr?.why ?? '이 입력의 기록이 없어 빼 보거나 고정해 볼 수 없어요'; nonIdentifiable.push(`${s.label}: 바퀴마다 숫자로 기록되지 않는 입력(그림·상태) — 실험할 수 없음, 조각 밖 ${s.from}까지 넣어 다시 고르면 노드로 실험 가능`) }
    candidates.push(c)
  }
  if (traj.events.some((e) => dist.has(e.nodeId))) candidates.push(mk({ id: 'events', kind: 'events', label: `한 번의 힘(상태 사건 ${traj.events.length}개 — 사람·AI가 건 조작)`, distance: 0, inLoop: false, mock: false, correlation: null }))

  // 3) 실험
  const deltas = new WeakMap<ExperimentResult, number[]>()
  const deltaOf = (r: TrajectoryReplay | null): number[] | null => { const s = r ? seriesOf(r, targetKey) : null; return s ? s.map((v, k) => (v ?? 0) - (base[k] ?? 0)) : null }
  const effectOf = (r: TrajectoryReplay, iv: Intervention): Effect | null => {
    const s = seriesOf(r, targetKey); if (!s) return null
    const d = s.map((v, k) => (v ?? 0) - (base[k] ?? 0))
    const pick = (f: (k: number) => boolean) => { const ks = d.map((_, k) => k).filter(f); return ks.length ? stats(ks.map((k) => d[k]!), ks.map((k) => base[k] ?? 0)) : null }
    const from = iv.during ? iv.during[0] : -Infinity
    const ks = d.map((_, k) => k).filter((k) => t[k]! >= from - 1e-12)
    const peak = ks.reduce((m, k) => Math.max(m, Math.abs(d[k]!)), 0)
    const on = ks.find((k) => Math.abs(d[k]!) > floor), half = peak > floor ? ks.find((k) => Math.abs(d[k]!) >= 0.5 * peak) : undefined
    const t0 = iv.during ? iv.during[0] : (t[0] ?? 0) - (traj.ticks.dt[0] ?? 0)
    const wk = d.map((_, k) => k).filter(inW)
    return { inWindow: pick(inW)!, before: pick((k) => t[k]! < window[0] - 1e-12), after: pick((k) => t[k]! > window[1] + 1e-12),
      onset: on === undefined ? null : t[on]! - t0, t50: half === undefined ? null : t[half]! - t0,
      persistsAfter: iv.during ? d.some((x, k) => t[k]! > iv.during![1] + 1e-12 && Math.abs(x) > floor) : null,
      meanTarget: wk.reduce((sum, k) => sum + (s[k] ?? 0), 0) / Math.max(1, wk.length) }
  }
  const experiment = (iv: Intervention): ExperimentResult => {
    const r = run([iv])
    if (!r) return { intervention: iv, ran: false, problems: ['실험 예산을 다 씀 — 해 보지 않음'], effect: null, changed: null }
    const restarted = r.state.filter((s) => s.result !== 'restored' && s.nodeId !== iv.nodeId && !b1.state.some((x) => x.nodeId === s.nodeId && x.result === s.result))
    const own = iv.kind === 'set-param' ? r.state.find((s) => s.nodeId === iv.nodeId && s.result !== 'restored' && !b1.state.some((x) => x.nodeId === s.nodeId && x.result === s.result)) : undefined
    const confounded = own ? `이 값을 바꾸면 ${nodes.get(iv.nodeId!)?.label ?? iv.nodeId} 상태가 처음부터 다시 생김(${own.why}) — 바꾼 효과와 섞여 판정하지 않음` : restarted.length ? `다른 상태가 다시 생김: ${restarted.map((s) => s.why).join(' · ')}` : undefined
    const e = effectOf(r, iv)
    const res: ExperimentResult = { intervention: iv, ran: true, problems: r.problems, ...(confounded ? { confounded } : {}), effect: e, changed: e && !confounded && !r.problems.length ? e.inWindow.maxAbs > floor : null }
    const d = deltaOf(r)
    if (d) deltas.set(res, d)
    return res
  }
  const pulse = opts.pulse
  for (const c of candidates) {
    if (c.verdict === 'untestable') continue
    if (c.kind === 'node') c.experiments.push(experiment({ kind: 'remove', cause: c.id, nodeId: c.nodeId!, label: `${c.label} 빼 보기(나가는 연결을 끊음)` }))
    else if (c.kind === 'socket' || c.kind === 'external') {
      c.experiments.push(experiment({ kind: 'remove', cause: c.id, socketKey: c.socketKey!, label: `${c.label} 빼 보기(${c.kind === 'socket' ? '0' : '값 없음'})` }))
      c.experiments.push(experiment({ kind: 'hold', cause: c.id, socketKey: c.socketKey!, label: `${c.label} 첫 값으로 고정해 보기` }))
      if (pulse) c.experiments.push(experiment({ kind: 'hold', cause: c.id, socketKey: c.socketKey!, during: pulse, label: `${c.label} ${pulse[0].toFixed(2)}~${pulse[1].toFixed(2)}초만 고정해 보기` }))
    } else if (c.kind === 'state') c.experiments.push(experiment({ kind: 'reset-state', cause: c.id, nodeId: c.nodeId!, label: `${c.label} 지우고(처음부터) 돌려 보기` }))
    else if (c.kind === 'events') c.experiments.push(experiment({ kind: 'drop-events', cause: c.id, label: '한 번의 힘을 빼고 돌려 보기' }))
  }
  // 4) 바꿔 보기(법칙 — 사람이 직접 고칠 값): 목표 자신 + 기여한 노드
  const paramNodes = opts.params === 'none' ? [] : Array.isArray(opts.params) ? opts.params : candidates.filter((c) => c.kind === 'law' || (c.kind === 'node' && c.experiments.some((x) => x.changed))).map((c) => c.nodeId!)
  for (const id of paramNodes) {
    const nd = nodes.get(id), c = candidates.find((x) => x.nodeId === id && (x.kind === 'law' || x.kind === 'node'))
    if (!nd || !c) continue
    for (const pr of nd.params) {
      if (!Number.isFinite(pr.base) || !(pr.max > pr.min)) continue
      // 정수 값(세밀도·seed·개수 등)은 정수로 — 소수로 밀면 반올림돼 "안 바뀜"으로 잘못 보임
      const whole = [pr.base, pr.min, pr.max].every(Number.isInteger), raw = (pr.max - pr.min) * CAUSAL_PARAM_STEP, step = whole ? Math.max(1, Math.round(raw)) : raw
      const up = Math.min(pr.max, pr.base + step), dn = Math.max(pr.min, pr.base - step)
      const tries = [dn, up].filter((v) => v !== pr.base)
      if (!tries.length) continue
      const res = tries.map((v) => experiment({ kind: 'set-param', cause: c.id, nodeId: id, paramId: pr.id, value: v, label: `${nd.label}.${pr.label} ${pr.base} → ${round(v)}` }))
      c.experiments.push(...res)
      const ok = res.filter((x) => x.ran && !x.confounded && x.effect)
      const conf = res.find((x) => x.confounded)?.confounded
      const ys = ok.map((x) => x.effect!.meanTarget), xs = ok.map((x) => x.intervention.value!)
      const m0 = baseW.reduce((s, v) => s + v, 0) / Math.max(1, baseW.length)
      let slope: number | null = null, shape: Control['shape'] = null
      if (ok.length === 2) {
        slope = (ys[1]! - ys[0]!) / (xs[1]! - xs[0]!)
        shape = ok.every((x) => !x.changed) ? 'flat' : Math.abs(ys[0]! + ys[1]! - 2 * m0) <= 0.05 * Math.abs(ys[1]! - ys[0]!) + floor ? 'linear' : 'nonlinear'
      } else if (ok.length === 1) { slope = (ys[0]! - m0) / (xs[0]! - pr.base); shape = ok[0]!.changed ? 'one-sided' : 'flat' }
      if (!res.some((x) => x.ran)) continue
      c.controls.push({ nodeId: id, paramId: pr.id, label: pr.label, base: pr.base, tried: [tries[0]!, tries[tries.length - 1]!], slope, shape, ...(conf ? { confounded: conf } : {}) })
    }
  }
  // 5) 판정
  for (const c of candidates) {
    if (c.verdict === 'untestable') continue
    const done = c.experiments.filter((x) => x.ran && x.changed !== null)
    if (!c.experiments.length || !done.length) { c.verdict = 'untested'; c.evidence = 'UNAVAILABLE'; c.why = c.experiments.some((x) => !x.ran) ? '실험 예산을 다 써서 해 보지 않음' : c.experiments.find((x) => x.confounded)?.confounded ?? c.experiments.flatMap((x) => x.problems)[0] ?? '해 볼 실험이 없음(바꿀 수 있는 값이 없음)'; continue }
    const yes = done.filter((x) => x.changed)
    c.verdict = yes.length ? 'contributes' : 'no-effect-alone'
    c.confidence = done.length === 1 ? 'single-condition' : yes.length === done.length || !yes.length ? 'consistent' : 'condition-dependent'
    c.evidence = expOk ? 'EXPERIMENT_SUPPORTED' : 'HYPOTHESIS'
    const strongest = [...yes].sort((a, b) => b.effect!.inWindow.maxAbs - a.effect!.inWindow.maxAbs)[0]
    const tag = c.mock ? ' · 가짜(Mock) 값 — 이 작품에서 실제로 기여하지만 진짜 센서·장치가 아님' : ''
    const corr = c.correlation !== null && Math.abs(c.correlation) >= 0.9 ? ` · 같은 때 같이 움직임(상관 ${c.correlation.toFixed(2)})` : ''
    c.why = c.verdict === 'contributes'
      ? `${strongest!.intervention.label} → 고른 구간 값이 평균 ${fmt(strongest!.effect!.inWindow.meanAbs)}(최대 ${fmt(strongest!.effect!.inWindow.maxAbs)}, 기준 대비 ${pct(strongest!.effect!.inWindow.rel)}) 바뀜${strongest!.effect!.onset !== null && strongest!.effect!.onset > 0.05 ? ` · ${strongest!.effect!.onset.toFixed(2)}초 뒤부터` : ''}${c.confidence === 'condition-dependent' ? ` · 조건에 따라 다름(${done.length - yes.length}/${done.length} 실험은 안 바뀜)` : ''}${corr}${tag}`
      : `${done.map((x) => x.intervention.label).join(' · ')} → 고른 구간 값이 바닥값(${fmt(floor)}) 안에서 그대로${corr ? `${corr} — 같이 움직이지만 이 조건에서 원인이 아님` : ''} — 혼자는 안 바뀜(다른 것과 겹쳐 있을 수 있음, 아래 쌍 실험)${tag}`
    if (!expOk) c.why += ` · 실험 바탕이 약함: ${why[0] ?? ''}`
    if (c.inLoop) c.why += ' · 되먹임 고리 안(결과가 다시 이 후보로 돌아옴 — 빼면 고리도 끊김)'
  }
  for (const c of candidates) if (c.inLoop && c.verdict === 'contributes') nonIdentifiable.push(`${c.label}: 되먹임 고리 안 — 빼 본 효과에는 고리가 끊긴 몫(목표 자신이 돌아오는 몫)이 섞임`)
  const lawState = candidates.find((c) => c.kind === 'state' && c.distance === 0)
  const lawRel = lawState?.experiments[0]?.effect?.inWindow.rel
  if (lawState?.verdict === 'contributes') nonIdentifiable.push(`${targetLabel}의 출발 상태(기억)가 그 구간 값에 남아 있음(지우면 기준 대비 ${pct(lawRel ?? 0)} 바뀜) — 앞 시간이 남긴 몫이라 지금 입력 하나에 돌릴 수 없음`)

  // 6) 쌍(상호작용·겹친 원인) · 몫
  const interactions: Interaction[] = []
  const removable = candidates.filter((c) => c.experiments[0]?.intervention.kind === 'remove' && c.experiments[0].ran && c.experiments[0].changed !== null).slice(0, CAUSAL_MAX_PAIR_CANDIDATES)
  const nodeOf = (c: CauseCandidate) => (c.kind === 'socket' || c.kind === 'external' ? (c.kind === 'socket' ? null : c.nodeId!) : c.nodeId!)
  /** a가 b를 거쳐서만 목표에 닿으면 [a, b] (b가 a를 가로막음 — 같은 길 위) */
  const series = (a: CauseCandidate, b: CauseCandidate): [CauseCandidate, CauseCandidate] | null => {
    const x = nodeOf(a), y = nodeOf(b)
    if (x && y && x !== y) { if (reaches(rule.edges, x, y) && !reaches(rule.edges, x, targetNodeId, y)) return [a, b]; if (reaches(rule.edges, y, x) && !reaches(rule.edges, y, targetNodeId, x)) return [b, a] }
    return null
  }
  const single = new Map<string, number[]>()
  for (const c of removable) { const d = deltas.get(c.experiments[0]!); if (d) single.set(c.id, d) }
  let shares: CausalReport['shares'] = null, sharesWhy = ''
  if (opts.pairs !== false && removable.length >= 2) {
    const wk = t.map((_, k) => k).filter(inW)
    /** 목표 구간 안의 크기(d는 바퀴 전체 길이 — 구간 바퀴 번호로 읽음) */
    const norm = (d: readonly number[]) => Math.sqrt(wk.reduce((s, k) => s + d[k]! * d[k]!, 0))
    let allAdditive = true
    // 다른 후보를 거쳐서만 닿는 후보(같은 길 위)는 그 후보와의 쌍만 적고 나머지 쌍은 재지 않음 — 그 후보의 쌍과 같음(예산을 두 번 쓰지 않음)
    const dominatedBy = new Map(removable.flatMap((c) => { const o = removable.find((x) => x !== c && series(c, x)?.[0] === c); return o ? [[c.id, o] as const] : [] }))
    for (let i = 0; i < removable.length; i++) for (let j = i + 1; j < removable.length; j++) {
      const A = removable[i]!, B = removable[j]!
      const via = series(A, B)
      if (via) { interactions.push({ a: A.id, b: B.id, kind: 'series', residual: null, why: `${via[0].label}는 ${via[1].label}를 거쳐서만 ${targetLabel}에 닿음(같은 길 위) — 함께 빼도 ${via[1].label}를 뺀 것과 같아 쌍으로 재지 않음` }); continue }
      if (dominatedBy.has(A.id) || dominatedBy.has(B.id)) continue
      const r = run([A.experiments[0]!.intervention, B.experiments[0]!.intervention])
      const dAB = deltaOf(r), dA = single.get(A.id), dB = single.get(B.id)
      if (!dAB || !dA || !dB) { interactions.push({ a: A.id, b: B.id, kind: 'none', residual: null, why: r ? '함께 뺀 재생에서 값을 못 읽음' : '실험 예산을 다 씀 — 해 보지 않음' }); allAdditive = false; continue }
      const res = dAB.map((v, k) => v - dA[k]! - dB[k]!), nRes = norm(res), nAB = norm(dAB), nA = norm(dA), nB = norm(dB)
      const scale = Math.max(nAB, nA + nB), residual = scale > 0 ? nRes / scale : 0
      const aOn = A.experiments[0]!.changed, bOn = B.experiments[0]!.changed, abOn = wk.some((k) => Math.abs(dAB[k]!) > floor)
      let kind: Interaction['kind'], text: string
      if (!aOn && !bOn && abOn) { kind = 'redundant'; text = `${A.label}·${B.label}: 하나씩 빼면 그대로인데 함께 빼면 바뀜 — 겹친 원인(어느 하나만 있어도 됨). 하나를 원인으로 정할 수 없음`; allAdditive = false; nonIdentifiable.push(text) }
      else if (!abOn && !aOn && !bOn) { kind = 'none'; text = `${A.label}·${B.label}: 함께 빼도 그대로` }
      else if (nRes <= Math.max(CAUSAL_ADDITIVE_TOL * scale, floor * Math.sqrt(wk.length))) { kind = 'additive'; text = `${A.label}·${B.label}: 함께 뺀 효과 = 따로 뺀 효과의 합(잔차 ${pct(residual)})` }
      else { kind = 'interaction'; text = `${A.label}·${B.label}: 함께 뺀 효과가 따로 뺀 합과 다름(잔차 ${pct(residual)}) — 서로 엮여 만든 것, 몫으로 나눌 수 없음`; allAdditive = false; nonIdentifiable.push(text) }
      interactions.push({ a: A.id, b: B.id, kind, residual: Number.isFinite(residual) ? residual : null, why: text })
    }
    // 몫: 모든 쌍이 더하기 + 모두 뺀 결과 = 따로 뺀 효과의 합일 때만(식이 맞을 때만 — RECONSTRUCTED)
    // 같은 길 위에서 다른 후보를 거쳐서만 닿는 것은 몫에서 뺌(두 번 세지 않음) — 가장 가까운 갈래만
    const contributing = removable.filter((c) => c.experiments[0]!.changed).filter((c, _, all) => !all.some((o) => o !== c && series(c, o)?.[0] === c))
    if (allAdditive && contributing.length >= 2) {
      const all = deltaOf(run(contributing.map((c) => c.experiments[0]!.intervention)))
      if (all) {
        const sum = all.map((_, k) => contributing.reduce((s, c) => s + single.get(c.id)![k]!, 0)), res = norm(all.map((v, k) => v - sum[k]!)), nAll = norm(all)
        if (res <= Math.max(CAUSAL_ADDITIVE_TOL * nAll, floor * Math.sqrt(wk.length)) && nAll > 0) {
          const tot = wk.reduce((s, k) => s - all[k]!, 0)
          shares = contributing.map((c) => ({ cause: c.id, share: Math.abs(tot) > 0 ? wk.reduce((s, k) => s - single.get(c.id)![k]!, 0) / tot : 0 }))
          sharesWhy = `몫(재구성): 모두 빼면 따로 뺀 효과의 합과 같음(잔차 ${pct(nAll > 0 ? res / nAll : 0)}) — 이 구간에서는 더하기 식이 맞아 몫으로 나눌 수 있음`
        } else sharesWhy = '모두 함께 빼면 따로 뺀 효과의 합과 달라 몫으로 나누지 않음'
      } else sharesWhy = '모두 함께 빼 보는 실험을 하지 못함(예산)'
    } else sharesWhy = contributing.length < 2 ? '기여한 후보가 둘 미만 — 나눌 몫이 없음' : '서로 엮이거나 겹친 원인이 있어 몫으로 나누지 않음(하나로 정하지 않음)'
  } else sharesWhy = removable.length < 2 ? '빼 볼 수 있는 후보가 둘 미만' : '쌍 실험을 끔'

  // 7) 같은 때 움직였지만 구조상 길이 없는 것(원인 후보 아님)
  const coMoving: CoMoving[] = []
  for (const o of traj.outputs) {
    if (o.key === targetKey || dist.has(o.nodeId)) continue
    const r = corrWith(o.values)
    if (r !== null && Math.abs(r) >= 0.5) coMoving.push({ key: o.key, label: o.label, correlation: r, why: `같은 때 같이 움직임(상관 ${r.toFixed(2)}) — 그래프에서 ${targetLabel}로 가는 길이 없어 원인 후보가 아님(코드 확인)` })
  }
  for (const e of traj.externals) {
    if (dist.has(e.nodeId)) continue
    const r = corrWith(e.values)
    if (r !== null && Math.abs(r) >= 0.5) coMoving.push({ key: e.nodeId, label: e.label, correlation: r, why: `같은 때 같이 움직임(상관 ${r.toFixed(2)}) — ${targetLabel}로 가는 길이 없어 원인 후보가 아님` })
  }
  limits.push(
    '실험은 이 조각(목표 + 그 위)을 기록된 입력·출발 상태로 다시 돌린 것 — 원래 작품·궤적은 바꾸지 않음',
    '빼 보기 = 그 노드에서 나가는 연결을 끊음(받는 쪽은 0·이웃 없음) · 고정 = 기록된 첫 값 — "없었다면"의 한 가지 뜻일 뿐(다른 대체값이면 다를 수 있음)',
    '대상 값은 상태 노드 출력 하나 또는 포트 값 — 한 꼭짓점·한 입자 자리 값은 아직 못 잼(재생 관찰 고리 요청)',
    '소리는 목소리 조절 입력까지 — PCM을 다시 그려 비교하지 않음',
    '외부 프로그램(TD·Blender) 안쪽은 이 실험 밖 — 받은 값은 기록 그대로 재생될 뿐(사본 실험은 causal-external, 지금 꺼 둠)',
  )
  if (replays >= budget) limits.push(`실험 예산(${budget}번 재생)을 다 씀 — 해 보지 않은 실험은 'untested'`)
  return { target: { label: targetLabel, key: targetKey, nodeId: targetNodeId }, window, baseline: { reproduced, deterministic, why }, floor, candidates, coMoving, interactions, shares, sharesWhy, nonIdentifiable: [...new Set(nonIdentifiable)], limits, replays, budgetExhausted: replays >= budget, problems }

}

function emptyReport(target: CausalTarget, window: [number, number], problems: string[]): CausalReport {
  return { target: { label: target.kind === 'output' ? target.key : target.probe.key, key: target.kind === 'output' ? target.key : target.probe.key, nodeId: null }, window, baseline: { reproduced: false, deterministic: false, why: problems }, floor: CAUSAL_ABS_FLOOR, candidates: [], coMoving: [], interactions: [], shares: null, sharesWhy: '', nonIdentifiable: [], limits: [], replays: 0, budgetExhausted: false, problems }
}
const round = (v: number) => Math.round(v * 1e6) / 1e6
const fmt = (v: number) => (v === 0 ? '0' : Math.abs(v) >= 0.01 ? v.toFixed(3) : v.toExponential(2))
const pct = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%` : '∞')

// ───────────────────────────── 선택 계약으로 · 소리 구간 · AI 관찰 ─────────────────────────────

/** 실험 결과 → 공통 선택 답(PK-05). 기여한 후보만 "누가 만들었나"에 — 혼자 안 바뀐 것은 겹친 원인일 때만(그렇다고 말함). 몫은 식이 맞을 때만 weight */
export function causalReply(r: CausalReport, query: SelectionQuery): SelectionReply {
  if (!r.candidates.length) return { query, candidates: [], unknown: r.problems[0] ?? '실험할 후보가 없어요' }
  const redundant = new Set(r.interactions.filter((x) => x.kind === 'redundant').flatMap((x) => [x.a, x.b]))
  const out: SelectionCandidate[] = []
  for (const c of r.candidates) {
    if (c.verdict !== 'contributes' && !redundant.has(c.id)) continue
    const share = r.shares?.find((s) => s.cause === c.id)?.share
    out.push({ owner: { engineId: c.mock ? 'mock' : 'app-cpu', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true }, ...(c.nodeId ? { nodeId: c.nodeId } : {}),
      evidence: c.verdict === 'contributes' ? c.evidence : r.baseline.reproduced ? 'EXPERIMENT_SUPPORTED' : 'HYPOTHESIS',
      ...(share !== undefined && share >= 0 && share <= 1 ? { weight: share } : {}),
      why: c.verdict === 'contributes' ? `실험 · ${c.why}` : `실험 · ${c.label}: 혼자 빼면 그대로지만 다른 후보와 함께 빼면 바뀜(겹친 원인)` })
  }
  if (!out.length) return { query, candidates: [], unknown: `빼 보고 바꿔 봐도 ${r.target.label}의 그 구간이 바뀐 후보가 없어요${r.nonIdentifiable[0] ? ` — ${r.nonIdentifiable[0]}` : ''}` }
  const reply: SelectionReply = { query, candidates: out }
  if (out.length > 1 && !r.shares) reply.ambiguous = r.nonIdentifiable[0] ?? r.sharesWhy
  else if (out.length > 1 && r.shares) reply.ambiguous = r.sharesWhy
  return reply
}

/** 소리 구간(샘플 시계) → 결과 시계 구간: 궤적의 시계 짝(소리 샘플 번호 ↔ 결과 시각)이 있을 때만. 없으면 null + 이유(지어내지 않음) */
export function windowOfAudio(traj: FragmentTrajectory, w: AudioWindow): { window: [number, number] } | { window: null; why: string } {
  const m = traj.clockMaps.find((c) => c.from === w.clockId && c.to === 'result')
  if (!m || m.pairs.length < 2) return { window: null, why: '이 궤적에 소리 시계 ↔ 결과 시계 짝이 없어 소리 구간을 결과 시각으로 옮길 수 없어요' }
  const at = (f: number) => { const p = m.pairs; let i = 0; while (i < p.length - 2 && p[i + 1]![0] < f) i++; const [f0, t0] = p[i]!, [f1, t1] = p[i + 1]!; return f1 === f0 ? t0 : t0 + ((f - f0) * (t1 - t0)) / (f1 - f0) }
  return { window: [at(w.startSample) - m.uncertainty, at(w.endSample) + m.uncertainty] }
}

/** AI 관찰(§13.1 Control/Relations)에 넘길 사실 줄 — 취향 판단 없이 실험 사실만 */
export function causalFacts(r: CausalReport): string[] {
  const lines = [`목표: ${r.target.label} ${r.window[0].toFixed(2)}~${r.window[1].toFixed(2)}초 · 기준 재생 ${r.baseline.reproduced ? '원래와 같음' : '원래와 다름'} · 바닥값 ${fmt(r.floor)}`]
  for (const c of r.candidates) lines.push(`${c.verdict} [${c.evidence}] ${c.label}: ${c.why}${c.controls.filter((x) => x.slope !== null && x.shape !== 'flat' && !x.confounded).map((x) => ` · ${x.label} 기울기 ${fmt(x.slope!)}(${x.shape})`).join('')}`)
  for (const x of r.interactions) if (x.kind !== 'none') lines.push(`쌍 ${x.kind}: ${x.why}`)
  for (const x of r.coMoving) lines.push(`원인 아님(길 없음): ${x.why}`)
  if (r.shares) lines.push(r.sharesWhy)
  return lines
}
