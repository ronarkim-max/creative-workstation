// D4(FC-12) typed event 연산 — 등급 unit(순수 함수). 명세 D4-T04 · T05 · T07
import { describe, expect, it } from 'vitest'
import { evStateNew, feed, fromPd, parseEventOps, passSteps, read, runEventOps, type EvPlan, type TypedEvent } from './event-ops.ts'

const SR = 48000
const plan = (t: string) => { const p = parseEventOps(t); if ('error' in p) throw new Error(p.error); return p as EvPlan }
let q = 0
const ev = (frame: number, sel: string, atoms: (number | string)[] = []): TypedEvent => fromPd({ seq: ++q, frame, sel, atoms })

describe('event-ops', () => {
  it('T04: 같은 bang 10개(한 블록에 몰려도) → Counter 정확히 +10 · 다시 넣은 같은 seq는 안 셈', () => {
    const p = plan('counter'), st = evStateNew(), bangs = Array.from({ length: 10 }, () => ev(1000, 'bang'))
    feed(p, st, bangs, SR); expect(read(p, st, 1000, SR)).toBe(10)
    feed(p, st, bangs, SR); expect(read(p, st, 2000, SR)).toBe(10) // 같은 사건을 또 받아도(보고 겹침) 그대로
    feed(p, st, [ev(3000, 'bang')], SR); expect(read(p, st, 3000, SR)).toBe(11)
  })
  it('T05: symbol·list 내용과 차례를 지킴 — route가 첫 낱말만 떼고 나머지를 그대로 · filter는 고르기만', () => {
    const a = ev(0, 'list', [1, 'two', 3]), b = ev(1, 'go', [0.5, 'x', 'y']), c = ev(2, 'symbol', ['hello'])
    expect(passSteps(plan('route go | counter').steps, b, SR)).toMatchObject({ words: [0.5, 'x', 'y'], sel: 'list' })
    expect(passSteps(plan('route go | counter').steps, a, SR)).toBeNull()
    expect(passSteps(plan('filter list | counter').steps, a, SR)?.words).toEqual([1, 'two', 3])
    expect(passSteps(plan('filter symbol | counter').steps, c, SR)?.words).toEqual(['hello'])
    // state: 글은 처음 본 차례 번호 · 수는 그 수 — 차례대로
    const p = plan('state'), st = evStateNew()
    feed(p, st, [ev(10, 'symbol', ['b']), ev(11, 'symbol', ['a']), ev(12, 'symbol', ['b'])], SR)
    expect(read(p, st, 10, SR)).toBe(1); expect(read(p, st, 11, SR)).toBe(2); expect(read(p, st, 12, SR)).toBe(1)
    // sh: 수가 든 사건의 첫 수(list 안 차례 그대로)
    const s = plan('sh'), ss = evStateNew(); feed(s, ss, [ev(0, 'list', ['x', 7, 9])], SR); expect(read(s, ss, 0, SR)).toBe(7)
  })
  it('T07: 기록 재생 = 실시간 — 같은 사건·같은 읽는 프레임이면 나눠 넣든 한꺼번에 넣든 같은 값(delay·pulse·trigger 포함)', () => {
    const events = [ev(100, 'bang'), ev(100, 'go', [3]), ev(4800, 'bang'), ev(9000, 'go', [5]), ev(9001, 'bang'), ev(20000, 'bang')]
    const reads = Array.from({ length: 40 }, (_, i) => i * 700)
    for (const t of ['counter', 'route go | sh', 'delay 50 | pulse 100', 'trigger', 'filter bang | delay 10 | counter']) {
      const p = plan(t), whole = runEventOps(p, events, reads, SR)
      // 실시간 꼴: 보고가 사건을 몇 개씩 늦게 들고 옴(같은 feed·read)
      const st = evStateNew(), live: number[] = []; let j = 0
      for (const now of reads) { const chunk: TypedEvent[] = []; while (j < events.length && events[j]!.frame <= now) chunk.push(events[j++]!); for (const x of chunk) feed(p, st, [x], SR); live.push(read(p, st, now, SR)) }
      expect(live).toEqual(whole)
      expect(runEventOps(p, events, reads, SR)).toEqual(whole) // 되풀이해도 같음
    }
    expect(runEventOps(plan('delay 50 | pulse 100'), [ev(100, 'bang')], [100, 2499, 2500, 7299, 7300], SR)).toEqual([0, 0, 1, 1, 0]) // 50 ms(2400프레임) 뒤 2500에 닿아 100 ms(4800프레임) 동안 1 — 7300부터 0
  })
  it('글 검사: 끝은 값 연산 · 낱말 수 · 범위', () => {
    for (const bad of ['', 'route', 'counter | route go', 'pulse', 'pulse 0', 'delay -1 | counter', 'counter 3', 'route go x | counter', 'x'.repeat(201)]) expect('error' in parseEventOps(bad)).toBe(true)
    expect(parseEventOps('filter bang | delay 20 | pulse 80')).toEqual({ steps: [{ k: 'filter', what: 'bang' }, { k: 'delay', ms: 20 }], out: { k: 'pulse', ms: 80 } })
  })
  it('건너뛴 사건 수를 셈(보관이 밀려 못 받은 것 — 지어내지 않음)', () => {
    const p = plan('counter'), st = evStateNew()
    feed(p, st, [fromPd({ seq: 1, frame: 0, sel: 'bang', atoms: [] }), fromPd({ seq: 5, frame: 1, sel: 'bang', atoms: [] })], SR)
    expect(read(p, st, 1, SR)).toBe(2); expect(st.missed).toBe(3)
  })
})

describe('검토 E3: 처리기 세대가 바뀌어도 누락 수는 세대 안에서만', () => {
  it('세대 1 seq 1..3 → 세대 2 seq 1..2: 값 5 · 누락 0 · 세대 바뀜 1 · 세대 안 건너뜀만 셈 · 지난 세대 늦춘 사건은 잃지 않음', () => {
    const p = plan('counter'), st = evStateNew()
    const g = (gen: number, seq: number, frame: number) => fromPd({ gen, seq, frame, sel: 'bang', atoms: [] })
    feed(p, st, [g(1, 1, 100), g(1, 2, 200), g(1, 3, 300)], SR)
    expect(read(p, st, 400, SR)).toBe(3)
    feed(p, st, [g(2, 1, 50), g(2, 2, 60)], SR)
    expect(read(p, st, 70, SR)).toBe(5)
    expect(st.missed).toBe(0); expect(st.gens).toBe(1)
    feed(p, st, [g(2, 5, 80)], SR)
    expect(st.missed).toBe(2) // 같은 세대 안 3·4
    feed(p, st, [g(1, 9, 999)], SR) // 지난 세대 = 버림
    expect(read(p, st, 90, SR)).toBe(6); expect(st.missed).toBe(2)
    const d = plan('delay 1000 | counter'), s2 = evStateNew()
    feed(d, s2, [g(1, 1, 100)], SR)
    expect(read(d, s2, 200, SR)).toBe(0)
    feed(d, s2, [g(2, 1, 10)], SR) // 세대 바뀜: 늦춰 둔 세대 1 사건은 바로 적용(새 시계로는 영영 안 닿음)
    expect(read(d, s2, 20, SR)).toBe(1)
  })
})
