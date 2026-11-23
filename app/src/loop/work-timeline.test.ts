import { describe, expect, it } from 'vitest'
import { findWorkClock, growthAt, playEdit, seekEdits, stageAt } from './work-timeline.ts'
import type { TdStructure } from './td-structure.ts'

const op = (name: string, pars: { name: string; value: unknown; mode?: string }[]) => ({ path: `/cw_probe/${name}`, name, type: 'constantCHOP', family: 'CHOP', x: 0, y: 0, inputs: [], refs: [], pars: pars.map((p) => ({ label: p.name, mode: 'constant', ...p })) })
// TD 다리는 기본값(0)인 값을 싣지 않는다 → seek·seekid 값 칸이 없어도 이름으로 자리를 찾음
const td = (extra: { name: string; value: unknown; mode?: string }[] = []): TdStructure => ({ v: 1, root: '/cw_probe/out_picture', ops: [
  op('tree_ctrl', [{ name: 'const0name', value: 'cycle' }, { name: 'const0value', value: 120 }, { name: 'const3name', value: 'playing' }, { name: 'const3value', value: 1 },
    { name: 'const4name', value: 'rate' }, { name: 'const4value', value: 1 }, { name: 'const5name', value: 'seek' }, { name: 'const6name', value: 'seekid' }, ...extra]),
  { ...op('tree_clock', []), type: 'scriptCHOP' },
] } as TdStructure)

describe('RESULT-TIMELINE-01 작품 시계', () => {
  it('받은 TD 구조에서 시계 자리를 이름으로 찾음(기본값 칸이 빠져도) · 옮기기는 seek 다음 seekid+1 · 재생/멈춤', () => {
    const c = findWorkClock(td())!
    expect(c).toMatchObject({ ctrlPath: '/cw_probe/tree_ctrl', clockPath: '/cw_probe/tree_clock', cycle: 120, playing: true, seekid: 0, par: { seek: 'const5value', seekid: 'const6value', playing: 'const3value' } })
    expect(seekEdits(c, 33.3333)).toEqual([{ path: '/cw_probe/tree_ctrl', par: 'const5value', value: 33.333 }, { path: '/cw_probe/tree_ctrl', par: 'const6value', value: 1 }])
    expect(seekEdits(c, 999)[0]!.value).toBe(120)
    expect(playEdit(c, false)).toEqual({ path: '/cw_probe/tree_ctrl', par: 'const3value', value: 0 })
  })
  it('정직: 시계가 없거나 값이 식이면 타임라인을 띄우지 않음(가짜 시계 없음)', () => {
    expect(findWorkClock(null)).toBeNull()
    expect(findWorkClock({ ...td(), ops: td().ops.slice(0, 1) } as TdStructure)).toBeNull()
    expect(findWorkClock(td([{ name: 'const5value', value: 0, mode: 'expression' }]))).toBeNull()
  })
  it('단계 이름과 자람 곡선(TD 쪽 시계 작품과 같은 식)', () => {
    expect(stageAt(0, 120)).toBe('씨앗'); expect(stageAt(30, 120)).toBe('새싹'); expect(stageAt(70, 120)).toBe('나무'); expect(stageAt(100, 120)).toBe('다 자람'); expect(stageAt(115, 120)).toBe('시듦')
    expect(growthAt(0, 120)).toBe(0); expect(growthAt(96, 120)).toBeCloseTo(1, 9); expect(growthAt(119.99, 120)).toBeLessThan(0.01)
  })
})
