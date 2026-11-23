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
import type { Edge, GraphNode, LinkRoute, Project } from '../model/types.ts'
import { linksOf } from '../model/links.ts'
import type { RouteChanges } from '../model/commands.ts'

export type MergeItem =
  | { kind: 'param'; key: string; nodeId: string; paramId: string; label: string; base: number; ours: number; theirs: number; conflict: boolean; note?: string }
  | { kind: 'node-add'; key: string; nodeId: string; label: string; conflict: boolean; note?: string }
  | { kind: 'node-remove'; key: string; nodeId: string; label: string; conflict: boolean; note?: string }
  | { kind: 'edge-add'; key: string; edge: Edge; label: string; conflict: boolean; note?: string }
  | { kind: 'edge-remove'; key: string; edge: Edge; label: string; conflict: boolean; note?: string }
  // Q-11: 이름과 외부 잇기·합성도 가져온다(전에는 말없이 빠졌음)
  | { kind: 'rename'; key: string; nodeId: string; label: string; from: string; to: string; conflict: boolean; note?: string }
  // PD-09 "코드 일부만 3-way": 식(글로 쓴 계산 법칙)이 버전에서 바뀐 것(전에는 말없이 빠졌음)
  | { kind: 'code'; key: string; nodeId: string; label: string; base: string; ours: string; theirs: string; conflict: boolean; note?: string }
  | { kind: 'link'; key: string; op: Op; label: string; conflict: boolean; note?: string }

const sameEnds = (a: Edge, b: Edge) => a.source.nodeId === b.source.nodeId && a.source.portId === b.source.portId && a.target.nodeId === b.target.nodeId && a.target.portId === b.target.portId
const edgeText = (p: Project, e: Edge) => `${p.composition.nodes[e.source.nodeId]?.label ?? e.source.nodeId}.${e.source.portId} → ${p.composition.nodes[e.target.nodeId]?.label ?? e.target.nodeId}.${e.target.portId}`
const paramsEqual = (a: GraphNode, b: GraphNode) => a.params.length === b.params.length && a.params.every((p) => Object.is(b.params.find((q) => q.id === p.id)?.base, p.base))

