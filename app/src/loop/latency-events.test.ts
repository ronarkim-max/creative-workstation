import { describe, expect, it } from 'vitest'
import { EventLedger, OffsetFilter, endToEnd, ntpSample, percentile, spanText, spans, stats, type Mark } from './latency-events.ts'

const m = (stage: Mark['stage'], clock: string, ms: number, evidence: Mark['evidence'] = 'sent'): Mark => ({ stage, clock, ms, evidence })

describe('I119-A 사건 짝짓기 · 증거 등급', () => {
  it('NTP 네 시각: 어긋남과 오차 한계(±RTT/2) — 바깥 시계가 1000 ms 앞서고 가는 길 2 · 처리 5 · 오는 길 4', () => {
    // 호스트 t0=0 → 바깥 받음 t1=1002 → 바깥 보냄 t2=1007 → 호스트 받음 t3=11
    const s = ntpSample(0, 1002, 1007, 11)!
    expect(s.offsetMs).toBe(999) // 참값 1000 — 길이 다르면(2 vs 4) 그 차이의 반만큼 틀림
    expect(s.errMs).toBe(3) // 왕복 6 ms의 반: 참값은 999±3 안에 있다
    expect(Math.abs(1000 - s.offsetMs)).toBeLessThanOrEqual(s.errMs)
    expect(ntpSample(5, 0, 0, 1)).toBeNull() // 거꾸로 간 시각은 표본 아님
  })
  it('OffsetFilter는 오차가 가장 작은 표본을 고름', () => {
    const f = new OffsetFilter('app', 'ext:b')
    f.add(0, 1050, 1060, 100) // 붐빔: 오차 45
    f.add(200, 1201, 1202, 203) // 조용: 오차 1
    expect(f.best()).toMatchObject({ errMs: 1, offsetMs: 1000, samples: 2 })
    f.reset(); expect(f.best()).toBeNull()
  })
  it('같은 시계 구간은 실측, 다른 시계는 어긋남이 있을 때만 추정(±), 없으면 모름 — 다른 시계 숫자를 그대로 빼지 않음', () => {
    const marks = [m('send', 'app', 10), m('recv', 'ext:b', 1013, 'received'), m('applied', 'ext:b', 1015, 'readback'), m('done', 'ext:b', 1040, 'applied'), m('shown', 'app', 47, 'observed')]
    const none = spans(marks)
    expect(none.map((s) => s.grade)).toEqual(['unknown', 'measured', 'measured', 'unknown'])
    expect(none[1]!.ms).toBe(2); expect(none[2]!.ms).toBe(25)
    const off = [{ from: 'app', to: 'ext:b', offsetMs: 1000, errMs: 1.5, samples: 4 }]
    const withOff = spans(marks, off)
    expect(withOff[0]).toMatchObject({ grade: 'estimated', ms: 3, errMs: 1.5 })
    expect(withOff[3]).toMatchObject({ grade: 'estimated', ms: 7, errMs: 1.5 })
    expect(endToEnd(marks)).toMatchObject({ grade: 'measured', ms: 37 }) // 송신 → 표시는 둘 다 앱 시계
    expect(spanText(none[0]!)).toContain('모름')
    expect(spanText(withOff[0]!)).toContain('추정 ±1.50')
    expect(spanText(none[1]!)).toContain('실측')
  })
  it('빠진 단계는 건너뛰고 다음 있는 단계와 잇는다(지어 넣지 않음)', () => {
    expect(spans([m('input', 'audio', 0), m('applied', 'audio', 64, 'observed')]).map((s) => [s.from, s.to, s.ms])).toEqual([['input', 'applied', 64]])
  })
  it('장부: 같은 단계 두 번 = 중복 · 모르는 사건/다른 세대 = 고아 · 끝 단계가 제때 안 옴 = 누락(한 번만)', () => {
    const L = new EventLedger('done')
    L.begin({ id: 'e1', gen: 'w#1', route: 'app>blender' }, m('send', 'app', 0))
    L.begin({ id: 'e2', gen: 'w#1', route: 'app>blender' }, m('send', 'app', 5))
    expect(L.begin({ id: 'e1', gen: 'w#1', route: 'app>blender' }, m('send', 'app', 9))).toBeNull()
    expect(L.mark('w#1', 'e1', m('done', 'app', 20, 'applied'))).toBe(true)
    expect(L.mark('w#1', 'e1', m('done', 'app', 21, 'applied'))).toBe(false)
    expect(L.mark('w#2', 'e2', m('done', 'app', 22, 'applied'))).toBe(false) // 다른 세대 — 옛 사건에 붙이지 않음
    expect(L.expire(100, 50)).toBe(1)
    expect(L.expire(200, 50)).toBe(0)
    expect({ dup: L.duplicates, orphan: L.orphans, missing: L.missing }).toEqual({ dup: 2, orphan: 1, missing: 1 })
  })
  it('통계: 가장 가까운 순위 p50/p95 · 지터 = 이웃 차이 평균', () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2)
    const s = stats([10, 12, 11, 30, 10])
    expect(s).toMatchObject({ n: 5, p50: 11, p95: 30, min: 10, max: 30 })
    expect(s.jitter).toBeCloseTo((2 + 1 + 19 + 20) / 4)
    expect(stats([])).toMatchObject({ n: 0, p50: null })
  })
})
