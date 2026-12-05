import { describe, expect, it } from 'vitest'
import { waterLightFlags, WATER_GLSL } from './blend-rt-water.ts'
import { lightFrame } from './blend-rt-scene.ts'

const at = (x: number, y: number, z: number) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1]
describe('TIDE-WATER-01 물 상자 안쪽 되비침 칸', () => {
  it('상자 안 빛만 · 빛 광선 보임(glossy · transmission)·원판/사각을 그대로 · 해는 뺌', () => {
    const f = waterLightFlags([
      { matrix: at(0, 0, -1.5), type: 'AREA', shape: 'DISK', visible: { camera: false, diffuse: true, glossy: true, transmission: false, volume_scatter: true } } as never,
      { matrix: at(0, 0, 2), type: 'AREA' } as never,
      { matrix: at(1, 1, -0.2), type: 'SPOT', visible: { camera: false, diffuse: true, glossy: false, transmission: true, volume_scatter: true } } as never,
      { matrix: at(0, 0, -1), type: 'SUN' } as never,
    ], [-7, -7, -2.6], [7, 7, 0], (l) => lightFrame(l).pos)
    // RT-WATER-TDR-01 앞에서부터 채운 목록: w = 빛 칸 번호 + 1 · 물 밖·해는 목록에 없음
    expect(f.count).toBe(2)
    expect(Array.from(f.slice(0, 4))).toEqual([1, 0, 1, 1]) // 물속 원판(칸 0): 되비친 길에서 보임 · 굴절만 지난 길에서는 안 보임(Cycles Ray Visibility)
    expect(Array.from(f.slice(4, 8))).toEqual([0, 1, 0, 3]) // 스폿(칸 2) 광택 끔
    expect(Array.from(f.slice(8, 16))).toEqual([0, 0, 0, 0, 0, 0, 0, 0]) // 목록 끝
    expect(waterLightFlags([{ matrix: at(0, 0, 3), type: 'POINT' } as never], [-7, -7, -2.6], [7, 7, 0], (l) => lightFrame(l).pos).count).toBe(0) // 물 안 빛 없음 → 렌더러가 물 안쪽 길을 안 씀
  })
  it('셰이더 조각: 휘도 = 세기/넓이 · 물 → 공기 프레넬 · 흡수 · 화면 공간 가림 걸음', () => {
    for (const s of ['c.rgb / (PI * max(e.w * e.w', 'wFresnel', 'exp(-sigma * (len + h.a))', 'viewOf(uv).z > vq.z']) expect(WATER_GLSL).toContain(s)
  })
})