export function mergePlan(base: Project, ours: Project, theirs: Project): MergeItem[] {
  // v3: 외부 잇기 노드(external·mapping)는 아래 linkItems가 잇기 단위로 다룬다 — 노드·값·연결 비교에서는 뺀다(같은 변경이 두 번 나오지 않게)
  const linkKinds = new Set(['external', 'mapping'])
  const strip = (p: Project) => {
    const c = p.composition, keep = c.nodeOrder.filter((id) => !linkKinds.has(c.nodes[id]?.kind ?? ''))
    const ids = new Set(keep), edgeKeep = c.edgeOrder.filter((id) => { const e = c.edges[id]; return !!e && ids.has(e.source.nodeId) && ids.has(e.target.nodeId) })
    return { nodes: Object.fromEntries(keep.map((id) => [id, c.nodes[id]!])), nodeOrder: keep, edges: Object.fromEntries(edgeKeep.map((id) => [id, c.edges[id]!])), edgeOrder: edgeKeep }
  }
  const B = strip(base), O = strip(ours), T = strip(theirs)
  const out: MergeItem[] = []
  // 매개변수: 세 작품 모두에 있는 노드
  for (const id of T.nodeOrder) {
    const t = T.nodes[id]!, b = B.nodes[id], o = O.nodes[id]
    if (!b || !o) continue
    for (const p of t.params) {
      const pb = b.params.find((x) => x.id === p.id)?.base, po = o.params.find((x) => x.id === p.id)?.base
      if (pb === undefined || po === undefined || Object.is(pb, p.base)) continue // 버전에서 안 바뀜
      if (Object.is(po, p.base)) continue // 이미 같음
      // CW-601 효과 경계: 상태를 가진 노드의 값 — 상태(입자 위치 등)는 문서에 없어 합쳐지지 않는다. 처음부터 다시 시작하게 하는 값이면 그렇다고 말함
      const restarts = !!o.state?.length && (p.id === 'count' || p.id === 'seed')
      const stateNote = o.state?.length ? (restarts ? '가져오면 원래 작품의 이 시뮬레이션이 처음부터 다시 시작해요(지금 상태가 사라짐)' : '값만 옮겨요 — 버전에서 돈 상태(위치·방향)는 옮기지 않음') : undefined
      out.push({ kind: 'param', key: `p:${id}/${p.id}`, nodeId: id, paramId: p.id, label: `${t.label} · ${p.label}`, base: pb, ours: po, theirs: p.base, conflict: !Object.is(po, pb), ...(stateNote ? { note: stateNote } : {}) })
    }
  }
  // 식(코드): 세 작품 모두에 있는 노드의 code.source
  for (const id of T.nodeOrder) {
    const t = T.nodes[id]!.code?.source, b = B.nodes[id]?.code?.source, o = O.nodes[id]?.code?.source
    if (t === undefined || b === undefined || o === undefined || t === b || o === t) continue
    out.push({ kind: 'code', key: `c:${id}`, nodeId: id, label: `${T.nodes[id]!.label} · 식`, base: b, ours: o, theirs: t, conflict: o !== b, ...(o !== b ? { note: '원래에서도 이 식을 고쳤어요 — 섞지 않고 하나를 고름' } : {}) })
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
    const edited = !same(B.nodes[id]!.blend, O.nodes[id]!.blend) || !paramsEqual(B.nodes[id]!, O.nodes[id]!) || B.nodes[id]!.label !== O.nodes[id]!.label || B.nodes[id]!.code?.source !== O.nodes[id]!.code?.source
    out.push({ kind: 'node-remove', key: `n-:${id}`, nodeId: id, label: B.nodes[id]!.label, conflict: edited, note: edited ? '원래에서 이 노드를 고쳤어요' : undefined })
  }
  // 연결 더함/뺌
  for (const id of T.edgeOrder) {
    const e = T.edges[id]!, b = B.edges[id]
    if (b && sameEnds(b, e)) continue
    if (Object.values(O.edges).some((x) => sameEnds(x, e))) continue // 원래에 이미 같은 연결
    // CW-601 같은 포트 충돌: 하나만 받는 입력을 원래에서도 **다른 곳에 새로 이었으면** 충돌로 보인다(전에는 넣어 보다가 통째로 막혔음 — 무엇이 부딪혔는지 안 보임).
    // 원래의 그 연결이 갈라질 때부터 있던 것이고 버전이 그것을 뺀 경우(바꿔 끼움)는 충돌이 아님(빼기 + 더하기로 같이 들어감).
    const port = O.nodes[e.target.nodeId]?.ports.find((q) => q.id === e.target.portId)
    const held = port && port.accepts !== 'multi' ? Object.values(O.edges).find((x) => x.target.nodeId === e.target.nodeId && x.target.portId === e.target.portId) : undefined
    const oursNew = held && !Object.values(B.edges).some((x) => sameEnds(x, held))
    out.push({ kind: 'edge-add', key: `e+:${id}`, edge: e, label: edgeText(theirs, e), conflict: !!oursNew, ...(oursNew ? { note: `원래에서도 이 입력을 다른 곳에 이었어요(지금: ${edgeText(ours, held)}) — 버전 것을 고르면 그 연결을 바꿔 끼워요` } : {}) })
  }
  for (const id of B.edgeOrder) {
    const e = B.edges[id]!, t = T.edges[id]
    if (t && sameEnds(t, e)) continue
    const o = O.edges[id]
    if (!o || !sameEnds(o, e)) continue // 원래에서 이미 없어짐
    out.push({ kind: 'edge-remove', key: `e-:${id}`, edge: e, label: edgeText(base, e), conflict: false })
  }
  // 이름: 세 작품 모두에 있는 노드
  for (const id of T.nodeOrder) {
    const t = T.nodes[id]!, b = B.nodes[id], o = O.nodes[id]
    if (!b || !o || t.label === b.label || o.label === t.label) continue
    const clash = o.label !== b.label
    out.push({ kind: 'rename', key: `r:${id}`, nodeId: id, label: `${b.label} → ${t.label}`, from: o.label, to: t.label, conflict: clash, note: clash ? `원래에서도 이름을 "${o.label}"(으)로 바꿨어요` : undefined })
  }
  for (const id of T.nodeOrder) {
    const b = B.nodes[id]?.blend, o = O.nodes[id]?.blend, t = T.nodes[id]?.blend
    if (!b || !o || !t || o.asset.source.sha256 !== t.asset.source.sha256 || b.asset.source.sha256 !== t.asset.source.sha256) continue
    if (same(b.links,t.links) || same(o.links,t.links)) continue
    const conflict = !same(o.links,b.links)
    out.push({ kind:'link', key:`scene-links:${id}`, label:`${T.nodes[id]!.label} · 장면의 음악 연결과 연주 기록`,
      conflict, note: conflict ? '양쪽에서 이 장면의 연결을 편집했어요. 버전을 선택하면 이 장면의 연결 묶음을 교체해요.' : undefined,
      op:{ type:'blend.links',args:{nodeId:id,links:t.links ? structuredClone(t.links) : null} } })
  }
  out.push(...linkItems(base, ours, theirs))
  return out
}

