/**
 * 구조적 실행 가능성 분석 (UI-001-T03-2, ARCH_T03 §3). React·DOM·엔진·네트워크에 의존하지 않는 순수 함수.
 *
 * 판정은 선언(포트 domain, feedthrough, delay, combine)에 근거한 구조 판정이며 v0에서는 Mock이다.
 * 실제 엔진의 스케줄 가능성·블록 처리 지연·상태 이관은 보장하지 않는다.
 * 입력 문서는 읽기만 하며 변경·자동 수정하지 않는다. 실행 불가는 문서 오류(커밋 거부)가 아니다.
 */
import type {
  CombinePolicy,
  Composition,
  DelayUnit,
  EdgeId,
  Endpoint,
  GraphNode,
  NodeId,
  Port,
  PortDomain,
  PortId,
} from './types.ts'
import { validateStructure, type ValidationIssue } from './validate.ts'
import { unitRelation } from './units.ts'
import { freeze } from 'immer'
import { isFrozenComposition } from './graph-index.ts'

/** 모든 판정 결과에 붙는 라벨: 실제 엔진 실행이 아니라 선언 기반 구조 판정임을 밝힌다. */
export const EXECUTION_LABEL = '구조 판정'

/** 엣지를 blocked로 만드는 이유 코드 */
export type BlockReason =
  | 'zero-delay-cycle'
  | 'domain-mismatch'
  | 'invalid-delay'
  | 'delay-unit-mismatch'
  | 'combine-policy-required'
  | 'combine-policy-incompatible'
  /** CW-300 TYPE-01: 두 포트의 물리 단위 차원이 다름(예: Hz → m) — Mapping이 필요 */
  | 'unit-mismatch'
  /** CW-300 TYPE-01: 두 포트의 값 형태가 다름(예: scalar → color) */
  | 'shape-mismatch'

/** 보고 순서를 고정해 결과를 결정적으로 만든다. */
const REASON_ORDER: readonly BlockReason[] = [
  'zero-delay-cycle',
  'domain-mismatch',
  'invalid-delay',
  'delay-unit-mismatch',
  'combine-policy-required',
  'combine-policy-incompatible',
  'unit-mismatch',
  'shape-mismatch',
]

const inOrder = (found: ReadonlySet<BlockReason>): BlockReason[] => REASON_ORDER.filter((r) => found.has(r))

export type EdgeStatus = 'executable' | 'blocked'

export interface EdgeExecution {
  edgeId: EdgeId
  status: EdgeStatus
  /** 비어 있으면 executable */
  reasons: BlockReason[]
}

/** 정보성 항목: output(Result)까지 가는 경로가 없는 노드. 실행을 막지 않는다. */
export interface UnreachableInfo {
  code: 'unreachable'
  nodeId: NodeId
  message: string
}

/** 문서 구조가 성립하지 않아 실행 분석을 하지 않은 결과 */
export interface StructureFailure {
  label: typeof EXECUTION_LABEL
  ok: false
  structureIssues: ValidationIssue[]
}

export interface ExecutionReport {
  label: typeof EXECUTION_LABEL
  ok: true
  /** 모든 엣지가 executable인가 */
  executable: boolean
  /** edgeOrder 순서의 엣지별 판정 */
  edges: EdgeExecution[]
  info: UnreachableInfo[]
}

export type ExecutionAnalysis = StructureFailure | ExecutionReport

/**
 * ASSUMPTION(v0): 도메인별 지연 단위. 단위 간 변환(샘플↔프레임 등)은 하지 않으며,
 * 포트 도메인과 다른 단위는 그대로 delay-unit-mismatch다.
 */
export const DELAY_UNIT_BY_DOMAIN: Readonly<Record<PortDomain, DelayUnit>> = {
  audio: 'samples',
  image: 'frames',
  control: 'control-ticks',
  event: 'event-ticks',
  state: 'control-ticks',
}

