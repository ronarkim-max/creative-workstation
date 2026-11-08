/**
 * 여기서부터 다시 (지나간 순간 편집 = 그 순간에서 분기, #40).
 *
 * 잡은 덩어리에 들어 있는 "그때 작품 구조"를 시작점으로 새 버전을 만든다.
 * 원래 작품은 그대로 흐르고, 새 버전에서 고친 값만 나중에 골라 가져온다(BRANCH-01 / 기존 실험 채택 경로).
 * MOCK 결과는 같은 seed·시각이면 같게 움직이므로, 잡는 동안 구조가 바뀌지 않았다면 두 버전을 잡은 순간의 시각부터
 * 나란히 돌릴 때 차이는 사람이 고친 부분에서만 생긴다. 구조가 바뀌었거나 빈틈이 있으면 근사이고, 실제 소리 엔진·외부
 * 프로그램의 실행 상태는 복원하지 않는다 — 보증 수준은 fidelity.ts가 기록에서만 판정해 화면에 보인다(Q-04).
 */
import { createDocumentStore } from '../model/history.ts'
import { createProposal, parseProject, type Experiment, type ProposalResult } from '../model/session.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import type { Edge, Project } from '../model/types.ts'
import type { LibraryItem } from './library.ts'
import { captureFidelity, type Fidelity } from './fidelity.ts'

export interface Version {
  id: string
  name: string
  experiment: Experiment
  /** 이 버전을 돌리기 시작할 결과 시계(초) — 잡은 구간의 시작 */
  startT: number
  /** 출처 라이브러리 항목(없으면 일반 실험) */
  sourceId: string | null
  /** 어느 버전에서 갈라졌나(null = 원래 작품). 잡은 것이 이번 실행에서 어느 버전에서 잡혔는지 모르면 'unknown'. */
  parentId?: string | null | 'unknown'
  /** 만든 시각(나무 순서) */
  createdAt?: number
  /** Q-04: 잡은 것에서 다시 돌릴 때의 보증 수준(실험에서 만든 버전은 없음) */
  fidelity?: Fidelity
  /** KEEP-STARRED-01(인터뷰 원문 "고르지 않은 것은 끌 때 사라지고 별표 한 것만 남는다" · 사용자 2026-11-08 "내가 원하는 것만 저장"):
   *  앱·AI가 한꺼번에 만든 후보 버전이면 true — 별표(starred)한 것만 이 컴퓨터에 남고 나머지는 앱을 끄면 사라짐. 사람이 직접 만든 버전은 해당 없음. */
  candidate?: boolean
  starred?: boolean
}

export function versionFromCapture(item: LibraryItem, id: string): Version | { error: string } {
  const parsed = parseProject(item.record.projectJson)
  if (!parsed.ok) return { error: `잡은 순간의 구조를 열 수 없어요: ${parsed.error.message}` }
  const base = Object.freeze({ document: structuredClone(parsed.document), revision: item.record.revision })
  const experiment: Experiment = Object.freeze({ base, store: createDocumentStore(structuredClone(parsed.document)) })
  return { id, name: `다시: ${item.name}`, experiment, startT: item.record.t[0] ?? 0, sourceId: item.id, createdAt: Date.now(), fidelity: captureFidelity(item.record) }
}

/** 이 버전이 갈라진 뒤 바뀐 것: 값(같은 노드·매개변수의 기본값), 노드 더함·뺌, 연결 수 차이. */
export function versionChanges(v: Version): { params: number; added: number; removed: number; edges: number } {
  const a = v.experiment.base.document.composition, b = v.experiment.store.getCommittedState().document.composition
  let params = 0, added = 0, removed = 0
  for (const [id, node] of Object.entries(b.nodes)) {
    const was = a.nodes[id]
    if (!was) { added++; continue }
    for (const p of node.params) { const q = was.params.find((x) => x.id === p.id); if (!q || !Object.is(q.base, p.base)) params++ }
  }
  for (const id of Object.keys(a.nodes)) if (!b.nodes[id]) removed++
  return { params, added, removed, edges: Object.keys(b.edges).length - Object.keys(a.edges).length }
}

export interface VersionTreeNode { version: Version; children: VersionTreeNode[] }
/**
 * 버전 나무(BRANCH-01 버전 나무·목록): 원래 작품을 뿌리로, 갈라진 버전을 가지로. 부모가 없어졌거나 모르면 따로 모은다.
 * 같은 부모 아래는 만든 순서.
 */
