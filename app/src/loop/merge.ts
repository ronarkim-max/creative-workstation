/**
 * pull 병합(확정 결정 "pull 병합" + BRANCH-01): 원래 작품으로 버전의 바뀐 것을 **원할 때 가져오기**.
 * 갈라질 때(base) · 지금 원래(ours) · 지금 버전(theirs)의 3-way 비교. 안정 ID 기준, 노드·매개변수·연결 단위.
 *  - 버전에서만 바뀐 것 → 자동으로 가져옴(사람이 빼기 가능)
 *  - 원래에서만 바뀐 것 → 그대로(목록에 안 나옴)
 *  - 둘 다 다르게 바뀐 것 → 충돌: 나란히 보이고 사람이 고름(기본 = 원래 유지, 지어서 섞지 않음)
 *  - 노드 보호(TouchDesigner Clone Immune 방식): 보호한 노드에 닿는 항목은 빼고 원래 그대로
 * 원래 작품에 실행 취소 1번으로 넣는다.
 */
import { executeTransaction, type Op } from '../model/commands.ts'
import type { CommandState } from '../model/commands.ts'
import type { Edge, GraphNode, Project } from '../model/types.ts'

export type MergeItem =
  | { kind: 'param'; key: string; nodeId: string; paramId: string; label: string; base: number; ours: number; theirs: number; conflict: boolean }
  | { kind: 'node-add'; key: string; nodeId: string; label: string; conflict: boolean; note?: string }
  | { kind: 'node-remove'; key: string; nodeId: string; label: string; conflict: boolean; note?: string }
  | { kind: 'edge-add'; key: string; edge: Edge; label: string; conflict: boolean; note?: string }
  | { kind: 'edge-remove'; key: string; edge: Edge; label: string; conflict: boolean; note?: string }

const sameEnds = (a: Edge, b: Edge) => a.source.nodeId === b.source.nodeId && a.source.portId === b.source.portId && a.target.nodeId === b.target.nodeId && a.target.portId === b.target.portId
const edgeText = (p: Project, e: Edge) => `${p.composition.nodes[e.source.nodeId]?.label ?? e.source.nodeId}.${e.source.portId} → ${p.composition.nodes[e.target.nodeId]?.label ?? e.target.nodeId}.${e.target.portId}`
const paramsEqual = (a: GraphNode, b: GraphNode) => a.params.length === b.params.length && a.params.every((p) => Object.is(b.params.find((q) => q.id === p.id)?.base, p.base))

export function mergePlan(base: Project, ours: Project, theirs: Project): MergeItem[] {
  const B = base.composition, O = ours.composition, T = theirs.composition
  const out: MergeItem[] = []
  // 매개변수: 세 작품 모두에 있는 노드
  for (const id of T.nodeOrder) {
    const t = T.nodes[id]!, b = B.nodes[id], o = O.nodes[id]
    if (!b || !o) continue
    for (const p of t.params) {
      const pb = b.params.find((x) => x.id === p.id)?.base, po = o.params.find((x) => x.id === p.id)?.base
      if (pb === undefined || po === undefined || Object.is(pb, p.base)) continue // 버전에서 안 바뀜
      if (Object.is(po, p.base)) continue // 이미 같음
      out.push({ kind: 'param', key: `p:${id}/${p.id}`, nodeId: id, paramId: p.id, label: `${t.label} · ${p.label}`, base: pb, ours: po, theirs: p.base, conflict: !Object.is(po, pb) })
    }
  }
  // 노드 더함: 버전에만 새로
  for (const id of T.nodeOrder) {
    if (B.nodes[id]) continue
    const clash = !!O.nodes[id]
    out.push({ kind: 'node-add', key: `n+:${id}`, nodeId: id, label: T.nodes[id]!.label, conflict: clash, note: clash ? '원래에도 같은 ID의 노드가 새로 생겼어요(가져오지 않음)' : undefined })
  }
  // 노드 뺌: 버전에서 사라짐. 원래에서 그 노드를 고쳤으면 충돌
  for (const id of B.nodeOrder) {
    if (T.nodes[id] || !O.nodes[id]) continue
    const edited = !paramsEqual(B.nodes[id]!, O.nodes[id]!) || B.nodes[id]!.label !== O.nodes[id]!.label
    out.push({ kind: 'node-remove', key: `n-:${id}`, nodeId: id, label: B.nodes[id]!.label, conflict: edited, note: edited ? '원래에서 이 노드를 고쳤어요' : undefined })
  }
  // 연결 더함/뺌
  for (const id of T.edgeOrder) {
    const e = T.edges[id]!, b = B.edges[id]
    if (b && sameEnds(b, e)) continue
    if (Object.values(O.edges).some((x) => sameEnds(x, e))) continue // 원래에 이미 같은 연결
    out.push({ kind: 'edge-add', key: `e+:${id}`, edge: e, label: edgeText(theirs, e), conflict: false })
  }
  for (const id of B.edgeOrder) {
    const e = B.edges[id]!, t = T.edges[id]
    if (t && sameEnds(t, e)) continue
    const o = O.edges[id]
    if (!o || !sameEnds(o, e)) continue // 원래에서 이미 없어짐
    out.push({ kind: 'edge-remove', key: `e-:${id}`, edge: e, label: edgeText(base, e), conflict: false })
  }
  return out
}

