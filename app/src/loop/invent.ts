/**
 * CW-508 화면 쪽: 역발명 후보(inverse.ts)를 **실제 노드**로 — 사람이 고른 후보 하나를 작품 구조에 새 노드로 넣는다(연결은 사람이).
 *  - 겹친 사인 바람 → Sensor/Noise(seed·rate) → 식 노드(x × 크기 + 위치)
 *  - 입자 무리 정렬도 → 실제 입자 시뮬레이션(결합·잡음) → 식 노드(정렬도 × 크기 + 위치)
 * 식 노드의 크기·위치는 후보를 맞출 때 쓴 값 그대로(숨기지 않음, 사람이 고칠 수 있음). 원래 원리라고 이름 붙이지 않는다("후보").
 */
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import type { Candidate } from './inverse.ts'
import { exprNode, template } from './templates.ts'

const r4 = (v: number) => Math.round(v * 10000) / 10000
export function candidateOps(p: Project, c: Candidate, makeId: () => string = () => crypto.randomUUID()): Op[] | null {
  if (c.kind !== 'reconstruction') return null
  const ys = p.composition.nodeOrder.map((id) => p.layout.nodes[id]?.y ?? 0), y = (ys.length ? Math.max(...ys) : 0) + 180
  const src = template(c.principle === 'flocking' ? 'sim' : 'source'), srcId = makeId(), exprId = makeId()
  src.id = srcId; src.label = `${c.principle === 'flocking' ? '입자 무리' : '겹친 사인'} 후보`
  const set = (k: string, v: number) => { const q = src.params.find((x) => x.id === k); if (q) q.base = Math.min(q.max, Math.max(q.min, v)) }
  if (c.principle === 'flocking') { set('coupling', c.params.coupling!); set('noise', c.params.noise!) } else { set('seed', c.params.seed!); set('rate', c.params.rate!) }
  const ex = exprNode(exprId, `x * ${r4(c.params.gain ?? 1)} + ${r4(c.params.offset ?? 0)}`); ex.label = '후보 크기 맞춤(식)'
  return [
    { type: 'node.add', args: { node: src, position: { x: 80, y } } },
    { type: 'node.add', args: { node: ex, position: { x: 340, y } } },
    { type: 'edge.connect', args: { edge: { id: makeId(), source: { nodeId: srcId, portId: c.principle === 'flocking' ? 'coherence' : 'out' }, target: { nodeId: exprId, portId: 'in' } } } },
  ]
}
