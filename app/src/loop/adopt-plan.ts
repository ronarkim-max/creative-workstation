/**
 * PK-11 부분 채택 — 버전(분기·실험)에서 바뀐 것 중 **일부만** 원래 작품으로(BRANCH-01 "이것만 가져오기" · pull 병합과 같은 3-way).
 * 새 엔진·새 저장 없음: 버전(Version)·pull 병합(mergePlan)·이것만 가져오기(objectDiff·proposalFromPicks)를 그대로 쓴다.
 *
 *  - 범위: 고른 물체를 만드는 규칙(거슬러 찾은 노드) — 갈라질 때·지금 원래·지금 버전 세 작품 각각에서 거슬러 찾은 합.
 *  - 단위: 값 · 식(코드) · 이름 · 노드 더함/뺌 · 연결 더함/뺌 (+ 궤적 구간은 adopt-segment.ts, 상태는 adopt-state.ts).
 *  - 3-way(지금 원래를 알 때): 버전에서만 바뀐 것은 그대로 고름 · 원래에서도 다르게 바뀐 것은 **충돌**로 표시(기본은 지금처럼 골라 두고
 *    가져올 때 한 번 더 확인 — 기존 "이것만 가져오기" 승인 동작, 감사 B10) · 원래에만 바뀐 것은 목록에 안 나옴.
 *  - 갈라진 쪽(부모 버전)에서 생겨 **원래 작품에는 없는** 노드·연결은 "원래에 없음"으로 더하기 항목이 된다(다른 부모·자식 버전에서 고를 때) —
 *    전에는 그 노드의 값 바뀜이 말없이 빠졌다.
 *  - 필요한 것(dependency closure): 고른 연결이 쓰는 새 노드 = **필수**(없으면 넣을 수 없음) · 더한 노드를 버전처럼 잇는 연결 = **함께 오면 버전처럼**.
 *    자동으로 넣지 않는다 — 사람이 "함께 고르기"를 누른다(범위가 몰래 넓어지지 않게, DL-063).
 *  - 점수·순위·추천 없음: 항목 순서는 계획 순서. 앱·AI가 만든 후보 버전(무목적 실험)과 사람이 만든 버전을 똑같이 다룬다.
 */
import type { Edge, NodeId, Project } from '../model/types.ts'
import { mergePlan, type MergeItem } from './merge.ts'
import { objectDiff, sameEdge, upstream, type PickedItem, type Version } from './branch.ts'

export type AdoptItem = PickedItem & {
  /** 원래에서도 그새 다르게 바뀜(3-way) — 가져오면 덮어씀(한 번 더 확인) */
  conflict: boolean
  /** 같은 ID 노드가 원래에도 새로 생김 — 넣을 수 없음(지어서 섞지 않음) */
  blocked?: boolean
  note?: string
  /** 원래 작품의 지금 값(값·식·이름 충돌일 때 나란히) */
  ours?: number | string
}

export interface AdoptPlan {
  items: AdoptItem[]
  /** 범위 노드(세 작품 합) */
  scope: NodeId[]
  /** original = 지금 원래와 3-way · fork = 갈라질 때와만(지금 원래는 가져올 때 확인) */
  against: 'original' | 'fork'
  /** 범위 밖이라 이 목록에 없는 버전 변경 수(물체와 상관없는 것 — 숨기지 않고 센다) */
  outside: number
  /** 외부 잇기(TD → Blender 등)는 물체 범위가 아니라 버전 전체 합치기에서 */
  links: number
}

const edgeText = (p: Project, e: Edge) => `${p.composition.nodes[e.source.nodeId]?.label ?? e.source.nodeId}.${e.source.portId} → ${p.composition.nodes[e.target.nodeId]?.label ?? e.target.nodeId}.${e.target.portId}`

function fromMerge(it: MergeItem): AdoptItem | null {
  const c = it.conflict, note = it.note
  switch (it.kind) {
    case 'param': return { kind: 'param', key: it.key, label: it.label, change: { nodeId: it.nodeId, paramId: it.paramId, label: it.label, before: it.base, after: it.theirs }, conflict: c, ours: it.ours, ...(note ? { note } : {}) }
    case 'code': return { kind: 'code', key: it.key, label: it.label, nodeId: it.nodeId, before: it.base, after: it.theirs, conflict: c, ours: it.ours, ...(note ? { note } : {}) }
    case 'rename': return { kind: 'rename', key: it.key, label: it.label, nodeId: it.nodeId, from: it.from, to: it.to, conflict: c, ours: it.from, ...(note ? { note } : {}) }
    case 'node-add': return { kind: 'node-add', key: it.key, label: it.label, nodeId: it.nodeId, conflict: c, ...(c ? { blocked: true } : {}), ...(note ? { note } : {}) }
    case 'node-remove': return { kind: 'node-remove', key: it.key, label: it.label, nodeId: it.nodeId, conflict: c, ...(note ? { note } : {}) }
    case 'edge-add': return { kind: 'edge-add', key: it.key, label: it.label, edge: it.edge, conflict: c, ...(note ? { note } : {}) }
    case 'edge-remove': return { kind: 'edge-remove', key: it.key, label: it.label, edge: it.edge, conflict: c, ...(note ? { note } : {}) }
    default: return null
  }
}
/** 항목이 닿는 노드(범위 판정·필요한 것·기대 변화 계산에 씀) */
export function adoptTouches(it: PickedItem): NodeId[] {
  switch (it.kind) {
    case 'param': return [it.change.nodeId]
    case 'code': case 'rename': case 'node-add': case 'node-remove': return [it.nodeId]
    case 'edge-add': case 'edge-remove': return [it.edge.target.nodeId]
    case 'segment': return [it.node.id]
  }
}

