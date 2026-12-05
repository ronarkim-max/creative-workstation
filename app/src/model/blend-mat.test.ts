/** MAT-NODES-01 재질(셰이더) 노드 트리 편집의 모양 검사 — 재질 참조 · 셰이더 노드 종류 · 출력에 든 값 · 되돌리는 짝. 등급: unit. */
import { describe, expect, it } from 'vitest'
import { editProblem, inverseProblem, type GnRef, type SidecarEdit } from './blend.ts'
import { nodeAddable, SHADER_KINDS, structInverseProblem, structProblem, type StructEdit } from './blend-struct.ts'

const MAT: GnRef = { object: 'Cube', modifier: '', group: 'CW_Mat', material: 'CW_Mat' }
const GN: GnRef = { object: 'Cube', modifier: 'GeometryNodes', group: 'G' }

describe('MAT-NODES-01 재질 노드 편집 형식', () => {
  it('재질 참조: 수정자 없이 재질 이름으로 — 값·잇기·끊기가 모양 검사를 통과하고, 재질도 수정자도 없는 참조는 거절', () => {
    const set: SidecarEdit = { op: 'set-input', ref: MAT, node: 'BSDF', socket: 0, value: [0.1, 0.9, 0.05, 1] }
    expect(editProblem(set)).toBeNull()
    expect(editProblem({ op: 'link', ref: MAT, from: { node: 'Tint', socket: 'Color', dir: 'out', index: 0 }, to: { node: 'BSDF', socket: 'Base Color', dir: 'in', index: 0 } })).toBeNull()
    expect(editProblem({ ...set, ref: { object: 'Cube', modifier: '', group: 'CW_Mat' } })).toMatch(/참조/)
    expect(editProblem({ ...set, ref: { ...MAT, modifier: 'GeometryNodes' } })).toMatch(/참조/) // 둘 다 가리키면 어느 트리인지 모름
    expect(editProblem({ ...set, ref: { ...MAT, material: '' } })).toMatch(/참조/)
  })
  it('출력에 든 값(Value·RGB 노드): out 표시가 있는 값 편집 · 되돌리기는 같은 쪽(out) 같은 소켓 · 재질과 GN을 섞은 짝은 거절', () => {
    const e: SidecarEdit = { op: 'set-input', ref: MAT, node: 'Tint', socket: 0, value: [0.2, 0.3, 0.4, 1], out: true }
    expect(editProblem(e)).toBeNull()
    expect(inverseProblem(e, { ...e, value: [0.9, 0.1, 0.1, 1] })).toBeNull()
    expect(inverseProblem(e, { op: 'set-input', ref: MAT, node: 'Tint', socket: 0, value: [0.9, 0.1, 0.1, 1] })).toMatch(/같은 소켓/)
    expect(inverseProblem(e, { ...e, ref: { ...GN, group: 'CW_Mat' } })).toMatch(/다른 그룹/)
    expect(editProblem({ ...e, out: false as unknown as true })).toMatch(/set-input/)
  })
  it('셰이더 노드 종류: 재질 트리에서는 ShaderNode를 더하고 빼지만, 이미지·색 램프·곡선·그룹은 아님 — GN 트리의 규칙은 그대로', () => {
    for (const k of SHADER_KINDS) expect(nodeAddable(k.type, true), k.type).toBe(true)
    for (const t of ['ShaderNodeTexImage', 'ShaderNodeValToRGB', 'ShaderNodeRGBCurve', 'ShaderNodeGroup', 'GeometryNodeMeshCube', 'NodeGroupInput']) expect(nodeAddable(t, true), t).toBe(false)
    expect(nodeAddable('ShaderNodeBsdfPrincipled')).toBe(false); expect(nodeAddable('GeometryNodeMeshCube')).toBe(true); expect(nodeAddable('ShaderNodeMath')).toBe(true)
    const add: StructEdit = { op: 'node-add', ref: MAT, type: 'ShaderNodeRGB', name: 'Tint', outputs: [{ index: 0, value: [0.2, 0.3, 0.4, 1] }] }
    expect(structProblem(add)).toBeNull()
    expect(structProblem({ ...add, ref: GN, type: 'ShaderNodeMath' })).toMatch(/node-add/) // 출력 값은 재질 트리에서만
    expect(structProblem({ ...add, type: 'GeometryNodeMeshCube' })).toMatch(/node-add/)
    expect(structProblem({ op: 'node-add', ref: GN, type: 'ShaderNodeBsdfPrincipled', name: 'X' })).toMatch(/node-add/)
  })
  it('설정: 재질 노드는 그 노드의 고르는 설정 이름(blend_type 등) · GN은 여전히 세 가지만 · 되돌리는 짝은 같은 재질·같은 노드', () => {
    const e: StructEdit = { op: 'node-setting', ref: MAT, node: 'Blend', prop: 'blend_type', value: 'MULTIPLY' }
    expect(structProblem(e)).toBeNull()
    expect(structProblem({ ...e, ref: GN })).toMatch(/node-setting/)
    expect(structProblem({ ...e, prop: 'Blend Type' })).toMatch(/node-setting/)
    expect(structInverseProblem(e, { ...e, value: 'MIX' })).toBeNull()
    expect(structInverseProblem(e, { ...e, value: 'MIX', ref: { ...MAT, material: 'Other', group: 'Other' } })).toMatch(/다른 대상/)
    expect(structInverseProblem({ op: 'node-remove', ref: MAT, node: 'Tint' }, { op: 'node-add', ref: MAT, type: 'ShaderNodeRGB', name: 'Tint', outputs: [{ index: 0, value: [0.9, 0.1, 0.1, 1] }] })).toBeNull()
  })
})
