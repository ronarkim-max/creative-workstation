/** GN-NODES-01 내장 Blender 노드 그래프의 모양 계산 — 읽은 구조 그대로(지어내지 않음) · 겹치지 않음 · 결정적. 등급: unit. */
import { describe, expect, it } from 'vitest'
import { gnLayout, handleId, modId, objId, outId, sceneLayout, SC_MAX_OBJECTS, wireId } from './blend-graph.ts'
import type { BlendObject, GnGroup, GnNode, GnSocket } from './blend-sidecar.ts'

const s = (name: string, index: number, dir: 'in' | 'out', value?: number | number[]): GnSocket => ({ name, index, dir, type: 'VALUE', ...(value !== undefined ? { value } : {}), linked: false, editable: dir === 'in' && value !== undefined })
const node = (name: string, type: string, location: [number, number], inputs: GnSocket[], outputs: GnSocket[], extra: Partial<GnNode> = {}): GnNode => ({ name, type, label: '', location, inputs, outputs, ...extra })
const GROUP: GnGroup = { name: 'G', interface: [], nodes: [
  node('Group Input', 'NodeGroupInput', [-600, 0], [], [s('Geometry', 0, 'out'), s('Spread', 1, 'out')]),
  node('Grid', 'GeometryNodeMeshGrid', [-400, 200], [s('Size', 0, 'in', 2), s('Vertices', 1, 'in', 3)], [s('Mesh', 0, 'out')], { frame: '바닥' }),
  node('Offset', 'ShaderNodeCombineXYZ', [-400, 190], [s('Vector', 0, 'in', [0, 0, 1])], [s('Vector', 0, 'out')], { frame: '바닥', at: [-400, 150] }),
  node('Set Position', 'GeometryNodeSetPosition', [-100, 100], [s('Geometry', 0, 'in'), s('Offset', 1, 'in')], [s('Geometry', 0, 'out')]),
  node('Group Output', 'NodeGroupOutput', [200, 100], [s('Geometry', 0, 'in')], []),
  node('Frame', 'NodeFrame', [-420, 260], [], []),
], links: [
  { from: { node: 'Grid', socket: 'Mesh', dir: 'out', index: 0 }, to: { node: 'Set Position', socket: 'Geometry', dir: 'in', index: 0 } },
  { from: { node: 'Offset', socket: 'Vector', dir: 'out', index: 0 }, to: { node: 'Set Position', socket: 'Offset', dir: 'in', index: 1 } },
  { from: { node: 'Set Position', socket: 'Geometry', dir: 'out', index: 0 }, to: { node: 'Group Output', socket: 'Geometry', dir: 'in', index: 0 } },
] }