/**
 * 고른 물체(producers + included)를 만드는 범위에서 이 버전의 바뀐 것. ours(지금 원래 작품)를 주면 3-way, 없으면 갈라질 때와만(옛 objectDiff + 식·이름).
 */
export function adoptPlan(v: Version, producers: readonly NodeId[], included: readonly NodeId[] = [], ours?: Project): AdoptPlan {
  const start = [...producers, ...included]
  const base = v.experiment.base.document, theirs = v.experiment.store.getCommittedState().document
  if (!ours) {
    const items = objectDiff(v, producers, included).map((x): AdoptItem => ({ ...x, conflict: false }))
    const scope = [...new Set([...upstream(theirs, start), ...upstream(base, start)])]
    const all = mergePlan(base, base, theirs)
    return { items, scope, against: 'fork', outside: Math.max(0, all.filter((i) => i.kind !== 'link').length - items.length), links: all.filter((i) => i.kind === 'link').length }
  }
  const scopeSet = new Set([...upstream(theirs, start), ...upstream(base, start), ...upstream(ours, start)])
  const all = mergePlan(base, ours, theirs)
  const inScope = (it: MergeItem) => it.kind === 'link' ? false : it.kind === 'edge-add' || it.kind === 'edge-remove' ? scopeSet.has(it.edge.target.nodeId) : scopeSet.has(it.nodeId)
  const items: AdoptItem[] = []
  for (const it of all) if (inScope(it)) { const a = fromMerge(it); if (a) items.push(a) }
  // 갈라진 쪽에서 생겨 원래에 없는 노드·연결(다른 부모의 버전에서 고를 때) — mergePlan은 "갈라질 때도 있었으니 버전에서 안 바뀜"으로 본다
  const O = ours.composition, T = theirs.composition, B = base.composition
  for (const id of T.nodeOrder) {
    if (!scopeSet.has(id) || O.nodes[id] || !B.nodes[id]) continue
    items.push({ kind: 'node-add', key: `n+:${id}`, label: T.nodes[id]!.label, nodeId: id, conflict: false, note: '원래 작품에 없는 노드 — 갈라진 쪽(부모 버전)에서 생겼어요 · 버전의 값·식 그대로 들어가요' })
  }
  for (const id of T.edgeOrder) {
    const e = T.edges[id]!
    if (!scopeSet.has(e.target.nodeId) || Object.values(O.edges).some((x) => sameEdge(x, e))) continue
    const b = B.edges[id]
    if (!(b && sameEdge(b, e))) continue // 버전에서 바뀐 연결은 mergePlan이 이미 냄
    if (items.some((x) => x.kind === 'edge-add' && sameEdge(x.edge, e))) continue
    items.push({ kind: 'edge-add', key: `e+:${id}`, label: edgeText(theirs, e), edge: e, conflict: false, note: '원래 작품에 없는 연결 — 갈라진 쪽(부모 버전)에서 생겼어요' })
  }
  const nonLink = all.filter((i) => i.kind !== 'link').length
  return { items, scope: [...scopeSet], against: 'original', outside: Math.max(0, nonLink - items.filter((i) => !i.note?.startsWith('원래 작품에 없는')).length), links: all.filter((i) => i.kind === 'link').length }
}

export interface AdoptNeed { item: AdoptItem; needs: AdoptItem; hard: boolean; why: string }
/**
 * 고른 것(take)에 빠진 필요한 것. hard = 없으면 원래 작품에 넣을 수 없음(연결이 쓰는 새 노드 · 원래에 없는 노드의 값·식·이름).
 * soft = 더한 노드를 버전처럼 잇는 연결(없어도 넣을 수 있지만 그 노드는 버전처럼 움직이지 않음).
 */
export function adoptNeeds(plan: AdoptPlan, take: ReadonlySet<string>, ours?: Project): AdoptNeed[] {
  const out: AdoptNeed[] = []
  const addOf = new Map(plan.items.flatMap((it) => (it.kind === 'node-add' && !it.blocked ? [[it.nodeId, it] as const] : [])))
  const exists = (id: NodeId) => (ours ? !!ours.composition.nodes[id] : !addOf.has(id))
  for (const it of plan.items) {
    if (!take.has(it.key)) continue
    if (it.kind === 'edge-add') for (const id of [it.edge.source.nodeId, it.edge.target.nodeId]) {
      const need = addOf.get(id)
      if (need && !exists(id) && !take.has(need.key)) out.push({ item: it, needs: need, hard: true, why: '이 연결이 쓰는 노드가 원래에 없어요' })
    }
    if (it.kind === 'param' || it.kind === 'code' || it.kind === 'rename') {
      const id = it.kind === 'param' ? it.change.nodeId : it.nodeId, need = addOf.get(id)
      if (need && !exists(id) && !take.has(need.key)) out.push({ item: it, needs: need, hard: true, why: '이 노드가 원래에 없어요' })
    }
    if (it.kind === 'node-add') for (const e of plan.items) {
      if (e.kind !== 'edge-add' || take.has(e.key) || (e.edge.source.nodeId !== it.nodeId && e.edge.target.nodeId !== it.nodeId)) continue
      const other = e.edge.source.nodeId === it.nodeId ? e.edge.target.nodeId : e.edge.source.nodeId
      if (!exists(other) && !take.has(addOf.get(other)?.key ?? '')) continue
      out.push({ item: it, needs: e, hard: false, why: '이 연결이 있어야 버전처럼 이어져요' })
    }
  }
  return out
}

/** 고른 항목이 닿는 노드 — 비교에서 "바뀌기로 한 곳"의 출발점 */
export const touchedBy = (items: readonly PickedItem[]): NodeId[] => [...new Set(items.flatMap(adoptTouches))]
