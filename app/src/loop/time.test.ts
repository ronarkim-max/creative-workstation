// CW-400 시간 계약: drift · 빨라짐 · 일시정지 · 다시 재생(되감기) · 반복. 등급 unit.
import { describe, expect, it } from 'vitest'
import { ClockMap, Transport, fitLine } from './time.ts'

/** 60Hz 바퀴로 monotonic(ms)과 다른 시계를 같이 읽는 흉내 */
const run = (m: ClockMap, from: number, seconds: number, to: (ms: number) => number, clock: 'audio' | 'result' = 'audio') => {
  for (let ms = from; ms <= from + seconds * 1000; ms += 1000 / 60) m.observe('monotonic', ms, clock, to(ms))
}

describe('CW-400 시계 사이 바꾸기', () => {
  it('drift: 소리 장치 시계가 120ppm 빠르면 그만큼(±5ppm) 잡고, 같은 사건의 소리 시각을 1ms 안으로 낸다', () => {
    const m = new ClockMap()
    run(m, 1000, 20, (ms) => 3.2 + (ms / 1000) * (1 + 120e-6))
    const c = m.convert(m.stamp('monotonic', 15000), 'audio')
    expect(c.ok && c.grade).toBe('fitted')
    if (!c.ok) return
    expect(Math.abs(c.skewPpm - 120)).toBeLessThan(5)
    expect(Math.abs(c.value - (3.2 + 15 * (1 + 120e-6)))).toBeLessThan(1e-3)
  })
  it('같이 잰 적 없는 시계끼리는 빼지 않는다(TD 시계 ↔ 앱 시계) · 벽시계는 시간차에 쓰지 않음', () => {
    const m = new ClockMap()
    const td = m.convert({ clock: 'external:td', value: 12.5, epoch: 0 }, 'monotonic')
    expect(td).toMatchObject({ ok: false, reason: 'no-observation' })
    expect(m.convert({ clock: 'wall', value: Date.UTC(2026, 10, 7), epoch: 0 }, 'monotonic')).toMatchObject({ ok: false, reason: 'not-for-diff' })
    m.observe('wall', 1, 'monotonic', 1) // 무시됨
    expect(m.segments('wall', 'monotonic')).toBe(0)
  })
  it('일시정지: 결과 시계가 멈춘 구간은 끊김으로 잡히고, 끊김 전 시각을 지금 관계로 바꾸지 않는다', () => {
    const m = new ClockMap()
    run(m, 0, 5, (ms) => ms / 1000, 'result') // 0~5초 함께
    run(m, 5000 + 1000 / 60, 3, () => 5, 'result') // 3초 멈춤(결과 시계 그대로)
    expect(m.breaks.get('monotonic>result')).toBeGreaterThan(0)
    // 멈춘 동안의 monotonic 시각 → 결과 시계는 5(멈춘 값)로, 멈추기 전 시각은 그 구간이 없어(최근 구간만 남김) 바꾸지 않거나 같은 값
    const during = m.convert(m.stamp('monotonic', 6500), 'result')
    expect(during.ok && Math.abs(during.value - 5)).toBeLessThan(0.02)
  })
  it('빨라짐(재생 속도 2배로 바뀜)도 끊김으로 잡히고, 새 구간에서 2배 관계를 쓴다', () => {
    const m = new ClockMap()
    run(m, 0, 4, (ms) => ms / 1000, 'result')
    run(m, 4000 + 1000 / 60, 4, (ms) => 4 + 2 * (ms - 4000) / 1000, 'result')
    expect(m.breaks.get('monotonic>result')).toBeGreaterThan(0)
    const c = m.convert(m.stamp('monotonic', 6000), 'result')
    expect(c.ok && Math.abs(c.value - 8)).toBeLessThan(0.03)
  })
  it('다시 재생(되감기 = epoch): 같은 결과 시각 숫자라도 다른 epoch면 차이를 내지 않는다', () => {
    const m = new ClockMap()
    const a = m.stamp('result', 3)
    m.breakAt('result')
    const b = m.stamp('result', 3)
    expect(m.between(a, b, 'result')).toMatchObject({ ok: false, reason: 'other-epoch' })
    expect(m.between(a, m.stamp('result', 4), 'result').ok).toBe(false)
    const c = m.stamp('result', 4.5)
    expect(m.between(b, c, 'result')).toMatchObject({ ok: true, value: 1.5 })
  })
  it('구간 밖(외삽)은 바꾸지 않는다', () => {
    const m = new ClockMap()
    run(m, 0, 2, (ms) => ms / 1000)
    expect(m.convert(m.stamp('monotonic', 60_000), 'audio')).toMatchObject({ ok: false, reason: 'outside-segment' })
  })
  it('흔들림(지터 ±2ms)이 있어도 끊김으로 착각하지 않고, 잔차로 흔들림 크기를 낸다', () => {
    const m = new ClockMap()
    let s = 1
    const jitter = () => { s = (s * 16807) % 2147483647; return ((s / 2147483647) - 0.5) * 0.004 }
    run(m, 0, 10, (ms) => ms / 1000 + jitter())
    expect(m.breaks.get('monotonic>audio') ?? 0).toBe(0)
    const c = m.convert(m.stamp('monotonic', 5000), 'audio')
    expect(c.ok && c.residual).toBeGreaterThan(0.001)
    expect(c.ok && c.residual).toBeLessThan(0.003)
  })
  it('fitLine: 짝 1개·같은 x만은 맞추지 않음', () => {
    expect(fitLine([{ x: 1, y: 1 }])).toBeNull()
    expect(fitLine([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull()
  })
})

describe('CW-400 작품 위치 · 반복', () => {
  it('4초 반복 3번째에서 "다음 1초 지점" = 이번 반복에 아직 안 왔으면 이번, 지났으면 다음 반복(몇 번째인지 같이)', () => {
    const t = new Transport(4)
    t.advance(8.5) // 세 번째 반복(pass 2), 반복 안 0.5초
    expect(t.pass).toBe(2)
    expect(t.nextOccurrence(1)).toBe(9)
    t.advance(1)
    expect(t.nextOccurrence(1)).toBe(13)
  })
  it('반복이 없으면 이미 지난 위치는 null — 몰래 다음으로 넘기지 않음 · 되감기는 epoch를 올림', () => {
    const m = new ClockMap(), t = new Transport(null, m)
    t.advance(5)
    expect(t.nextOccurrence(3)).toBeNull()
    t.seek(1)
    expect(t.epoch).toBe(1)
    expect(m.epoch('composition')).toBe(1)
    t.pause(); t.advance(2); expect(t.position).toBe(1)
  })
})
