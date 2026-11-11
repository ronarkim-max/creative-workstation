/**
 * 알림 줄 세우기(NOTICE-QUEUE-01, 사용자 결정 2026-11-11 19:02 "기능으로 — 기존 알림 자리에서 순차 표시하는 최소한의 대기열").
 * 전에는 알림 자리가 하나라 뒤 알림이 앞 알림을 그 자리에서 덮었다 — 같은 순간에 온 서로 다른 정상 알림 둘 가운데 앞 것은 한 번도 보이지 않았다(잰 값: 0ms).
 * 규칙(화면 상태 없음 — 순수 함수, 시각은 밖에서 받는다):
 *  - 지금 알림은 적어도 MIN_SHOW_MS(되돌리기 단추가 있으면 MIN_SHOW_UNDO_MS) 보인 뒤에야 다음 알림에 자리를 내준다. 그만큼 이미 보였고 기다리는 것이 없으면 전처럼 바로 바뀐다.
 *  - 기다리는 알림은 온 순서대로 같은 자리에 하나씩.
 *  - 중복: 바로 앞(줄의 맨 뒤, 줄이 비었으면 지금 알림)과 글이 같으면 한 줄 더 세우지 않는다 — 지금 알림이면 전처럼 새로 뜬 것으로(시계 다시), 기다리는 것이면 최신 것으로 바꿔 둔다.
 *  - 오래된 것: 기다리는 줄은 MAX_PENDING개까지. 넘치면 **가장 오래 기다린 것**을 버린다(몇 초 전 일의 알림이 지금 일인 것처럼 늦게 뜨지 않게). 버린 수는 dropped에 센다.
 */
export type Notice = { id: number; text: string; undo?: () => void }
export type NoticeQueue = { current: Notice | null; shownAt: number; pending: Notice[]; dropped: number }

export const MIN_SHOW_MS = 1000, MIN_SHOW_UNDO_MS = 2500, MAX_PENDING = 6
export const emptyNoticeQueue: NoticeQueue = { current: null, shownAt: 0, pending: [], dropped: 0 }

const minShow = (n: Notice) => (n.undo ? MIN_SHOW_UNDO_MS : MIN_SHOW_MS)

/** 새 알림이 옴 */
export function pushNotice(q: NoticeQueue, n: Notice, now: number): NoticeQueue {
  if (!q.current) return { ...q, current: n, shownAt: now }
  const last = q.pending[q.pending.length - 1]
  if (last && last.text === n.text) return { ...q, pending: [...q.pending.slice(0, -1), n] }
  if (!last && q.current.text === n.text) return { ...q, current: n, shownAt: now }
  if (!last && now - q.shownAt >= minShow(q.current)) return { ...q, current: n, shownAt: now }
  const pending = [...q.pending, n], over = Math.max(0, pending.length - MAX_PENDING)
  return { ...q, pending: pending.slice(over), dropped: q.dropped + over }
}

/** 시간이 흐름: 지금 알림이 제 몫만큼 보였고 기다리는 것이 있으면 다음으로 */
export function advanceNotice(q: NoticeQueue, now: number): NoticeQueue {
  if (!q.current || !q.pending.length || now - q.shownAt < minShow(q.current)) return q
  return { ...q, current: q.pending[0]!, shownAt: now, pending: q.pending.slice(1) }
}

/** 알림이 닫힘(제 시계가 끝남 · 단추를 누름) — 제 id일 때만. 기다리는 것이 있으면 바로 다음 것. */
export function closeNotice(q: NoticeQueue, id: number, now: number): NoticeQueue {
  if (!q.current || q.current.id !== id) return q
  return q.pending.length ? { ...q, current: q.pending[0]!, shownAt: now, pending: q.pending.slice(1) } : { ...q, current: null }
}

/** 다음 알림으로 넘어가기까지 남은 시간(ms). 기다리는 것이 없으면 null. */
export function noticeDueIn(q: NoticeQueue, now: number): number | null {
  return q.current && q.pending.length ? Math.max(0, minShow(q.current) - (now - q.shownAt)) : null
}
