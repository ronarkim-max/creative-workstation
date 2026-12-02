// 검토 E3(D4D5-1 · 재현 zz-d4-gen 그대로): 실시간 쪽 eventOpValue — 처리기 세대가 바뀔 때(엔진 seq 다시 1부터) 누락 수 999,999,997이 아니라 0.
// 등급: unit(pdOut.events·now만 바꿔 끼움 — 진짜 처리기 세대 바뀜 화면은 PC·e2e 미검증)
import { afterEach, expect, it } from 'vitest'
import { pdOut } from './pd-out.ts'
import { eventOpGens, eventOpMissed, eventOpValue, eventOpsReset } from './event-ops-live.ts'

const orig = { events: pdOut.events, now: pdOut.now }
afterEach(() => { Object.assign(pdOut, orig); eventOpsReset() })
type Ev = { gen: number; seq: number; frame: number; name: string; sel: string; atoms: never[] }
it('세대 바뀜: Counter 3 → 5 · 누락 0 · 세대 바뀜 1', () => {
  eventOpsReset()
  const log: Ev[] = []; let now = 0
  Object.assign(pdOut, {
    events: (_p: string, since: { gen: number; seq: number } | null) => log.filter((e) => !since || e.gen > since.gen || (e.gen === since.gen && e.seq > since.seq)),
    now: () => ({ frame: now, sr: 48000 }),
  })
  const ev = (gen: number, seq: number, frame: number): Ev => ({ gen, seq, frame, name: 'cw_out_b', sel: 'bang', atoms: [] })
  expect(eventOpValue('n', '/pd/t', 'cw_out_b', 'counter')).toBe(0)
  log.push(ev(1, 1, 100), ev(1, 2, 200), ev(1, 3, 300)); now = 400
  expect(eventOpValue('n', '/pd/t', 'cw_out_b', 'counter')).toBe(3)
  log.push(ev(2, 1, 50), ev(2, 2, 60)); now = 70
  expect(eventOpValue('n', '/pd/t', 'cw_out_b', 'counter')).toBe(5)
  expect(eventOpMissed('n')).toBe(0)
  expect(eventOpGens('n')).toBe(1)
})
