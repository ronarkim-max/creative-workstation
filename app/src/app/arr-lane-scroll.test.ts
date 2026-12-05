/** ARRANGE-3 편곡 길이 CV 레인 확대 보기: 같은 확대(pxPerBeat) = 편곡 보기와 같은 폭 · 스크롤 나눔(보낸 쪽에는 되돌려 알리지 않음) */
import { describe, expect, it } from 'vitest'
import { ARR_LANE_MAX_PX, arrLanePx, lanePolySamples } from './arr-lane-scroll.ts'
import { arrangeScroll } from './arrange-view-state.ts'

describe('ARRANGE-3 편곡 길이 레인 확대', () => {
  it('폭 = 틱 × 편곡 확대(64마디에서 자르지 않음) · 너무 넓으면 줄여 그리고 알림 · 곡선 표본은 폭을 따라 늘어남', () => {
    const BAR = 15360
    expect(arrLanePx(100 * BAR, 24)).toEqual({ px: 100 * 4 * 24, scaled: false }) // 100마디 · 박당 24px
    expect(arrLanePx(100 * BAR, 48).px).toBe(2 * arrLanePx(100 * BAR, 24).px)
    expect(arrLanePx(260000 * BAR, 160)).toEqual({ px: ARR_LANE_MAX_PX, scaled: true })
    expect(lanePolySamples(100)).toBe(128); expect(lanePolySamples(9600)).toBe(2400); expect(lanePolySamples(1e7)).toBe(8192)
  })
  it('스크롤: 다른 쪽에만 알림 · 같은 값은 알리지 않음', () => {
    const a = {}, b = {}, got: [number, unknown][] = []
    const off = arrangeScroll.subscribe((px, from) => got.push([px, from]))
    arrangeScroll.set(300, a); arrangeScroll.set(300, b); arrangeScroll.set(-5, b)
    off()
    expect(got).toEqual([[300, a], [0, b]]); expect(arrangeScroll.get()).toBe(0)
  })
})
