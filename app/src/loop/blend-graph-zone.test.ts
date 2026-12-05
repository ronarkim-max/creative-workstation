/** VIEW3D-05 ⑤ GN 존: 존 입력·출력 짝(사이드카 zone.output) + 존 입력에 기대는 노드(출력 앞까지) = 존 칸 하나(Blender: 존 입력 값을 쓰는 노드는 존 안) */
import { describe, expect, it } from 'vitest'
import { gnLayout } from './blend-graph.ts'
import type { GnGroup, GnNode } from './blend-sidecar.ts'

const N = (name: string, type: string, x: number, extra: Partial<GnNode> = {}): GnNode => ({ name, type, label: '', location: [x, 0], inputs: [{ name: 'In', index: 0, dir: 'in', type: 'GEOMETRY', linked: false, editable: false }], outputs: [{ name: 'Out', index: 0, dir: 'out', type: 'GEOMETRY', linked: false, editable: false }], ...extra })
const L = (a: string, b: string) => ({ from: { node: a, socket: 'Out', dir: 'out' as const, index: 0 }, to: { node: b, socket: 'In', dir: 'in' as const, index: 0 } })
const group: GnGroup = { name: 'G', interface: [], nodes: [
  N('Before', 'GeometryNodeMeshGrid', -800),
  N('Sim In', 'GeometryNodeSimulationInput', -500, { zone: { kind: 'simulation', output: 'Sim Out' } }),
  N('Step', 'GeometryNodeSetPosition', -300), N('Side', 'GeometryNodeTransform', -300),
  N('Sim Out', 'GeometryNodeSimulationOutput', 0), N('After', 'GeometryNodeTransform', 300),
  N('Rep In', 'GeometryNodeRepeatInput', 600, { zone: { kind: 'repeat', output: 'Rep Out' } }), N('Rep Out', 'GeometryNodeRepeatOutput', 900),
], links: [L('Before', 'Sim In'), L('Sim In', 'Step'), L('Step', 'Sim Out'), L('Sim In', 'Side'), L('Sim Out', 'After'), L('After', 'Rep In'), L('Rep In', 'Rep Out')] }

describe('gnLayout 존', () => {
  const lay = gnLayout(group)
  const zone = (kind: string) => lay.frames.find((f) => f.zone === kind)!
  const inside = (f: { x: number; y: number; w: number; h: number }, id: string) => { const b = lay.boxes.find((q) => q.id === id)!; return b.x >= f.x && b.y >= f.y && b.x + b.w <= f.x + f.w && b.y + b.h <= f.y + f.h }
  it('존마다 칸 하나 · 이름이 종류를 말함', () => {
    expect(lay.frames.map((f) => [f.zone, f.label])).toEqual([['simulation', '시뮬레이션 존 · Sim In → Sim Out'], ['repeat', '반복 존 · Rep In → Rep Out']])
  })
  it('칸이 존 입력·출력과 존 입력에 기대는 노드(곁가지 포함)를 감쌈 — 존 앞·뒤는 안 감쌈', () => {
    const s = zone('simulation')
    for (const id of ['Sim In', 'Step', 'Side', 'Sim Out']) expect(inside(s, id), id).toBe(true)
    for (const id of ['Before', 'After']) expect(inside(s, id), id).toBe(false)
    expect(s.members).toEqual(['Sim In', 'Step', 'Side', 'Sim Out'])
  })
  it('짝 출력이 그래프에 없으면 칸을 안 그림(지어내지 않음)', () => {
    const g2 = { ...group, nodes: group.nodes.filter((n) => n.name !== 'Rep Out') }
    expect(gnLayout(g2).frames.map((f) => f.zone)).toEqual(['simulation'])
  })
})
