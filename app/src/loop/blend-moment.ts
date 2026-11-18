/**
 * MOMENT-01 — 내장 Blender 장면에서 (1) 재생 중 "좋은 순간"을 통째로 잡고 그 순간부터 다시 여는 갈래, (2) Blender 쪽에서 사람이 직접 고친 것을
 * 우리 구조로 받아들이기(왕복). 노션 체크리스트 12절 "좋은 순간의 외부 앱 전체 상태와 입력을 동시에 포착" · 3절 "외부 앱에서 직접 한 변경이 양방향 반영".
 *
 * 새 엔진·새 저장소를 만들지 않는다:
 *  - 장면 상태는 사이드카 `state`(blend-sidecar.ts SceneState)가 Blender에서 직접 읽는다. 이 파일은 두 상태를 **비교**하고, 고친 것을
 *    이미 있는 작품 명령(`blend.edit` 되돌리는 짝 포함 · 노출 입력은 `param.set`)으로 옮길 뿐 — 실행 취소 한 칸, 원본 사본은 그대로.
 *  - 순간은 이미 도는 잇기(blend-link-run)가 그 순간 실제로 보낸 값(3D 입력·음악 연주 값)과 실제 평가에서 잰 3D 값 + 장면 상태 지문이다.
 *    "이 순간부터 갈래"는 그 값을 작품 값(param base·음악 모듈 값)으로 굳힌 작품 사본 — 다시 열면 잇기 없이도 같은 장면·같은 소리에서 시작.
 *
 * 정직하게: 옮길 수 있는 고침은 값(GN 입력·노드 입력)·연결 더하기/빼기·물체 위치/회전/크기뿐. 노드·모디파이어·물체 더하기/빼기·차례·켜기/끄기·재질·부모·
 * 숨김·노드 설정(연산 종류)·연결 끄기·그룹 입력 모양·프레임은 **못 옮김**으로 이유와 함께 돌려준다(조용히 버리지 않음 · 지어내지 않음).
 */
import type { BlendMomentRecord, BlendSpec, GnRef, MeasureName, SidecarEdit } from '../model/blend.ts'
import type { GraphNode, Project } from '../model/types.ts'
import type { GnSocketRef, SceneState, StateGroup, StateValue } from './blend-sidecar.ts'
import { musicPerformCopy } from './blend-link.ts'

export type ChangeKind =
  | 'interface-value' | 'node-input' | 'link-add' | 'link-remove' | 'transform'
  | 'node-add' | 'node-remove' | 'node-mute' | 'node-setting' | 'link-mute'
  | 'modifier-add' | 'modifier-remove' | 'modifier-order' | 'modifier-toggle' | 'modifier-group'
  | 'object-add' | 'object-remove' | 'parent' | 'visibility' | 'material'
  | 'group-add' | 'group-remove' | 'interface-shape' | 'frame'
export const SUPPORTED_KINDS: readonly ChangeKind[] = ['interface-value', 'node-input', 'link-add', 'link-remove', 'transform']

/** 받아들이는 방법: 작품 고친 기록 한 줄(되돌리는 짝) 또는 노출 입력 값(param — 값은 param이 진실이므로 기록 대신) */
export type Adopt = { edit: SidecarEdit; inverse: SidecarEdit } | { param: string; value: number; before: number }
export interface StateChange { kind: ChangeKind; where: string; before?: unknown; after?: unknown; adopt?: Adopt; why?: string }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const sockKey = (s: GnSocketRef) => `${s.node}\u0000${s.index}`
const linkKey = (l: { from: GnSocketRef; to: GnSocketRef }) => `${sockKey(l.from)}\u0001${sockKey(l.to)}`
const isNumVal = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const editable = (v: StateValue): v is number | boolean | number[] => typeof v === 'boolean' || isNumVal(v) || (Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every(isNumVal))

/** 그룹 이름 → 그 그룹에 닿는 GN 모디파이어 참조(첫째, 이름순) — 안쪽 그룹이면 그 그룹 이름을 ref.group으로 */
function refsByGroup(st: SceneState): Map<string, GnRef> {
  const inner = new Map<string, string[]>()
  for (const g of st.groups) inner.set(g.name, g.nodes.flatMap((n) => (n.group ? [n.group] : [])))
  const out = new Map<string, GnRef>()
  for (const o of st.objects) for (const m of o.modifiers) {
    if (!m.group) continue
    const seen = new Set<string>(), q = [m.group]
    while (q.length) { const g = q.shift()!; if (seen.has(g)) continue; seen.add(g); if (!out.has(g)) out.set(g, { object: o.name, modifier: m.name, group: g }); q.push(...(inner.get(g) ?? [])) }
  }
  return out
}

