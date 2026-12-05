/** AI-TIME-5MIN-01 · LONG-BUILD-01: 시작 카드의 '짓는 시간' 고르기(45분 기본 · 5 · 15 · 1·3·6시간 = 다듬기 되풀이) — 이 창 동안 기억, 작품 데이터 아님 */
import { useSyncExternalStore } from 'react'
import { aiTimeLimit, isLong, LIMIT_CHOICES, minutesText, type LimitMinutes } from './ai-time-budget.ts'

export function TimePick() {
  const m = useSyncExternalStore(aiTimeLimit.subscribe, aiTimeLimit.minutes, aiTimeLimit.minutes)
  return <label className="start-time-pick" title="이 시간 안에 AI가 짓고 확인해요. 1시간 이상이면 지은 것을 다시 보고 고치기를 시간이 다할 때까지 되풀이해요(구독 사용량을 많이 씀 · 한도에 닿으면 그때까지 결과를 남기고 멈춤)">짓는 시간
    <select value={m} onChange={(e) => aiTimeLimit.set(Number(e.target.value) as LimitMinutes)} aria-label="짓는 시간">
      {LIMIT_CHOICES.map((x) => <option key={x} value={x}>{minutesText(x)}{x === 5 ? ' (시험용 · 빠름)' : x === 45 ? ' (기본)' : isLong(x) ? ' (다듬기 되풀이)' : ''}</option>)}
    </select>
  </label>
}