/** 정책별 허용 도메인(audio-sum = AUDIO-MIX-Q 2026-11-05 · image-layers = IMAGE-LAYERS-01 2026-11-16). */
export const COMBINE_POLICY_DOMAIN: Readonly<Record<CombinePolicy, PortDomain>> = {
  'control-sum': 'control',
  'control-max': 'control',
  'control-priority': 'control',
  'event-merge': 'event',
  'audio-sum': 'audio',
  'image-layers': 'image',
}

export function isCombinePolicyCompatible(policy: CombinePolicy, domain: PortDomain): boolean {
  return COMBINE_POLICY_DOMAIN[policy] === domain
}

// ── 결합 helper (순수) ─────────────────────────────────────────────

export interface TimedEvent<T = unknown> {
  readonly timestamp: number
  readonly value: T
}

export type CombineErrorCode =
  | 'no-input'
  | 'combine-policy-required'
  | 'combine-policy-incompatible'
  | 'invalid-number'
  | 'invalid-timestamp'

export interface CombineFailure {
  ok: false
  code: CombineErrorCode
  message: string
}

export type CombineResult<T> = { ok: true; value: T } | CombineFailure

const fail = (code: CombineErrorCode, message: string): CombineFailure => ({ ok: false, code, message })

function policyFailure(domain: PortDomain, policy: CombinePolicy | undefined, count: number): CombineFailure | undefined {
  if (count === 0) return fail('no-input', `${domain}: 결합할 입력이 없음`)
  if (policy !== undefined && !isCombinePolicyCompatible(policy, domain)) {
    return fail('combine-policy-incompatible', `${domain} 입력에는 '${policy}' 정책을 쓸 수 없음`)
  }
  if (policy === undefined && count >= 2) {
    return fail('combine-policy-required', `${domain} 입력 ${count}개에 결합 정책이 없음`)
  }
  return undefined
}

/**
 * control 입력 결합. 입력 1개는 정책 없이 그대로 통과하고, 2개 이상은 'control-sum'으로 입력 순서대로 더한다('control-max' = 가장 큰 값 · 'control-priority' = 첫 입력).
 * NaN/Infinity 입력이나 유한하지 않은 합은 거부한다(clamp·대체값 없음).
 */
export function combineControl(values: readonly number[], policy?: CombinePolicy): CombineResult<number> {
  const policyError = policyFailure('control', policy, values.length)
  if (policyError) return policyError
  let sum: number | undefined
  for (const [i, v] of values.entries()) {
    if (!Number.isFinite(v)) return fail('invalid-number', `control 입력 ${i}: 유한한 수가 아님 (${v})`)
    sum = sum === undefined ? v : policy === 'control-max' ? Math.max(sum, v) : policy === 'control-priority' ? sum : sum + v
  }
  if (sum === undefined || !Number.isFinite(sum)) return fail('invalid-number', 'control 합이 유한한 수가 아님')
  return { ok: true, value: sum }
}

/**
 * event 입력 결합. 입력 1개는 정책 없이 순서 변경 없이 통과한다.
 * 2개 이상은 'event-merge'로 timestamp 오름차순 안정 정렬한다: 같은 timestamp는 입력(엣지) 순서,
 * 같은 입력 안에서는 원래 순서를 유지한다. timestamp가 유한한 수가 아니면 거부한다. 입력은 변경하지 않는다.
 */
export function mergeEvents<T>(
  streams: readonly (readonly TimedEvent<T>[])[],
  policy?: CombinePolicy,
): CombineResult<TimedEvent<T>[]> {
  const policyError = policyFailure('event', policy, streams.length)
  if (policyError) return policyError
  const tagged: { event: TimedEvent<T>; seq: number }[] = []
  for (const [s, stream] of streams.entries()) {
    for (const [i, event] of stream.entries()) {
      if (!Number.isFinite(event.timestamp)) {
        return fail('invalid-timestamp', `event 입력 ${s}의 ${i}번째: timestamp가 유한한 수가 아님`)
      }
      tagged.push({ event, seq: tagged.length })
    }
  }
  if (streams.length > 1) tagged.sort((a, b) => a.event.timestamp - b.event.timestamp || a.seq - b.seq)
  return { ok: true, value: tagged.map((t) => t.event) }
}

// ── 즉시 의존 그래프 G0 ────────────────────────────────────────────

