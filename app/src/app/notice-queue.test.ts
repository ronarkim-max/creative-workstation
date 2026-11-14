import { describe, expect, it } from 'vitest'
import * as Q from './notice-queue.ts'
import { MAX_PENDING, MIN_SHOW_MS, MIN_SHOW_UNDO_MS, PAINT_GRACE_MS, emptyNoticeQueue, noticeDueIn, noticePainted, type Notice, type NoticeQueue } from './notice-queue.ts'

// NOTICE-PAINT-01 뒤: 보인 시간은 "처음 그려진 때"부터 센다. 아래 예전 시험들은 **지금 알림이 되자마자 그려지는** 보통 경우를 본다 —
// 이 세 함수는 진짜 함수를 부른 뒤 지금 알림을 그 시각에 그려진 것으로 적는다(화면이 하는 일). 그려지는 것이 늦는 경우는 맨 아래 묶음.
const paintNow = (q: NoticeQueue, now: number) => (q.current ? noticePainted(q, q.current.id, now) : q)
const pushNotice = (q: NoticeQueue, x: Notice, now: number) => paintNow(Q.pushNotice(q, x, now), now)
const advanceNotice = (q: NoticeQueue, now: number) => { const r = Q.advanceNotice(q, now); return r === q ? q : paintNow(r, now) }
const closeNotice = (q: NoticeQueue, id: number, now: number) => { const r = Q.closeNotice(q, id, now); return r === q ? q : paintNow(r, now) }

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

describe('보인 시간은 처음 그려진 때부터(NOTICE-PAINT-01)', () => {
  it('화면이 멈칫해 늦게 그려지면 그때부터 1초: 줄에 들어온 지 1초가 지나도 아직 안 그려졌으면 안 넘어간다(전에는 넘어가서 실제로는 0.6초만 보였다)', () => {
    let q = Q.pushNotice(emptyNoticeQueue, n(1), 0); q = Q.pushNotice(q, n(2), 0); q = Q.pushNotice(q, n(3), 0)
    expect(q.painted).toBe(false)
    expect(Q.advanceNotice(q, MIN_SHOW_MS)).toBe(q); expect(Q.advanceNotice(q, MIN_SHOW_MS + 500)).toBe(q) // 안 그려짐 — 기다림
    q = noticePainted(q, 1, 400) // 0.4초 멈칫 뒤 처음 그려짐
    expect(q).toMatchObject({ painted: true, shownAt: 400 }); expect(noticeDueIn(q, 400)).toBe(MIN_SHOW_MS)
    expect(Q.advanceNotice(q, 400 + MIN_SHOW_MS - 1)).toBe(q)
    q = Q.advanceNotice(q, 400 + MIN_SHOW_MS)
    expect(q.current!.id).toBe(2); expect(q.painted).toBe(false) // 다음 알림도 제가 그려진 때부터
    expect(Q.advanceNotice(q, 400 + 2 * MIN_SHOW_MS)).toBe(q)
    q = noticePainted(q, 2, 1450); expect(Q.advanceNotice(q, 1450 + MIN_SHOW_MS).current!.id).toBe(3)
  })
  it('그려졌다는 알림은 제 id의 지금 알림에 한 번만: 다른 id·이미 넘어간 알림·두 번째 알림은 아무것도 안 바꾼다', () => {
    let q = Q.pushNotice(emptyNoticeQueue, n(1), 0); q = Q.pushNotice(q, n(2), 0)
    expect(noticePainted(q, 2, 100)).toBe(q); expect(noticePainted(q, 99, 100)).toBe(q)
    q = noticePainted(q, 1, 100); expect(noticePainted(q, 1, 900)).toBe(q) // 다시 와도 시계를 뒤로 밀지 않음
    expect(noticePainted(emptyNoticeQueue, 1, 0)).toBe(emptyNoticeQueue)
  })
  it('그려졌다는 알림이 끝내 안 와도(창이 가려져 그림이 멈춤) 줄이 영영 서 있지 않는다: 제 몫 + 유예 뒤에는 넘어간다 · 남은 시간도 그렇게', () => {
    let q = Q.pushNotice(emptyNoticeQueue, n(1), 0); q = Q.pushNotice(q, n(2), 0)
    expect(noticeDueIn(q, 0)).toBe(MIN_SHOW_MS + PAINT_GRACE_MS)
    expect(Q.advanceNotice(q, MIN_SHOW_MS + PAINT_GRACE_MS - 1)).toBe(q)
    expect(Q.advanceNotice(q, MIN_SHOW_MS + PAINT_GRACE_MS).current!.id).toBe(2)
    // 기다리는 것이 없을 때 새 알림이 오는 경우도 같음: 안 그려진 지금 알림은 유예 전에는 덮이지 않는다
    let one = Q.pushNotice(emptyNoticeQueue, n(1), 0); one = Q.pushNotice(one, n(2), MIN_SHOW_MS + 10)
    expect([one.current!.id, ...one.pending.map((p) => p.id)]).toEqual([1, 2])
  })
  it('닫힘(제 시계·단추)은 그려졌든 아니든 바로 다음 것으로 — 다음 알림은 다시 "아직 안 그려짐"에서 시작', () => {
    let q = Q.pushNotice(emptyNoticeQueue, n(1), 0); q = Q.pushNotice(q, n(2), 0)
    q = Q.closeNotice(q, 1, 50); expect(q).toMatchObject({ painted: false, shownAt: 50 }); expect(q.current!.id).toBe(2)
    expect(Q.closeNotice(q, 2, 60)).toMatchObject({ current: null, painted: false })
  })
})

