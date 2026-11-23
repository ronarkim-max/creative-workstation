/** MAT-NODES-02 색 램프·곡선 점 편집 계산과 구조 편집(ramp-set·curve-set·node-prop) 모양 검사. 등급: unit(진짜 Blender는 integrations/tests/test_blender_mat_nodes2.py). */
import { describe, expect, it } from 'vitest'
import { structInverseProblem, structProblem, type RampState, type StructEdit } from '../model/blend-struct.ts'
import type { GnRef } from '../model/blend.ts'
import { curveAdd, curveMove, curveNames, curveRemove, rampAdd, rampColorAt, rampCss, rampMove, rampRemove, rampSetColor } from './blend-mat-ramp.ts'

const MAT: GnRef = { object: 'Cube', modifier: '', group: 'CW_Mat', material: 'CW_Mat' }
const GN: GnRef = { object: 'Cube', modifier: 'GeometryNodes', group: 'G' }
const R: RampState = { interp: 'LINEAR', mode: 'RGB', hue: 'NEAR', points: [{ pos: 0, color: [0, 0, 0, 1] }, { pos: 1, color: [1, 1, 1, 1] }] }
const DIAG = [{ x: 0, y: 0, h: 'AUTO' }, { x: 1, y: 1, h: 'AUTO' }]

describe('MAT-NODES-02 색 램프 계산', () => {
  it('점 더하기: 준 자리(색 = 그 자리 색) · 안 주면 가장 넓은 빈 곳 가운데 · 같은 자리·33번째는 거절', () => {
    const a = rampAdd(R, 0.25); if (!a.ok) throw new Error(a.why)
    expect(a.value.points.map((p) => p.pos)).toEqual([0, 0.25, 1]); expect(a.index).toBe(1); expect(a.value.points[1]!.color).toEqual([0.25, 0.25, 0.25, 1])
    const b = rampAdd(a.value); if (!b.ok) throw new Error(b.why)
    expect(b.value.points.map((p) => p.pos)).toEqual([0, 0.25, 0.625, 1])
    expect(rampAdd(R, 1).ok).toBe(false)
    let full: RampState = R; for (let i = 1; i < 31; i++) { const m = rampAdd(full, i / 40); if (!m.ok) throw new Error(m.why); full = m.value }
    expect(full.points).toHaveLength(32); expect(rampAdd(full).ok).toBe(false)
    expect(rampColorAt({ ...R, interp: 'CONSTANT' }, 0.7)).toEqual([0, 0, 0, 1])
  })
  it('옮기기·빼기·색: 옮겨 차례가 바뀌면 새 번호 · 0~1로 가둠 · 다른 점 자리로는 거절 · 마지막 점은 못 뺌', () => {
    const m = rampMove(R, 0, 1.5); expect(m.ok).toBe(false)
    const n = rampMove({ ...R, points: [...R.points, { pos: 0.5, color: [1, 0, 0, 1] }] }, 0, 0.8); if (!n.ok) throw new Error(n.why)
    expect(n.value.points.map((p) => p.pos)).toEqual([0.5, 0.8, 1]); expect(n.index).toBe(1)
    const o = rampMove(R, 1, 2); if (!o.ok) throw new Error(o.why); expect(o.value.points[1]!.pos).toBe(1)
    const one = rampRemove(R, 1); if (!one.ok) throw new Error(one.why); expect(one.value.points).toHaveLength(1); expect(rampRemove(one.value, 0).ok).toBe(false)
    expect(rampSetColor(R, 1, [0.2, 0.4, 0.6, 1]).points[1]!.color).toEqual([0.2, 0.4, 0.6, 1])
    expect(rampCss(R)).toBe('linear-gradient(to right, #000000 0.00%, #ffffff 100.00%)')
    expect(rampCss({ ...R, interp: 'CONSTANT' })).toContain('#000000 100.00%')
  })
})

describe('MAT-NODES-02 곡선 계산', () => {
  it('더하기(이웃 직선 위 — 모양 그대로) · 범위 밖·같은 x 거절 · 점 둘 아래로는 못 뺌 · 곡선 이름', () => {
    const a = curveAdd(DIAG, [0, 0, 1, 1]); if (!a.ok) throw new Error(a.why)
    expect(a.value.map((p) => [p.x, p.y])).toEqual([[0, 0], [0.5, 0.5], [1, 1]])
    const b = curveMove(a.value, [0, 0, 1, 1], 1, 0.4, 0.9); if (!b.ok) throw new Error(b.why); expect(b.value[1]).toEqual({ x: 0.4, y: 0.9, h: 'AUTO' })
    expect(curveMove(a.value, [0, 0, 1, 1], 1, 0.4, 1.2).ok).toBe(false)
    expect(curveMove(a.value, null, 1, 0.4, 1.2).ok).toBe(true)
    expect(curveMove(a.value, [0, 0, 1, 1], 1, 1, 0.5).ok).toBe(false)
    const c = curveMove(a.value, [0, 0, 1, 1], 0, 0.7, 0.2); if (!c.ok) throw new Error(c.why); expect(c.index).toBe(1)
    expect(curveRemove(DIAG, 0).ok).toBe(false)
    expect(curveNames('ShaderNodeRGBCurve', 4)).toEqual(['R', 'G', 'B', 'C(합친 것)']); expect(curveNames('ShaderNodeFloatCurve', 1)).toEqual(['곡선'])
  })
})

describe('MAT-NODES-02 구조 편집 모양', () => {
  it('ramp-set · curve-set · node-prop 모양 · 되돌리는 짝은 같은 종류·같은 노드 · node-prop은 재질 트리만', () => {
    const ramp: StructEdit = { op: 'ramp-set', ref: MAT, node: 'Ramp', ramp: R }
    expect(structProblem(ramp)).toBeNull()
    expect(structProblem({ ...ramp, ramp: { ...R, interp: 'SMOOTH' } })).toMatch(/ramp-set/)
    expect(structProblem({ ...ramp, ramp: { ...R, points: [] } })).toMatch(/ramp-set/)
    expect(structProblem({ ...ramp, ramp: { ...R, points: [{ pos: 1.2, color: [0, 0, 0, 1] }] } })).toMatch(/ramp-set/)
    expect(structInverseProblem(ramp, { ...ramp, ramp: { ...R, interp: 'EASE' } })).toBeNull()
    expect(structInverseProblem(ramp, { ...ramp, node: 'Other' })).toMatch(/다른 대상/)
    const curve: StructEdit = { op: 'curve-set', ref: MAT, node: 'Curve', curves: [DIAG] }
    expect(structProblem(curve)).toBeNull()
    expect(structProblem({ ...curve, curves: [[DIAG[0]!]] })).toMatch(/curve-set/)
    expect(structProblem({ ...curve, curves: [[{ ...DIAG[0]!, h: 'FREE' }, DIAG[1]!]] })).toMatch(/curve-set/)
    expect(structInverseProblem(curve, ramp)).toMatch(/curve-set/)
    const prop: StructEdit = { op: 'node-prop', ref: MAT, node: 'Blend', prop: 'clamp_factor', value: false }
    expect(structProblem(prop)).toBeNull(); expect(structProblem({ ...prop, value: 0.5 })).toBeNull()
    expect(structProblem({ ...prop, ref: GN })).toMatch(/node-prop/)
    expect(structProblem({ ...prop, prop: 'Clamp Factor' })).toMatch(/node-prop/)
    expect(structInverseProblem(prop, { ...prop, value: true })).toBeNull()
  })
})
