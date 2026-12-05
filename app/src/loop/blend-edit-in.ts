/**
 * EXT-EDIT-IN-01(사용자 가이드 P0-01 "외부 프로그램에서 직접 수정한 내용의 반영 · 외부 프로그램의 고유 기능과 복잡한 구조를 손실 없이") —
 * 사람이 Blender 창에서 직접 고쳐 저장한 .blend와 지금 내장 장면의 **상태 비교**, 그리고 고친 것을 작품 명령으로 옮기기.
 * MOMENT-01(blend-moment.ts)의 값·연결·물체 변환 다섯 종류에서 넓힘: 노드 더하기·빼기·끄기·설정·자리 · 색 램프·곡선 · 재질(셰이더) 노드 트리 전부 ·
 * 모디파이어 더하기·빼기·차례·켜기·설정 · 앱이 만들 수 있는 기본 도형/빈 물체 더하기 · 앱이 더한 물체 빼기 · 재질 칸 바꾸기 · 숨김 · 부모 · 키프레임.
 *
 * 새 엔진을 만들지 않는다: 옮기는 길은 이미 있는 작품 명령 `blend.edit`(BLEND-ALL-01 구조 편집 포함) · 노출 입력은 `param.set`.
 * 구조 편집의 되돌리기는 지어내지 않고 사이드카가 지금 장면에서 만든다(`invert` partial — 편집마다 따로, 거절이면 Blender가 말한 이유).
 *
 * 정직하게 못 옮기는 것(이유와 함께 줄로 남김 · 조용히 버리지 않음): 사람이 만든(또는 원래 있던) 메시 물체 더하기·지우기(메시 자료를 지어내지 않음) ·
 * Edit Mode 메시 점 고침 · 모양 열쇠 · 새 재질 데이터·재질 칸 수 · 그룹 더하기·빼기·입출력 모양 · 영역(Simulation·Repeat)·그룹 노드 · 셰이더의
 * 이미지·램프·곡선 노드 더하기 · GN 노드의 연산 종류 밖 설정 · 연결 끄기 · 곡선 수정자가 있는 키프레임 곡선 · 드라이버 식 · 장면 프레임.
 */
import type { BlendSpec, GnRef, SidecarEdit } from '../model/blend.ts'
import { MOD_KINDS, OBJ_KINDS, nodeAddable, type AnimOwner, type ObjKind, type StructEdit } from '../model/blend-struct.ts'
import type { GnSocketRef, SceneState, StateCurve, StateGroup, StateModifier, StateNode, StateObject, StateValue } from './blend-sidecar.ts'

export type ChangeKind =
  | 'interface-value' | 'node-input' | 'link-add' | 'link-remove' | 'transform'
  | 'node-add' | 'node-remove' | 'node-mute' | 'node-setting' | 'link-mute'
  | 'modifier-add' | 'modifier-remove' | 'modifier-order' | 'modifier-toggle' | 'modifier-group'
  | 'object-add' | 'object-remove' | 'parent' | 'visibility' | 'material'
  | 'group-add' | 'group-remove' | 'interface-shape' | 'frame'
  // EXT-EDIT-IN-01
  | 'node-prop' | 'node-ramp' | 'node-curve' | 'node-move' | 'node-output' | 'modifier-prop' | 'material-data' | 'mesh-edit' | 'shape-keys' | 'animation' | 'driver'
/** 옮길 수 있는(그럴 수 있는) 종류 — 실제로 옮겨지는지는 줄마다(adopt가 붙음) · 구조 편집은 사이드카가 되돌리기를 만들 수 있어야 함 */
export const SUPPORTED_KINDS: readonly ChangeKind[] = ['interface-value', 'node-input', 'link-add', 'link-remove', 'transform',
  'node-add', 'node-remove', 'node-mute', 'node-setting', 'node-prop', 'node-ramp', 'node-curve', 'node-move', 'node-output',
  'modifier-add', 'modifier-remove', 'modifier-order', 'modifier-toggle', 'modifier-prop', 'object-add', 'object-remove', 'parent', 'visibility', 'material', 'animation']

