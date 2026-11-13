/**
 * 알림 줄 세우기(NOTICE-QUEUE-01, 사용자 결정 2026-11-11 19:02 "기능으로 — 기존 알림 자리에서 순차 표시하는 최소한의 대기열").
 * 전에는 알림 자리가 하나라 뒤 알림이 앞 알림을 그 자리에서 덮었다 — 같은 순간에 온 서로 다른 정상 알림 둘 가운데 앞 것은 한 번도 보이지 않았다(잰 값: 0ms).
 * 규칙(화면 상태 없음 — 순수 함수, 시각은 밖에서 받는다):
 *  - 지금 알림은 적어도 MIN_SHOW_MS(되돌리기 단추가 있으면 MIN_SHOW_UNDO_MS) 보인 뒤에야 다음 알림에 자리를 내준다. 그만큼 이미 보였고 기다리는 것이 없으면 전처럼 바로 바뀐다.
 *  - 기다리는 알림은 온 순서대로 같은 자리에 하나씩.
 *  - 같은 글: 글이 같아도 **서로 다른 일**일 수 있으므로(연달아 두 번 뜯기) 합치지 않는다 — 온 만큼 차례로 보인다(NOTICE-QUEUE-02, 사용자 2026-11-11 21:12).
 *  - 넘침: 기다리는 줄은 MAX_PENDING개까지. 넘치면 가장 오래 기다린 것부터 버린다(몇 초 전 일의 알림이 지금 일인 것처럼 늦게 뜨지 않게) — 단,
 *    **되돌리기 단추가 있는 알림은 버리지 않는다**(그 단추가 그 일을 되돌릴 유일한 길일 수 있다). 버릴 것이 되돌리기 알림뿐이면 줄이 MAX_PENDING을 넘는다.
 *    버린 수는 dropped에 세고, 줄의 글은 화면 밖 진단 값(<html data-notice-line>: 지금 알림 + 줄)으로 읽을 수 있다.
 */
export type Notice = { id: number; text: string; undo?: () => void }
/**
 * NOTICE-PAINT-01(사용자 결정 2026-11-13 17:39 "코드로 — 대기열에 들어온 시점이 아니라 실제로 표시되기 시작한 시점부터 최소 표시 시간을 재도록"):
 * painted = 지금 알림이 **실제로 그려지기 시작했나**. shownAt은 painted면 처음 그려진 때, 아니면 지금 알림이 된 때(아직 안 그려짐).
 * 전에는 지금 알림이 된 때부터 "보인 시간"을 셌다 — 그 직후 화면이 못 그리는 동안(작품을 막 시작한 때 0.3~0.4초, 잰 값)이 보인 시간으로 계산돼 실제로는 약 0.6초만 보였다.
 * 그려졌다는 알림(noticePainted)이 끝내 안 오면(창이 가려져 그림이 멈춘 때 등) PAINT_GRACE_MS 뒤에는 그려진 것으로 친다 — 줄이 영영 서 있지 않게.
 */
export type NoticeQueue = { current: Notice | null; shownAt: number; painted: boolean; pending: Notice[]; dropped: number }

export const MIN_SHOW_MS = 1000, MIN_SHOW_UNDO_MS = 2500, MAX_PENDING = 6, PAINT_GRACE_MS = 3000
export const emptyNoticeQueue: NoticeQueue = { current: null, shownAt: 0, painted: false, pending: [], dropped: 0 }

const minShow = (n: Notice) => (n.undo ? MIN_SHOW_UNDO_MS : MIN_SHOW_MS)
/** 지금 알림이 제 몫만큼 **보였나**(그려진 뒤로 센다 — 안 그려졌으면 유예가 지나야) */
const shownEnough = (q: NoticeQueue, now: number) => !!q.current && now - q.shownAt >= minShow(q.current) + (q.painted ? 0 : PAINT_GRACE_MS)
/** 지금 알림이 처음 그려짐(화면이 알려 줌) — 제 id이고 아직 안 그려졌을 때만. 여기서부터 보인 시간을 센다 */
export function noticePainted(q: NoticeQueue, id: number, now: number): NoticeQueue {
  return q.current && q.current.id === id && !q.painted ? { ...q, painted: true, shownAt: now } : q
}

/** 새 알림이 옴 */
export function pushNotice(q: NoticeQueue, n: Notice, now: number): NoticeQueue {
  if (!q.current) return { ...q, current: n, shownAt: now, painted: false }
  if (!q.pending.length && shownEnough(q, now)) return { ...q, current: n, shownAt: now, painted: false }
  const pending = [...q.pending, n]
  let dropped = q.dropped
  while (pending.length > MAX_PENDING) {
    const at = pending.slice(0, -1).findIndex((p) => !p.undo) // 가장 오래 기다린, 되돌리기 없는 것 — 방금 온 것은 빼고(온 알림이 한 번도 안 보이고 버려지지 않게)
    if (at < 0) break
    pending.splice(at, 1); dropped++
  }
  return { ...q, pending, dropped }
}

/** 시간이 흐름: 지금 알림이 제 몫만큼 보였고 기다리는 것이 있으면 다음으로 */
export function advanceNotice(q: NoticeQueue, now: number): NoticeQueue {
  if (!q.current || !q.pending.length || !shownEnough(q, now)) return q
  return { ...q, current: q.pending[0]!, shownAt: now, painted: false, pending: q.pending.slice(1) }
}

/** 알림이 닫힘(제 시계가 끝남 · 단추를 누름) — 제 id일 때만. 기다리는 것이 있으면 바로 다음 것. */
export function closeNotice(q: NoticeQueue, id: number, now: number): NoticeQueue {
  if (!q.current || q.current.id !== id) return q
  return q.pending.length ? { ...q, current: q.pending[0]!, shownAt: now, painted: false, pending: q.pending.slice(1) } : { ...q, current: null, painted: false }
}

/** 다음 알림으로 넘어가기까지 남은 시간(ms). 기다리는 것이 없으면 null. */
export function noticeDueIn(q: NoticeQueue, now: number): number | null {
  return q.current && q.pending.length ? Math.max(0, minShow(q.current) + (q.painted ? 0 : PAINT_GRACE_MS) - (now - q.shownAt)) : null
}
