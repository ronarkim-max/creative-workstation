import { describe, expect, it } from 'vitest'
import { aiTimeLimit, buildBudget, limitText, MIN_CALL_MS } from './ai-time-budget.ts'

describe('AI-TIME-5MIN-01 첫 짓기 시간 상한', () => {
  it('기본 5분 · 남은 시간을 부름에 줌(60초 아래로는 안 줌)', () => {
    expect(aiTimeLimit.minutes()).toBe(5); expect(limitText()).toBe('최대 5분')
    let t = 0
    const b = buildBudget(0, 5, () => t)
    expect(b.ms()).toBe(300_000)
    t = 290_000; expect(b.ms()).toBe(MIN_CALL_MS)
  })
  it('고쳐 묻기 차례에 1분도 안 남으면 다시 부르지 않고 앞 답(같은 답 → 반복이 멈추고 그 답을 씀) · 첫 부름은 늘 함', () => {
    let t = 0
    const b = buildBudget(0, 5, () => t)
    expect(b.early(null)).toBeNull()
    b.keep('첫 답')
    t = 100_000; expect(b.early('고쳐 줘')).toBeNull() // 시간 남음 → 다시 부름
    t = 250_000; expect(b.early('고쳐 줘')).toBe('첫 답')
    expect(b.early(null)).toBeNull()
  })
  it('사람이 고른 시간만(5·15·45)', () => {
    aiTimeLimit.set(15); expect(limitText()).toBe('최대 15분')
    aiTimeLimit.set(7 as never); expect(aiTimeLimit.minutes()).toBe(15)
    aiTimeLimit.set(5)
  })
})
