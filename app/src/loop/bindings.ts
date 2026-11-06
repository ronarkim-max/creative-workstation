/**
 * CW-604 조각을 다른 작품에 꽂을 때 — 잘린 입력(Closure.sockets)마다 **이을 수 있는 곳**을 찾는다(마법사가 아니라 후보 목록).
 * 규칙: 같은 분야(domain)의 출력 포트만. 단위는 TYPE-01대로 — 같음 > 모름(막지 않음) > 변환 배율(값이 바뀜을 말함) · 차원이 다르면 빼고 이유.
 * 원래 이어져 있던 노드와 이름이 같은 것이 있으면 맨 앞(원래 경로에 묶지 않고, 이름은 힌트일 뿐). 없으면 "이을 곳 없음 — 0으로 돌아감".
 */
import type { NodeId, Project } from '../model/types.ts'
import { unitRelation } from '../model/units.ts'
import type { Closure, Socket } from './closure.ts'

export interface BindCandidate { nodeId: NodeId; portId: string; label: string; unit: 'same' | 'unknown' | 'convert'; factor?: number; sameName: boolean }
export interface SocketBinding { socket: Socket; candidates: BindCandidate[]; excluded: { nodeId: NodeId; portId: string; why: string }[]; note: string }

export function suggestBindings(c: Pick<Closure, 'sockets'>, target: Project, exclude: ReadonlySet<NodeId> = new Set()): SocketBinding[] {
  const { nodes, nodeOrder } = target.composition
  return c.sockets.map((socket) => {
    const candidates: BindCandidate[] = [], excluded: SocketBinding['excluded'] = []
    for (const id of nodeOrder) {
      if (exclude.has(id)) continue
      const n = nodes[id]!
      for (const port of n.ports) {
        if (port.direction !== 'out' || port.domain !== socket.domain) continue
        const rel = unitRelation(port.unit, socket.unit)
        if (rel.kind === 'mismatch') { excluded.push({ nodeId: id, portId: port.id, why: `단위가 달라요(${port.unit} ↔ ${socket.unit})` }); continue }
        candidates.push({ nodeId: id, portId: port.id, label: `${n.label} · ${port.label}`, unit: rel.kind === 'same' ? 'same' : rel.kind === 'convert' ? 'convert' : 'unknown', ...(rel.kind === 'convert' ? { factor: rel.factor } : {}), sameName: n.label === socket.from })
      }
    }
    const rank = (x: BindCandidate) => (x.sameName ? 0 : 10) + (x.unit === 'same' ? 0 : x.unit === 'unknown' ? 1 : 2)
    candidates.sort((a, b) => rank(a) - rank(b))
    return { socket, candidates, excluded, note: candidates.length ? `${socket.label}: 이을 수 있는 곳 ${candidates.length}개` : `${socket.label}: 이을 곳이 없어요 — 이어지기 전까지 0으로 돌아가요` }
  })
}
