import { describe, expect, it } from 'vitest'
import { aiTimeLimit, buildBudget, CALL_MAX_MS, isLong, limitText, MIN_CALL_MS } from './ai-time-budget.ts'

describe('AI-TIME-5MIN-01 첫 짓기 시간 상한', () => {
  it('기본 45분(LONG-BUILD-01 사용자 결정 12-05) · 5분 고르면 남은 시간을 부름에 줌(60초 아래로는 안 줌)', () => {
    expect(aiTimeLimit.minutes()).toBe(45); expect(limitText()).toBe('최대 45분')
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
  it('사람이 고른 시간만(5·15·45·1·3·6시간)', () => {
    aiTimeLimit.set(15); expect(limitText()).toBe('최대 15분')
    aiTimeLimit.set(7 as never); expect(aiTimeLimit.minutes()).toBe(15)
    aiTimeLimit.set(180); expect(limitText()).toBe('최대 3시간 · 다듬기 되풀이')
    aiTimeLimit.set(45)
  })
  it('LONG-BUILD-01: 긴 짓기라도 한 번 부름은 45분 안(전체는 프로그램 담당이 차례로 씀) · 1시간부터 긴 짓기', () => {
    let t = 0
    const b = buildBudget(0, 360, () => t)
    expect(b.ms()).toBe(CALL_MAX_MS)
    t = 6 * 3_600_000 - 120_000; expect(b.ms()).toBe(120_000)
    expect(isLong(45)).toBe(false); expect(isLong(60)).toBe(true)
  })
})