/** 받아들이는 방법: 고친 기록 한 줄(되돌리는 짝) · 노출 입력 값(param) · 구조 편집(되돌리기는 사이드카가 지금 장면에서 — adoptResolve) */
export type Adopt = { edit: SidecarEdit; inverse: SidecarEdit } | { param: string; value: number; before: number } | { struct: StructEdit }
export interface StateChange { kind: ChangeKind; where: string; before?: unknown; after?: unknown; adopt?: Adopt; why?: string }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const sockKey = (s: GnSocketRef) => `${s.node}\u0000${s.index}`
const linkKey = (l: { from: GnSocketRef; to: GnSocketRef }) => `${sockKey(l.from)}\u0001${sockKey(l.to)}`
const isNumVal = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const editable = (v: StateValue): v is number | boolean | number[] => typeof v === 'boolean' || isNumVal(v) || (Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every(isNumVal))
const v3 = (v: number[]) => [v[0]!, v[1]!, v[2]!] as [number, number, number]
type Put = (kind: ChangeKind, where: string, before: unknown, after: unknown, adopt?: Adopt, why?: string) => void
type No = (kind: ChangeKind, where: string, before: unknown, after: unknown, why: string) => void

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
  const put: Put = (kind, where, before, after, adopt, why) => out.push({ kind, where, before, after, ...(adopt ? { adopt } : {}), ...(why ? { why } : {}) })
  const no: No = (kind, where, before, after, why) => put(kind, where, before, after, undefined, why)
  const S = (struct: StructEdit): Adopt => ({ struct })
  if (mine.frame !== theirs.frame) no('frame', '장면', mine.frame, theirs.frame, '프레임은 작품 시간축이 정함(장면 파일의 현재 프레임은 옮기지 않음)')
  const mats = new Set((mine.shaders ?? []).filter((g) => g.material === g.name).map((g) => g.name))
  const groupNames = new Set(mine.groups.map((g) => g.name))

  // 물체
  const A = new Map(mine.objects.map((o) => [o.name, o])), B = new Map(theirs.objects.map((o) => [o.name, o]))
  for (const [n, a] of A) if (!B.has(n)) {
    if (a.added && (OBJ_KINDS as readonly string[]).includes(a.added)) {
      for (const m of a.modifiers) put('modifier-remove', `${n} · ${m.name}`, m.name, null, S({ op: 'mod-remove', object: n, modifier: m.name }))
      put('object-remove', n, n, null, S({ op: 'obj-remove', object: n }))
    } else no('object-remove', n, n, null, '앱이 더하지 않은 물체를 지우면 메시 자료를 정확히 되살릴 수 없어 옮기지 않음(앱이 더한 기본 도형만)')
  }
  for (const [n, b] of B) {
    const a = A.get(n)
    if (!a) { objectAdd(b, put, no, groupNames); continue }
    for (const what of ['location', 'rotation', 'scale'] as const) {
      if (same(a[what], b[what])) continue
      const v = b[what], w = a[what]
      if (v.length === 3 && w.length === 3 && v.every(isNumVal) && w.every(isNumVal))
        put('transform', `${n} · ${what}`, w, v, { edit: { op: 'set-transform', object: n, what, value: v3(v) }, inverse: { op: 'set-transform', object: n, what, value: v3(w) } })
      else no('transform', `${n} · ${what}`, w, v, '값 모양이 셋이 아님')
    }
    if (a.parent !== b.parent || !same(a.parentInverse, b.parentInverse)) {
      if (!b.parentInverse) no('parent', n, a.parent, b.parent, '부모 역행렬을 읽지 못함(옛 사이드카)')
      else put('parent', n, a.parent, b.parent, S({ op: 'set-parent', object: n, parent: b.parent, parentInverse: b.parentInverse, basis: { location: b.location, rotation: b.rotation, scale: b.scale } }))
    }
    if (a.hidden !== b.hidden || a.hiddenRender !== b.hiddenRender) put('visibility', n, [a.hidden, a.hiddenRender], [b.hidden, b.hiddenRender], S({ op: 'set-hidden', object: n, viewport: b.hidden, render: b.hiddenRender }))
    if (a.materials.length !== b.materials.length) no('material', n, a.materials, b.materials, '재질 칸 수가 바뀜 — 칸 더하기·빼기는 옮기지 않음')
    else b.materials.forEach((m, slot) => {
      if (m === a.materials[slot]) return
      if (m !== null && !mats.has(m)) no('material', `${n} · 칸 ${slot}`, a.materials[slot], m, `새 재질 데이터(${m})는 지금 장면에 없어 옮기지 않음`)
      else put('material', `${n} · 칸 ${slot}`, a.materials[slot], m, S({ op: 'set-material', object: n, slot, material: m }))
    })
    if (a.mesh && b.mesh && a.mesh.hash !== b.mesh.hash) no('mesh-edit', n, a.mesh, b.mesh, '메시 점·면을 직접 고친 것(Edit Mode)은 옮길 편집이 없어 옮기지 않음')
    if ((a.shapeKeys ?? 0) !== (b.shapeKeys ?? 0)) no('shape-keys', n, a.shapeKeys ?? 0, b.shapeKeys ?? 0, '모양 열쇠(Shape Keys)는 옮기지 않음')
    modifierDiff(n, a, b, exposed, groupNames, put, no)
  }

  // 노드 트리(GN)
  const refs = refsByGroup(mine)
  const GA = new Map(mine.groups.map((g) => [g.name, g])), GB = new Map(theirs.groups.map((g) => [g.name, g]))
  for (const n of GA.keys()) if (!GB.has(n)) no('group-remove', n, n, null, '그룹이 장면에서 빠짐 — 옮기지 않음')
  for (const [gn, gb] of GB) {
    const ga = GA.get(gn)
    if (!ga) { no('group-add', gn, null, gn, '새 그룹은 옮기지 않음'); continue }
    groupDiff(ga, gb, refs.get(gn), false, put, no)
  }
  // 재질(셰이더) 노드 트리 — 옛 사이드카 답(shaders 없음)이면 비교하지 않음
  if (mine.shaders && theirs.shaders) {
    const key = (g: StateGroup) => `${g.material}\u0000${g.name}`
    const SA = new Map(mine.shaders.map((g) => [key(g), g])), SB = new Map(theirs.shaders.map((g) => [key(g), g]))
    for (const [k, g] of SA) if (!SB.has(k)) no('material-data', `재질 ${g.material}${g.name !== g.material ? ` · ${g.name}` : ''}`, g.name, null, '재질 데이터(또는 그 안쪽 그룹)가 빠짐 — 옮기지 않음')
    for (const [k, gb] of SB) {
      const ga = SA.get(k), where = `재질 ${gb.material}${gb.name !== gb.material ? ` · ${gb.name}` : ''}`
      if (!ga) { no('material-data', where, null, gb.name, '새 재질 데이터(또는 그 안쪽 그룹)는 옮기지 않음'); continue }
      if (!!ga.noNodes !== !!gb.noNodes) { no('material-data', where, !ga.noNodes, !gb.noNodes, '재질의 노드 쓰기 켜기·끄기는 옮기지 않음'); continue }
      // 작품 편집의 재질 참조는 그 재질을 쓰는 물체 이름을 함께 적는다(재질 편집 칸과 같은 모양) — 쓰는 물체가 없으면 참조 없음(줄마다 이유)
      const user = mine.objects.find((o) => o.materials.includes(gb.material!))?.name
      groupDiff(ga, gb, user ? { object: user, modifier: '', group: gb.name, material: gb.material! } : undefined, true, put, no)
    }
  }
  animationDiff(mine.animation, theirs.animation, put, no)
  if (mine.drivers && theirs.drivers) {
    const k = (d: { owner: string; name: string; path: string; index: number }) => `${d.owner}\u0000${d.name}\u0000${d.path}\u0000${d.index}`
    const DA = new Map(mine.drivers.map((d) => [k(d), d])), DB = new Map(theirs.drivers.map((d) => [k(d), d]))
    for (const key of new Set([...DA.keys(), ...DB.keys()])) {
      const a = DA.get(key), b = DB.get(key)
      if (!same(a, b)) no('driver', `${(a ?? b)!.owner} ${(a ?? b)!.name} · ${(a ?? b)!.path}[${(a ?? b)!.index}]`, a?.expr ?? null, b?.expr ?? null, '드라이버(식·변수)는 옮기지 않음 — 식은 그대로 두고 알림')
    }
  }
  return out
}

