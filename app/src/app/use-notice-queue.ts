import { useCallback, useEffect, useRef, useState } from 'react'
import { advanceNotice, closeNotice, emptyNoticeQueue, noticeDueIn, noticePainted, pushNotice, type Notice, type NoticeQueue } from './notice-queue.ts'

/**
 * NOTICE-QUEUE-01: 알림 줄(notice-queue.ts)을 화면 상태로 — App의 `useState(알림 하나)` 자리를 그대로 대신한다(같은 자리 · 같은 모양).
 * notify·close는 바뀌지 않는 함수라 한 번 잡아 둔 곳(실행 취소 · 상태 되먹임)에서도 안전하다.
 */
export function useNoticeQueue(): { notice: Notice | null; notify: (text: string, undo?: () => void) => void; close: (id: number) => void; painted: (id: number, at: number) => void } {
  const [queue, setQueue] = useState<NoticeQueue>(emptyNoticeQueue), seq = useRef(0)
  const notify = useCallback((text: string, undo?: () => void) => { const id = ++seq.current; setQueue((q) => pushNotice(q, { id, text, ...(undo ? { undo } : {}) }, performance.now())) }, [])
  const close = useCallback((id: number) => setQueue((q) => closeNotice(q, id, performance.now())), [])
  // NOTICE-PAINT-01: 알림 부품이 "처음 그려졌다"고 알려 주면 그때부터 보인 시간을 센다
  const painted = useCallback((id: number, at: number) => setQueue((q) => noticePainted(q, id, at)), [])
  useEffect(() => {
    const from = performance.now(), wait = noticeDueIn(queue, from); if (wait === null) return
    // 시계(setTimeout)는 performance.now()보다 1ms쯤 일찍 울릴 수 있다 — 그러면 "아직 제 몫이 안 찼다"로 보고 넘어가지 않은 채 다음 시계도 안 걸려
    // 알림이 제 닫힘 시계(2.6초)까지 눌러앉았다(화면 시험에서 가끔 재현). 울린 시각은 적어도 "걸 때 시각 + 기다린 시간"으로 보고, 소수 반올림으로 한 끗 모자라지 않게 1ms를 더한다.
    const t = setTimeout(() => setQueue((q) => advanceNotice(q, Math.max(performance.now(), from + wait) + 1)), wait)
    return () => clearTimeout(t)
  }, [queue])
  // 진단 값(읽기 전용, 화면에 안 보임): 지금 알림 + 기다리는 줄의 글 — "이 알림은 나오면 안 된다"를 보는 시험이 줄에 서 있는 것까지 한 번에 볼 수 있게(NOTICE-QUEUE-02).
  useEffect(() => { const el = document.documentElement, line = [...(queue.current ? [queue.current] : []), ...queue.pending].map((p) => p.text); if (line.length) el.dataset.noticeLine = JSON.stringify(line); else delete el.dataset.noticeLine }, [queue])
  return { notice: queue.current, notify, close, painted }
}