const ROUTE_FIELDS = ['on', 'round', 'inMin', 'inMax', 'outMin', 'outMax', 'curve', 'smooth', 'novelty'] as const
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const routeText = (r: LinkRoute) => `TD ${r.from.chan} → ${r.to.label}`

/** 외부 잇기(TD → Blender)·화면 합성·Blender 화면 → TD의 3-way 비교 */
function linkItems(base: Project, ours: Project, theirs: Project): MergeItem[] {
  const B = linksOf(base), O = linksOf(ours), T = linksOf(theirs)
  const out: MergeItem[] = []
  const byId = (l: typeof B) => new Map(l.routes.map((r) => [r.id, r]))
  const b = byId(B), o = byId(O), t = byId(T)
  for (const [id, r] of t) {
    const rb = b.get(id), ro = o.get(id)
    if (!rb) {
      if (ro) { if (!same(ro, r)) out.push({ kind: 'link', key: `l+:${id}`, op: { type: 'link.route.add', args: { route: structuredClone(r) } }, label: `잇기 더함 · ${routeText(r)}`, conflict: true, note: '원래에도 같은 ID의 잇기가 새로 생겼어요(가져오지 않음)' }); continue }
      out.push({ kind: 'link', key: `l+:${id}`, op: { type: 'link.route.add', args: { route: structuredClone(r) } }, label: `잇기 더함 · ${routeText(r)}`, conflict: false })
      continue
    }
    if (!ro) continue // 원래에서 이미 지움(원래 쪽 변경 그대로)
    const changed = ROUTE_FIELDS.filter((f) => !same(rb[f], r[f]))
    const pending = changed.filter((f) => !same(ro[f], r[f]))
    if (!pending.length) continue
    const changes: RouteChanges = {}
    for (const f of pending) (changes as Record<string, unknown>)[f] = structuredClone(r[f])
    const clash = pending.some((f) => !same(ro[f], rb[f]))
    out.push({ kind: 'link', key: `l~:${id}`, op: { type: 'link.route.update', args: { routeId: id, changes } }, label: `잇기 바꿈 · ${routeText(r)} (${pending.join(', ')})`, conflict: clash, note: clash ? '원래에서도 이 잇기를 바꿨어요' : undefined })
  }
  for (const [id, rb] of b) {
    if (t.has(id)) continue
    const ro = o.get(id)
    if (!ro) continue
    const clash = !same(ro, rb)
    out.push({ kind: 'link', key: `l-:${id}`, op: { type: 'link.route.remove', args: { routeId: id } }, label: `잇기 뺌 · ${routeText(rb)}`, conflict: clash, note: clash ? '원래에서 이 잇기를 바꿨어요' : undefined })
  }
  if (!same(B.mix, T.mix) && !same(O.mix, T.mix)) out.push({ kind: 'link', key: 'l:mix', op: { type: 'link.mix.set', args: { mix: structuredClone(T.mix) } }, label: '화면 합성 방식', conflict: !same(O.mix, B.mix), note: !same(O.mix, B.mix) ? '원래에서도 바꿨어요' : undefined })
  if (B.blenderToTd !== T.blenderToTd && O.blenderToTd !== T.blenderToTd) out.push({ kind: 'link', key: 'l:b2td', op: { type: 'link.blenderToTd.set', args: { on: T.blenderToTd } }, label: `Blender 화면 → TD ${T.blenderToTd ? '켜기' : '끄기'}`, conflict: O.blenderToTd !== B.blenderToTd })
  return out
}

