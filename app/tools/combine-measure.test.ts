/**
 * COMBINE-20261118 측정 도구 — bpy 없이 도는 부분(Max 분리 전부 · Blender 없이는 '안 돌림'으로 적는지).
 * 등급: unit(진짜 분석기 · 우리 Max 뜻 모형). 진짜 Blender 값은 --blender로 돌린 기록(docs/working/evidence/COMBINE-20261118/measurements.json).
 */
import { describe, expect, it } from 'vitest'
import { measureCombine, measureGnIsolate, measureMaxIsolate } from './combine-measure.ts'

describe('combine-measure', () => {
  it('Max 분리: 출력 27개·하위 패치 이름 19개가 정답과 같고, 새 패치가 혼자 돌며 값이 같고, 남긴 상자는 하나씩 빼면 모두 계산이 깨지거나 값이 바뀜', () => {
    const r = measureMaxIsolate()
    const all = r.flatMap((c) => ('outputs' in c && c.outputs ? c.outputs : [])).filter((o): o is NonNullable<typeof o> => !!o)
    const byOut = all.map((o) => o.byOutput), bySub = all.flatMap((o) => (o.bySubpatch ? [o.bySubpatch] : []))
    expect(byOut).toHaveLength(27); expect(bySub).toHaveLength(19)
    for (const x of [...byOut, ...bySub]) {
      if ('error' in x) throw new Error(x.error)
      expect(x.same).toBe(true); expect(x.maxAbsDiff).toBe(0); expect(x.standalone).toBe('standalone')
      const [a, b] = x.eachNeeded.split('/'); expect(a).toBe(b)
    }
    for (const c of r) if ('deadKept' in c) expect(c.deadKept).toEqual([])
  })
  it('Blender가 없으면 통과로 적지 않고 "안 돌림"', () => {
    expect(measureGnIsolate({ blender: '', projects: [{ file: 'a.blend', group: 'g', object: 'o', inputs: ['x'], nodeCount: 0, mathNodes: 0, deadNodes: [], results: [] }] }, '.', undefined)[0]).toMatchObject({ blender: expect.stringContaining('안 돌림') })
    expect(measureCombine(null, '.', undefined)).toMatchObject({ blender: expect.stringContaining('안 돌림') })
  })
})
