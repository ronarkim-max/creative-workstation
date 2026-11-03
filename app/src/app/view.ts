import type { EdgeId, NodeId, Project } from '../model/types.ts'

export interface MockResult {
  amount: number
  speed: number
  count: number
  audioLevel: number
  carrier: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** 안정 노드 ID + 파라미터 ID로 base 값을 읽는다. 노드/파라미터가 없거나 비정상 값이면 fallback. */
const base = (project: Project, nodeId: NodeId, paramId: string, fallback: number): number => {
  const v = project.composition.nodes[nodeId]?.params.find((p) => p.id === paramId)?.base
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

export function resultProducer(kind: 'particles' | 'audio'): string {
  return kind === 'particles' ? 'node-particle-motion' : 'node-audio-fm'
}

/** MOCK 시각화 값만 계산한다. 실제 오디오/DSP가 아니다. */
export function deriveMock(project: Project): MockResult {
  const amount = clamp(base(project, 'node-mapper', 'amount', 0), 0, 1)
  const offset = clamp(base(project, 'node-mapper', 'offset', 0), -1, 1)
  const smoothing = clamp(base(project, 'node-mapper', 'smoothing', 0), 0, 1)
  // mock math: control = clamp(amount + offset, 0, 1) * (1 - 0.5*smoothing); speed = baseSpeed*(0.25 + 1.5*control); audioLevel = control
  const control = clamp(amount + offset, 0, 1) * (1 - 0.5 * smoothing)
  const baseSpeed = clamp(base(project, 'node-particle-motion', 'speed', 1), 0, 5)
  return {
    amount: control,
    speed: clamp(baseSpeed * (0.25 + 1.5 * control), 0, 5),
    count: Math.round(clamp(base(project, 'node-particle-motion', 'count', 400), 10, 2000)),
    audioLevel: clamp(control, 0, 1),
    carrier: clamp(base(project, 'node-audio-fm', 'carrier', 220), 20, 2000),
  }
}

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