/**
 * 두 장면 상태의 차이 — mine = 지금 우리 장면(사본 + 고친 기록이 들어간 상태), theirs = 사람이 Blender에서 고친 파일.
 * exposed = 작품 노드의 노출 입력(그 입력의 값은 param으로 받아들임). 고친 것마다 한 줄; 옮길 수 있으면 adopt가 붙는다.
 */
export function stateDiff(mine: SceneState, theirs: SceneState, exposed: BlendSpec['exposed'] = []): StateChange[] {
  const out: StateChange[] = []
  const put = (kind: ChangeKind, where: string, before: unknown, after: unknown, adopt?: Adopt, why?: string) => out.push({ kind, where, before, after, ...(adopt ? { adopt } : {}), ...(why ? { why } : {}) })
  const no = (kind: ChangeKind, where: string, before: unknown, after: unknown, why: string) => put(kind, where, before, after, undefined, why)
  if (mine.frame !== theirs.frame) no('frame', '장면', mine.frame, theirs.frame, '프레임은 작품 시간축이 정함(장면 파일의 현재 프레임은 옮기지 않음)')

  // 물체
  const A = new Map(mine.objects.map((o) => [o.name, o])), B = new Map(theirs.objects.map((o) => [o.name, o]))
  for (const n of A.keys()) if (!B.has(n)) no('object-remove', n, n, null, '물체 지우기는 작품 고친 기록으로 옮길 수 없음')
  for (const [n, b] of B) {
    const a = A.get(n)
    if (!a) { no('object-add', n, null, n, '새 물체는 작품 고친 기록으로 옮길 수 없음'); continue }
    for (const what of ['location', 'rotation', 'scale'] as const) {
      if (same(a[what], b[what])) continue
      const v = b[what], w = a[what]
      if (v.length === 3 && w.length === 3 && v.every(isNumVal) && w.every(isNumVal))
        put('transform', `${n} · ${what}`, w, v, { edit: { op: 'set-transform', object: n, what, value: [v[0]!, v[1]!, v[2]!] }, inverse: { op: 'set-transform', object: n, what, value: [w[0]!, w[1]!, w[2]!] } })
      else no('transform', `${n} · ${what}`, w, v, '값 모양이 셋이 아님')
    }
    if (a.parent !== b.parent) no('parent', n, a.parent, b.parent, '부모 바꾸기는 옮기지 않음')
    if (a.hidden !== b.hidden || a.hiddenRender !== b.hiddenRender) no('visibility', n, [a.hidden, a.hiddenRender], [b.hidden, b.hiddenRender], '숨김은 옮기지 않음')
    if (!same(a.materials, b.materials)) no('material', n, a.materials, b.materials, '재질 바꾸기는 옮기지 않음')
    const an = a.modifiers.map((m) => m.name), bn = b.modifiers.map((m) => m.name)
    for (const m of an) if (!bn.includes(m)) no('modifier-remove', `${n} · ${m}`, m, null, '모디파이어 지우기는 옮기지 않음')
    for (const m of bn) if (!an.includes(m)) no('modifier-add', `${n} · ${m}`, null, m, '새 모디파이어는 옮기지 않음')
    const common = an.filter((m) => bn.includes(m))
    if (!same(common, bn.filter((m) => an.includes(m)))) no('modifier-order', n, an, bn, '모디파이어 차례는 옮기지 않음')
    for (const mn of common) {
      const ma = a.modifiers.find((m) => m.name === mn)!, mb = b.modifiers.find((m) => m.name === mn)!
      if (ma.type !== mb.type || ma.group !== mb.group) { no('modifier-group', `${n} · ${mn}`, ma.group ?? ma.type, mb.group ?? mb.type, '모디파이어가 가리키는 그룹이 바뀜 — 옮기지 않음'); continue }
      if (ma.on !== mb.on) no('modifier-toggle', `${n} · ${mn}`, ma.on, mb.on, '모디파이어 켜기·끄기는 옮기지 않음')
      if (!ma.group) continue
      const ref: GnRef = { object: n, modifier: mn, group: ma.group }
      for (const [input, v] of Object.entries(mb.inputs ?? {})) {
        const w = (ma.inputs ?? {})[input]
        if (w === undefined || same(v, w)) continue
        const x = exposed.find((e) => e.input === input && e.ref.object === n && e.ref.modifier === mn)
        if (x) { if (isNumVal(v) && isNumVal(w)) put('interface-value', `${n} · ${mn} · ${input}`, w, v, { param: x.param, value: v, before: w }); else no('interface-value', `${n} · ${mn} · ${input}`, w, v, '노출 입력이 숫자가 아님') }
        else if (editable(v) && editable(w)) put('interface-value', `${n} · ${mn} · ${input}`, w, v, { edit: { op: 'set-interface', ref, input, value: v }, inverse: { op: 'set-interface', ref, input, value: w } })
        else no('interface-value', `${n} · ${mn} · ${input}`, w, v, '값 모양을 옮길 수 없음')
      }
    }
  }

  // 노드 트리
  const refs = refsByGroup(mine)
  const GA = new Map(mine.groups.map((g) => [g.name, g])), GB = new Map(theirs.groups.map((g) => [g.name, g]))
  for (const n of GA.keys()) if (!GB.has(n)) no('group-remove', n, n, null, '그룹이 장면에서 빠짐 — 옮기지 않음')
  for (const [gn, gb] of GB) {
    const ga = GA.get(gn)
    if (!ga) { no('group-add', gn, null, gn, '새 그룹은 옮기지 않음'); continue }
    groupDiff(ga, gb, refs.get(gn), put, no)
  }
  return out
}

