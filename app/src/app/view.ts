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

/**
 * Q-06 (품질 감사 P1) 최소 수정: 결과 화면이 실제로 읽는 노드와 그 방식. 여기 없는 노드는 구조에 있어도 결과에 반영되지 않는다
 * (지어서 반영하지 않음 — 구조 화면에 "결과에 아직 반영 안 됨"으로 보인다).
 *  - 'fixed': MOCK 결과가 고정된 노드 이름으로 값을 읽음(연결과 상관없이)
 *  - 'wired': 연결대로 읽음(결과에 이어진 FM 소리 노드와 그 조절 Mapper, 3D 물체, 꽂은 움직임)
 */
export function resultCoverage(project: Project): Map<NodeId, 'fixed' | 'wired'> {
  const { nodes, edges, edgeOrder, nodeOrder } = project.composition
  const out = new Map<NodeId, 'fixed' | 'wired'>()
  for (const id of ['node-sensor-noise', 'node-mapper', 'node-particle-motion']) if (nodes[id]) out.set(id, 'fixed')
  for (const id of nodeOrder) {
    const n = nodes[id]
    if (n?.kind === 'output') out.set(id, 'wired')
    if (n?.kind === 'visual' && n.ports.some((p) => p.id === 'motion') && n.params.some((p) => p.id === 'spin')) out.set(id, 'wired') // 3D 물체(MOCK이 모두 그림)
  }
  // 결과의 소리 입력에 바로 이어진 FM 노드 + 그 조절 입력 Mapper(실제 소리 엔진이 연결대로 읽음)
  for (const eid of edgeOrder) {
    const e = edges[eid]; const t = e && nodes[e.target.nodeId], s = e && nodes[e.source.nodeId]
    if (!e || t?.kind !== 'output' || s?.kind !== 'audio' || !s.params.some((p) => p.id === 'carrier')) continue
    out.set(s.id, 'wired')
    for (const mid of edgeOrder) { const m = edges[mid]; if (m && m.target.nodeId === s.id && m.target.portId === 'mod' && nodes[m.source.nodeId]?.kind === 'mapper') out.set(m.source.nodeId, 'wired') }
  }
  // 반영되는 노드에 꽂은 움직임 조각
  for (const eid of edgeOrder) {
    const e = edges[eid]
    if (e && e.target.portId === 'motion' && out.has(e.target.nodeId) && nodes[e.source.nodeId]) out.set(e.source.nodeId, 'wired')
  }
  return out
}