const touches = (it: MergeItem): string[] =>
  it.kind === 'param' || it.kind === 'node-add' || it.kind === 'node-remove' ? [it.nodeId] : [it.edge.source.nodeId, it.edge.target.nodeId]

/**
 * 고른 항목(take)을 지금 원래 작품(ours)에 넣는 작업 목록. 보호한 노드(protect)에 닿는 것은 뺀다.
 * 충돌 항목은 take에 있을 때만(사람이 "버전 것으로"를 고른 것). 원래 작품에 먼저 넣어 보고 안 되면 이유를 돌려준다.
 */
export function mergeOps(ours: CommandState, theirs: Project, items: readonly MergeItem[], take: ReadonlySet<string>, protect: ReadonlySet<string>): { ok: true; ops: Op[]; skipped: number } | { ok: false; message: string } {
  const pick = items.filter((it) => take.has(it.key) && !(it.kind === 'node-add' && it.conflict) && !touches(it).some((id) => protect.has(id)))
  const skipped = items.filter((it) => take.has(it.key)).length - pick.length
  const removing = new Set(pick.flatMap((it) => (it.kind === 'node-remove' ? [it.nodeId] : [])))
  const adding = new Set(pick.flatMap((it) => (it.kind === 'node-add' ? [it.nodeId] : [])))
  const O = ours.document.composition
  for (const it of pick) if (it.kind === 'edge-add') for (const id of touches(it)) {
    if (!O.nodes[id] && !adding.has(id)) return { ok: false, message: `연결 "${it.label}"은(는) 노드 "${theirs.composition.nodes[id]?.label ?? id}"가 필요해요. 그 노드 더하기도 함께 골라 주세요.` }
    if (removing.has(id)) return { ok: false, message: `연결 "${it.label}"이(가) 빼기로 고른 노드를 써요.` }
  }
  const ops: Op[] = []
  for (const it of pick) if (it.kind === 'edge-remove' && !removing.has(it.edge.source.nodeId) && !removing.has(it.edge.target.nodeId)) ops.push({ type: 'edge.disconnect', args: { edgeId: it.edge.id } })
  for (const it of pick) if (it.kind === 'node-remove') ops.push({ type: 'node.remove', args: { nodeId: it.nodeId } })
  for (const it of pick) if (it.kind === 'node-add') ops.push({ type: 'node.add', args: { node: structuredClone(theirs.composition.nodes[it.nodeId]!), position: structuredClone(theirs.layout.nodes[it.nodeId] ?? { x: 0, y: 0 }) } })
  for (const it of pick) if (it.kind === 'edge-add') ops.push({ type: 'edge.connect', args: { edge: structuredClone(it.edge) } })
  for (const it of pick) if (it.kind === 'param') ops.push({ type: 'param.set', args: { nodeId: it.nodeId, paramId: it.paramId, base: it.theirs } })
  if (!ops.length) return { ok: false, message: '합칠 것이 없어요(모두 빼거나 보호했어요).' }
  const dry = executeTransaction(ours, { id: 'merge-check', label: 'check', origin: 'user', ops })
  if (!dry.ok) return { ok: false, message: `원래 작품에 넣어 보니 안 돼요: ${dry.error.message}` }
  return { ok: true, ops, skipped }
}