interface Slot {
  /** G0 정점 번호. (노드 ID, 포트 ID)를 중첩 Map으로 찾으므로 문자열 구분자 충돌이 없다. */
  index: number
  port: Port
}

interface Link {
  edgeId: EdgeId
  source: Slot
  target: Slot
  sourceNode: NodeId
  targetNode: NodeId
}

interface ImmediateGraph {
  adjacency: number[][]
  links: Link[]
  delayIssues: ReadonlyMap<NodeId, readonly BlockReason[]>
}

/**
 * kind 'delay' 노드가 유효한 시간 경계인지 검사한다. 비어 있으면 유효.
 * 다른 kind는 이름·delay 메타데이터와 무관하게 시간 경계로 보지 않는다(검사 대상 아님).
 */
function delayIssuesOf(node: GraphNode): BlockReason[] {
  if (node.kind !== 'delay') return []
  const found = new Set<BlockReason>()
  const spec = node.delay
  if (spec === undefined || !Number.isInteger(spec.amount) || spec.amount < 1) found.add('invalid-delay')
  // Delay가 즉시 통과를 선언하면 스스로 경계가 아니라고 말하는 것이므로 모순이다.
  if (node.feedthrough !== undefined && node.feedthrough.length > 0) found.add('invalid-delay')
  const domain = node.ports[0]?.domain
  if (node.ports.some((p) => p.domain !== domain)) {
    found.add('delay-unit-mismatch')
  } else if (spec !== undefined && domain !== undefined && DELAY_UNIT_BY_DOMAIN[domain] !== spec.unit) {
    found.add('delay-unit-mismatch')
  }
  return inOrder(found)
}

/** 같은 시각의 입력→출력 의존 쌍. 유효한 Delay만 끊고, 선언이 없거나 무효한 Delay는 모든 입력→모든 출력. */
function immediatePairs(node: GraphNode, validDelay: boolean): readonly (readonly [PortId, PortId])[] {
  if (node.kind === 'delay') {
    if (validDelay) return []
  } else if (node.feedthrough !== undefined) {
    return node.feedthrough
  }
  const inputs = node.ports.filter((p) => p.direction === 'in')
  const outputs = node.ports.filter((p) => p.direction === 'out')
  return inputs.flatMap((i) => outputs.map((o) => [i.id, o.id] as const))
}

function buildImmediateGraph(composition: Composition): ImmediateGraph {
  const slots = new Map<NodeId, Map<PortId, Slot>>()
  const delayIssues = new Map<NodeId, readonly BlockReason[]>()
  const adjacency: number[][] = []

  for (const nodeId of composition.nodeOrder) {
    const node = composition.nodes[nodeId]
    if (!node) continue
    const ports = new Map<PortId, Slot>()
    for (const port of node.ports) {
      ports.set(port.id, { index: adjacency.length, port })
      adjacency.push([])
    }
    slots.set(nodeId, ports)
    const issues = delayIssuesOf(node)
    delayIssues.set(nodeId, issues)
    for (const [from, to] of immediatePairs(node, issues.length === 0)) {
      const a = ports.get(from)
      const b = ports.get(to)
      if (a && b) adjacency[a.index]?.push(b.index)
    }
  }

  const slotOf = (endpoint: Endpoint): Slot | undefined => slots.get(endpoint.nodeId)?.get(endpoint.portId)
  const links: Link[] = []
  for (const edgeId of composition.edgeOrder) {
    const edge = composition.edges[edgeId]
    if (!edge) continue
    const source = slotOf(edge.source)
    const target = slotOf(edge.target)
    if (!source || !target) continue // validateStructure가 이미 보장한다
    adjacency[source.index]?.push(target.index)
    links.push({ edgeId, source, target, sourceNode: edge.source.nodeId, targetNode: edge.target.nodeId })
  }
  return { adjacency, links, delayIssues }
}

