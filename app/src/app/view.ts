import type { EdgeId, NodeId, Project } from '../model/types.ts'
import { plan, type Plan } from '../loop/plan.ts'

export { ORBIT_NODE, orbitOnResult, orbitSpeedAt, deriveOrbit, type OrbitResult } from '../loop/orbit.ts'

/** 실제 그래프 역방향 탐색. 시작 노드 포함, 순서는 nodeOrder/edgeOrder 기준(결정적), 방문 집합으로 순환 종료. */
export function upstream(project: Project, nodeId: string): { nodeIds: string[]; edgeIds: string[] } {
  const { nodes, edges, edgeOrder, nodeOrder } = project.composition
  if (!nodes[nodeId]) return { nodeIds: [], edgeIds: [] }
  const seen = new Set<NodeId>([nodeId])
  const usedEdges = new Set<EdgeId>()
  const queue: NodeId[] = [nodeId]
  while (queue.length > 0) {
    const cur = queue.shift() as NodeId
    for (const eid of edgeOrder) {
      const e = edges[eid]
      if (!e || e.target.nodeId !== cur || !nodes[e.source.nodeId]) continue
      usedEdges.add(eid)
      if (!seen.has(e.source.nodeId)) {
        seen.add(e.source.nodeId)
        queue.push(e.source.nodeId)
      }
    }
  }
  return {
    nodeIds: [nodeId, ...nodeOrder.filter((id) => id !== nodeId && seen.has(id))],
    edgeIds: edgeOrder.filter((id) => usedEdges.has(id)),
  }
}

/**
 * Q-06 (품질 감사 P1): 결과 화면이 실제로 읽는 노드. 여기 없는 노드는 구조에 있어도 결과에 반영되지 않는다
 * (구조 화면에 "결과에 아직 반영 안 됨"으로 보인다). 계산은 UCR-DESIGN-01의 `plan`(GUI·CLI 공통) 하나.
 * MOCK-REMOVE-01: 전에는 'fixed'(고정 이름으로 읽음)도 있었다 — 이제 모두 연결대로('wired').
 */
export function resultCoverage(project: Project): Map<NodeId, 'wired'> { return coverageOf(plan(project)) }
/** 이미 만든 실행 계획에서(구조 화면이 plan을 한 번만 돌리고 같이 씀 — PERF-GRAPH-01) */
export function coverageOf(pl: Plan): Map<NodeId, 'wired'> {
  const out = new Map<NodeId, 'wired'>()
  for (const n of pl.nodes) if (n.origin === 'graph' && n.executors.length > 0) out.set(n.id, 'wired')
  return out
}
