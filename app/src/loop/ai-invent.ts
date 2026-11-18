/**
 * PD-07 교정·발명 (사용자 2026-11-16 21:59 ① "AI가 작품을 짓기"): AI 구조 제안을 **묶음**으로 나눠 사람이 골라 채택한다(부분 채택).
 *  - 묶음 = 이 답이 더한 노드를 중심으로 이어진 단계들(그 노드에 닿는 연결·값·식). 있던 노드끼리의 연결·값은 따로 한 묶음씩.
 *  - 표시(앱이 정함 — AI의 자기 평가를 믿지 않음):
 *      invented  = 사람이 쓰지 않은 **새 계산 법칙**(식)을 AI가 썼거나, 있던 노드 사이에 사람이 만들지 않은 **새 연결**을 만듦
 *      corrected = 첫 시도에서 구조 검사를 통과한 답에는 없고, 돌려 본 관찰·문제를 받은 뒤 AI가 **고쳐서 더한/바꾼** 것
 *  - 고른 묶음만 모아 같은 판 기준 새 제안(한 트랜잭션 · 실행 취소 한 칸). 연결의 양 끝 노드가 빠지면 그 묶음이 자동으로 함께 들어감.
 */
import { executeTransaction, type CommandState, type Op } from '../model/commands.ts'
import { createProposal, type Proposal } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { planFromAI, type Attempt, type PlanOutcome } from './ai-plan.ts'

export interface PlanGroup { id: string; title: string; ops: number[]; invented: boolean; corrected: boolean; kinds: string[] }

type OkPlan = Extract<PlanOutcome, { ok: true }>
const nodeIdsOf = (o: Op): string[] => {
  const a = o.args as { node?: { id: string }; nodeId?: string; edge?: { source: { nodeId: string }; target: { nodeId: string } } }
  if (o.type === 'node.add' && a.node) return [a.node.id]
  if (o.type === 'edge.connect' && a.edge) return [a.edge.source.nodeId, a.edge.target.nodeId]
  if (a.nodeId) return [a.nodeId]
  return []
}

/** 노드 이름·식으로 단계의 뜻(ID와 무관 — 시도마다 앱이 ID를 새로 만들어서) */
function signatures(ops: readonly Op[], doc: Project): string[] {
  const added = new Map<string, string>()
  for (const o of ops) if (o.type === 'node.add') added.set(o.args.node.id, `${o.args.node.kind}:${o.args.node.label}`)
  const name = (id: string) => added.get(id) ?? `@${id}`
  return ops.map((o) => {
    const a = o.args as Record<string, unknown> & { node?: { kind: string; label: string; code?: { source: string } }; edge?: { source: { nodeId: string; portId: string }; target: { nodeId: string; portId: string } } }
    if (o.type === 'node.add') return `add ${a.node!.kind}:${a.node!.label}${a.node!.code ? ` ${a.node!.code.source}` : ''}`
    if (o.type === 'edge.connect') return `connect ${name(a.edge!.source.nodeId)}.${a.edge!.source.portId}>${name(a.edge!.target.nodeId)}.${a.edge!.target.portId}`
    if (o.type === 'node.code.set') return `code ${name(String(a.nodeId))} ${String(a.source)}`
    if (o.type === 'param.set') return `set ${name(String(a.nodeId))}.${String(a.paramId)}=${String(a.base)}`
    return `${o.type} ${JSON.stringify(a).slice(0, 80)}${doc ? '' : ''}`
  })
}

/** 첫 번째로 구조 검사를 통과한 시도의 단계 뜻(없으면 null — 그때는 교정 표시 없음) */
export function firstPassingSignatures(attempts: readonly Attempt[], base: CommandState): Set<string> | null {
  for (const a of attempts) {
    if (!a.answer) continue
    const r = planFromAI(a.answer, base)
    if (r.ok) return new Set(signatures(r.ops, base.document))
  }
  return null
}

/** 제안을 묶음으로(부분 채택 단위) */
export function planGroups(outcome: OkPlan, base: CommandState, first: Set<string> | null = null): PlanGroup[] {
  const ops = outcome.ops, doc = base.document, sigs = signatures(ops, doc)
  const added = new Set(ops.filter((o) => o.type === 'node.add').map((o) => (o.args as { node: { id: string } }).node.id))
  // union-find over op index, joined through added nodes only (있던 노드 — 특히 Result — 는 묶음을 합치지 않음)
  const parent = ops.map((_, i) => i), find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  const owner = new Map<string, number>()
  ops.forEach((o, i) => { for (const id of nodeIdsOf(o)) if (added.has(id)) { const j = owner.get(id); if (j === undefined) owner.set(id, i); else parent[find(i)] = find(j) } })
  const buckets = new Map<number, number[]>()
  ops.forEach((_, i) => { const r = find(i); buckets.set(r, [...(buckets.get(r) ?? []), i]) })
  const label = (id: string) => { const o = ops.find((x) => x.type === 'node.add' && (x.args as { node: { id: string } }).node.id === id); return o ? (o.args as { node: { label: string } }).node.label : doc.composition.nodes[id]?.label ?? id }
  return [...buckets.values()].map((idx, k) => {
    const these = idx.map((i) => ops[i]!), kinds = [...new Set(these.map((o) => o.type))]
    const newNodes = these.filter((o) => o.type === 'node.add').map((o) => (o.args as { node: { id: string } }).node.id)
    const hasLaw = these.some((o) => o.type === 'node.code.set' || (o.type === 'node.add' && !!(o.args as { node: { code?: unknown } }).node.code))
    const humanEdge = (o: Op) => o.type === 'edge.connect' && nodeIdsOf(o).every((id) => !added.has(id))
    const invented = hasLaw || these.some(humanEdge)
    const corrected = !!first && idx.some((i) => !first.has(sigs[i]!))
    const title = newNodes.length ? `${newNodes.map(label).join(' · ')}${these.length > newNodes.length ? ` + 연결·값 ${these.length - newNodes.length}` : ''}` : these.map((o) => nodeIdsOf(o).map(label).join(' → ')).join(' · ')
    return { id: `g${k + 1}`, title: title.slice(0, 120), ops: idx, invented, corrected, kinds }
  })
}

/** 고른 묶음만 모은 새 제안(같은 판 기준 · 한 트랜잭션). 실패하면 이유 */
export function subsetProposal(base: CommandState, outcome: OkPlan, groups: readonly PlanGroup[], chosen: ReadonlySet<string>): { ok: true; proposal: Proposal; ops: Op[] } | { ok: false; why: string } {
  const take = new Set(groups.filter((g) => chosen.has(g.id)).flatMap((g) => g.ops))
  if (!take.size) return { ok: false, why: '고른 묶음이 없어요' }
  const ops = outcome.ops.filter((_, i) => take.has(i))
  const tx = { id: `${outcome.proposal.transaction.id}-part`, label: `${outcome.proposal.transaction.label} (일부 채택)`, origin: 'ai' as const, ops }
  const dry = executeTransaction(base, tx)
  if (!dry.ok) return { ok: false, why: `고른 묶음만으로는 명령 검사에서 거절: ${dry.error.message}` }
  const made = createProposal(base, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
  return made.ok ? { ok: true, proposal: made.proposal, ops } : { ok: false, why: made.error.message }
}
