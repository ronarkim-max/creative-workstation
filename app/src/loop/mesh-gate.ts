/**
 * #119-C(GitHub #119 C절, 사용자 요청 2026-11-21) "분기(한 출력→여러 입력), 합류(여러 출력→한 입력), 변환(단위·곡선·샘플홀드), 조건/게이트,
 * 여러 앱을 거친 되먹임을 기존 타입·그래프 매핑·지연 검증에서 다룬다. 합류에는 sum/max/priority 등 의도한 정책을 직접 정하게 한다.
 * 즉시 되먹임은 기존 순환 판정으로 차단하고, 사용자가 Delay를 둔 루프는 그 지연대로 실행한다."
 *
 * 새 엔진이 아니라 작품 그래프의 노드 둘(기존 형식 그대로 — 새 저장 칸 없음):
 *  - 게이트: kind 'mapper' + 태그 'gate' · 입력 in(값)·open(열림) · 값 threshold(문턱, 사람이 고침). open > 문턱이면 in을 통과.
 *    그물(loop/mesh-eval.ts)에서는 닫히면 그 길이 **쉼**(아무것도 안 보냄 — 0을 보내지 않음). 소리 조절(control-graph)에서는 0.
 *  - 지연: 기존 kind 'delay'(control-ticks · 1틱 = 1/30초 — control-graph CONTROL_TICK_S). 그물은 받은 값의 시각 기록에서 그만큼 앞의 값을 읽음.
 * 바꾸기는 기존 명령(param.set · node.remove/node.add 한 거래 = 실행 취소 한 칸 — replaceNodeOps).
 */
