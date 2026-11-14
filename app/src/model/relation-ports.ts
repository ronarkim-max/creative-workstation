/**
 * PD-08 관계 잇기 단자(domain 'state') — 한 출처. 입자 시뮬레이션·결합 발진기 템플릿이 이 정의를 쓰고,
 * 이 단자가 생기기 전에 저장한 작품의 같은 종류 노드는 **사람이 그 단자에 이을 때** 연결 명령이 단자를 함께 더한다
 * (열기만 해서는 작품을 바꾸지 않음 · 같은 실행 취소 한 칸).
 */
import type { GraphNode, Port } from './types.ts'

export const SIM_RELATION_PORTS: readonly Port[] = [
  { id: 'neighbors', label: 'Neighbors (관계)', direction: 'out', domain: 'state', tags: ['이웃 그래프'] },
  { id: 'steer', label: 'Steer ← 위상들', direction: 'in', domain: 'state', accepts: 'single' },
]
export const OSC_RELATION_PORTS: readonly Port[] = [
  { id: 'topology', label: 'Topology ← 이웃 그래프', direction: 'in', domain: 'state', accepts: 'single' },
  { id: 'phases', label: 'Phases (상태)', direction: 'out', domain: 'state' },
]
const has = (n: GraphNode, param: string, port: string) => n.params.some((p) => p.id === param) && n.ports.some((p) => p.id === port)
/** 이 노드 종류에 원래 있어야 할 관계 단자인데 옛 작품이라 빠져 있으면 그 정의(없으면 undefined) */
export function missingRelationPort(n: GraphNode, portId: string): Port | undefined {
  if (n.ports.some((p) => p.id === portId)) return undefined
  const list = n.kind === 'visual' && !n.mock && has(n, 'coupling', 'coherence') ? SIM_RELATION_PORTS : n.kind === 'source' && !n.mock && has(n, 'spread', 'order') ? OSC_RELATION_PORTS : []
  return list.find((p) => p.id === portId)
}