const touches = (it: MergeItem): string[] =>
  it.kind === 'param' || it.kind === 'node-add' || it.kind === 'node-remove' || it.kind === 'rename' || it.kind === 'code' ? [it.nodeId] : it.kind === 'link' ? (it.op.type === 'blend.links' ? [it.op.args.nodeId] : []) : [it.edge.source.nodeId, it.edge.target.nodeId]
export const mergeTouches = touches

/**
 * 고른 항목(take)을 지금 원래 작품(ours)에 넣는 작업 목록. 보호한 노드(protect)에 닿는 것은 뺀다.
 * 충돌 항목은 take에 있을 때만(사람이 "버전 것으로"를 고른 것). 원래 작품에 먼저 넣어 보고 안 되면 이유를 돌려준다.
 */
/** 골랐지만 넣지 않은 까닭(독립 검토 Codex 11-14 3차: 보호 말고도 빠지는 까닭이 있음 — 기록·안내가 까닭을 틀리게 말하지 않게) */
export type MergeExcluded = { key: string; why: 'protected' | 'conflict-node-add' | 'conflict-route-add' }
export function mergeOps(ours: CommandState, theirs: Project, items: readonly MergeItem[], take: ReadonlySet<string>, protect: ReadonlySet<string>): { ok: true; ops: Op[]; skipped: number; applied: string[]; excluded: MergeExcluded[] } | { ok: false; message: string } {
  const excluded: MergeExcluded[] = []
  const pick = items.filter((it) => {
    if (!take.has(it.key)) return false
    if (it.kind === 'node-add' && it.conflict) { excluded.push({ key: it.key, why: 'conflict-node-add' }); return false }
    if (it.kind === 'link' && it.op.type === 'link.route.add' && it.conflict) { excluded.push({ key: it.key, why: 'conflict-route-add' }); return false }
    if (touches(it).some((id) => protect.has(id))) { excluded.push({ key: it.key, why: 'protected' }); return false }
    return true
  })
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
  for (const it of pick) if (it.kind === 'edge-add') ops.push({ type: 'edge.connect', args: { edge: structuredClone(it.edge), ...(it.conflict ? { replace: true } : {}) } }) // 충돌을 사람이 버전 쪽으로 골랐을 때만 바꿔 끼움
  for (const it of pick) if (it.kind === 'param') ops.push({ type: 'param.set', args: { nodeId: it.nodeId, paramId: it.paramId, base: it.theirs } })
  for (const it of pick) if (it.kind === 'code' && !removing.has(it.nodeId)) ops.push({ type: 'node.code.set', args: { nodeId: it.nodeId, source: it.theirs } })
  for (const it of pick) if (it.kind === 'rename' && !removing.has(it.nodeId)) ops.push({ type: 'node.rename', args: { nodeId: it.nodeId, label: it.to } })
  for (const it of pick) if (it.kind === 'link' && it.op.type === 'link.route.remove') ops.push(structuredClone(it.op))
  for (const it of pick) if (it.kind === 'link' && it.op.type !== 'link.route.remove') ops.push(structuredClone(it.op))
  if (!ops.length) return { ok: false, message: '합칠 것이 없어요(모두 빼거나 보호했어요).' }
  const dry = executeTransaction(ours, { id: 'merge-check', label: 'check', origin: 'user', ops })
  if (!dry.ok) return { ok: false, message: `원래 작품에 넣어 보니 안 돼요: ${dry.error.message}` }
  return { ok: true, ops, skipped, applied: pick.map((it) => it.key), excluded }
}