type Put = (kind: ChangeKind, where: string, before: unknown, after: unknown, adopt?: Adopt, why?: string) => void
type No = (kind: ChangeKind, where: string, before: unknown, after: unknown, why: string) => void
function groupDiff(ga: StateGroup, gb: StateGroup, ref: GnRef | undefined, put: Put, no: No) {
  const g = ga.name
  if (!same(ga.interface, gb.interface)) no('interface-shape', g, ga.interface.map((i) => i.name), gb.interface.map((i) => i.name), '그룹 입력·출력 모양 바꾸기는 옮기지 않음')
  const NA = new Map(ga.nodes.map((n) => [n.name, n])), NB = new Map(gb.nodes.map((n) => [n.name, n]))
  for (const n of NA.keys()) if (!NB.has(n)) no('node-remove', `${g} · ${n}`, n, null, '노드 지우기는 옮기지 않음')
  for (const n of NB.keys()) if (!NA.has(n)) no('node-add', `${g} · ${n}`, null, n, '새 노드는 옮기지 않음')
  const nodesOk = new Set([...NA.keys()].filter((n) => NB.has(n)))
  // 연결: 두 끝 노드가 양쪽에 다 있을 때만 옮김(새 노드에 닿는 연결은 그 노드와 함께 못 옮김)
  const LA = new Map(ga.links.map((l) => [linkKey(l), l])), LB = new Map(gb.links.map((l) => [linkKey(l), l]))
  for (const [k, l] of LA) if (!LB.has(k)) {
    const w = `${g} · ${l.from.node}.${l.from.socket} → ${l.to.node}.${l.to.socket}`
    if (!ref) no('link-remove', w, true, false, '이 그룹에 닿는 GN 모디파이어가 없음')
    else if (!nodesOk.has(l.from.node) || !nodesOk.has(l.to.node)) no('link-remove', w, true, false, '지워진 노드의 연결(노드와 함께 못 옮김)')
    else put('link-remove', w, true, false, { edit: { op: 'unlink', ref: { ...ref, group: g }, from: l.from, to: l.to }, inverse: { op: 'link', ref: { ...ref, group: g }, from: l.from, to: l.to } })
  }
  for (const [k, l] of LB) {
    const w = `${g} · ${l.from.node}.${l.from.socket} → ${l.to.node}.${l.to.socket}`
    const a = LA.get(k)
    if (a) { if (a.muted !== l.muted) no('link-mute', w, a.muted, l.muted, '연결 끄기는 옮기지 않음'); continue }
    if (!ref) no('link-add', w, false, true, '이 그룹에 닿는 GN 모디파이어가 없음')
    else if (!nodesOk.has(l.from.node) || !nodesOk.has(l.to.node)) no('link-add', w, false, true, '새 노드에 닿는 연결(노드와 함께 못 옮김)')
    else put('link-add', w, false, true, { edit: { op: 'link', ref: { ...ref, group: g }, from: l.from, to: l.to }, inverse: { op: 'unlink', ref: { ...ref, group: g }, from: l.from, to: l.to } })
  }
  for (const n of nodesOk) {
    const a = NA.get(n)!, b = NB.get(n)!
    if (a.type !== b.type) { no('node-setting', `${g} · ${n}`, a.type, b.type, '같은 이름 다른 종류의 노드 — 옮기지 않음'); continue }
    if (a.mute !== b.mute) no('node-mute', `${g} · ${n}`, a.mute, b.mute, '노드 끄기는 옮기지 않음')
    for (const p of ['operation', 'data_type', 'domain', 'group'] as const) if (a[p] !== b[p]) no('node-setting', `${g} · ${n} · ${p}`, a[p], b[p], '노드 설정(연산 종류 등)은 옮기지 않음')
    for (const sb of b.inputs) {
      const sa = a.inputs.find((x) => x.index === sb.index)
      if (!sa || sa.name !== sb.name || same(sa.value, sb.value)) continue
      const w = `${g} · ${n}.${sb.name}`
      if (sb.linked) continue // 연결이 들어온 소켓의 값은 쓰이지 않음 — 결과에 영향 없음(받아들일 것 없음)
      if (!ref) no('node-input', w, sa.value, sb.value, '이 그룹에 닿는 GN 모디파이어가 없음')
      else if (!editable(sb.value) || !editable(sa.value)) no('node-input', w, sa.value, sb.value, '값 모양을 옮길 수 없음')
      else put('node-input', w, sa.value, sb.value, { edit: { op: 'set-input', ref: { ...ref, group: g }, node: n, socket: sb.index, value: sb.value }, inverse: { op: 'set-input', ref: { ...ref, group: g }, node: n, socket: sb.index, value: sa.value } })
    }
  }
}

