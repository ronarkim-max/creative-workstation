/**
 * VIEW3D-05 ④ 키프레임을 월드 타임라인 지금 시각에(I): 고른 물체의 지금 위치·회전·크기 → Blender 액션 곡선(fcurve-set) 9개를 한 명령.
 * 되돌리는 짝 = 사이드카 invert가 읽은 그 전 곡선(없으면 null) → 실행 취소 한 칸에 곡선이 그대로 돌아옴.
 */
import { describe, expect, it, vi } from 'vitest'
import { keyFrameNow, keyProbes, withKey, insertKeys } from './blend-keyframe.ts'
import type { KeyRow, StructEdit } from '../model/blend-struct.ts'
import type { ObjXform } from './blend-orbit.ts'

const X = (o: Partial<ObjXform> = {}): ObjXform => ({ location: [1, 2, 3], rotation: [0.1, 0.2, 0.3], scale: [1, 1, 2], mode: 'XYZ', matrix: [], basis: [], ...o })
const old: KeyRow = [10, 5, 'LINEAR', 'AUTO', 'VECTOR', 'VECTOR', 9, 5, 11, 5]

describe('withKey', () => {
  it('곡선이 없으면 점 하나(Bezier · 자동 손잡이 — Blender 기본)', () => {
    expect(withKey(null, 24, 1.5)).toEqual([[24, 1.5, 'BEZIER', 'AUTO', 'AUTO_CLAMPED', 'AUTO_CLAMPED', 23, 1.5, 25, 1.5]])
  })
  it('다른 프레임이면 차례대로 끼움 · 같은 프레임이면 값만 바꿈(보간·손잡이 종류는 그대로 — Blender 바꾸기)', () => {
    expect(withKey([old], 1, 0).map((k) => k[0])).toEqual([1, 10])
    expect(withKey([old], 10, 7)).toEqual([[10, 7, 'LINEAR', 'AUTO', 'VECTOR', 'VECTOR', 9, 7, 11, 7]])
  })
})
describe('keyFrameNow', () => {
  it('월드 초 → 장면 프레임(기존 연결 frameAtSeconds — 시작 프레임 + 초 × fps)', () => {
    expect(keyFrameNow(2, { start: 1, end: 250, fps: 24 })).toBe(49)
    expect(keyFrameNow(0, null)).toBeNull()
  })
})
describe('keyProbes', () => {
  it('물체마다 위치·회전(오일러)·크기 셋씩 = 9곡선 · 값은 지금 값', () => {
    const r = keyProbes([{ object: 'Tree', x: X() }], 7)
    if ('why' in r) throw new Error(r.why)
    expect(r.map((e) => (e.op === 'fcurve-set' ? `${e.path}[${e.index}]=${e.keys![0]![1]}` : ''))).toEqual(['location[0]=1', 'location[1]=2', 'location[2]=3', 'rotation_euler[0]=0.1', 'rotation_euler[1]=0.2', 'rotation_euler[2]=0.3', 'scale[0]=1', 'scale[1]=1', 'scale[2]=2'])
  })
  it('쿼터니언·축각 회전은 이유를 말하고 아무것도 안 보냄(일부만 들어가지 않게)', () => {
    expect(keyProbes([{ object: 'Tree', x: X() }, { object: 'Q', x: X({ mode: 'QUATERNION' }) }], 7)).toEqual({ why: expect.stringContaining('Q') })
  })
})
describe('insertKeys', () => {
  it('invert로 그 전 곡선을 읽고 → 새 곡선 + 되돌리기를 한 명령으로', async () => {
    const invert = vi.fn(async (_n: unknown, es: StructEdit[]) => ({ ok: true as const, inverses: es.map((e, i) => (e.op === 'fcurve-set' ? { ...e, keys: i === 0 ? [old] : null } : e)), errors: es.map(() => null) }))
    const dispatch = vi.fn(() => ({ ok: true }))
    const r = await insertKeys({ nodeId: 'n', sel: [{ object: 'Tree', x: X() }], frame: 1, invert, dispatch })
    expect(r).toEqual({ ok: true, frame: 1, curves: 9 })
    const [pairs, label] = (dispatch.mock.calls[0] as unknown as [{ edit: StructEdit; inverse: StructEdit }[], string])
    expect(label).toContain('프레임 1')
    expect(pairs).toHaveLength(9)
    expect(pairs[0]!.edit).toMatchObject({ op: 'fcurve-set', owner: { object: 'Tree' }, path: 'location', index: 0 })
    expect((pairs[0]!.edit as { keys: KeyRow[] }).keys.map((k) => k.slice(0, 2))).toEqual([[1, 1], [10, 5]]) // 그 전 점 + 새 점
    expect(pairs[0]!.inverse).toMatchObject({ keys: [old] })
    expect(pairs[1]!.inverse).toMatchObject({ keys: null }) // 곡선이 없었음 → 되돌리면 곡선 없앰
  })
  it('invert가 거절하면 아무것도 안 보내고 이유', async () => {
    const dispatch = vi.fn()
    const r = await insertKeys({ nodeId: 'n', sel: [{ object: 'Tree', x: X() }], frame: 1, invert: async () => ({ ok: false, why: '곡선 수정자' }), dispatch })
    expect(r).toEqual({ ok: false, why: '곡선 수정자' }); expect(dispatch).not.toHaveBeenCalled()
  })
})