/**
 * PD-09 · DL-063(UX-07 E 승인) "선택한 변경의 필수 의존성": 고른 연결이 쓰는 노드가 원래에 없고 버전에서 새로 생긴 것이면 그 노드 더하기가 **필수**.
 * 돌려주는 것: 빠진 필수 항목(고른 항목 → 함께 와야 할 항목). 자동으로 넣지 않고 사람이 "함께 고르기"를 누름(범위가 몰래 넓어지지 않게).
 */
export function mergeNeeds(ours: Project, items: readonly MergeItem[], take: ReadonlySet<string>): { item: MergeItem; needs: MergeItem }[] {
  const out: { item: MergeItem; needs: MergeItem }[] = []
  const addOf = new Map(items.flatMap((it) => (it.kind === 'node-add' ? [[it.nodeId, it] as const] : [])))
  for (const it of items) {
    if (!take.has(it.key) || it.kind !== 'edge-add') continue
    for (const id of [it.edge.source.nodeId, it.edge.target.nodeId]) {
      const need = addOf.get(id)
      if (!ours.composition.nodes[id] && need && !take.has(need.key)) out.push({ item: it, needs: need })
    }
  }
  return out
}

/**
 * CW-601 "어떤 버전을 왜 채택했는지 남는다" — 실행 취소 기록에 남는 거래 이름.
 * 독립 검토(Codex 11-14) 두 번: ① 충돌을 어느 쪽으로 골랐는지 ② 고른 것이 아니라 **실제로 들어간 것**(applied = mergeOps가 넣은 항목)으로 —
 * 버전 것을 골랐어도 보호한 노드라 빠진 충돌은 "골랐지만 보호로 뺌"으로 따로. "왜" = 사람이 골랐다는 것까지(이유를 지어내지 않음).
 * 120자를 넘으면 라벨 목록을 줄이고 "외 n개"를 남긴다(숫자는 자르지 않음).
 */
export const EXCLUDED_TEXT: Record<MergeExcluded['why'], string> = { protected: '보호한 노드라 뺌', 'conflict-node-add': '원래에도 같은 ID의 노드가 새로 생겨 넣지 않음', 'conflict-route-add': '원래에도 같은 ID의 잇기가 새로 생겨 넣지 않음' }
export function mergeRecord(versionName: string, items: readonly MergeItem[], take: ReadonlySet<string>, applied: ReadonlySet<string> = take, excluded: readonly MergeExcluded[] = []): string {
  const conflicts = items.filter((it) => it.conflict)
  if (!conflicts.length) return `합치기: ${versionName}`.slice(0, 120)
  const inn = conflicts.filter((it) => applied.has(it.key)), dropped = conflicts.filter((it) => take.has(it.key) && !applied.has(it.key))
  const kept = conflicts.length - inn.length - dropped.length
  // 빠진 까닭별 수(까닭을 모르면 "넣지 못함" — 지어내지 않음)
  const why = new Map<string, number>()
  for (const it of dropped) { const w = excluded.find((x) => x.key === it.key)?.why; const t = w ? EXCLUDED_TEXT[w] : '넣지 못함'; why.set(t, (why.get(t) ?? 0) + 1) }
  const tail = `충돌 ${conflicts.length}개 사람이 고름 — 버전 것 ${inn.length} · 원래 유지 ${kept}${[...why].map(([t, n]) => ` · 버전 것을 골랐지만 ${t} ${n}`).join('')}`
  // 숫자가 든 꼬리는 자르지 않는다: 버전 이름을 먼저 줄인다
  const room = 120 - `합치기:  · ${tail}`.length
  const name = room >= versionName.length ? versionName : room > 1 ? `${versionName.slice(0, room - 1)}…` : ''
  const head = `합치기: ${name} · ${tail}`
  if (!inn.length || head.length > 120) return head
  for (let n = inn.length; n >= 0; n--) {
    const more = inn.length - n, list = inn.slice(0, n).map((it) => it.label).join(', ')
    const s = `${head} (버전 것: ${list}${more ? `${n ? ' ' : ''}외 ${more}개` : ''})`
    if (s.length <= 120) return s
  }
  return head
}
