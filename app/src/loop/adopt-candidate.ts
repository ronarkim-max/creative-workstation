/**
 * D6 AI 후보 부분 채택 — 모델(명세 D6 3절: 의존성 자동 포함은 **제안만**, 몰래 채택 금지 · 미채택 후보는 원본 지문 그대로 보존 · 다시 비교·추가 채택).
 * 화면은 app/ai-plan-groups.tsx · 채택은 기존 subsetProposal(한 트랜잭션 = 실행 취소 한 칸) 그대로.
 */
import type { CommandState, Op } from '../model/commands.ts'

/** 이 명령이 기대는 노드(만드는 노드는 빼고)와 연결 */
function refs(o: Op): { nodes: string[]; edges: string[] } {
  const a = o.args as { nodeId?: string; edgeId?: string; edge?: { id?: string; source: { nodeId: string }; target: { nodeId: string } } }
  if (o.type === 'node.add') return { nodes: [], edges: [] }
  const nodes = [a.nodeId, a.edge?.source.nodeId, a.edge?.target.nodeId].filter((x): x is string => typeof x === 'string')
  return { nodes, edges: typeof a.edgeId === 'string' ? [a.edgeId] : [] }
}
const madeNode = (o: Op) => (o.type === 'node.add' ? (o.args as { node: { id: string } }).node.id : null)
const madeEdge = (o: Op) => (o.type === 'edge.connect' ? (o.args as { edge: { id?: string } }).edge.id ?? null : null)

export interface Needs {
  /** 고른 것이 기대는데 안 고른 후보 명령(번호) — 화면이 "같이 넣을까요"로 보임 · 저절로 넣지 않음 */
  need: number[]
  /** 지금 작품에도 후보에도 없는 대상(고를 수 없음 — 이대로는 못 넣음) */
  missing: string[]
}

/** 고른 명령(take)이 지금 작품(base) 위에서 기대는 것: 후보 안에서 만드는 노드·연결이면 그 명령, 어디에도 없으면 missing */
export function candidateNeeds(base: CommandState, ops: readonly Op[], take: ReadonlySet<number>): Needs {
  const { nodes, edges } = base.document.composition
  const byNode = new Map<string, number>(), byEdge = new Map<string, number>()
  ops.forEach((o, i) => { const n = madeNode(o), e = madeEdge(o); if (n) byNode.set(n, i); if (e) byEdge.set(e, i) })
  const need = new Set<number>(), missing = new Set<string>(), seen = new Set<number>()
  const visit = (i: number) => {
    if (seen.has(i)) return; seen.add(i)
    const r = refs(ops[i]!)
    for (const n of r.nodes) { if (n in nodes) continue; const j = byNode.get(n); if (j === undefined) missing.add(`노드 ${n}`); else { if (!take.has(j)) need.add(j); visit(j) } }
    for (const e of r.edges) { if (e in edges) continue; const j = byEdge.get(e); if (j === undefined) missing.add(`연결 ${e}`); else { if (!take.has(j)) need.add(j); visit(j) } }
  }
  for (const i of take) visit(i)
  return { need: [...need].sort((a, b) => a - b), missing: [...missing] }
}

/** 후보 원본 지문 — 일부를 채택해도 남은 후보는 같은 지문(D6-T07) */
export function candidatePrint(ops: readonly Op[]): string {
  const s = JSON.stringify(ops)
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return `${s.length}:${(h >>> 0).toString(16)}`
}
