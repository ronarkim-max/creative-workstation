/**
 * PRINCIPLE-MAP-01 — 르네트 작품을 **입력 · 시간 처리 · 되먹임 고리 · 제한 규칙 · 나머지**로 자동으로 나눠 조각(작업대와 같은 형식: ruleJson + Closure)으로 만들고,
 * 그 조각들만으로 다시 붙인다. 나누기는 읽기만(작품을 바꾸지 않음). 조각 하나하나는 기존 조각 작업대 함수(fragmentProject·runFragment)로 따로 돌릴 수 있다.
 * 다시 붙이기 = 조각의 노드·안쪽 연결 + 나눌 때 잘린 연결(cuts) — 원래 작품과 구조가 같고(같은 순서) 같은 결과가 나오는지는 시험이 실제 결과 바퀴로 잰다.
 */
import type { Edge, GraphNode, NodeId, Project } from '../model/types.ts'
import { cutFragment, runFragment, type FragmentCut, type FragmentRun } from './cut.ts'
import { mapOfProject, pieceGroups, PIECE_TEXT, type PieceKind, type PrincipleMap } from './principle-map.ts'

export interface SplitPiece { kind: PieceKind; name: string; says: string; cut: FragmentCut }
export interface ProjectSplit {
  pieces: SplitPiece[]
  /** 조각과 조각 사이에서 잘린 연결(다시 붙일 때 그대로 이음) */
  cuts: Edge[]
  /** 결과(출력) 노드는 조각에 담지 않는다 — 작품의 끝자리라 조각 작업대가 스스로 하나를 둠. 다시 붙일 때 그대로 돌려놓음 */
  outputs: GraphNode[]
  /** 원래 순서(다시 붙였을 때 같은 순서가 되게) */
  nodeOrder: NodeId[]; edgeOrder: string[]
  map: PrincipleMap
}

export function splitProject(p: Project, revision = 0): ProjectSplit {
  const map = mapOfProject(p), groups = pieceGroups(map), c = p.composition
  const outputs = c.nodeOrder.map((id) => c.nodes[id]).filter((x): x is GraphNode => !!x && x.kind === 'output')
  for (const g of groups) g.nodes = g.nodes.filter((id) => c.nodes[id]?.kind !== 'output')
  const live = groups.filter((g) => g.nodes.length)
  const owner = new Map<NodeId, number>(); live.forEach((g, i) => g.nodes.forEach((id) => owner.set(id, i))); outputs.forEach((o) => owner.set(o.id, -1))
  let n = 0
  const pieces = live.map((g) => ({ kind: g.kind, name: `${PIECE_TEXT[g.kind]}${g.kind === 'feedback' ? ` ${++n}` : ''}`, says: g.says, cut: cutFragment(p, [], g.nodes, [], { cutOut: [], carry: [] }, revision) }))
  const cuts = c.edgeOrder.map((id) => c.edges[id]).filter((e): e is Edge => !!e && owner.has(e.source.nodeId) && owner.has(e.target.nodeId) && owner.get(e.source.nodeId) !== owner.get(e.target.nodeId)).map((e) => structuredClone(e))
  return { pieces, cuts, outputs: structuredClone(outputs), nodeOrder: c.nodeOrder.filter((id) => owner.has(id)), edgeOrder: [...c.edgeOrder], map }
}

/** 조각들 + 잘린 연결만으로 작품을 다시 짓는다(base = 이름·배치·음악 등 구조 밖의 것을 가져올 작품). 구조(nodes·edges·순서)는 조각에서만 온다. */
export function joinSplit(base: Project, s: ProjectSplit): { project: Project; problems: string[] } {
  const nodes: Record<NodeId, GraphNode> = {}, edges: Record<string, Edge> = {}, problems: string[] = []
  for (const o of s.outputs) nodes[o.id] = structuredClone(o)
  for (const piece of s.pieces) {
    let rule: { nodes: GraphNode[]; edges: Edge[] }
    try { rule = JSON.parse(piece.cut.ruleJson) } catch { problems.push(`${piece.name}: 조각을 읽을 수 없어요`); continue }
    for (const n of rule.nodes) { if (nodes[n.id]) problems.push(`${piece.name}: 노드 ${n.id}가 두 조각에 있어요`); nodes[n.id] = n }
    for (const e of rule.edges) edges[e.id] = e
  }
  for (const e of s.cuts) { if (!nodes[e.source.nodeId] || !nodes[e.target.nodeId]) { problems.push(`잘린 연결 ${e.id}: 이을 노드가 조각에 없어요`); continue } edges[e.id] = structuredClone(e) }
  const nodeOrder = s.nodeOrder.filter((id) => nodes[id]), edgeOrder = s.edgeOrder.filter((id) => edges[id])
  for (const id of Object.keys(nodes)) if (!nodeOrder.includes(id)) nodeOrder.push(id)
  for (const id of Object.keys(edges)) if (!edgeOrder.includes(id)) edgeOrder.push(id)
  // 같은 순서로 적는다(글자까지 같은지 견줄 수 있게)
  const N: Record<NodeId, GraphNode> = {}, EE: Record<string, Edge> = {}
  for (const id of nodeOrder) N[id] = nodes[id]!
  for (const id of edgeOrder) EE[id] = edges[id]!
  return { project: { ...base, composition: { ...base.composition, nodes: N, edges: EE, nodeOrder, edgeOrder } }, problems }
}

/** 조각 하나를 작업대와 같은 방식으로 따로 돌린다(잘린 조절 입력은 0 — 그렇다고 문제 목록에 적지 않음: 작업대와 같은 규칙) */
export function runPiece(piece: SplitPiece, seconds = 2): FragmentRun {
  return runFragment(piece.cut.ruleJson, piece.cut.closure, piece.cut.state, {}, seconds)
}