/** 반복형 Tarjan SCC. 재귀가 없어 긴 체인·큰 순환에서도 호출 스택이 넘치지 않는다. 반환: 정점별 SCC 번호. */
function componentIds(adjacency: readonly (readonly number[])[]): number[] {
  const n = adjacency.length
  const order = new Array<number>(n).fill(-1)
  const low = new Array<number>(n).fill(-1)
  const component = new Array<number>(n).fill(-1)
  const cursor = new Array<number>(n).fill(0)
  const onStack = new Array<boolean>(n).fill(false)
  const stack: number[] = []
  const path: number[] = []
  const get = (values: readonly number[], i: number): number => values[i] ?? -1
  let counter = 0
  let count = 0

  const enter = (v: number): void => {
    order[v] = counter
    low[v] = counter
    counter++
    onStack[v] = true
    stack.push(v)
    path.push(v)
  }

  for (let root = 0; root < n; root++) {
    if (get(order, root) !== -1) continue
    enter(root)
    while (path.length > 0) {
      const v = get(path, path.length - 1)
      const next = adjacency[v] ?? []
      const i = get(cursor, v)
      if (i < next.length) {
        cursor[v] = i + 1
        const w = get(next, i)
        if (get(order, w) === -1) enter(w)
        else if (onStack[w] === true) low[v] = Math.min(get(low, v), get(order, w))
        continue
      }
      path.pop()
      if (get(low, v) === get(order, v)) {
        for (;;) {
          const w = stack.pop()
          if (w === undefined) break
          onStack[w] = false
          component[w] = count
          if (w === v) break
        }
        count++
      }
      if (path.length > 0) {
        const parent = get(path, path.length - 1)
        low[parent] = Math.min(get(low, parent), get(low, v))
      }
    }
  }
  return component
}

function edgeReasons(
  link: Link,
  delayIssues: ImmediateGraph['delayIssues'],
  component: readonly number[],
  fanIn: number,
): BlockReason[] {
  const found = new Set<BlockReason>()
  // 같은 SCC = 목표에서 출발점으로 돌아오는 즉시 경로가 있음 = 이 엣지가 0-지연 루프 위에 있음
  if (component[link.source.index] === component[link.target.index]) found.add('zero-delay-cycle')
  if (link.source.port.domain !== link.target.port.domain) found.add('domain-mismatch')
  if (unitRelation(link.source.port.unit, link.target.port.unit).kind === 'mismatch') found.add('unit-mismatch')
  if (link.source.port.shape !== undefined && link.target.port.shape !== undefined && link.source.port.shape !== link.target.port.shape) found.add('shape-mismatch')
  for (const reason of delayIssues.get(link.sourceNode) ?? []) found.add(reason)
  for (const reason of delayIssues.get(link.targetNode) ?? []) found.add(reason)
  const { domain, combine } = link.target.port
  if (combine !== undefined) {
    if (!isCombinePolicyCompatible(combine, domain)) found.add('combine-policy-incompatible')
  } else if (fanIn >= 2) {
    found.add('combine-policy-required')
  }
  return inOrder(found)
}

/** output 노드에서 엣지를 거꾸로 따라가 닿지 않는 노드(정보성). 지연·차단 여부와 무관한 경로 존재만 본다. */
function unreachableInfo(composition: Composition): UnreachableInfo[] {
  const upstream = new Map<NodeId, NodeId[]>()
  for (const edgeId of composition.edgeOrder) {
    const edge = composition.edges[edgeId]
    if (!edge) continue
    const list = upstream.get(edge.target.nodeId)
    if (list) list.push(edge.source.nodeId)
    else upstream.set(edge.target.nodeId, [edge.source.nodeId])
  }
  const reached = new Set(composition.nodeOrder.filter((id) => composition.nodes[id]?.kind === 'output'))
  const queue = [...reached]
  for (let i = 0; i < queue.length; i++) {
    for (const prev of upstream.get(queue[i] ?? '') ?? []) {
      if (reached.has(prev)) continue
      reached.add(prev)
      queue.push(prev)
    }
  }
  return composition.nodeOrder
    .filter((id) => !reached.has(id))
    .map(
      (nodeId): UnreachableInfo => ({
        code: 'unreachable',
        nodeId,
        message: `노드 ${nodeId}: output(Result)까지 가는 경로가 없음 (정보)`,
      }),
    )
}