export function versionTree(versions: readonly Version[]): { roots: VersionTreeNode[]; unknown: VersionTreeNode[] } {
  const byId = new Map(versions.map((v) => [v.id, { version: v, children: [] as VersionTreeNode[] }]))
  const roots: VersionTreeNode[] = [], unknown: VersionTreeNode[] = []
  for (const v of versions) {
    const node = byId.get(v.id)!, p = v.parentId ?? null
    if (p === null) roots.push(node)
    else if (p !== 'unknown' && p !== v.id && byId.has(p)) byId.get(p)!.children.push(node)
    else unknown.push(node)
  }
  // 순환 방지: 뿌리·모름에서 닿지 않는 것은 모름으로
  const reach = new Set<string>(), walk = (n: VersionTreeNode) => { if (reach.has(n.version.id)) return; reach.add(n.version.id); n.children.forEach(walk) }
  roots.forEach(walk); unknown.forEach(walk)
  for (const n of byId.values()) if (!reach.has(n.version.id)) { unknown.push(n); walk(n) }
  return { roots, unknown }
}

export interface PickedChange { nodeId: string; paramId: string; label: string; before: number; after: number }
/**
 * 결과에서 고른 것만 가져오기: 고른 물체를 만드는 규칙 노드(와 함께 넣은 것) 안에서 이 버전이 갈라진 뒤 바꾼 값.
 * 노드 더함·뺌·연결 바꿈은 아직 가져오지 않는다(값만).
 */
export function objectChanges(v: Version, nodeIds: readonly string[]): PickedChange[] {
  const a = v.experiment.base.document.composition.nodes, b = v.experiment.store.getCommittedState().document.composition.nodes
  const out: PickedChange[] = []
  for (const id of new Set(nodeIds)) {
    const now = b[id], was = a[id]
    if (!now || !was) continue
    for (const p of now.params) {
      const q = was.params.find((x) => x.id === p.id)
      if (q && !Object.is(q.base, p.base)) out.push({ nodeId: id, paramId: p.id, label: `${now.label} · ${p.label}`, before: q.base, after: p.base })
    }
  }
  return out
}

/** 결과에서 고른 것만 가져오기(구조까지): 값, 더한/뺀 노드, 더한/뺀 연결. key는 고르기용. */
export type PickedItem =
  | { kind: 'param'; key: string; label: string; change: PickedChange }
  | { kind: 'node-add'; key: string; label: string; nodeId: string }
  | { kind: 'node-remove'; key: string; label: string; nodeId: string }
  | { kind: 'edge-add'; key: string; label: string; edge: Edge }
  | { kind: 'edge-remove'; key: string; label: string; edge: Edge }

function upstream(p: Project, start: readonly string[]): Set<string> {
  const { nodes, edges, edgeOrder } = p.composition
  const seen = new Set(start.filter((id) => nodes[id])), queue = [...seen]
  while (queue.length) {
    const cur = queue.shift()!
    for (const eid of edgeOrder) { const e = edges[eid]; if (e && e.target.nodeId === cur && nodes[e.source.nodeId] && !seen.has(e.source.nodeId)) { seen.add(e.source.nodeId); queue.push(e.source.nodeId) } }
  }
  return seen
}
const edgeText = (p: Project, e: Edge) => `${p.composition.nodes[e.source.nodeId]?.label ?? e.source.nodeId}.${e.source.portId} → ${p.composition.nodes[e.target.nodeId]?.label ?? e.target.nodeId}.${e.target.portId}`
const sameEdge = (a: Edge, b: Edge) => a.source.nodeId === b.source.nodeId && a.source.portId === b.source.portId && a.target.nodeId === b.target.nodeId && a.target.portId === b.target.portId

/**
 * 고른 물체(producers = 그 물체를 그리는 노드, included = 함께 넣기로 고른 것)를 만드는 범위에서 이 버전이 갈라진 뒤 바꾼 것.
 * 범위 = 갈라질 때와 지금, 두 작품 각각에서 거슬러 찾은 규칙 노드의 합. 연결은 그 범위로 들어가는 것만.
 */
