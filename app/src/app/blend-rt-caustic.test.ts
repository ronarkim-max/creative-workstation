/**
 * RT-CAUSTIC-01 투과 그림자 통과율(blend-rt-caustic.shadowPass) — 단위. 장면 값(커스틱 켬·Transmission·Metallic·IOR·바탕색·Alpha)을 따르는지.
 * 화면에서의 효과(결정 뒤 둔덕이 밝아짐)는 tools/rt-compare.ts 대조 수치로(CURRENT_STATE RT-CAUSTIC-01) — 이 시험은 식만.
 */
import { describe, expect, it } from 'vitest'
import { SHADOW_HASH_FS, shadowPass } from './blend-rt-caustic.ts'

const glass = { transmission: 1, metallic: 0, ior: 1.5, baseColor: [1, 1, 1], alpha: 1 }

describe('RT-CAUSTIC-01 투과 그림자 통과율', () => {
  it('커스틱 꺼짐(또는 옛 사이드카) = 유리가 그림자 광선을 막음(Cycles처럼) · 불투명은 늘 0', () => {
    expect(shadowPass(glass, false)).toBe(0)
    expect(shadowPass({ ...glass, transmission: 0 }, true)).toBe(0)
  })
  it('커스틱 켬: 두 경계 프레넬 (1 − F0)² · IOR 1.5 → 0.9216 · 바탕색 휘도·Metallic을 곱함', () => {
    expect(shadowPass(glass, true)).toBeCloseTo(0.9216, 4)
    expect(shadowPass({ ...glass, baseColor: [0.5, 0.5, 0.5] }, true)).toBeCloseTo(0.4608, 4)
    expect(shadowPass({ ...glass, metallic: 1 }, true)).toBe(0)
    expect(shadowPass({ ...glass, ior: 2.4 }, true)).toBeLessThan(shadowPass(glass, true)) // 다이아몬드: 더 많이 되비침
    expect(shadowPass({ ...glass, transmission: 0.5 }, true)).toBeCloseTo(0.4608, 4)
  })
  it('Alpha(투명도)는 커스틱과 상관없이 통과 · Thin Wall은 한 경계', () => {
    expect(shadowPass({ ...glass, transmission: 0, alpha: 0.25 }, false)).toBeCloseTo(0.75, 6)
    expect(shadowPass({ ...glass, thinWall: true }, false)).toBeCloseTo(0.96, 4)
  })
  it('셰이더: 반복문 없음(RT-TDR-01) · uPass 0이면 버리지 않음', () => {
    expect(SHADOW_HASH_FS).not.toMatch(/\bfor\s*\(|\bwhile\s*\(/)
    expect(SHADOW_HASH_FS).toMatch(/uPass > 0\.0 &&/)
  })
})
