import { describe, expect, it } from 'vitest'
import { parseExpr, runExpr } from '../model/expr.ts'
import { motionCandidates, motionExpr } from './blender-motion.ts'

const keys: [number, number][] = Array.from({ length: 24 }, (_, k) => { const f = 1 + (46 * k) / 23; return [f, Math.sin(f / 7) * 2 + 1] })

describe('TEAR-SEPARATE-01 움직임 따로 — 키프레임 표본 → 식', () => {
  it('식이 우리 식 언어로 읽히고, 표본 시각에서는 표본 값 그대로 · 사이는 직선 · 끝나면 되풀이', () => {
    const m = motionExpr(keys, 24)!
    expect(m.thinned).toBe(false); expect(m.seconds).toBeCloseTo(46 / 24, 5)
    const p = parseExpr(m.expr); if (!p.ok) throw new Error(p.error)
    expect(p.usesState).toBe(false)
    const at = (t: number) => runExpr(m.expr, 0, t).value
    for (const [f, v] of keys.slice(0, -1)) expect(at((f - 1) / 24)).toBeCloseTo(v, 4)
    const [f0, v0] = keys[3]!, [f1, v1] = keys[4]!
    expect(at(((f0 + f1) / 2 - 1) / 24)).toBeCloseTo((v0 + v1) / 2, 4)
    expect(at(m.seconds + (keys[2]![0] - 1) / 24)).toBeCloseTo(keys[2]![1], 4)
  })
  it('표본이 모자라거나 fps가 없으면 옮기지 않는다 · 너무 길면 표본을 줄이고 그렇다고 말한다', () => {
    expect(motionExpr([[1, 0]], 24)).toBeNull(); expect(motionExpr(keys, 0)).toBeNull()
    const long: [number, number][] = Array.from({ length: 32 }, (_, k) => [k * 13.123456, Math.sin(k) * 1234.56789])
    const m = motionExpr(long, 24)
    expect(m).not.toBeNull(); expect(m!.thinned).toBe(true); expect(m!.used).toBeLessThan(32)
    expect(m!.expr.length).toBeLessThanOrEqual(2000); expect(parseExpr(m!.expr).ok).toBe(true)
  })
  it('구조의 ANIM 단계마다 채널 하나 = 후보 하나(움직임만 · 근사라고 표시 · 물체 값은 건드리지 않음)', () => {
    const s = { v: 1 as const, root: '/Scene', ops: [
      { path: '/Cube/cw_motion', name: 'Cube motion', type: 'ACTION', family: 'ANIM', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'fps', label: 'frames per second', value: 24, mode: 'constant' as const }, { name: 'location_z', label: 'location[2] keyframes 1-47', value: 0, mode: 'constant' as const, keys }] },
      { path: '/Cube', name: 'Cube', type: 'MESH', family: 'OBJ', x: 0, y: 0, inputs: [], refs: ['/Cube/cw_motion'], pars: [] },
    ] }
    const c = motionCandidates(s)
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ kind: 'keyframes', translation: 'approximate', grade: 'SOURCE_VERIFIED', where: { path: '/Cube/cw_motion', prop: 'location_z' } })
    expect(c[0]!.notes.join(' ')).toMatch(/표본 24개.*직선/); expect(c[0]!.notes.join(' ')).toContain('움직임만')
    expect(motionCandidates(null)).toEqual([])
  })
})