export function objectDiff(v: Version, producers: readonly string[], included: readonly string[] = []): PickedItem[] {
  const a = v.experiment.base.document, b = v.experiment.store.getCommittedState().document
  const ra = upstream(a, [...producers, ...included]), rb = upstream(b, [...producers, ...included])
  const out: PickedItem[] = []
  const inScope = [...new Set([...b.composition.nodeOrder.filter((id) => rb.has(id)), ...a.composition.nodeOrder.filter((id) => ra.has(id))])]
  for (const c of objectChanges(v, inScope)) out.push({ kind: 'param', key: `p:${c.nodeId}/${c.paramId}`, label: c.label, change: c })
  for (const id of b.composition.nodeOrder) if (rb.has(id) && !a.composition.nodes[id]) out.push({ kind: 'node-add', key: `n+:${id}`, label: b.composition.nodes[id]!.label, nodeId: id })
  for (const id of a.composition.nodeOrder) if (ra.has(id) && !b.composition.nodes[id]) out.push({ kind: 'node-remove', key: `n-:${id}`, label: a.composition.nodes[id]!.label, nodeId: id })
  const ea = a.composition.edges, eb = b.composition.edges
  for (const id of b.composition.edgeOrder) { const e = eb[id]!; const was = ea[id]; if (rb.has(e.target.nodeId) && !(was && sameEdge(was, e))) out.push({ kind: 'edge-add', key: `e+:${id}`, label: edgeText(b, e), edge: e }) }
  for (const id of a.composition.edgeOrder) { const e = ea[id]!; const now = eb[id]; if (ra.has(e.target.nodeId) && !(now && sameEdge(now, e))) out.push({ kind: 'edge-remove', key: `e-:${id}`, label: edgeText(a, e), edge: e }) }
  return out
}

/**
 * 고른 항목만 원래 작품에 넣을 제안(갈라진 시점 기준 → 원래 작품에 적용할 때 기존 충돌 검사).
 * 순서: 연결 빼기 → 노드 빼기(딸린 연결도 같이) → 노드 더하기(버전의 자리 그대로) → 연결 더하기 → 값.
 * 더한 연결이 고르지 않은 새 노드를 쓰면 지어내지 않고 이유를 돌려준다.
 */
export function proposalFromPicks(v: Version, picks: readonly PickedItem[], label: string): ProposalResult | { ok: false; error: { message: string } } {
  const b = v.experiment.store.getCommittedState().document, base = v.experiment.base.document
  const addIds = new Set(picks.flatMap((p) => (p.kind === 'node-add' ? [p.nodeId] : []))), removeIds = new Set(picks.flatMap((p) => (p.kind === 'node-remove' ? [p.nodeId] : [])))
  for (const p of picks) if (p.kind === 'edge-add') for (const id of [p.edge.source.nodeId, p.edge.target.nodeId]) {
    if (!base.composition.nodes[id] && !addIds.has(id)) return { ok: false, error: { message: `연결 "${p.label}"은(는) 새 노드 "${b.composition.nodes[id]?.label ?? id}"가 필요해요. 그 노드도 함께 골라 주세요.` } }
    if (removeIds.has(id)) return { ok: false, error: { message: `연결 "${p.label}"이(가) 빼기로 고른 노드를 써요.` } }
  }
  const ops: Op[] = []
  for (const p of picks) if (p.kind === 'edge-remove' && !removeIds.has(p.edge.source.nodeId) && !removeIds.has(p.edge.target.nodeId)) ops.push({ type: 'edge.disconnect', args: { edgeId: p.edge.id } })
  for (const p of picks) if (p.kind === 'node-remove') ops.push({ type: 'node.remove', args: { nodeId: p.nodeId } })
  for (const p of picks) if (p.kind === 'node-add') ops.push({ type: 'node.add', args: { node: structuredClone(b.composition.nodes[p.nodeId]!), position: structuredClone(b.layout.nodes[p.nodeId] ?? { x: 0, y: 0 }) } })
  for (const p of picks) if (p.kind === 'edge-add') ops.push({ type: 'edge.connect', args: { edge: structuredClone(p.edge) } })
  for (const p of picks) if (p.kind === 'param' && !addIds.has(p.change.nodeId)) ops.push({ type: 'param.set', args: { nodeId: p.change.nodeId, paramId: p.change.paramId, base: p.change.after } })
  if (!ops.length) return { ok: false, error: { message: '가져올 것을 골라 주세요.' } }
  const tx = { id: `bring-${v.id}-${ops.length}-${picks.map((p) => p.key).join('|').length}`, label, origin: 'user' as const, ops }
  const dry = executeTransaction(v.experiment.base, tx)
  if (!dry.ok) return { ok: false, error: { message: `갈라진 시점 작품에 넣어 보니 안 돼요: ${dry.error.message}` } }
  return createProposal(v.experiment.base, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
}
