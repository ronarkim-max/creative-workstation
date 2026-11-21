/** AI-TIME-5MIN-01: 시작 카드의 '짓는 시간' 고르기(5분 기본 · 15 · 45) — 이 창 동안 기억, 작품 데이터 아님 */
import { useSyncExternalStore } from 'react'
import { aiTimeLimit, LIMIT_CHOICES, type LimitMinutes } from './ai-time-budget.ts'

export function TimePick() {
  const m = useSyncExternalStore(aiTimeLimit.subscribe, aiTimeLimit.minutes, aiTimeLimit.minutes)
  return <label className="start-time-pick" title="이 시간 안에 AI가 답해요(고쳐 묻기 포함). 짧으면 빨리 나오지만 덜 다듬어져요">짓는 시간
    <select value={m} onChange={(e) => aiTimeLimit.set(Number(e.target.value) as LimitMinutes)} aria-label="짓는 시간">
      {LIMIT_CHOICES.map((x) => <option key={x} value={x}>{x}분{x === 5 ? ' (시험용 · 빠름)' : x === 45 ? ' (가장 깊게)' : ''}</option>)}
    </select>
  </label>
}