function objectAdd(b: StateObject, put: Put, no: No, groupNames: Set<string>) {
  const n = b.name
  const kind: ObjKind | null = b.type === 'EMPTY' ? 'empty' : b.type === 'MESH' && b.primitive && (OBJ_KINDS as readonly string[]).includes(b.primitive) ? b.primitive as ObjKind : null
  if (!kind) { no('object-add', n, null, n, b.type === 'MESH' ? '이 메시는 앱이 만들 수 있는 기본 도형과 점이 달라 옮기지 않음(메시 자료를 지어내지 않음)' : `이 종류(${b.type}) 물체는 앱 편집으로 만들 수 없어 옮기지 않음`); return }
  put('object-add', n, null, n, { struct: { op: 'obj-add', kind, name: n, location: v3(b.location), rotation: v3(b.rotation), scale: v3(b.scale) } })
  if (b.parent) {
    if (!b.parentInverse) no('parent', n, null, b.parent, '부모 역행렬을 읽지 못함(옛 사이드카)')
    else put('parent', n, null, b.parent, { struct: { op: 'set-parent', object: n, parent: b.parent, parentInverse: b.parentInverse, basis: { location: b.location, rotation: b.rotation, scale: b.scale } } })
  }
  if (b.hidden || b.hiddenRender) put('visibility', n, [false, false], [b.hidden, b.hiddenRender], { struct: { op: 'set-hidden', object: n, viewport: b.hidden, render: b.hiddenRender } })
  if (b.materials.some((m) => m !== null) || b.materials.length) no('material', n, [], b.materials, '새 물체의 재질 칸은 옮기지 않음(칸 더하기 편집이 없음)')
  if (b.shapeKeys) no('shape-keys', n, 0, b.shapeKeys, '모양 열쇠(Shape Keys)는 옮기지 않음')
  b.modifiers.forEach((m, i) => modAdd(n, m, i, groupNames, put, no))
}