/**
 * 구조적 실행 가능성 분석. 먼저 validateStructure를 수행하고, 실패하면 그 issue를 그대로 반환한다.
 *
 * 0-지연 순환: G0(정점 = (노드, 포트), 간선 = 연결 out→in + 즉시 의존 in→out)의 같은 SCC에 양끝이 있는
 * 연결 엣지만 blocked. 노드 단위 SCC 전체를 막지 않는다(A→B→A + A→Delay→A에서 Delay 경로는 executable).
 * 무효한 Delay는 시간 경계가 되지 못하므로 즉시 의존을 보수적으로 유지하고, 그 노드에 닿은 엣지를 막는다.
 */
/**
 * PERF-GRAPH-01: 얼린 구성(작품 기록 — 바뀔 수 없음)이면 같은 객체에 같은 답을 기억해 돌려준다(답도 얼림 — 고쳐 쓰지 못하게).
 * 노드를 끄는 한 걸음(node.move)은 구성을 그대로 두므로(배치만 바뀜) 거래·구조 화면·소리 계산이 매번 다시 판정하지 않는다.
 */
const analyzed = new WeakMap<Composition, ExecutionAnalysis>()
/**
 * Q-PERF-3(11-25 '코드로'): 값만 바뀐 거래(param.set·끌기 등 — 연결·순서·노드마다 종류·포트·즉시 통과·지연 객체가 그대로)는 실행 분석이 같다.
 * 분석이 읽는 것이 그것뿐이고(buildImmediateGraph·edgeReasons·unreachableInfo), 값은 구조 검사(validateStructure)로만 들어온다 → 구조 검사가 깨끗하면 앞 판의 답을 그대로.
 * 얼린 구성끼리만(작품 기록이 만든 것 — 제자리에서 안 바뀜). 전: 1000노드 거래 한 번마다 실행 분석 전체(거래 시간의 약 33%).
 */
let lastAnalyzed: { c: Composition; r: ExecutionAnalysis } | null = null
function sameExecStructure(a: Composition, b: Composition): boolean {
  if (a.edges !== b.edges || a.edgeOrder !== b.edgeOrder || a.nodeOrder !== b.nodeOrder) return false
  for (const id of b.nodeOrder) { const x = a.nodes[id], y = b.nodes[id]; if (x === y) continue; if (!x || !y || x.kind !== y.kind || x.ports !== y.ports || x.feedthrough !== y.feedthrough || x.delay !== y.delay) return false }
  return Object.keys(a.nodes).length === Object.keys(b.nodes).length
}
export function analyzeExecution(composition: Composition): ExecutionAnalysis {
  const hit = analyzed.get(composition)
  if (hit) return hit
  const frozen = isFrozenComposition(composition)
  if (frozen && lastAnalyzed?.r.ok && sameExecStructure(lastAnalyzed.c, composition) && validateStructure(composition).length === 0) {
    const r = lastAnalyzed.r; analyzed.set(composition, r); lastAnalyzed = { c: composition, r }; return r
  }
  const r = analyzeFresh(composition)
  if (!frozen) return r
  const f = freeze(r, true); analyzed.set(composition, f); lastAnalyzed = { c: composition, r: f }; return f
}
function analyzeFresh(composition: Composition): ExecutionAnalysis {
  const structureIssues = validateStructure(composition)
  if (structureIssues.length > 0) return { label: EXECUTION_LABEL, ok: false, structureIssues }

  const graph = buildImmediateGraph(composition)
  const component = componentIds(graph.adjacency)
  const incoming = new Map<number, number>()
  for (const { target } of graph.links) incoming.set(target.index, (incoming.get(target.index) ?? 0) + 1)

  const edges = graph.links.map((link): EdgeExecution => {
    const reasons = edgeReasons(link, graph.delayIssues, component, incoming.get(link.target.index) ?? 0)
    return { edgeId: link.edgeId, status: reasons.length > 0 ? 'blocked' : 'executable', reasons }
  })
  return {
    label: EXECUTION_LABEL,
    ok: true,
    executable: edges.every((e) => e.status === 'executable'),
    edges,
    info: unreachableInfo(composition),
  }
}