import type { CombinePolicy, GraphNode, NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'

export const GATE_TAG = 'gate'
export const GATE_OPEN = 'open'
export const isGateNode = (n: GraphNode | undefined): boolean => !!n && n.kind === 'mapper' && !!n.tags?.includes(GATE_TAG)
export const gateThreshold = (n: GraphNode): number => { const v = n.params.find((x) => x.id === 'threshold')?.base; return typeof v === 'number' && Number.isFinite(v) ? v : 0.5 }
export const gateOpen = (n: GraphNode, open: number): boolean => Number.isFinite(open) && open > gateThreshold(n)

export function gateNode(id: NodeId = 'node-gate'): GraphNode {
  return { id, kind: 'mapper', label: '게이트(열림 입력이 문턱보다 크면 통과)', mock: false, effects: ['pure'], tags: [GATE_TAG],
    ports: [{ id: 'in', label: '값', direction: 'in', domain: 'control', accepts: 'single' }, { id: GATE_OPEN, label: '열림', direction: 'in', domain: 'control', accepts: 'single' },
      { id: 'out', label: '값', direction: 'out', domain: 'control' }],
    params: [{ id: 'threshold', label: '문턱(열림이 이보다 크면 통과)', base: 0.5, min: -10, max: 10 }], feedthrough: [['in', 'out'], [GATE_OPEN, 'out']] }
}

/** 1틱 = 1/30초(control-graph CONTROL_TICK_S와 같음 — 순환 import를 피해 숫자로) */
export const TICK_MS = 1000 / 30
export const MAX_DELAY_TICKS = 300 // 10초(그물 값 기록 길이 HISTORY_S와 같음)
export function delayNode(id: NodeId = 'node-delay', ticks = 15): GraphNode {
  return { id, kind: 'delay', label: '지연(의도한 시간만큼 늦게)', mock: false, effects: ['stateful'],
    ports: [{ id: 'in', label: 'In', direction: 'in', domain: 'control', accepts: 'single' }, { id: 'out', label: 'Out', direction: 'out', domain: 'control' }],
    params: [], feedthrough: [], delay: { amount: clampTicks(ticks), unit: 'control-ticks' } }
}
export const clampTicks = (t: number) => Math.max(1, Math.min(MAX_DELAY_TICKS, Math.round(Number.isFinite(t) ? t : 1)))
export const ticksToMs = (t: number) => t * TICK_MS
export const msToTicks = (ms: number) => clampTicks(ms / TICK_MS)

/**
 * 노드 하나를 바꾼 모양으로 — 기존 명령만(node.remove → 같은 id·같은 자리 node.add → 그 노드의 선 그대로 edge.connect) 한 묶음 = 실행 취소 한 칸.
 * (mesh-resolve repickOps와 같은 꼴. commands.ts에 새 명령을 더하지 않음)
 */
export function replaceNodeOps(p: Project, next: GraphNode): Op[] | null {
  const n = p.composition.nodes[next.id]
  if (!n) return null
  const edges = p.composition.edgeOrder.map((id) => p.composition.edges[id]!).filter((e) => e.source.nodeId === next.id || e.target.nodeId === next.id)
  return [{ type: 'node.remove', args: { nodeId: next.id } }, { type: 'node.add', args: { node: structuredClone(next), position: p.layout.nodes[next.id] ?? { x: 0, y: 0 } } },
    ...edges.map((edge) => ({ type: 'edge.connect' as const, args: { edge: structuredClone(edge) } }))]
}
/** 지연 노드의 길이(틱)를 바꿈 */
export function setDelayOps(p: Project, id: NodeId, ticks: number): Op[] | null {
  const n = p.composition.nodes[id]
  if (n?.kind !== 'delay' || n.delay?.unit !== 'control-ticks') return null
  return replaceNodeOps(p, { ...structuredClone(n), delay: { amount: clampTicks(ticks), unit: 'control-ticks' } })
}
export const MERGE_POLICIES: readonly { id: CombinePolicy; label: string; why: string }[] = [
  { id: 'control-sum', label: '더하기', why: '들어온 값을 모두 더함 — 하나라도 값이 안 오면 쉼' },
  { id: 'control-max', label: '가장 큰 값', why: '들어온 값 중 가장 큰 것 — 하나라도 값이 안 오면 쉼(닫힌 게이트 길은 뺌)' },
  { id: 'control-priority', label: '우선순위(연결 순서)', why: '먼저 이은 연결부터 — 값이 안 오거나 게이트가 닫힌 연결은 건너뛰고 다음 것' },
]
/** 입력 포트의 합치기 정책을 바꿈(그 포트가 여러 연결을 받는 control 입력일 때만) */
export function setMergeOps(p: Project, id: NodeId, port: string, policy: CombinePolicy): Op[] | null {
  const n = p.composition.nodes[id], q = n?.ports.find((x) => x.id === port)
  if (!n || !q || q.direction !== 'in' || q.domain !== 'control' || q.accepts !== 'multi' || !MERGE_POLICIES.some((m) => m.id === policy)) return null
  const next = structuredClone(n)
  next.ports = next.ports.map((x) => (x.id === port && x.direction === 'in' ? { ...x, combine: policy } : x))
  return replaceNodeOps(p, next)
}
/**
 * 보내기 바로 앞(들어오는 연결 하나 사이)에 게이트·지연을 끼움: node.add + edge.disconnect + edge.connect 둘 = 한 거래(실행 취소 한 칸).
 * 들어오는 연결이 하나가 아니면(합류) null + 이유 — 어느 연결에 끼울지 앱이 고르지 않음(구조에서 그 연결에).
 */
export function insertBeforeOps(p: Project, target: NodeId, what: 'gate' | 'delay', id: NodeId): { ops: Op[] } | { why: string } {
  const c = p.composition, es = c.edgeOrder.map((e) => c.edges[e]!).filter((e) => e.target.nodeId === target && e.target.portId === 'in')
  if (es.length !== 1) return { why: es.length ? `연결 ${es.length}개가 합류해요 — 어느 연결에 끼울지 구조에서 그 연결을 골라 끼우세요` : '들어오는 연결이 없어요' }
  const e = es[0]!, a = p.layout.nodes[e.source.nodeId] ?? { x: 0, y: 0 }, b = p.layout.nodes[target] ?? { x: 0, y: 0 }
  const n = what === 'gate' ? gateNode(id) : delayNode(id)
  return { ops: [
    { type: 'node.add', args: { node: n, position: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 40 } } },
    { type: 'edge.disconnect', args: { edgeId: e.id } },
    { type: 'edge.connect', args: { edge: { id: `${id}-in`, source: e.source, target: { nodeId: id, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: `${id}-out`, source: { nodeId: id, portId: 'out' }, target: e.target } } },
  ] }
}
/** 이 보내기 위쪽(연결대로)의 게이트·지연 노드 — 판에서 열림·길이를 보이고 고치려고 */
export function upstreamControls(p: Project, id: NodeId): NodeId[] {
  const c = p.composition, seen = new Set<NodeId>(), out: NodeId[] = []
  const walk = (at: NodeId) => { for (const e of c.edgeOrder.map((x) => c.edges[x]!)) if (e.target.nodeId === at && !seen.has(e.source.nodeId)) { seen.add(e.source.nodeId); const n = c.nodes[e.source.nodeId]; if (isGateNode(n) || n?.kind === 'delay') out.push(n!.id); if (n && !n.effects?.includes('external-read')) walk(n.id) } }
  walk(id)
  return out
}