function modAdd(n: string, m: StateModifier, index: number, groupNames: Set<string>, put: Put, no: No) {
  const w = `${n} · ${m.name}`
  if (!MOD_KINDS.some((k) => k.type === m.type)) return no('modifier-add', w, null, m.type, `이 종류(${m.type}) 수정자는 앱 편집으로 더하지 않음`)
  if (m.props === null || m.props === undefined) return no('modifier-add', w, null, m.type, `수정자 설정을 읽지 못함${m.propsWhy ? `: ${m.propsWhy}` : ''}`)
  if (m.type === 'NODES' && (!m.group || !groupNames.has(m.group))) return no('modifier-add', w, null, m.group ?? null, '그 GN 그룹이 지금 장면에 없음 — 새 그룹은 옮기지 않음')
  put('modifier-add', w, null, m.type, { struct: { op: 'mod-add', object: n, type: m.type, name: m.name, index, props: m.props, viewport: m.on, render: m.render ?? m.on, ...(m.type === 'NODES' ? { group: m.group!, inputs: (m.inputs ?? {}) as Record<string, number> } : {}) } })
}

function modifierDiff(n: string, a: StateObject, b: StateObject, exposed: BlendSpec['exposed'], groupNames: Set<string>, put: Put, no: No) {
  const an = a.modifiers.map((m) => m.name), bn = b.modifiers.map((m) => m.name)
  for (const m of a.modifiers) if (!bn.includes(m.name)) {
    if (MOD_KINDS.some((k) => k.type === m.type)) put('modifier-remove', `${n} · ${m.name}`, m.name, null, { struct: { op: 'mod-remove', object: n, modifier: m.name } })
    else no('modifier-remove', `${n} · ${m.name}`, m.name, null, `이 종류(${m.type}) 수정자는 빼면 정확히 되살릴 수 없어 옮기지 않음`)
  }
  // 차례: 빼고 → 더하고(그 자리에) → 남은 차이를 옮기기로(앞에서부터 제자리에)
  const list = an.filter((x) => bn.includes(x)), added = new Set<string>()
  b.modifiers.forEach((m, i) => { if (!an.includes(m.name)) { modAdd(n, m, i, groupNames, put, no); added.add(m.name); list.splice(Math.min(i, list.length), 0, m.name) } })
  const moves: { modifier: string; index: number }[] = []
  bn.forEach((name, i) => { const at = list.indexOf(name); if (at >= 0 && at !== i) { list.splice(at, 1); list.splice(i, 0, name); moves.push({ modifier: name, index: i }) } })
  if (moves.length) {
    const blocked = moves.some((x) => added.has(x.modifier))
    for (const x of moves) put('modifier-order', `${n} · ${x.modifier}`, an, bn, blocked ? undefined : { struct: { op: 'mod-move', object: n, modifier: x.modifier, index: x.index } }, blocked ? '새로 더한 수정자의 차례를 함께 맞출 수 없음' : undefined)
  }
  for (const mn of an.filter((x) => bn.includes(x))) {
    const ma = a.modifiers.find((m) => m.name === mn)!, mb = b.modifiers.find((m) => m.name === mn)!, w = `${n} · ${mn}`
    if (ma.type !== mb.type || ma.group !== mb.group) { no('modifier-group', w, ma.group ?? ma.type, mb.group ?? mb.type, '모디파이어가 가리키는 그룹이 바뀜 — 옮기지 않음'); continue }
    if (ma.on !== mb.on || (ma.render ?? ma.on) !== (mb.render ?? mb.on)) put('modifier-toggle', w, [ma.on, ma.render], [mb.on, mb.render], { struct: { op: 'mod-on', object: n, modifier: mn, viewport: mb.on, render: mb.render ?? mb.on } })
    if (!same(ma.props, mb.props)) {
      if (!ma.props || !mb.props) no('modifier-prop', w, ma.props ?? null, mb.props ?? null, `수정자 설정을 읽지 못함${(mb.propsWhy ?? ma.propsWhy) ? `: ${mb.propsWhy ?? ma.propsWhy}` : ''}`)
      else {
        const props: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(mb.props)) if (!same(v, ma.props[k])) props[k] = v
        const gone = Object.keys(ma.props).filter((k) => !(k in mb.props!))
        if (gone.length) no('modifier-prop', w, gone, null, `설정 ${gone.join(', ')}이(가) 읽히지 않게 됨 — 옮기지 않음`)
        if (Object.keys(props).length) put('modifier-prop', w, Object.fromEntries(Object.keys(props).map((k) => [k, ma.props![k]])), props, { struct: { op: 'mod-set', object: n, modifier: mn, props } })
      }
    }
    if (!ma.group) continue
    const ref: GnRef = { object: n, modifier: mn, group: ma.group }
    for (const [input, v] of Object.entries(mb.inputs ?? {})) {
      const w0 = (ma.inputs ?? {})[input]
      if (w0 === undefined || same(v, w0)) continue
      const x = exposed.find((e) => e.input === input && e.ref.object === n && e.ref.modifier === mn)
      if (x) { if (isNumVal(v) && isNumVal(w0)) put('interface-value', `${w} · ${input}`, w0, v, { param: x.param, value: v, before: w0 }); else no('interface-value', `${w} · ${input}`, w0, v, '노출 입력이 숫자가 아님') }
      else if (editable(v) && editable(w0)) put('interface-value', `${w} · ${input}`, w0, v, { edit: { op: 'set-interface', ref, input, value: v }, inverse: { op: 'set-interface', ref, input, value: w0 } })
      else no('interface-value', `${w} · ${input}`, w0, v, '값 모양을 옮길 수 없음')
    }
  }
}

