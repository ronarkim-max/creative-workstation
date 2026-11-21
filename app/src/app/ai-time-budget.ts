/**
 * AI-TIME-5MIN-01(사용자 2026-11-21 12:09 "테스트하는 중에는 45분이 아니라 5분 제한으로 해가지고 그 안에 만들게 하자. 퀄리티가 낮더라도."):
 * 첫 짓기 전체(고쳐 묻기 포함)의 시간 상한. 기본 5분 · 사람이 15분·45분으로 늘릴 수 있음(이 창 동안 · 작품 데이터 아님).
 * 부를 때마다 남은 시간을 데스크톱에 넘기고(deepMs — cli-run.cjs가 그 안에 끊고, 생각 깊이·지시문의 시간 계획을 맞춤),
 * 고쳐 묻기 차례에 1분도 안 남았으면 다시 부르지 않고 **앞 답을 그대로** 돌려준다 → 같은 답이라 반복이 멈추고 그 답(검사를 통과한 것)이 화면에 뜸.
 */
export const LIMIT_CHOICES = [5, 15, 45] as const
export type LimitMinutes = (typeof LIMIT_CHOICES)[number]
export const MIN_CALL_MS = 60_000

const state = { minutes: 5 as LimitMinutes, subs: new Set<() => void>() }
export const aiTimeLimit = {
  minutes: () => state.minutes,
  set(m: LimitMinutes) { if (LIMIT_CHOICES.includes(m)) { state.minutes = m; state.subs.forEach((f) => f()) } },
  subscribe(f: () => void) { state.subs.add(f); return () => { state.subs.delete(f) } },
}

/** 한 번의 첫 짓기 시간 계획: ms() = 이번 부름에 줄 시간 · early(feedback) = 고쳐 묻기 차례에 시간이 모자라면 앞 답(아니면 null) · keep(answer) */
export function buildBudget(startMs: number, minutes: number = state.minutes, now: () => number = Date.now) {
  const total = minutes * 60_000
  let last: string | null = null
  const left = () => Math.max(0, total - (now() - startMs))
  return {
    total, left,
    ms: () => Math.max(MIN_CALL_MS, left()),
    early: (feedback: string | null): string | null => (feedback !== null && last !== null && left() < MIN_CALL_MS ? last : null),
    keep(answer: string) { last = answer; return answer },
  }
}

/** 진행 카드 글: '최대 N분' */
export const limitText = (m: number = state.minutes) => `최대 ${m}분`
