// RT-VIEW-01 실시간 화면 자료 형식 도우미(진짜 Blender 값 비교는 integrations/tests/test_blender_rt.py)
import { describe, expect, it } from 'vitest'
import { faceMaterialBytes, geometryTargets, trackAt, type RtTrack } from './blend-rt.ts'

describe('RT-VIEW-01 tracks·면 재질 읽기', () => {
  it('trackAt: 표본 사이는 지어내지 않고 가까운 아래 표본 · 구간 밖은 끝 값 · 행렬은 16개씩', () => {
    const t: RtTrack = { target: 'Key', path: 'energy', frames: [10, 20], step: 5, size: 1, values: [1, 2, 3] }
    expect(trackAt(t, 10)).toEqual([1]); expect(trackAt(t, 14)).toEqual([1]); expect(trackAt(t, 15)).toEqual([2]); expect(trackAt(t, 20)).toEqual([3])
    expect(trackAt(t, 0)).toEqual([1]); expect(trackAt(t, 99)).toEqual([3])
    const m: RtTrack = { target: 'Cam', path: 'matrix', frames: [1, 2], values: [...Array(16).fill(0), ...Array(16).fill(1)] }
    expect(trackAt(m, 2)).toEqual(Array(16).fill(1))
    expect(trackAt({ ...t, values: [] }, 10)).toBeNull()
  })
  it('faceMaterialBytes: 사이드카 원문(base64)과 데스크톱 형식 배열을 같게 · geometryTargets는 geometry 트랙만', () => {
    expect([...faceMaterialBytes('AAEC')!]).toEqual([0, 1, 2])
    const u = new Uint8Array([3]); expect(faceMaterialBytes(u)).toBe(u); expect(faceMaterialBytes(undefined)).toBeNull()
    expect(geometryTargets([{ target: 'A', path: 'geometry', frames: [1, 2], values: [] }, { target: 'B', path: 'matrix', frames: [1, 2], values: [] }])).toEqual(['A'])
  })
})
