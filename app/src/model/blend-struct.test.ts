/** BLEND-ALL-01 구조 편집 형식: 모양 검사 · 되돌리기 짝(종류·대상) · 작품 기록(blend.edit 한 칸 = 실행 취소 한 번 · 저장 형식 검사) */
import { describe, expect, it } from 'vitest'
import { editProblem, inverseProblem, blendProblem, type SidecarEdit } from './blend.ts'
import { nodeAddable, structInverseProblem, structProblem, type StructEdit } from './blend-struct.ts'

const ref = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
const pairs: [StructEdit, StructEdit][] = [
  [{ op: 'node-add', ref, type: 'ShaderNodeMath', name: 'M' }, { op: 'node-remove', ref, node: 'M' }],
  [{ op: 'node-remove', ref, node: 'M' }, { op: 'node-add', ref, type: 'ShaderNodeMath', name: 'M', location: [0, 0], links: [{ from: { node: 'A', socket: 'Value', dir: 'out', index: 0 }, to: { node: 'M', socket: 'Value', dir: 'in', index: 0 } }] }],
  [{ op: 'node-mute', ref, node: 'M', mute: true }, { op: 'node-mute', ref, node: 'M', mute: false }],
  [{ op: 'node-setting', ref, node: 'M', prop: 'operation', value: 'ADD' }, { op: 'node-setting', ref, node: 'M', prop: 'operation', value: 'MULTIPLY' }],
  [{ op: 'mod-add', object: 'Tree', type: 'SUBSURF', name: 'S' }, { op: 'mod-remove', object: 'Tree', modifier: 'S' }],
  [{ op: 'mod-remove', object: 'Tree', modifier: 'S' }, { op: 'mod-add', object: 'Tree', type: 'SUBSURF', name: 'S', index: 1, props: { levels: 2 } }],
  [{ op: 'mod-on', object: 'Tree', modifier: 'S', viewport: false, render: false }, { op: 'mod-on', object: 'Tree', modifier: 'S', viewport: true, render: true }],
  [{ op: 'mod-move', object: 'Tree', modifier: 'S', index: 0 }, { op: 'mod-move', object: 'Tree', modifier: 'S', index: 1 }],
  [{ op: 'set-material', object: 'Tree', slot: 0, material: 'Red' }, { op: 'set-material', object: 'Tree', slot: 0, material: null }],
  [{ op: 'obj-add', kind: 'cube', name: 'Box' }, { op: 'obj-remove', object: 'Box' }],
  [{ op: 'obj-remove', object: 'Box' }, { op: 'obj-add', kind: 'cube', name: 'Box', location: [0, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1] }],
  [{ op: 'set-hidden', object: 'Tree', viewport: true, render: false }, { op: 'set-hidden', object: 'Tree', viewport: false, render: false }],
  [{ op: 'set-parent', object: 'Box', parent: 'Tree' }, { op: 'set-parent', object: 'Box', parent: null, parentInverse: Array(16).fill(0), basis: { location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } }],
]

describe('BLEND-ALL-01 구조 편집 형식', () => {
  it('열세 종류 모두 모양이 맞고, 되돌리기 짝은 맞는 종류·같은 대상', () => {
    for (const [e, inv] of pairs) {
      expect(structProblem(e), e.op).toBeNull(); expect(editProblem(e), e.op).toBeNull()
      expect(structInverseProblem(e, inv), e.op).toBeNull(); expect(inverseProblem(e as SidecarEdit, inv as SidecarEdit), e.op).toBeNull()
    }
  })
  it('다른 대상·다른 종류·값 편집을 되돌리기로 쓰면 거절', () => {
    expect(structInverseProblem({ op: 'node-add', ref, type: 'ShaderNodeMath', name: 'M' }, { op: 'node-remove', ref, node: 'N' })).toMatch(/다른 대상/)
    expect(structInverseProblem({ op: 'mod-on', object: 'Tree', modifier: 'S', viewport: false, render: false }, { op: 'mod-remove', object: 'Tree', modifier: 'S' })).toMatch(/mod-on/)
    expect(inverseProblem({ op: 'node-mute', ref, node: 'M', mute: true }, { op: 'set-input', ref, node: 'M', socket: 0, value: 1 })).toMatch(/구조 편집이 아님/)
    expect(inverseProblem({ op: 'set-input', ref, node: 'M', socket: 0, value: 1 }, { op: 'node-mute', ref, node: 'M', mute: true })).toMatch(/같은 종류가 아님/)
  })
  it('그룹 입출력·그룹·영역 노드와 목록 밖 수정자·물체 종류는 모양에서부터 거절', () => {
    for (const t of ['NodeGroupInput', 'NodeGroupOutput', 'GeometryNodeGroup', 'GeometryNodeSimulationInput', 'GeometryNodeRepeatOutput', 'ShaderNodeTexNoise']) expect(nodeAddable(t), t).toBe(false)
    for (const t of ['ShaderNodeMath', 'GeometryNodeSetPosition', 'FunctionNodeRandomValue']) expect(nodeAddable(t), t).toBe(true)
    expect(structProblem({ op: 'node-add', ref, type: 'GeometryNodeGroup', name: 'G' })).not.toBeNull()
    expect(structProblem({ op: 'mod-add', object: 'Tree', type: 'FLUID', name: 'F' })).not.toBeNull()
    expect(structProblem({ op: 'mod-add', object: 'Tree', type: 'NODES', name: 'G' })).not.toBeNull() // GN 수정자는 그룹 이름이 있어야
    expect(editProblem({ op: 'obj-add', kind: 'teapot', name: 'T' })).not.toBeNull()
  })
  it('작품 기록에 들어간 구조 편집은 저장 형식 검사를 통과(다시 열기 재생)', () => {
    const spec = { asset: { copy: 'blend/x.blend', source: { name: 'x.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }, exposed: [],
      edits: pairs.map(([edit, inverse]) => ({ edit, inverse })) }
    expect(blendProblem(spec)).toBeNull()
    expect(blendProblem({ ...spec, edits: [{ edit: pairs[0]![0], inverse: pairs[2]![0] }] })).not.toBeNull()
  })
})
