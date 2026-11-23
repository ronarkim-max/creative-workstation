// PD-08A A5 첫 조각: 결과 시계를 Live 곡 위치에 맞추기(Link 아님). 등급: unit.
import { describe, expect, it } from 'vitest'
import { nextClock } from './transport-follow.ts'

describe('Live 재생에 따라가기', () => {
  it('따라가지 않으면 dt만큼 · 크게 어긋나면 뛰어 맞춤 · 조금이면 조금씩 당김', () => {
    expect(nextClock(1, 0.1, null)).toEqual({ clock: 1.1, jumped: false })
    expect(nextClock(1, 0.1, 8)).toEqual({ clock: 8, jumped: true })
    const n = nextClock(1, 0.1, 1.2)
    expect(n.jumped).toBe(false); expect(n.clock).toBeCloseTo(1.12, 9)
  })
})