const GN_PROPS = ['operation', 'data_type', 'domain'] as const
/** 노드 설정 글 → node-add가 받는 글(빈 글·64자 넘는 글은 null = 못 옮김) */
function addSettings(b: StateNode): Record<string, string> | null {
  const s: Record<string, string> = {}
  for (const [k, v] of Object.entries(b.settings ?? {})) { if (v === '') continue; if (v.length > 64) return null; s[k] = v }
  return s
}

function groupDiff(ga: StateGroup, gb: StateGroup, ref: GnRef | undefined, shader: boolean, put: Put, no: No) {
  const g = shader ? `재질 ${gb.material}${gb.name !== gb.material ? ` · ${gb.name}` : ''}` : ga.name
  const R = ref ? (ref.material !== undefined ? ref : { ...ref, group: ga.name }) : undefined
  const noRef = shader ? '이 재질을 쓰는 물체가 지금 장면에 없음(작품 편집 참조를 만들 수 없음)' : '이 그룹에 닿는 GN 모디파이어가 없음'
  if (!same(ga.interface, gb.interface)) no('interface-shape', g, ga.interface.map((i) => i.name), gb.interface.map((i) => i.name), '그룹 입력·출력 모양 바꾸기는 옮기지 않음')
  const NA = new Map(ga.nodes.map((n) => [n.name, n])), NB = new Map(gb.nodes.map((n) => [n.name, n]))
  const gone = new Set<string>(), born = new Set<string>()
  for (const [n, a] of NA) if (!NB.has(n)) {
    if (!R) no('node-remove', `${g} · ${n}`, n, null, noRef)
    else if (!nodeAddable(a.type, shader)) no('node-remove', `${g} · ${n}`, n, null, `이 종류(${a.type}) 노드는 빼면 정확히 되살릴 수 없어 옮기지 않음`)
    else { put('node-remove', `${g} · ${n}`, n, null, { struct: { op: 'node-remove', ref: R, node: n } }); gone.add(n) }
  }
  for (const [n, b] of NB) if (!NA.has(n)) {
    const w = `${g} · ${n}`, settings = addSettings(b)
    if (!R) { no('node-add', w, null, n, noRef); continue }
    if (!nodeAddable(b.type, shader)) { no('node-add', w, null, b.type, `이 종류(${b.type}) 노드는 앱 편집으로 더하지 않음(영역·그룹 노드·그룹 입출력 · 재질의 이미지·램프·곡선)`); continue }
    if (!settings) { no('node-add', w, null, b.type, '설정 글이 길어(64자 넘음) 그대로 옮길 수 없음'); continue }
    put('node-add', w, null, b.type, { struct: { op: 'node-add', ref: R, type: b.type, name: n, ...(b.location ? { location: b.location } : {}), settings,
      inputs: b.inputs.filter((i) => editable(i.value)).map((i) => ({ index: i.index, value: i.value })), ...(shader && b.outputs?.length ? { outputs: b.outputs.filter((o) => editable(o.value)).map((o) => ({ index: o.index, value: o.value })) } : {}), ...(b.mute ? { mute: true } : {}) } })
    born.add(n)
    if (b.curves) put('node-curve', w, null, b.curves.map((c) => c.length), { struct: { op: 'curve-set', ref: R, node: n, curves: b.curves } })
    if (b.ramp) put('node-ramp', w, null, b.ramp.points.length, { struct: { op: 'ramp-set', ref: R, node: n, ramp: b.ramp } })
  }
  const nodesOk = new Set([...NA.keys()].filter((n) => NB.has(n)))
  const LA = new Map(ga.links.map((l) => [linkKey(l), l])), LB = new Map(gb.links.map((l) => [linkKey(l), l]))
  for (const [k, l] of LA) if (!LB.has(k)) {
    const w = `${g} · ${l.from.node}.${l.from.socket} → ${l.to.node}.${l.to.socket}`
    if (gone.has(l.from.node) || gone.has(l.to.node)) continue // 노드 빼기에 함께 들어감(되돌리기가 연결까지 되살림)
    if (!R) no('link-remove', w, true, false, noRef)
    else if (!nodesOk.has(l.from.node) || !nodesOk.has(l.to.node)) no('link-remove', w, true, false, '못 옮긴 노드 빼기의 연결(노드와 함께 못 옮김)')
    else put('link-remove', w, true, false, { edit: { op: 'unlink', ref: R, from: l.from, to: l.to }, inverse: { op: 'link', ref: R, from: l.from, to: l.to } })
  }
  for (const [k, l] of LB) {
    const w = `${g} · ${l.from.node}.${l.from.socket} → ${l.to.node}.${l.to.socket}`
    const a = LA.get(k)
    if (a) { if (a.muted !== l.muted) no('link-mute', w, a.muted, l.muted, '연결 끄기는 옮기지 않음'); continue }
    const ok = (x: string) => nodesOk.has(x) || born.has(x)
    if (!R) no('link-add', w, false, true, noRef)
    else if (!ok(l.from.node) || !ok(l.to.node)) no('link-add', w, false, true, '못 옮긴 새 노드에 닿는 연결(노드와 함께 못 옮김)')
    else put('link-add', w, false, true, { edit: { op: 'link', ref: R, from: l.from, to: l.to }, inverse: { op: 'unlink', ref: R, from: l.from, to: l.to } })
    if (l.muted && R && ok(l.from.node) && ok(l.to.node)) no('link-mute', w, false, true, '연결 끄기는 옮기지 않음')
  }
  for (const n of nodesOk) nodeDiff(g, NA.get(n)!, NB.get(n)!, R, shader, noRef, put, no)
}

