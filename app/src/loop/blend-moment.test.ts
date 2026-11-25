/** MOMENT-01 순간 잡기·Blender 쪽 고침 받아들이기. 등급: unit(진짜 Blender 아님 — 진짜 bpy 왕복은 docs/working/evidence/MOMENT-20261118/measure.mjs). */
import { describe, expect, it } from 'vitest'
import { blendProblem, blendSceneNode, editProblem, inverseProblem, momentsProblem, type BlendAsset, type GnRef } from '../model/blend.ts'
import { executeTransaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import type { SceneState } from './blend-sidecar.ts'
import { adoptOps, changeTally, momentBranch, momentOps, momentRecord, stateDiff, SUPPORTED_KINDS } from './blend-moment.ts'

const ref: GnRef = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
const asset: BlendAsset = { copy: 'blend/tree.blend', source: { name: 'tree.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }
const sceneNode = () => blendSceneNode('node-blend-m', asset, [{ ref, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Tree'])
const base = (): SceneState => ({
  frame: 1, notIncluded: ['animation'],
  objects: [{ name: 'Tree', type: 'MESH', parent: null, location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], hidden: false, hiddenRender: false, materials: [null],
    modifiers: [{ name: 'GeometryNodes', type: 'NODES', on: true, group: 'Branch', inputs: { Spread: 0.5, Count: 3 } }] }],
  groups: [{ name: 'Branch', interface: [{ name: 'Geometry', dir: 'in', type: 'NodeSocketGeometry' }, { name: 'Spread', dir: 'in', type: 'NodeSocketFloat' }],
    nodes: [
      { name: 'Math', type: 'ShaderNodeMath', mute: false, operation: 'MULTIPLY', inputs: [{ index: 0, name: 'Value', value: 0.5, linked: true }, { index: 1, name: 'Value', value: 2, linked: false }] },
      { name: 'Grid', type: 'GeometryNodeMeshGrid', mute: false, inputs: [{ index: 0, name: 'Size X', value: 1, linked: false }] },
      { name: 'Out', type: 'NodeGroupOutput', mute: false, inputs: [] },
    ],
    links: [{ from: { node: 'Grid', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Out', socket: 'Geometry', dir: 'in', index: 0 }, muted: false }] }],
})

describe('stateDiff — Blender 쪽 고침을 종류별로', () => {
  it('같은 상태면 고친 것 없음', () => { expect(stateDiff(base(), base())).toEqual([]) })
  it('값·연결·물체 변환은 옮길 수 있고 노출 입력은 param으로', () => {
    const t = base()
    t.objects[0]!.location = [1, 2, 3]
    t.objects[0]!.modifiers[0]!.inputs = { Spread: 0.9, Count: 5 }
    t.groups[0]!.nodes[0]!.inputs[1]!.value = 4
    t.groups[0]!.nodes[0]!.inputs[0]!.value = 9 // 연결이 들어온 소켓 — 결과에 안 쓰임
    t.groups[0]!.links.push({ from: { node: 'Math', socket: 'Value', dir: 'out', index: 0 }, to: { node: 'Grid', socket: 'Size X', dir: 'in', index: 0 }, muted: false })
    const ch = stateDiff(base(), t, sceneNode().blend!.exposed)
    expect(ch.map((c) => c.kind).sort()).toEqual(['interface-value', 'interface-value', 'link-add', 'node-input', 'transform'])
    expect(ch.every((c) => c.adopt)).toBe(true)
    expect(ch.find((c) => c.where.endsWith('Spread'))!.adopt).toEqual({ param: 'gn:Tree:Spread', value: 0.9, before: 0.5 })
    expect(ch.find((c) => c.where.endsWith('Count'))!.adopt).toEqual({ edit: { op: 'set-interface', ref, input: 'Count', value: 5 }, inverse: { op: 'set-interface', ref, input: 'Count', value: 3 } })
    for (const c of ch) if (c.adopt && 'edit' in c.adopt) { expect(editProblem(c.adopt.edit)).toBeNull(); expect(inverseProblem(c.adopt.edit, c.adopt.inverse)).toBeNull() }
  })
  it('구조 고침: 되살릴 수 있는 것은 구조 편집으로(EXT-EDIT-IN-01), 아닌 것은 이유와 함께(조용히 버리지 않음)', () => {
    const t = base()
    t.objects[0]!.modifiers.push({ name: 'Subdiv', type: 'SUBSURF', on: true }) // 설정(props)을 못 읽은 옛 답 → 못 옮김
    t.objects[0]!.materials = ['Bark'] // 지금 장면에 없는 재질 데이터 → 못 옮김
    t.objects[0]!.hidden = true
    t.groups[0]!.nodes[0]!.mute = true
    t.groups[0]!.nodes[0]!.operation = 'ADD'
    t.groups[0]!.nodes.push({ name: 'Noise', type: 'ShaderNodeTexNoise', mute: false, inputs: [] }) // GN 트리에 셰이더 무늬 노드 → 못 옮김
    t.groups[0]!.links.push({ from: { node: 'Noise', socket: 'Fac', dir: 'out', index: 0 }, to: { node: 'Grid', socket: 'Size X', dir: 'in', index: 0 }, muted: false })
    t.objects.push({ ...base().objects[0]!, name: 'Rock', modifiers: [] }) // 기본 도형이 아닌 메시 → 못 옮김
    t.frame = 40
    const ch = stateDiff(base(), t)
    expect(new Set(ch.filter((c) => c.adopt).map((c) => c.kind))).toEqual(new Set(['visibility', 'node-mute', 'node-setting']))
    expect(new Set(ch.filter((c) => !c.adopt).map((c) => c.kind))).toEqual(new Set(['modifier-add', 'material', 'node-add', 'link-add', 'object-add', 'frame']))
    expect(ch.filter((c) => !c.adopt).every((c) => typeof c.why === 'string' && c.why.length > 0)).toBe(true)
    expect(ch.filter((c) => c.adopt).every((c) => 'struct' in c.adopt!)).toBe(true)
  })
  it('지운 연결은 unlink(되돌리기 link), 차례는 빼기 → 더하기 → 값 → 변환', () => {
    const t = base(); t.groups[0]!.links = []; t.objects[0]!.scale = [2, 2, 2]; t.groups[0]!.nodes[1]!.inputs[0]!.value = 3
    const { ops, left } = adoptOps('node-blend-m', stateDiff(base(), t))
    expect(left).toEqual([])
    expect(ops.map((o) => o.type === 'blend.edit' ? o.args.edit.op : 'param')).toEqual(['unlink', 'set-input', 'set-transform'])
    expect(changeTally(stateDiff(base(), t))).toEqual({ 'link-remove': { total: 1, adopted: 1 }, 'node-input': { total: 1, adopted: 1 }, transform: { total: 1, adopted: 1 } })
    expect(SUPPORTED_KINDS).toContain('transform')
  })
})

describe('받아들인 고침은 작품 명령 한 번 = 실행 취소 한 칸', () => {
  it('blend.edit(set-transform 포함) + param.set이 한 칸으로 들어가고 한 번에 되돌아감 · 저장·열기 형식 통과', () => {
    const p = createSeedProject(); const n = sceneNode()
    const store = createDocumentStore(p)
    store.dispatch({ id: 'add', label: 'add', origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } }] })
    const t = base(); t.objects[0]!.location = [0, 0, 2]; t.objects[0]!.modifiers[0]!.inputs!.Spread = 1.25
    const { ops } = adoptOps(n.id, stateDiff(base(), t, n.blend!.exposed))
    const before = serializeProject(store.getSnapshot().document)
    store.dispatch({ id: 'adopt', label: 'Blender에서 고친 것 받아들이기', origin: 'user', ops })
    const after = store.getSnapshot().document.composition.nodes[n.id]!
    expect(after.blend!.edits.map((e) => e.edit.op)).toEqual(['set-transform'])
    expect(after.params[0]!.base).toBe(1.25)
    const parsed = parseProject(serializeProject(store.getSnapshot().document)); expect(parsed.ok).toBe(true)
    store.undo()
    expect(serializeProject(store.getSnapshot().document)).toBe(before)
  })
  it('set-transform 모양 검사 · 되돌리기는 같은 물체 같은 변환만', () => {
    expect(editProblem({ op: 'set-transform', object: 'Tree', what: 'location', value: [0, 0, 1] })).toBeNull()
    expect(editProblem({ op: 'set-transform', object: 'Tree', what: 'skew', value: [0, 0, 1] } as never)).not.toBeNull()
    expect(editProblem({ op: 'set-transform', object: 'Tree', what: 'scale', value: [0, Number.NaN, 1] })).not.toBeNull()
    expect(inverseProblem({ op: 'set-transform', object: 'Tree', what: 'location', value: [0, 0, 1] }, { op: 'set-transform', object: 'Tree', what: 'scale', value: [1, 1, 1] })).not.toBeNull()
    expect(inverseProblem({ op: 'set-transform', object: 'Tree', what: 'location', value: [0, 0, 1] }, { op: 'set-input', ref, node: 'Math', socket: 1, value: 1 })).not.toBeNull()
  })
})

describe('순간 — 잡고, 작품에 남기고, 그 순간부터 갈래', () => {
  const rec = () => momentRecord({ id: 'm1', label: '12박', tick: 12 * 480, beat: 12, inputs: new Map([['gn:Tree:Spread', 1.5]]), music: [], measures: [{ object: 'Tree', name: 'area', value: 3.25 }], sceneHash: 'b'.repeat(64), edits: 0, note: '씨앗 7' })
  it('기록 모양 검사(해시·상한·측정 이름)', () => {
    expect(momentsProblem([rec()])).toBeNull()
    expect(momentsProblem([{ ...rec(), sceneHash: 'x' }])).not.toBeNull()
    expect(momentsProblem([rec(), rec()])).not.toBeNull() // id 겹침
    expect(momentsProblem([{ ...rec(), measures: [{ object: 'Tree', name: 'weight' as never, value: 1 }] }])).not.toBeNull()
    expect(momentsProblem(Array.from({ length: 17 }, (_, i) => ({ ...rec(), id: `m${i}` })))).not.toBeNull()
  })
  it('blend.moments 명령은 한 칸 · 저장 형식 통과', () => {
    const n = sceneNode()
    const tx = (moments: unknown) => executeTransaction({ document: createSeedProject(), revision: 0 }, { id: 't', label: 't', origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } }, { type: 'blend.moments', args: { nodeId: n.id, moments: moments as never } }] })
    const r = tx([rec()])
    expect(r.ok).toBe(true)
    if (r.ok) { expect(r.state.document.composition.nodes[n.id]!.blend!.moments).toEqual([rec()]); expect(parseProject(serializeProject(r.state.document)).ok).toBe(true) }
    expect(tx([{ ...rec(), tick: -1 }]).ok).toBe(false)
  })
  it('갈래: 그 순간 입력을 param 값으로 굳히고 원래 작품은 그대로 · 범위 밖은 깎지 않고 뺌', () => {
    const p = createSeedProject(), n = sceneNode()
    p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id)
    const before = JSON.stringify(p)
    const b = momentBranch(p, n.id, rec())
    expect(b.ok).toBe(true); if (!b.ok) return
    expect(JSON.stringify(p)).toBe(before)
    expect(b.project.composition.nodes[n.id]!.params[0]!.base).toBe(1.5)
    expect(b.project.composition.nodes[n.id]!.blend!.moments!.map((m) => m.id)).toEqual(['m1'])
    expect(blendProblem(b.project.composition.nodes[n.id]!.blend)).toBeNull()
    const far = momentBranch(p, n.id, { ...rec(), inputs: [{ param: 'gn:Tree:Spread', value: 9 }] })
    expect(far.ok && far.skipped[0]).toMatch(/범위/)
    expect(far.ok && far.project.composition.nodes[n.id]!.params[0]!.base).toBe(0.5)
    expect(momentBranch(p, n.id, { ...rec(), edits: 3 }).ok).toBe(false)
  })
  it('그 순간으로(지금 작품 안): param.set 명령 · 실행 취소 한 칸 · 그 뒤 고친 기록이 있으면 거절', () => {
    const p = createSeedProject(), n = sceneNode()
    const store = createDocumentStore(p)
    store.dispatch({ id: 'add', label: 'add', origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } }] })
    const doc = store.getSnapshot().document, before = serializeProject(doc)
    const r = momentOps(doc, n.id, rec())
    expect(r.ok && r.ops).toEqual([{ type: 'param.set', args: { nodeId: n.id, paramId: 'gn:Tree:Spread', base: 1.5 } }])
    if (!r.ok) return
    expect(store.dispatch({ id: 'go', label: 'go', origin: 'user', ops: r.ops }).ok).toBe(true)
    expect(store.getSnapshot().document.composition.nodes[n.id]!.params[0]!.base).toBe(1.5)
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(before)
    store.dispatch({ id: 'e', label: 'e', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: n.id, edit: { op: 'set-transform', object: 'Tree', what: 'location', value: [0, 0, 1] }, inverse: { op: 'set-transform', object: 'Tree', what: 'location', value: [0, 0, 0] } } }] })
    const later = momentOps(store.getSnapshot().document, n.id, rec())
    expect(later.ok).toBe(false)
  })
})
