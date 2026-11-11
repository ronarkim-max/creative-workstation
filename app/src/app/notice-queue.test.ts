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

  it('같은 글이어도 서로 다른 일이면 합치지 않는다: 지금 알림과 같은 글이 곧바로 또 오면 줄에 서서 한 번 더 보인다', () => {
    let q = pushNotice(emptyNoticeQueue, n(1, '뜯었어요'), 0)
    q = pushNotice(q, n(2, '뜯었어요'), 300)
    expect(q.current!.id).toBe(1)
    expect(q.pending.map((p) => p.id)).toEqual([2])
    q = advanceNotice(q, MIN_SHOW_MS)
    expect(q.current!.id).toBe(2)
  })

  it('같은 글이 연달아 셋 와도 셋 다 차례로(하나도 합쳐지거나 빠지지 않음), 되돌리기도 저마다 제 것', () => {
    const undo2 = () => {}, undo3 = () => {}
    let q = pushNotice(emptyNoticeQueue, n(1, '같은 글'), 0)
    q = pushNotice(q, n(2, '같은 글', undo2), 10)
    q = pushNotice(q, n(3, '같은 글', undo3), 20)
    expect([q.current!.id, ...q.pending.map((p) => p.id)]).toEqual([1, 2, 3])
    expect(q.pending[0]!.undo).toBe(undo2)
    expect(q.pending[1]!.undo).toBe(undo3)
    expect(q.dropped).toBe(0)
  })

  it('지금 알림이 이미 제 몫만큼 보인 뒤에 같은 글이 오면 전처럼 그 자리에서 새로 뜬다(새 id)', () => {
    let q = pushNotice(emptyNoticeQueue, n(1, '뜯었어요'), 0)
    q = pushNotice(q, n(2, '뜯었어요'), MIN_SHOW_MS + 200)
    expect(q.current!.id).toBe(2)
    expect(q.pending).toEqual([])
  })

  it('떨어져 있는 같은 글(가 · 나 · 가)은 서로 다른 일이므로 둘 다 보인다', () => {
    let q = pushNotice(emptyNoticeQueue, n(1, '가'), 0)
    q = pushNotice(q, n(2, '나'), 0)
    q = pushNotice(q, n(3, '가'), 0)
    expect(texts(q)).toEqual(['가', '나', '가'])
  })

  it('넘침: 가장 오래 기다린 것부터 버리고 센다 — 지금 알림과 최신 것들은 남는다', () => {
    let q = emptyNoticeQueue
    for (let id = 1; id <= MAX_PENDING + 4; id++) q = pushNotice(q, n(id), 0)
    expect(q.current!.id).toBe(1)
    expect(q.pending.map((p) => p.id)).toEqual(Array.from({ length: MAX_PENDING }, (_, i) => i + 5))
    expect(q.dropped).toBe(3)
  })

  it('넘쳐도 되돌리기 단추가 있는 알림은 버리지 않는다: 그보다 늦게 온 되돌리기 없는 것이 대신 빠진다', () => {
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    q = pushNotice(q, n(2, '가져왔어요', () => {}), 0) // 가장 오래 기다리는 것이 되돌리기 알림
    for (let id = 3; id <= MAX_PENDING + 3; id++) q = pushNotice(q, n(id), 0)
    expect(q.pending.some((p) => p.id === 2 && !!p.undo)).toBe(true)
    expect(q.pending.length).toBe(MAX_PENDING)
    expect(q.pending.map((p) => p.id)).toEqual([2, ...Array.from({ length: MAX_PENDING - 1 }, (_, i) => i + 5)])
    expect(q.dropped).toBe(2)
  })

  it('버릴 것이 되돌리기 알림뿐이면 줄이 한도를 넘는다(조용히 사라지는 되돌리기 없음)', () => {
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    for (let id = 2; id <= MAX_PENDING + 3; id++) q = pushNotice(q, n(id, `되돌릴 일 ${id}`, () => {}), 0)
    expect(q.pending.length).toBe(MAX_PENDING + 2)
    expect(q.pending.every((p) => !!p.undo)).toBe(true)
    expect(q.dropped).toBe(0)
  })

  it('줄이 되돌리기 알림으로 가득해도 방금 온 보통 알림은 버려지지 않는다(한 번도 안 보이고 사라지지 않음)', () => {
    let q = pushNotice(emptyNoticeQueue, n(1), 0)
    for (let id = 2; id <= MAX_PENDING + 1; id++) q = pushNotice(q, n(id, `되돌릴 일 ${id}`, () => {}), 0)
    q = pushNotice(q, n(99, '방금 온 일'), 0)
    expect(q.pending[q.pending.length - 1]!.id).toBe(99)
    expect(q.pending.length).toBe(MAX_PENDING + 1)
    expect(q.dropped).toBe(0)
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