function nodeDiff(g: string, a: StateNode, b: StateNode, R: GnRef | undefined, shader: boolean, noRef: string, put: Put, no: No) {
  const n = a.name, w = `${g} · ${n}`
  if (a.type !== b.type) return no('node-setting', w, a.type, b.type, '같은 이름 다른 종류의 노드 — 옮기지 않음')
  const nr = (kind: ChangeKind, where: string, before: unknown, after: unknown, adopt: Adopt) => (R ? put(kind, where, before, after, adopt) : no(kind, where, before, after, noRef))
  if (a.mute !== b.mute) nr('node-mute', w, a.mute, b.mute, { struct: { op: 'node-mute', ref: R!, node: n, mute: b.mute } })
  if (b.location && a.location && !same(a.location, b.location)) nr('node-move', w, a.location, b.location, { struct: { op: 'node-move', ref: R!, node: n, location: b.location } })
  if (!shader) for (const p of GN_PROPS) if (a[p] !== b[p]) {
    if (typeof b[p] === 'string') nr('node-setting', `${w} · ${p}`, a[p], b[p], { struct: { op: 'node-setting', ref: R!, node: n, prop: p, value: b[p]! } })
    else no('node-setting', `${w} · ${p}`, a[p], b[p], '설정이 사라짐 — 옮기지 않음')
  }
  for (const k of new Set([...Object.keys(a.settings ?? {}), ...Object.keys(b.settings ?? {})])) {
    const x = a.settings?.[k], y = b.settings?.[k], kind = b.settingKinds?.[k]
    if (x === y || (!shader && (GN_PROPS as readonly string[]).includes(k))) continue
    const ww = `${w} · ${k}`
    if (y === undefined || x === undefined) no('node-setting', ww, x, y, '설정이 생기거나 사라짐 — 옮기지 않음')
    else if (!shader) no('node-setting', ww, x, y, '이 GN 노드 설정은 앱 편집(연산·자료형·영역 밖)에 없어 옮기지 않음')
    else if (kind === 'ENUM') nr('node-setting', ww, x, y, { struct: { op: 'node-setting', ref: R!, node: n, prop: k, value: y } })
    else if (kind === 'BOOLEAN' || kind === 'INT' || kind === 'FLOAT') {
      const v = kind === 'BOOLEAN' ? y === 'True' : Number(y)
      if (typeof v === 'number' && !Number.isFinite(v)) no('node-prop', ww, x, y, '숫자로 읽을 수 없음')
      else nr('node-prop', ww, x, y, { struct: { op: 'node-prop', ref: R!, node: n, prop: k, value: v } })
    } else no('node-setting', ww, x, y, '글 설정은 옮기지 않음')
  }
  if (!same(a.ramp, b.ramp)) { if (b.ramp) nr('node-ramp', w, a.ramp?.points.length, b.ramp.points.length, { struct: { op: 'ramp-set', ref: R!, node: n, ramp: b.ramp } }); else no('node-ramp', w, a.ramp, null, '램프가 사라짐 — 옮기지 않음') }
  if (!same(a.curves, b.curves)) { if (b.curves) nr('node-curve', w, a.curves?.map((c) => c.length), b.curves.map((c) => c.length), { struct: { op: 'curve-set', ref: R!, node: n, curves: b.curves } }); else no('node-curve', w, a.curves, null, '곡선이 사라짐 — 옮기지 않음') }
  for (const ob of b.outputs ?? []) {
    const oa = a.outputs?.find((x) => x.index === ob.index)
    if (!oa || same(oa.value, ob.value)) continue
    if (!R) no('node-output', `${w} 출력 ${ob.index}`, oa.value, ob.value, noRef)
    else if (!editable(ob.value) || !editable(oa.value)) no('node-output', `${w} 출력 ${ob.index}`, oa.value, ob.value, '값 모양을 옮길 수 없음')
    else put('node-output', `${w} 출력 ${ob.index}`, oa.value, ob.value, { edit: { op: 'set-input', ref: R, node: n, socket: ob.index, value: ob.value, out: true }, inverse: { op: 'set-input', ref: R, node: n, socket: ob.index, value: oa.value, out: true } })
  }
  for (const sb of b.inputs) {
    const sa = a.inputs.find((x) => x.index === sb.index)
    if (!sa || sa.name !== sb.name || same(sa.value, sb.value)) continue
    const ww = `${g} · ${n}.${sb.name}`
    if (sb.linked) continue // 연결이 들어온 소켓의 값은 쓰이지 않음 — 결과에 영향 없음(받아들일 것 없음)
    if (!R) no('node-input', ww, sa.value, sb.value, noRef)
    else if (!editable(sb.value) || !editable(sa.value)) no('node-input', ww, sa.value, sb.value, '값 모양을 옮길 수 없음')
    else put('node-input', ww, sa.value, sb.value, { edit: { op: 'set-input', ref: R, node: n, socket: sb.index, value: sb.value }, inverse: { op: 'set-input', ref: R, node: n, socket: sb.index, value: sa.value } })
  }
}