/** 고친 것 → 작품 명령(실행 취소 한 칸): 연결 빼기 → 연결 더하기 → 값 → 물체 변환 차례(연결이 풀린 소켓에 값이 쓰이게). 못 옮기는 줄은 따로 */
export function adoptOps(nodeId: string, changes: readonly StateChange[]): { ops: ({ type: 'blend.edit'; args: { nodeId: string; edit: SidecarEdit; inverse: SidecarEdit } } | { type: 'param.set'; args: { nodeId: string; paramId: string; base: number } })[]; left: StateChange[] } {
  const rank: Partial<Record<ChangeKind, number>> = { 'link-remove': 0, 'link-add': 1, 'node-input': 2, 'interface-value': 3, transform: 4 }
  const take = changes.filter((c) => c.adopt).sort((a, b) => (rank[a.kind] ?? 9) - (rank[b.kind] ?? 9))
  const ops = take.map((c) => 'param' in c.adopt!
    ? { type: 'param.set' as const, args: { nodeId, paramId: c.adopt.param, base: c.adopt.value } }
    : { type: 'blend.edit' as const, args: { nodeId, edit: (c.adopt as { edit: SidecarEdit }).edit, inverse: (c.adopt as { inverse: SidecarEdit }).inverse } })
  return { ops, left: changes.filter((c) => !c.adopt) }
}

/** 고친 것 종류별 셈(측정·화면용) */
export function changeTally(changes: readonly StateChange[]): Record<string, { total: number; adopted: number }> {
  const t: Record<string, { total: number; adopted: number }> = {}
  for (const c of changes) { const x = (t[c.kind] ??= { total: 0, adopted: 0 }); x.total++; if (c.adopt) x.adopted++ }
  return t
}

// ------------------------------------------------------------------ 순간

export interface MomentInput {
  id: string; label: string; tick: number; beat: number
  /** 그 순간 노출 입력에 실제로 들어간 값(param id → 값) */
  inputs: ReadonlyMap<string, number>
  /** 그 순간 음악에 들어간 연주 값 */
  music: readonly { trackId: string; moduleId: string; param: string; value: number }[]
  measures: readonly { object: string; name: MeasureName; value: number }[]
  sceneHash: string; edits: number; note?: string
}
/** 잡은 값을 작품 기록 모양으로(정렬해서 — 같은 순간은 같은 기록) */
export function momentRecord(m: MomentInput): BlendMomentRecord {
  return {
    id: m.id, label: m.label.slice(0, 200), tick: m.tick, beat: m.beat,
    inputs: [...m.inputs].map(([param, value]) => ({ param, value })).sort((a, b) => a.param.localeCompare(b.param)),
    music: [...m.music].sort((a, b) => `${a.trackId}:${a.moduleId}:${a.param}`.localeCompare(`${b.trackId}:${b.moduleId}:${b.param}`)),
    measures: [...m.measures].sort((a, b) => `${a.object}:${a.name}`.localeCompare(`${b.object}:${b.name}`)),
    sceneHash: m.sceneHash, edits: m.edits, ...(m.note ? { note: m.note.slice(0, 300) } : {}),
  }
}

