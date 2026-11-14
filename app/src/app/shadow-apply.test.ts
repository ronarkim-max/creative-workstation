/** PD-12 CW-402·GAP-008 앱의 박자 맞춤 적용. 등급: unit(같은 문서 저장소·같은 Shadow 실행기 · 결과 시계는 직접 돌림). */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { transaction } from './editing.ts'
import { resultClock } from './result-clock.ts'
import { scheduleAt } from './shadow-apply.ts'

const on = { on: true, bpm: 120, beatsPerBar: 4 } // 박 0.5초 · 마디 2초
const first = () => { const p = firstArtworkProject(); const n = p.composition.nodeOrder.map((id) => p.composition.nodes[id]!).find((x) => x.params.length)!; return { p, n, q: n.params[0]! } }

afterEach(() => resultClock.stop())

describe('다음 마디에 적용 예약', () => {
  it('결과 시계가 없으면·박자가 꺼지면 거절(지어낸 시각 없음)', () => {
    const { p, n, q } = first(), store = createDocumentStore(p)
    const tx = transaction([{ type: 'param.set', args: { nodeId: n.id, paramId: q.id, base: q.base } }], 'x')
    expect(scheduleAt(store, tx, 'bar', on, 'defer', () => undefined).ok).toBe(false)
    resultClock.tick(1)
    expect(scheduleAt(store, tx, 'bar', { ...on, on: false }, 'defer', () => undefined).ok).toBe(false)
  })
  it('마디 경계 전엔 작품 그대로 → 경계에서 진짜 기록 한 칸으로 적용(목표·실제 시각 남김)', () => {
    const { p, n, q } = first(), store = createDocumentStore(p)
    const next = Math.min(q.max ?? q.base + 1, q.base + ((q.max ?? q.base + 1) - (q.min ?? q.base)) * 0.3)
    resultClock.tick(1.1)
    let done = ''
    const r = scheduleAt(store, transaction([{ type: 'param.set', args: { nodeId: n.id, paramId: q.id, base: next } }], '예약'), 'bar', on, 'defer', (_t, text) => { done = text })
    expect(r.ok && r.ticket.target).toBeCloseTo(2, 9)
    const val = () => store.getCommittedState().document.composition.nodes[n.id]!.params.find((x) => x.id === q.id)!.base
    resultClock.tick(1.5); resultClock.tick(1.98)
    expect(val()).toBe(q.base); expect(done).toBe('')
    resultClock.tick(2.0)
    expect(val()).toBeCloseTo(next, 9)
    expect(done).toContain('적용했어요'); expect(done).toContain('목표 2.00초')
    expect(store.getSnapshot().canUndo).toBe(true)
  })
  it('그사이 사람이 같은 값을 바꾸면 덮어쓰지 않음(conflict)', () => {
    const { p, n, q } = first(), store = createDocumentStore(p)
    resultClock.tick(0.2)
    let done = ''
    scheduleAt(store, transaction([{ type: 'param.set', args: { nodeId: n.id, paramId: q.id, base: q.min ?? q.base } }], '예약'), 'beat', on, 'defer', (_t, text) => { done = text })
    const mine = Math.min(q.max ?? q.base, (q.min ?? 0) + ((q.max ?? 1) - (q.min ?? 0)) * 0.77)
    store.dispatch(transaction([{ type: 'param.set', args: { nodeId: n.id, paramId: q.id, base: mine } }], '손'))
    resultClock.tick(0.5)
    expect(done).toContain('덮어쓰지 않음')
    expect(store.getCommittedState().document.composition.nodes[n.id]!.params.find((x) => x.id === q.id)!.base).toBeCloseTo(mine, 9)
  })
  it('바퀴가 경계를 지나쳐 늦으면 기본 = 다음 경계로 미룸 · 취소를 고르면 취소', () => {
    const { p, n, q } = first()
    const mk = () => transaction([{ type: 'param.set', args: { nodeId: n.id, paramId: q.id, base: q.min ?? q.base } }], '예약')
    const s1 = createDocumentStore(p); resultClock.tick(0.1)
    let d1 = ''; const r1 = scheduleAt(s1, mk(), 'beat', on, 'defer', (_t, x) => { d1 = x })
    resultClock.tick(0.9) // 0.5를 지나침(창이 가려져 바퀴가 멈췄다 옴)
    expect(d1).toBe(''); expect(r1.ok && r1.ticket.target).toBeCloseTo(1, 9) // 다음 박으로
    resultClock.tick(1.0); expect(d1).toContain('적용했어요')
    const s2 = createDocumentStore(p); resultClock.tick(2.1)
    let d2 = ''; scheduleAt(s2, mk(), 'beat', on, 'cancel', (_t, x) => { d2 = x })
    resultClock.tick(2.9)
    expect(d2).toContain('취소')
  })
  it('SHADOW-TICK-01: 느린 화면(바퀴 0.1초)이 마디 경계 4.00초를 4.05초에 처음 닿아도 그 바퀴에서 적용 — 알림에 목표·실제·지연량 · 6.00초로 밀리지 않음', () => {
    const { p, n, q } = first(), store = createDocumentStore(p)
    const next = Math.min(q.max ?? q.base + 1, q.base + ((q.max ?? q.base + 1) - (q.min ?? q.base)) * 0.3)
    resultClock.tick(2.45)
    let done = '', times = 0
    const r = scheduleAt(store, transaction([{ type: 'param.set', args: { nodeId: n.id, paramId: q.id, base: next } }], '예약'), 'bar', on, 'defer', (_t, text) => { done = text; times++ })
    expect(r.ok && r.ticket.target).toBeCloseTo(4, 9)
    const val = () => store.getCommittedState().document.composition.nodes[n.id]!.params.find((x) => x.id === q.id)!.base
    for (let k = 1; k <= 15; k++) resultClock.tick(2.45 + 0.1 * k) // … 3.95
    expect(val()).toBe(q.base); expect(done).toBe('')
    resultClock.tick(4.05)
    expect(val()).toBeCloseTo(next, 9)
    expect(done).toContain('목표 4.00초'); expect(done).toContain('실제 4.05초(+0.05초'); expect(done).not.toContain('미룬')
    for (let k = 1; k <= 25; k++) resultClock.tick(4.05 + 0.1 * k) // 6초를 지나도 다시 적용·알림 없음
    expect(times).toBe(1); expect(store.getHistory().past).toHaveLength(1)
  })
})