function animationDiff(A0: StateCurve[] | undefined, B0: StateCurve[] | undefined, put: Put, no: No) {
  if (!A0 || !B0) return
  const k = (c: StateCurve) => `${c.owner}\u0000${c.name}\u0000${c.path}\u0000${c.index}`
  const A = new Map(A0.map((c) => [k(c), c])), B = new Map(B0.map((c) => [k(c), c]))
  for (const key of new Set([...A.keys(), ...B.keys()])) {
    const a = A.get(key), b = B.get(key), c = (a ?? b)!
    if (same(a, b)) continue
    const w = `${c.owner === 'object' ? '물체' : c.owner === 'group' ? 'GN 그룹' : '재질'} ${c.name} · ${c.path}[${c.index}]`
    if (a?.modifiers || b?.modifiers) { no('animation', w, a?.keys.length ?? 0, b?.keys.length ?? 0, '곡선 수정자(F-Curve Modifier)가 있는 곡선은 옮기지 않음'); continue }
    const owner = { [c.owner]: c.name } as AnimOwner
    put('animation', w, a?.keys.length ?? 0, b?.keys.length ?? 0, { struct: { op: 'fcurve-set', owner, path: c.path, index: c.index, keys: b?.keys ?? null, ...(b && (b.extrap === 'CONSTANT' || b.extrap === 'LINEAR') ? { extrap: b.extrap } : {}) } })
  }
}

// ------------------------------------------------------------------ 옮기기