describe('GN-NODES-01 gnLayout', () => {
  it('읽은 노드마다 상자 하나(Frame은 상자가 아니라 바탕) · 연결마다 선 하나 — 소켓 손잡이 이름이 연결의 소켓 번호와 같음', () => {
    const l = gnLayout(GROUP)
    expect(l.boxes.map((b) => b.id).sort()).toEqual(['Grid', 'Group Input', 'Group Output', 'Offset', 'Set Position'])
    expect(l.boxes.find((b) => b.id === 'Group Input')!.kind).toBe('io')
    expect(l.wires).toHaveLength(3)
    const w = l.wires.find((x) => x.target === 'Set Position' && x.source === 'Offset')!
    expect([w.sourceHandle, w.targetHandle]).toEqual([handleId('out', 0), handleId('in', 1)])
    expect(w.id).toBe(wireId(GROUP.links[1]!)); expect(w.label).toBe('Offset · Vector → Set Position · Offset')
  })
  it('자리: Blender의 왼→오른 흐름 그대로(위가 +y인 것을 화면 아래로 뒤집음) · 상자끼리 겹치지 않음 · 같은 입력이면 같은 자리', () => {
    const l = gnLayout(GROUP), at = (id: string) => l.boxes.find((b) => b.id === id)!
    expect(at('Group Input').x).toBeLessThan(at('Grid').x); expect(at('Grid').x).toBeLessThan(at('Set Position').x); expect(at('Set Position').x).toBeLessThan(at('Group Output').x)
    expect(at('Grid').y).toBeLessThan(at('Set Position').y) // Blender에서 더 위(200 > 100)
    for (const a of l.boxes) for (const b of l.boxes) if (a.id < b.id) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.id} × ${b.id}`).toBe(true)
    expect(gnLayout(structuredClone(GROUP))).toEqual(l)
  })
  it('Frame: 그 안 노드를 모두 감싸는 바탕 하나(사람이 붙인 이름) · 절대 자리(at)가 있으면 그것을 씀', () => {
    const l = gnLayout(GROUP)
    expect(l.frames).toHaveLength(1)
    const f = l.frames[0]!, inside = l.boxes.filter((b) => b.node.frame === '바닥')
    expect(f.label).toBe('바닥'); expect(inside).toHaveLength(2)
    for (const b of inside) { expect(b.x).toBeGreaterThanOrEqual(f.x); expect(b.y).toBeGreaterThanOrEqual(f.y); expect(b.x + b.w).toBeLessThanOrEqual(f.x + f.w); expect(b.y + b.h).toBeLessThanOrEqual(f.y + f.h) }
    const moved = structuredClone(GROUP); moved.nodes.find((n) => n.name === 'Offset')!.at = [300, 150]
    expect(gnLayout(moved).boxes.find((b) => b.id === 'Offset')!.x).toBeGreaterThan(l.boxes.find((b) => b.id === 'Offset')!.x)
  })
  it('읽은 구조에 없는 노드로 가는 연결은 그리지 않음(지어내지 않음) · 빈 그룹도 됨', () => {
    const g = structuredClone(GROUP); g.links.push({ from: { node: '없는 노드', socket: 'x', dir: 'out', index: 0 }, to: { node: 'Grid', socket: 'Size', dir: 'in', index: 0 } })
    expect(gnLayout(g).wires).toHaveLength(3)
    expect(gnLayout({ name: 'E', nodes: [], links: [], interface: [] })).toEqual({ boxes: [], frames: [], wires: [] })
  })
})

const obj = (name: string, mods: BlendObject['modifiers'] = [], extra: Partial<BlendObject> = {}): BlendObject => ({ name, type: 'MESH', modifiers: mods, location: [0, 0, 0], ...extra })
describe('GN-NODES-01 sceneLayout', () => {
  const scene = { objects: [obj('Tree', [{ name: 'GeometryNodes', type: 'NODES', group: 'G' }, { name: 'Subdivision', type: 'SUBSURF' }]), obj('Leaf', [], { parent: 'Tree' }), obj('Camera', [], { type: 'CAMERA' })] }
  it('물체 → 수정자(차례대로) → 평가된 결과가 한 줄로 이어짐 · 부모는 따로 표시', () => {
    const l = sceneLayout(scene, 'Tree')
    const flow = l.wires.filter((w) => w.kind === 'flow').map((w) => [w.source, w.target])
    expect(flow).toContainEqual([objId('Tree'), modId('Tree', 'GeometryNodes')])
    expect(flow).toContainEqual([modId('Tree', 'GeometryNodes'), modId('Tree', 'Subdivision')])
    expect(flow).toContainEqual([modId('Tree', 'Subdivision'), outId('Tree')])
    expect(flow).toContainEqual([objId('Camera'), outId('Camera')]) // 수정자 없는 물체는 바로 결과로
    expect(l.wires.filter((w) => w.kind === 'parent').map((w) => [w.source, w.target])).toEqual([[objId('Tree'), objId('Leaf')]])
    const xs = ['obj:Tree', modId('Tree', 'GeometryNodes'), modId('Tree', 'Subdivision'), outId('Tree')].map((id) => l.boxes.find((b) => b.id === id)!.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b)); expect(new Set(xs).size).toBe(4)
    expect(l.boxes.filter((b) => b.selected).every((b) => b.id.includes('Tree'))).toBe(true)
  })
  it('고른 물체의 줄은 더 넓게(값·단추가 노드 안에) · 줄끼리 겹치지 않음', () => {
    const l = sceneLayout(scene, 'Tree', 300), y = (o: string) => l.boxes.find((b) => b.id === objId(o))!.y
    expect(y('Leaf') - y('Tree')).toBe(300); expect(y('Camera')).toBeGreaterThan(y('Leaf'))
  })
  it('물체가 아주 많으면 고른 것을 먼저 + 상한까지만 그리고, 안 그린 수를 알림(조용히 버리지 않음)', () => {
    const many = { objects: Array.from({ length: SC_MAX_OBJECTS + 15 }, (_, i) => obj(`o${i}`)) }
    const l = sceneLayout(many, `o${SC_MAX_OBJECTS + 10}`)
    expect(l.hidden).toBe(15); expect(l.boxes.filter((b) => b.kind === 'obj')).toHaveLength(SC_MAX_OBJECTS)
    expect(l.boxes[0]!.id).toBe(objId(`o${SC_MAX_OBJECTS + 10}`))
  })
})

describe('MAT-NODES-01 Blender가 안 보이는 소켓(off)', () => {
  it('줄 높이에 안 들고, 그 소켓에 닿는 선은 그리지 않음(손잡이가 없으므로) — 나머지는 그대로', () => {
    const off = (x: GnSocket): GnSocket => ({ ...x, off: true })
    const g: GnGroup = { name: 'M', material: 'M', interface: [], nodes: [
      node('Tint', 'ShaderNodeRGB', [-300, 0], [], [s('Color', 0, 'out')]),
      node('Mix', 'ShaderNodeMix', [0, 0], [s('Factor', 0, 'in', 0.5), off(s('A', 1, 'in', 0)), off(s('B', 2, 'in', 0)), s('A', 3, 'in'), s('B', 4, 'in')], [off(s('Result', 0, 'out')), s('Result', 1, 'out')]),
    ], links: [
      { from: { node: 'Tint', socket: 'Color', dir: 'out', index: 0 }, to: { node: 'Mix', socket: 'A', dir: 'in', index: 3 } },
      { from: { node: 'Tint', socket: 'Color', dir: 'out', index: 0 }, to: { node: 'Mix', socket: 'A', dir: 'in', index: 1 } },
    ] }
    const l = gnLayout(g)
    expect(l.wires.map((w) => w.targetHandle)).toEqual([handleId('in', 3)])
    const all = gnLayout({ ...g, nodes: g.nodes.map((n) => ({ ...n, inputs: n.inputs.map((x) => ({ ...x, off: false })), outputs: n.outputs.map((x) => ({ ...x, off: false })) })) })
    expect(l.boxes.find((b) => b.id === 'Mix')!.h).toBeLessThan(all.boxes.find((b) => b.id === 'Mix')!.h); expect(all.wires).toHaveLength(2)
  })
})