/**
 * "이 순간부터" 갈래: 작품 사본에서 그 순간 실제로 들어간 3D 입력을 param 값으로, 음악 연주 값을 음악 모듈 값으로 굳힌다(원래 작품은 그대로).
 * 그 순간의 고친 기록 수보다 지금 기록이 길면 뒤의 기록은 뺀다(그 순간의 장면). 값이 param 범위 밖이면 굳히지 않고 이유를 돌려준다(값을 깎지 않음).
 */
export function momentBranch(project: Project, nodeId: string, m: BlendMomentRecord): { ok: true; project: Project; skipped: string[] } | { ok: false; why: string } {
  const p = structuredClone(project) as Project
  const n = p.composition.nodes[nodeId] as (GraphNode & { blend?: BlendSpec }) | undefined
  if (!n?.blend) return { ok: false, why: '내장 Blender 장면 노드가 아님' }
  if (m.edits > n.blend.edits.length) return { ok: false, why: `그 순간의 고친 기록(${m.edits})이 지금 작품(${n.blend.edits.length})보다 많아요 — 다른 갈래의 순간` }
  n.blend.edits = n.blend.edits.slice(0, m.edits)
  const skipped: string[] = []
  for (const x of m.inputs) {
    const q = n.params.find((r) => r.id === x.param)
    if (!q) { skipped.push(`${x.param}: 이 작품에 그 입력이 없음`); continue }
    if (x.value < q.min || x.value > q.max) { skipped.push(`${x.param}: ${x.value}가 범위 ${q.min}~${q.max} 밖`); continue }
    q.base = x.value
  }
  if (p.music && m.music.length) {
    const music = p.music
    const has = (o: { trackId: string; moduleId: string }) => !!(o.trackId === 'ret' ? music.ret?.chain : music.tracks.find((t) => t.id === o.trackId)?.chain)?.some((x) => x.id === o.moduleId)
    const keep = m.music.filter((o) => { if (has(o)) return true; skipped.push(`음악 ${o.trackId}·${o.moduleId}·${o.param}: 그 모듈이 없음`); return false })
    p.music = musicPerformCopy(music, new Map(keep.map((o) => [`${o.trackId}:${o.moduleId}:${o.param}`, o])))
  }
  n.blend.moments = [...(n.blend.moments ?? []).filter((x) => x.id !== m.id), m].slice(-16)
  return { ok: true, project: p, skipped }
}

/**
 * 지금 작품 안에서 "그 순간으로" — momentBranch와 같은 값을 작품 명령으로(param.set + music.set, 실행 취소 한 칸). 그 순간 뒤에 고친 기록이 더 있으면
 * 명령으로는 기록을 뺄 수 없으므로 거절하고 이유를 돌려준다(실행 취소로 그 순간까지 돌아가거나 갈래 파일로).
 */
export function momentOps(project: Project, nodeId: string, m: BlendMomentRecord): { ok: true; ops: ({ type: 'param.set'; args: { nodeId: string; paramId: string; base: number } } | { type: 'music.set'; args: { music: NonNullable<Project['music']> } })[]; skipped: string[] } | { ok: false; why: string } {
  const n = project.composition.nodes[nodeId] as (GraphNode & { blend?: BlendSpec }) | undefined
  if (!n?.blend) return { ok: false, why: '내장 Blender 장면 노드가 아님' }
  if (m.edits !== n.blend.edits.length) return { ok: false, why: `그 순간의 고친 기록은 ${m.edits}개, 지금은 ${n.blend.edits.length}개 — 실행 취소로 그 순간까지 돌아간 뒤 쓰세요` }
  const b = momentBranch(project, nodeId, m); if (!b.ok) return b
  const bn = b.project.composition.nodes[nodeId]!
  const ops: ({ type: 'param.set'; args: { nodeId: string; paramId: string; base: number } } | { type: 'music.set'; args: { music: NonNullable<Project['music']> } })[] = []
  for (const q of bn.params) { const was = n.params.find((r) => r.id === q.id); if (was && was.base !== q.base) ops.push({ type: 'param.set', args: { nodeId, paramId: q.id, base: q.base } }) }
  if (b.project.music && JSON.stringify(b.project.music) !== JSON.stringify(project.music)) ops.push({ type: 'music.set', args: { music: b.project.music } })
  return { ok: true, ops, skipped: b.skipped }
}