type AdoptOp = { type: 'blend.edit'; args: { nodeId: string; edit: SidecarEdit; inverse: SidecarEdit } } | { type: 'param.set'; args: { nodeId: string; paramId: string; base: number } }
/** 보내는 차례(실행 취소는 거꾸로): 빼기 → 물체 더하기 → 노드 더하기·설정 → 연결 → 값 → 수정자 → 재질·숨김·부모·변환 → 키프레임 → 물체 빼기 */
const RANK: Partial<Record<ChangeKind, number>> = {
  'link-remove': 0, 'node-remove': 1, 'modifier-remove': 2, 'object-add': 3, 'node-add': 4, 'node-curve': 5, 'node-ramp': 5, 'node-setting': 6, 'node-prop': 6, 'node-mute': 7, 'node-move': 7,
  'link-add': 8, 'node-input': 9, 'node-output': 9, 'modifier-add': 10, 'modifier-order': 11, 'modifier-toggle': 12, 'modifier-prop': 12, 'interface-value': 13,
  material: 14, visibility: 15, parent: 16, transform: 17, animation: 18, 'object-remove': 19,
}
const ordered = (changes: readonly StateChange[]) => changes.filter((c) => c.adopt).map((c, i) => ({ c, i })).sort((x, y) => ((RANK[x.c.kind] ?? 30) - (RANK[y.c.kind] ?? 30)) || x.i - y.i).map((x) => x.c)
/** -0은 JSON이 못 지켜 작품 형식이 거절함 — Blender에서는 0과 같으므로 0으로(JSON 한 바퀴) */
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const toOp = (nodeId: string, a: Adopt, inverse?: StructEdit): AdoptOp => 'param' in a ? { type: 'param.set', args: { nodeId, paramId: a.param, base: a.value } }
  : { type: 'blend.edit', args: { nodeId, edit: plain('struct' in a ? a.struct : a.edit), inverse: plain('struct' in a ? inverse! : a.inverse) } }

/** 되돌리기가 이미 있는 것(값·연결·물체 변환·노출 입력)만 작품 명령으로 — 구조 편집 줄은 left(adoptResolve가 사이드카에 되돌리기를 물어 옮김) */
export function adoptOps(nodeId: string, changes: readonly StateChange[]): { ops: AdoptOp[]; left: StateChange[] } {
  const take = ordered(changes).filter((c) => !('struct' in c.adopt!))
  return { ops: take.map((c) => toOp(nodeId, c.adopt!)), left: changes.filter((c) => !c.adopt || 'struct' in c.adopt) }
}

export type InvertEach = (edits: StructEdit[]) => Promise<{ ok: true; inverses: (StructEdit | null)[]; errors: (string | null)[] } | { ok: false; why: string }>
/**
 * 옮길 수 있는 줄 전부 → 작품 명령(실행 취소 한 칸). 구조 편집의 되돌리기는 사이드카가 지금 장면에서 차례로(앞 편집이 들어간 장면 기준) 만든다.
 * Blender가 거절한 편집은 그 줄을 '못 옮김'(Blender가 말한 이유)으로 바꾸고, 그 노드에 닿는 연결 줄도 함께 못 옮김으로 — 지어내지 않음.
 */
export async function adoptResolve(nodeId: string, changes: readonly StateChange[], invert: InvertEach): Promise<{ ok: true; ops: AdoptOp[]; changes: StateChange[] } | { ok: false; why: string }> {
  const list = changes.map((c) => ({ ...c }))
  const take = ordered(list), structs = take.filter((c) => 'struct' in c.adopt!)
  const inv = new Map<StateChange, StructEdit>()
  if (structs.length) {
    const r = await invert(structs.map((c) => (c.adopt as { struct: StructEdit }).struct))
    if (!r.ok) return r
    const failedNodes = new Set<string>()
    structs.forEach((c, i) => {
      const x = r.inverses[i]
      if (x) { inv.set(c, x); return }
      const e = (c.adopt as { struct: StructEdit }).struct
      if (e.op === 'node-add') failedNodes.add(`${e.ref.material ?? ''}\u0000${e.ref.group}\u0000${e.name}`)
      delete c.adopt; c.why = `Blender가 받지 않음: ${r.errors[i] ?? '이유 없음'}`
    })
    if (failedNodes.size) for (const c of list) {
      const a = c.adopt; if (!a || 'param' in a || 'struct' in a || (a.edit.op !== 'link' && a.edit.op !== 'unlink')) continue
      const e = a.edit, key = (node: string) => `${e.ref.material ?? ''}\u0000${e.ref.group}\u0000${node}`
      if (failedNodes.has(key(e.from.node)) || failedNodes.has(key(e.to.node))) { delete c.adopt; c.why = '그 노드를 옮기지 못해 연결도 함께 못 옮김' }
    }
  }
  return { ok: true, ops: ordered(list).map((c) => toOp(nodeId, c.adopt!, inv.get(c))), changes: list }
}

/** 고친 것 종류별 셈(측정·화면용) */
export function changeTally(changes: readonly StateChange[]): Record<string, { total: number; adopted: number }> {
  const t: Record<string, { total: number; adopted: number }> = {}
  for (const c of changes) { const x = (t[c.kind] ??= { total: 0, adopted: 0 }); x.total++; if (c.adopt) x.adopted++ }
  return t
}
