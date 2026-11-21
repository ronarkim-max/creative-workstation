import { describe, expect, it } from 'vitest'
import { hexToLinear, linearToHex, linearToSrgb, srgbToLinear } from './blend-mat-fields.tsx'

describe('MAT-NODES-01 색 칸: Blender의 선형 색 ⇄ 화면색', () => {
  it('검정·흰색·중간 회색이 표준 sRGB 곡선대로', () => {
    expect(linearToHex([0, 0, 0, 1])).toBe('#000000'); expect(linearToHex([1, 1, 1, 1])).toBe('#ffffff')
    expect(linearToHex([0.2140411, 0.2140411, 0.2140411])).toBe('#7f7f7f') // sRGB 127/255 ↔ 선형 0.2122… 근처(반올림 127)
    expect(linearToSrgb(0.5)).toBeCloseTo(0.7354, 3); expect(srgbToLinear(0.5)).toBeCloseTo(0.2140, 3)
  })
  it('고른 화면색을 선형으로 바꿨다가 다시 보이면 같은 색(8비트 왕복)', () => {
    for (const hex of ['#ff8000', '#0a141e', '#3c78c8', '#010203']) expect(linearToHex(hexToLinear(hex)!)).toBe(hex)
  })
  it('1을 넘는 밝기·음수는 화면에서 잘라 보이고, 잘못된 글은 null', () => {
    expect(linearToHex([4, -1, 0.5])).toBe('#ff00bc'); expect(hexToLinear('red')).toBeNull(); expect(hexToLinear('#12345')).toBeNull()
  })
})
