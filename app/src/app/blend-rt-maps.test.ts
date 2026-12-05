/** RT-VIEW-01 RT4 · TIDE-PHOTO-01: 사진 지도 상자 투영 식(blend-rt-maps.ts) — 무게 합 1 · 축 면은 한 장 · 섞기 0은 가장 큰 축 · 대각은 셋 같음 · 답 모양 거르기. */
import { describe, expect, it } from 'vitest'
import { boxUv, boxWeights, mapsOf } from './blend-rt-maps.ts'

describe('RT-VIEW-01 사진 지도 상자 투영', () => {
  it('무게: 축 방향은 그 면 하나 · 대각(1,1,1)은 셋 같음 · 어느 법선이든 합 1 · 섞기 0이면 가장 큰 축 하나', () => {
    expect(boxWeights([0, 0, 1], 0.3)).toEqual([0, 0, 1]); expect(boxWeights([-1, 0.1, 0], 0.3)).toEqual([1, 0, 0])
    const d = boxWeights([1, 1, 1], 0.3); for (const w of d) expect(w).toBeCloseTo(1 / 3, 5)
    for (let i = 0; i < 200; i++) { const n = [Math.sin(i * 1.3), Math.cos(i * 0.7), Math.sin(i * 2.1) * 0.8], w = boxWeights(n, (i % 5) / 5); expect(w[0] + w[1] + w[2]).toBeCloseTo(1, 6); for (const v of w) expect(v).toBeGreaterThanOrEqual(0) }
    expect(boxWeights([0.6, 0.5, 0.1], 0)).toEqual([1, 0, 0])
    const e = boxWeights([1, 1, 0], 0.3); expect(e[0]).toBeCloseTo(0.5, 5); expect(e[2]).toBe(0) // x·y 사이 모서리: 반반
  })
  it('그림 좌표: tiles배 · 법선 부호로 뒤집음 · 답 모양(maps·mapProjection) 거르기 — 없으면 null(절차 근사 길)', () => {
    const [ux, , uz] = boxUv([0.1, 0.2, 0.3], [1, 0, 1], 2); expect(ux[0]).toBeCloseTo(0.4); expect(ux[1]).toBeCloseTo(0.6); expect(uz[0]).toBeCloseTo(0.6)
    expect(mapsOf({ name: 'x' })).toBeNull(); expect(mapsOf({ maps: { baseColor: 3 } })).toBeNull()
    const m = mapsOf({ maps: { baseColor: '/t/a.jpg', normal: '/t/n.jpg' }, mapProjection: { type: 'box', tiles: 2.857, mix: 0.65, blend: 0.3 } })!
    expect(m.maps).toEqual({ baseColor: '/t/a.jpg', normal: '/t/n.jpg' }); expect(m.projection.tiles).toBeCloseTo(2.857); expect(m.projection.mix).toBe(0.65)
  })
})
