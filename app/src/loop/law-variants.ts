/**
 * CW-802 원리 수준의 자유 실험 — 값만 흔든 후보 1개 + **계산 법칙 자체가 다른** 후보 3개를 원래 작품의 복사본(버전)으로.
 * 고르는 기준(점수·취향) 없음: 실행할 수 없는 후보도 이유와 함께 남긴다. 후보마다 "무엇이 달라졌나"(구조 diff 종류)를 명령에서 계산한다.
 *   values : 지금 노드들의 값만 범위 안에서 흔듦(구조 같음)
 *   law    : 식 노드를 끼워 법칙을 바꿈 — 놀람(예측 오류)·최고점 잡고 천천히 놓기(히스테리시스)·되먹임(정렬도 → 입자 force) 등
 * 자리: 소리 조절(FM mod) 입력이 있으면 그 앞에 끼움(원래 연결은 바꿈 — 버전 안에서만, 원래 작품은 그대로).
 */
import { executeTransaction, type Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { seededRandom } from './signal.ts'
import { exprNode } from './templates.ts'
import { resultSimIds, SIM_NODE_TEMPLATE_ID } from './particles.ts'
import { resultFormIds } from './form3d.ts'
import { oscIds } from './oscillators.ts'

export interface Variant { name: string; kind: 'values' | 'law'; law?: string; ops: Op[]; ok: boolean; problem?: string; document?: Project; diff: { params: number; nodes: number; edges: number; code: number } }

const diffOf = (ops: readonly Op[]) => ({ params: ops.filter((o) => o.type === 'param.set').length, nodes: ops.filter((o) => o.type === 'node.add' || o.type === 'node.remove').length, edges: ops.filter((o) => o.type === 'edge.connect' || o.type === 'edge.disconnect').length, code: ops.filter((o) => o.type === 'node.code.set' || (o.type === 'node.add' && !!o.args.node.code)).length })

/** FM mod로 들어가는 첫 연결(작품 순서) */
function modEdge(p: Project) {
  const { edges, edgeOrder, nodes } = p.composition
  return edgeOrder.map((id) => edges[id]!).find((e) => e && nodes[e.target.nodeId]?.kind === 'audio' && e.target.portId === 'mod')
}

export function lawVariants(p: Project, seed = 1, makeId: () => string = () => crypto.randomUUID()): Variant[] {
  const rand = seededRandom(seed), out: Variant[] = []
  const tryOps = (name: string, kind: Variant['kind'], ops: Op[], law?: string): void => {
    const r = executeTransaction({ document: p, revision: 0 }, { id: `variant-${out.length}`, label: name, origin: 'system', ops })
    out.push({ name, kind, ops, diff: diffOf(ops), ok: r.ok, ...(law ? { law } : {}), ...(r.ok ? { document: r.state.document } : { problem: r.error.message }) })
  }
  // 값만
  const vals: Op[] = []
  for (const id of p.composition.nodeOrder) for (const q of p.composition.nodes[id]!.params) {
    if (q.id === 'seed' || q.id === 'count' || !(q.max > q.min)) continue
    vals.push({ type: 'param.set', args: { nodeId: id, paramId: q.id, base: Math.round((q.min + rand() * (q.max - q.min)) * 1000) / 1000 } })
  }
  tryOps('값만 흔든 후보', 'values', vals)
  // 법칙을 바꾸는 후보: 소리 조절 앞에 식 노드
  const e = modEdge(p)
  const insert = (name: string, law: string) => {
    if (!e) { out.push({ name, kind: 'law', law, ops: [], ok: false, problem: '소리 조절(FM mod)로 들어가는 연결이 없어 끼울 자리가 없어요', diff: diffOf([]) }); return }
    const id = makeId(), node = exprNode(id, 'x'); node.label = name
    tryOps(name, 'law', [
      { type: 'node.add', args: { node, position: { x: (p.layout.nodes[e.source.nodeId]?.x ?? 0) + 120, y: (p.layout.nodes[e.source.nodeId]?.y ?? 0) + 140 } } },
      { type: 'edge.disconnect', args: { edgeId: e.id } },
      { type: 'edge.connect', args: { edge: { id: makeId(), source: e.source, target: { nodeId: id, portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: makeId(), source: { nodeId: id, portId: 'out' }, target: e.target } } },
      { type: 'node.code.set', args: { nodeId: id, source: law } },
    ], law)
  }
  insert('놀람 → 변조(예측 오류)', 'clamp(abs(x - px) * 60, 0, 4)')
  insert('최고점 잡고 천천히 놓기', 'max(x, prev * 0.97)')
  // 되먹임: 입자가 있으면 정렬도를 식으로 바꿔 자기 force로(새 관계), 없으면 시간과 곱해 박동
  const sim = resultSimIds(p)[0]
  if (sim) {
    const id = makeId(), node = exprNode(id, 'x'); node.label = '정렬도 되먹임(모이면 밀어냄)'
    tryOps(node.label, 'law', [
      { type: 'node.add', args: { node, position: { x: (p.layout.nodes[sim]?.x ?? 0) - 160, y: (p.layout.nodes[sim]?.y ?? 0) + 160 } } },
      { type: 'edge.connect', args: { edge: { id: makeId(), source: { nodeId: sim, portId: 'coherence' }, target: { nodeId: id, portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: makeId(), source: { nodeId: id, portId: 'out' }, target: { nodeId: sim, portId: 'force' } } } },
      { type: 'node.code.set', args: { nodeId: id, source: 'clamp(2 - x * 3, 0, 2)' } },
    ], 'clamp(2 - x * 3, 0, 2)')
  } else insert('시간 박동으로 접기', 'x * (0.5 + 0.5 * sin(t * 6))')
  // PD-09 "세 가지 다른 생성법"(매체 동등 — 소리만이 아님): 3D 형태로 들어가는 조절 앞에 식(문턱 넘을 때만 밀기 — 머뭇거림)
  const form = resultFormIds(p)[0]
  const formIn = form ? p.composition.edgeOrder.map((id) => p.composition.edges[id]!).find((x) => x && x.target.nodeId === form && (x.target.portId === 'push' || x.target.portId === 'pulse')) : undefined
  if (formIn) {
    const id = makeId(), node = exprNode(id, 'x'); node.label = '3D: 문턱 넘을 때만 밀기(머뭇거림)'
    const law = 'step(0.45, x) * (x - 0.45) * 4'
    tryOps(node.label, 'law', [
      { type: 'node.add', args: { node, position: { x: (p.layout.nodes[form!]?.x ?? 0) - 180, y: (p.layout.nodes[form!]?.y ?? 0) + 120 } } },
      { type: 'edge.disconnect', args: { edgeId: formIn.id } },
      { type: 'edge.connect', args: { edge: { id: makeId(), source: formIn.source, target: { nodeId: id, portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: makeId(), source: { nodeId: id, portId: 'out' }, target: formIn.target } } },
      { type: 'node.code.set', args: { nodeId: id, source: law } },
    ], law)
  }
  // 관계가 다른 후보(PD-08 관계 잇기): 입자 이웃 그래프 → 발진기 결합 구조(값 복사가 아니라 구조) — 둘 다 있을 때
  const osc = oscIds(p)[0], simId = sim ?? (p.composition.nodes[SIM_NODE_TEMPLATE_ID] ? SIM_NODE_TEMPLATE_ID : undefined)
  if (osc && simId) tryOps('관계: 입자 이웃 → 발진기 결합 구조', 'law', [{ type: 'edge.connect', args: { edge: { id: makeId(), source: { nodeId: simId, portId: 'neighbors' }, target: { nodeId: osc, portId: 'topology' } } } }], 'neighbors → topology')
  return out
}
