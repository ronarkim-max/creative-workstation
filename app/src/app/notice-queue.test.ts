import { describe, expect, it } from 'vitest'
import { MAX_PENDING, MIN_SHOW_MS, MIN_SHOW_UNDO_MS, advanceNotice, closeNotice, emptyNoticeQueue, noticeDueIn, pushNotice, type Notice, type NoticeQueue } from './notice-queue.ts'

const n = (id: number, text = `알림 ${id}`, undo?: () => void): Notice => ({ id, text, ...(undo ? { undo } : {}) })
const texts = (q: NoticeQueue) => [q.current?.text ?? null, ...q.pending.map((p) => p.text)]

describe('알림 줄 세우기(NOTICE-QUEUE-01)', () => {
  it('같은 순간에 온 서로 다른 알림 둘: 앞 것이 먼저 보이고 뒤 것은 기다린다(전에는 앞 것이 한 번도 안 보였다)', () => {
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    q = pushNotice(q, n(2), 0)
    expect(texts(q)).toEqual(['알림 1', '알림 2'])
    expect(noticeDueIn(q, 0)).toBe(MIN_SHOW_MS)
    expect(advanceNotice(q, MIN_SHOW_MS - 1)).toBe(q) // 아직 제 몫을 못 채움
    q = advanceNotice(q, MIN_SHOW_MS)
    expect(texts(q)).toEqual(['알림 2'])
    expect(q.shownAt).toBe(MIN_SHOW_MS)
    expect(noticeDueIn(q, MIN_SHOW_MS)).toBeNull()
  })

  it('셋이 한꺼번에 와도 온 순서대로 하나씩, 빠짐없이', () => {
    let q = emptyNoticeQueue
    for (const id of [1, 2, 3]) q = pushNotice(q, n(id), 5)
    const seen = [q.current!.text]
    for (let t = 5; t < 5 + 4 * MIN_SHOW_MS; t += 100) { const next = advanceNotice(q, t); if (next !== q) seen.push(next.current!.text); q = next }
    expect(seen).toEqual(['알림 1', '알림 2', '알림 3'])
    expect(q.dropped).toBe(0)
  })

  it('앞 알림이 이미 제 몫만큼 보였고 기다리는 것이 없으면 전처럼 바로 바뀐다', () => {
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    q = pushNotice(q, n(2), MIN_SHOW_MS)
    expect(texts(q)).toEqual(['알림 2'])
    expect(q.shownAt).toBe(MIN_SHOW_MS)
  })

  it('되돌리기 단추가 있는 알림은 누를 틈(더 긴 몫)을 준 뒤에 자리를 내준다', () => {
    let q = pushNotice(emptyNoticeQueue, n(1, '가져왔어요', () => {}), 0)
    q = pushNotice(q, n(2), MIN_SHOW_MS)
    expect(texts(q)).toEqual(['가져왔어요', '알림 2'])
    expect(advanceNotice(q, MIN_SHOW_UNDO_MS - 1)).toBe(q)
    expect(texts(advanceNotice(q, MIN_SHOW_UNDO_MS))).toEqual(['알림 2'])
  })

  it('중복: 지금 알림과 같은 글이 또 오면 줄을 세우지 않고 새로 뜬 것으로(새 id · 시계 다시)', () => {
    let q = pushNotice(emptyNoticeQueue, n(1, '뜯었어요'), 0)
    q = pushNotice(q, n(2, '뜯었어요'), 300)
    expect(q.pending).toEqual([])
    expect(q.current!.id).toBe(2)
    expect(q.shownAt).toBe(300)
  })

  it('중복: 기다리는 줄의 맨 뒤와 같은 글이면 한 줄 더 세우지 않고 최신 것으로 바꿔 둔다(되돌리기도 최신 것)', () => {
    const undoOld = () => {}, undoNew = () => {}
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    q = pushNotice(q, n(2, '같은 글', undoOld), 10)
    q = pushNotice(q, n(3, '같은 글', undoNew), 20)
    expect(texts(q)).toEqual(['알림 1', '같은 글'])
    expect(q.pending[0]!.id).toBe(3)
    expect(q.pending[0]!.undo).toBe(undoNew)
  })

  it('떨어져 있는 같은 글(가 · 나 · 가)은 서로 다른 일이므로 둘 다 보인다', () => {
    let q = pushNotice(emptyNoticeQueue, n(1, '가'), 0)
    q = pushNotice(q, n(2, '나'), 0)
    q = pushNotice(q, n(3, '가'), 0)
    expect(texts(q)).toEqual(['가', '나', '가'])
  })

  it('오래된 것: 줄이 넘치면 가장 오래 기다린 것을 버리고 센다 — 지금 알림과 최신 것들은 남는다', () => {
    let q = emptyNoticeQueue
    for (let id = 1; id <= MAX_PENDING + 4; id++) q = pushNotice(q, n(id), 0)
    expect(q.current!.id).toBe(1)
    expect(q.pending.length).toBe(MAX_PENDING)
    expect(q.pending.map((p) => p.id)).toEqual(Array.from({ length: MAX_PENDING }, (_, i) => i + 5))
    expect(q.dropped).toBe(3)
  })

  it('닫기: 제 id일 때만 닫히고(옛 알림의 시계가 새 알림을 지우지 않음), 기다리는 것이 있으면 바로 다음 것', () => {
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    q = pushNotice(q, n(2), 0)
    expect(closeNotice(q, 2, 50)).toBe(q) // 기다리는 것의 id로는 지금 알림이 닫히지 않음
    expect(closeNotice(q, 99, 50)).toBe(q)
    q = closeNotice(q, 1, 400) // 사용자가 단추를 눌러 일찍 닫음
    expect(texts(q)).toEqual(['알림 2'])
    expect(q.shownAt).toBe(400)
    q = closeNotice(q, 2, 3000)
    expect(q.current).toBeNull()
    expect(noticeDueIn(q, 3000)).toBeNull()
  })

  it('남은 시간: 이미 지났으면 0(바로 넘어감)', () => {
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    q = pushNotice(q, n(2), 100)
    expect(noticeDueIn(q, 400)).toBe(MIN_SHOW_MS - 400)
    expect(noticeDueIn(q, MIN_SHOW_MS + 500)).toBe(0)
  })
})
