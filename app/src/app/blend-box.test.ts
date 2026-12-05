/** VIEW3D-05 ③ 상자 고르기 계산: 화면 삼각형이 상자와 겹치면 그 물체(꼭짓점이 안 들어가도 — 큰 바닥 위 작은 상자 · 가늘게 지나가는 변) */
import { describe, expect, it } from 'vitest'
import { boxPick, freeTris } from './blend-box.ts'
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'

const tri = (object: string, pts: [number, number][]) => ({ object, pts })
describe('boxPick', () => {
  const tris = [tri('A', [[10, 10], [20, 10], [10, 20]]), tri('Floor', [[0, 0], [100, 0], [0, 100]]), tri('Thin', [[100, 50], [300, 52], [300, 50]]), tri('Far', [[350, 280], [360, 280], [350, 290]])]
  it('꼭짓점이 상자 안 · 상자가 삼각형 안 · 변만 지나감 · 겹침 없음', () => {
    expect(boxPick(tris, { x0: 5, y0: 5, x1: 15, y1: 15 }).sort()).toEqual(['A', 'Floor'])
    expect(boxPick(tris, { x0: 22, y0: 30, x1: 30, y1: 40 })).toEqual(['Floor']) // 상자가 바닥 삼각형 안
    expect(boxPick(tris, { x0: 190, y0: 40, x1: 210, y1: 60 }).sort()).toEqual(['Thin']) // 변만 지나감(바닥 빗변 밖)
    expect(boxPick(tris, { x0: 355, y0: 200, x1: 390, y1: 240 })).toEqual([])
  })
  it('거꾸로 끈 상자도 같음 · 같은 물체는 한 번', () => {
    expect(boxPick(tris, { x0: 15, y0: 15, x1: 5, y1: 5 }).sort()).toEqual(['A', 'Floor'])
  })
})
describe('freeTris', () => {
  it('자유 시점에서 물체 삼각형을 화면으로(눈 뒤는 뺌)', () => {
    const m = { object: 'T', positions: [-0.5, 0, 0, 0.5, 0, 0, 0, 0, 0.5], indices: [0, 1, 2] } as unknown as EvaluatedMesh
    const t = freeTris([m], { target: [0, 0, 0], dist: 5, yaw: 0, pitch: 0 }, 400, 300)
    expect(t).toHaveLength(1)
    expect(boxPick(t, { x0: 190, y0: 140, x1: 210, y1: 160 })).toEqual(['T'])
    expect(freeTris([m], { target: [0, 10, 0], dist: 1, yaw: 0, pitch: 0 }, 400, 300)).toHaveLength(0)
  })
})
