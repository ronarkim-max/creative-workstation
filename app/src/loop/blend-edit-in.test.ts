/** EXT-EDIT-IN-01 Blender에서 직접 고친 것 받아들이기(넓힌 종류). 등급: unit(진짜 Blender 아님 — 진짜 bpy 왕복은 docs/working/evidence/EXT-EDIT-20261125/measure.mjs · integrations/tests/test_blender_edit_in.py). */
import { describe, expect, it } from 'vitest'
import { blendSceneNode, editProblem, inverseProblem, type BlendAsset, type GnRef } from '../model/blend.ts'
import type { StructEdit } from '../model/blend-struct.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import type { SceneState, StateNode } from './blend-sidecar.ts'
import { adoptOps, adoptResolve, stateDiff, type StateChange } from './blend-edit-in.ts'

const ref: GnRef = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
const mat: GnRef = { object: 'Tree', modifier: '', group: 'Bark', material: 'Bark' }
const asset: BlendAsset = { copy: 'blend/tree.blend', source: { name: 'tree.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }
const node = (name: string, type: string, more: Partial<StateNode> = {}): StateNode => ({ name, type, mute: false, inputs: [], location: [0, 0], ...more })
const base = (): SceneState => ({
  frame: 1, notIncluded: [], drivers: [],
  objects: [
    { name: 'Tree', type: 'MESH', parent: null, location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: ['Bark'], parentInverse: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      mesh: { verts: 8, faces: 6, hash: 'm1' },
      modifiers: [{ name: 'GeometryNodes', type: 'NODES', on: true, render: true, group: 'Branch', inputs: { Spread: 0.5 }, props: { show_group_selector: true } },
        { name: 'Bevel', type: 'BEVEL', on: true, render: true, props: { width: 0.1, segments: 1 } }] },
    { name: 'Marker', type: 'EMPTY', parent: null, location: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: [], modifiers: [], added: 'empty', parentInverse: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
  ],
  groups: [{ name: 'Branch', interface: [{ name: 'Geometry', dir: 'in', type: 'NodeSocketGeometry' }],
    nodes: [
      node('In', 'NodeGroupInput'), node('Out', 'NodeGroupOutput'),
      node('Grid', 'GeometryNodeMeshGrid', { inputs: [{ index: 0, name: 'Size X', value: 1, linked: false }] }),
      node('Math', 'ShaderNodeMath', { operation: 'MULTIPLY', settings: { operation: 'MULTIPLY', use_clamp: 'False' }, settingKinds: { operation: 'ENUM', use_clamp: 'BOOLEAN' }, inputs: [{ index: 0, name: 'Value', value: 0.5, linked: false }] }),
    ],
    links: [{ from: { node: 'Grid', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Out', socket: 'Geometry', dir: 'in', index: 0 }, muted: false }] }],
  shaders: [{ name: 'Bark', material: 'Bark', interface: [], links: [{ from: { node: 'BSDF', socket: 'BSDF', dir: 'out', index: 0 }, to: { node: 'Output', socket: 'Surface', dir: 'in', index: 0 }, muted: false }],
    nodes: [node('BSDF', 'ShaderNodeBsdfPrincipled', { settings: { distribution: 'MULTI_GGX' }, settingKinds: { distribution: 'ENUM' }, inputs: [{ index: 0, name: 'Base Color', value: [0.8, 0.8, 0.8, 1], linked: false }] }), node('Output', 'ShaderNodeOutputMaterial', { settings: { is_active_output: 'True', target: 'ALL' }, settingKinds: { is_active_output: 'BOOLEAN', target: 'ENUM' } })] },
  { name: 'Stone', material: 'Stone', interface: [], links: [], nodes: [] }],
  animation: [],
})
const structOf = (c: StateChange) => (c.adopt && 'struct' in c.adopt ? c.adopt.struct : null)

describe('stateDiff — 넓힌 구조 고침', () => {
  it('GN 노드 더하기(설정·값·자리 그대로) + 새 노드에 닿는 연결 + 노드 빼기는 연결을 함께', () => {
    const t = base(), g = t.groups[0]!
    g.nodes.push(node('Cube', 'GeometryNodeMeshCube', { location: [200, 40], settings: { fill_type: 'NGON' }, inputs: [{ index: 0, name: 'Size', value: [2, 2, 2], linked: false }] }))
    g.links = [{ from: { node: 'Cube', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Out', socket: 'Geometry', dir: 'in', index: 0 }, muted: false }]
    g.nodes = g.nodes.filter((n) => n.name !== 'Grid')
    const ch = stateDiff(base(), t)
    const add = ch.find((c) => c.kind === 'node-add')!, rm = ch.find((c) => c.kind === 'node-remove')!
    expect(structOf(add)).toEqual({ op: 'node-add', ref, type: 'GeometryNodeMeshCube', name: 'Cube', location: [200, 40], settings: { fill_type: 'NGON' }, inputs: [{ index: 0, value: [2, 2, 2] }] })
    expect(structOf(rm)).toEqual({ op: 'node-remove', ref, node: 'Grid' })
    expect(ch.filter((c) => c.kind === 'link-remove')).toEqual([]) // Grid → Out은 노드 빼기에 함께
    expect(ch.find((c) => c.kind === 'link-add')!.adopt).toEqual({ edit: { op: 'link', ref, from: g.links[0]!.from, to: g.links[0]!.to }, inverse: { op: 'unlink', ref, from: g.links[0]!.from, to: g.links[0]!.to } })
  })
  it('그룹 입출력·영역 노드는 이유와 함께 거절 · 그 노드에 닿는 연결도', () => {
    const t = base(), g = t.groups[0]!
    g.nodes.push(node('Sim', 'GeometryNodeSimulationInput'))
    g.links.push({ from: { node: 'Sim', socket: 'Geometry', dir: 'out', index: 0 }, to: { node: 'Out', socket: 'Geometry', dir: 'in', index: 0 }, muted: false })
    g.nodes = g.nodes.filter((n) => n.name !== 'In')
    const ch = stateDiff(base(), t)
    expect(ch.map((c) => [c.kind, !!c.adopt])).toEqual(expect.arrayContaining([['node-add', false], ['node-remove', false], ['link-add', false]]))
    expect(ch.every((c) => c.adopt || (c.why ?? '').length > 0)).toBe(true)
  })
  it('노드 끄기·연산·셰이더 설정(고르기·참거짓)·자리·GN의 다른 설정', () => {
    const t = base(), m = t.groups[0]!.nodes.find((n) => n.name === 'Math')!
    m.mute = true; m.operation = 'ADD'; m.settings = { operation: 'ADD', use_clamp: 'True' }; m.location = [10, 20]
    const o = t.shaders![0]!.nodes.find((n) => n.name === 'Output')!; o.settings = { is_active_output: 'False', target: 'EEVEE' }
    const ch = stateDiff(base(), t)
    const s = ch.map(structOf).filter(Boolean) as StructEdit[]
    expect(s).toEqual(expect.arrayContaining([
      { op: 'node-mute', ref, node: 'Math', mute: true }, { op: 'node-setting', ref, node: 'Math', prop: 'operation', value: 'ADD' }, { op: 'node-move', ref, node: 'Math', location: [10, 20] },
      { op: 'node-setting', ref: mat, node: 'Output', prop: 'target', value: 'EEVEE' }, { op: 'node-prop', ref: mat, node: 'Output', prop: 'is_active_output', value: false },
    ]))
    // GN 노드의 연산·자료형·영역 밖 설정(여기서는 use_clamp)은 앱 편집에 없어 거절
    expect(ch.find((c) => c.where.endsWith('use_clamp'))).toMatchObject({ kind: 'node-setting', why: expect.stringContaining('GN 노드 설정') })
  })
  it('재질 노드 트리: 노드 더하기(Noise) + 연결 + 기본 색 값 · 재질 칸 바꾸기 · 새 재질 데이터는 거절', () => {
    const t = base(), sh = t.shaders![0]!
    sh.nodes.push(node('Noise', 'ShaderNodeTexNoise', { location: [-300, 0], settings: { noise_dimensions: '3D', normalize: 'True' }, inputs: [{ index: 2, name: 'Scale', value: 12, linked: false }] }))
    sh.links.push({ from: { node: 'Noise', socket: 'Color', dir: 'out', index: 1 }, to: { node: 'BSDF', socket: 'Base Color', dir: 'in', index: 0 }, muted: false })
    sh.nodes[0]!.inputs[0]!.value = [0.2, 0.1, 0.05, 1]
    sh.nodes[0]!.inputs[0]!.linked = true // 이제 연결이 들어옴 → 값은 안 쓰임(줄 없음)
    t.objects[0]!.materials = ['Stone']
    t.shaders!.push({ name: 'Moss', material: 'Moss', interface: [], links: [], nodes: [] })
    const ch = stateDiff(base(), t)
    expect(structOf(ch.find((c) => c.kind === 'node-add')!)).toMatchObject({ op: 'node-add', ref: mat, type: 'ShaderNodeTexNoise', settings: { noise_dimensions: '3D', normalize: 'True' } })
    expect(ch.find((c) => c.kind === 'link-add')!.adopt).toBeTruthy()
    expect(ch.find((c) => c.kind === 'node-input')).toBeUndefined()
    expect(structOf(ch.find((c) => c.kind === 'material')!)).toEqual({ op: 'set-material', object: 'Tree', slot: 0, material: 'Stone' })
    expect(ch.find((c) => c.kind === 'material-data')).toMatchObject({ why: expect.stringContaining('새 재질') })
  })
  it('모디파이어 더하기(그 자리·설정 그대로) · 빼기 · 차례 · 켜기 · 설정 바꾸기', () => {
    const t = base(), o = t.objects[0]!
    o.modifiers[1]!.props = { width: 0.25, segments: 3 }
    o.modifiers[1]!.render = false
    o.modifiers.unshift({ name: 'Subdiv', type: 'SUBSURF', on: true, render: true, props: { levels: 2, render_levels: 2 } })
    const ch = stateDiff(base(), t), s = ch.map(structOf).filter(Boolean) as StructEdit[]
    expect(s).toEqual(expect.arrayContaining([
      { op: 'mod-add', object: 'Tree', type: 'SUBSURF', name: 'Subdiv', index: 0, props: { levels: 2, render_levels: 2 }, viewport: true, render: true },
      { op: 'mod-on', object: 'Tree', modifier: 'Bevel', viewport: true, render: false },
      { op: 'mod-set', object: 'Tree', modifier: 'Bevel', props: { width: 0.25, segments: 3 } },
    ]))
    expect(ch.filter((c) => c.kind === 'modifier-order')).toEqual([]) // 더한 자리로 이미 맞음
    const r = base(); r.objects[0]!.modifiers.reverse()
    expect(stateDiff(base(), r).map(structOf)).toEqual([{ op: 'mod-move', object: 'Tree', modifier: 'Bevel', index: 0 }])
    const gone = base(); gone.objects[0]!.modifiers.pop()
    expect(stateDiff(base(), gone).map(structOf)).toEqual([{ op: 'mod-remove', object: 'Tree', modifier: 'Bevel' }])
  })
  it('물체: 기본 도형·빈 물체 더하기(수정자·부모 함께) · 앱이 더한 물체 빼기 · 사람이 만든 메시는 거절 · 메시 점 고침 거절 · 숨김·부모', () => {
    const t = base()
    t.objects.push({ name: 'Cube', type: 'MESH', primitive: 'cube', parent: 'Tree', location: [0, 0, 3], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: [], parentInverse: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1, 0, 0, 0, 1],
      modifiers: [{ name: 'Sub', type: 'SUBSURF', on: true, render: true, props: { levels: 1 } }] })
    t.objects.push({ name: 'Scan', type: 'MESH', parent: null, location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: [], modifiers: [] })
    t.objects.push({ name: 'Lamp', type: 'LIGHT', parent: null, location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: [], modifiers: [] })
    t.objects = t.objects.filter((o) => o.name !== 'Marker')
    t.objects[0]!.mesh = { verts: 9, faces: 6, hash: 'm2' }
    t.objects[0]!.hidden = true
    const ch = stateDiff(base(), t), s = ch.map(structOf).filter(Boolean) as StructEdit[]
    expect(s).toEqual(expect.arrayContaining([
      { op: 'obj-add', kind: 'cube', name: 'Cube', location: [0, 0, 3], rotation: [0, 0, 0], scale: [1, 1, 1] },
      { op: 'set-parent', object: 'Cube', parent: 'Tree', parentInverse: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1, 0, 0, 0, 1], basis: { location: [0, 0, 3], rotation: [0, 0, 0], scale: [1, 1, 1] } },
      { op: 'mod-add', object: 'Cube', type: 'SUBSURF', name: 'Sub', index: 0, props: { levels: 1 }, viewport: true, render: true },
      { op: 'obj-remove', object: 'Marker' }, { op: 'set-hidden', object: 'Tree', viewport: true, render: false },
    ]))
    for (const n of ['Scan', 'Lamp']) expect(ch.find((c) => c.where === n)).toMatchObject({ kind: 'object-add', why: expect.any(String) })
    expect(ch.find((c) => c.kind === 'mesh-edit')).toMatchObject({ why: expect.stringContaining('Edit Mode') })
    const keep = base(); keep.objects = keep.objects.filter((o) => o.name !== 'Tree')
    expect(stateDiff(base(), keep).find((c) => c.kind === 'object-remove')).toMatchObject({ why: expect.stringContaining('메시 자료') })
  })
  it('키프레임: 새 곡선 · 바꾼 곡선 · 지운 곡선 = 곡선 통째 · 곡선 수정자·드라이버는 거절', () => {
    const k = (f: number, v: number) => [f, v, 'BEZIER', 'AUTO', 'AUTO_CLAMPED', 'AUTO_CLAMPED', f - 5, v, f + 5, v] as never
    const a = base(); a.animation = [{ owner: 'object', name: 'Tree', path: 'location', index: 0, keys: [k(1, 0), k(20, 1)], extrap: 'CONSTANT' }, { owner: 'group', name: 'Branch', path: 'nodes["Math"].inputs[0].default_value', index: 0, keys: [k(1, 0)], extrap: 'CONSTANT' }]
    const t = base(); t.animation = [{ owner: 'object', name: 'Tree', path: 'location', index: 0, keys: [k(1, 0), k(40, 2)], extrap: 'LINEAR' }, { owner: 'object', name: 'Tree', path: 'scale', index: 2, keys: [k(1, 1), k(30, 2)], extrap: 'CONSTANT' }, { owner: 'material', name: 'Bark', path: 'nodes["BSDF"].inputs[2].default_value', index: 0, keys: [k(1, 0)], extrap: 'CONSTANT', modifiers: ['NOISE'] }]
    t.drivers = [{ owner: 'object', name: 'Tree', path: 'rotation_euler', index: 2, type: 'SCRIPTED', expr: 'frame/10', vars: 0 }]
    const ch = stateDiff(a, t), s = ch.map(structOf).filter(Boolean) as StructEdit[]
    expect(s).toEqual([
      { op: 'fcurve-set', owner: { object: 'Tree' }, path: 'location', index: 0, keys: [k(1, 0), k(40, 2)], extrap: 'LINEAR' },
      { op: 'fcurve-set', owner: { group: 'Branch' }, path: 'nodes["Math"].inputs[0].default_value', index: 0, keys: null },
      { op: 'fcurve-set', owner: { object: 'Tree' }, path: 'scale', index: 2, keys: [k(1, 1), k(30, 2)], extrap: 'CONSTANT' },
    ])
    expect(ch.filter((c) => !c.adopt).map((c) => c.kind).sort()).toEqual(['animation', 'driver'])
  })
})

describe('adoptResolve — 되돌리기는 사이드카가 · 거절은 Blender의 이유로', () => {
  const changed = () => {
    const t = base(), g = t.groups[0]!
    g.nodes.push(node('Cube', 'GeometryNodeMeshCube', { location: [200, 40] }))
    g.links.push({ from: { node: 'Cube', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Out', socket: 'Geometry', dir: 'in', index: 0 }, muted: false })
    g.nodes.find((n) => n.name === 'Grid')!.inputs[0]!.value = 4
    t.objects[0]!.hidden = true
    return stateDiff(base(), t)
  }
  it('차례: 노드 더하기 → 연결 → 값 → 숨김 · 되돌리기를 그 자리에 · 작품 명령 형식 통과 · 실행 취소 한 칸', async () => {
    const seen: StructEdit['op'][][] = []
    const r = await adoptResolve('node-blend-e', changed(), async (edits) => { seen.push(edits.map((e) => e.op)); return { ok: true, inverses: edits.map((e) => (e.op === 'node-add' ? { op: 'node-remove', ref: e.ref, node: e.name } : { op: 'set-hidden', object: 'Tree', viewport: false, render: false }) as StructEdit), errors: edits.map(() => null) } })
    expect(r.ok).toBe(true); if (!r.ok) return
    expect(seen).toEqual([['node-add', 'set-hidden']])
    expect(r.ops.map((o) => (o.type === 'blend.edit' ? o.args.edit.op : 'param'))).toEqual(['node-add', 'link', 'set-input', 'set-hidden'])
    for (const o of r.ops) if (o.type === 'blend.edit') { expect(editProblem(o.args.edit)).toBeNull(); expect(inverseProblem(o.args.edit, o.args.inverse)).toBeNull() }
    const n = blendSceneNode('node-blend-e', asset, [{ ref, iface: [] }], ['Tree']), store = createDocumentStore(createSeedProject())
    store.dispatch({ id: 'add', label: 'add', origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } }] })
    const res = store.dispatch({ id: 'adopt', label: '받아들이기', origin: 'user', ops: r.ops })
    expect(res.ok).toBe(true)
    expect(store.getSnapshot().document.composition.nodes[n.id]!.blend!.edits.length).toBe(4)
    store.undo()
    expect(store.getSnapshot().document.composition.nodes[n.id]!.blend!.edits.length).toBe(0)
  })
  it('Blender가 거절한 노드 더하기는 그 이유로 못 옮김 · 그 노드에 닿는 연결도 · 나머지는 옮김', async () => {
    const r = await adoptResolve('n', changed(), async (edits) => ({ ok: true, inverses: edits.map((e) => (e.op === 'node-add' ? null : { op: 'set-hidden', object: 'Tree', viewport: false, render: false } as StructEdit)), errors: edits.map((e) => (e.op === 'node-add' ? '노드 없음 종류' : null)) }))
    expect(r.ok).toBe(true); if (!r.ok) return
    expect(r.changes.find((c) => c.kind === 'node-add')).toMatchObject({ why: 'Blender가 받지 않음: 노드 없음 종류' })
    expect(r.changes.find((c) => c.kind === 'link-add')).toMatchObject({ why: expect.stringContaining('함께 못 옮김') })
    expect(r.ops.map((o) => (o.type === 'blend.edit' ? o.args.edit.op : 'param'))).toEqual(['set-input', 'set-hidden'])
  })
  it('사이드카가 답하지 못하면 아무것도 옮기지 않음 · adoptOps는 구조 줄을 left로', async () => {
    expect(await adoptResolve('n', changed(), async () => ({ ok: false, why: '장면을 맞추는 중' }))).toEqual({ ok: false, why: '장면을 맞추는 중' })
    const { ops, left } = adoptOps('n', changed())
    expect(ops.map((o) => (o.type === 'blend.edit' ? o.args.edit.op : 'param'))).toEqual(['link', 'set-input'])
    expect(left.map((c) => c.kind).sort()).toEqual(['node-add', 'visibility'])
  })
})
