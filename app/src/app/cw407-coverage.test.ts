// CW-407 "과거 현상 재실행이 정확히 같은 것/근사인 것/미복원인 것이 자동 명시되며 소급 포착이 장치 메모리 한계를 숨기지 않는다" — 장치 없이 볼 수 있는 부분. 등급 unit.
// 11-14 찾은 결함: 소리에서 움직임을 뜯는 길은 10초를 달라고 하고 기록이 그보다 짧거나 끊겨도 늘 "안 잘림 · 끊김 없음"으로 적었음.
import { describe, expect, it } from 'vitest'
import { soundCoverage } from './library-capture.ts'
import { GAP_SECONDS, SAMPLE_INTERVAL, TRACE_SECONDS, TraceRecorder } from '../loop/trace.ts'
import { CAPTURE_LENGTHS } from '../loop/capture.ts'
import { captureFidelity } from '../loop/fidelity.ts'

const ticks = (from: number, to: number, dt = SAMPLE_INTERVAL) => { const t: number[] = []; for (let x = from; x <= to + 1e-9; x += dt) t.push(x); return t }

describe('CW-407 소급 포착이 한계를 숨기지 않음', () => {
  it('소리 기록: 10초를 달라고 했는데 3초뿐이면 잘림 · 0.25초 넘게 끊긴 곳은 끊긴 구간으로 · 다 있으면 안 잘림', () => {
    expect(soundCoverage(ticks(0, 3), 10)).toEqual({ gaps: [], truncated: true })
    const holed = [...ticks(0, 4), ...ticks(5, 10)]
    const c = soundCoverage(holed, 10)
    expect(c.truncated).toBe(false); expect(c.gaps).toHaveLength(1); expect(c.gaps[0]![1]! - c.gaps[0]![0]!).toBeGreaterThan(GAP_SECONDS)
    expect(soundCoverage(ticks(0, 10), 10)).toEqual({ gaps: [], truncated: false })
    expect(soundCoverage([], 10).truncated).toBe(true)
    // 4차(Codex): 기록이 3초 전에 멈췄으면(지금 = 13초) 끝의 빈 곳도 끊김 · 잘림 — 옛 10초를 최근 10초로 보이지 않게
    const stale = soundCoverage(ticks(0, 10), 10, 13)
    expect(stale.truncated).toBe(true)
    expect(stale.gaps.at(-1)![1]).toBe(13)
    expect(soundCoverage(ticks(0, 10), 10, 10.05)).toEqual({ gaps: [], truncated: false })
  })
  it('결과 기록: 기억하는 길이(TRACE_SECONDS)는 고를 수 있는 가장 긴 포착보다 길다 · 앱이 덜 돌았으면 잘림 · 화면이 멈췄던 곳은 끊긴 구간', () => {
    expect(TRACE_SECONDS).toBeGreaterThan(Math.max(...CAPTURE_LENGTHS))
    const r = new TraceRecorder(), frame = (t: number) => ({ t, wind: 1, speed: 1, revision: 0 }) as never
    for (const t of ticks(0, 8)) r.push(frame(t))
    expect(r.window(30).truncated).toBe(true) // 8초만 돌았는데 30초를 달라고 함
    for (const t of ticks(9.5, 20)) r.push(frame(t)) // 8~9.5초 화면이 멈춤
    const w = r.window(15)
    expect(w.truncated).toBe(false); expect(w.gaps).toHaveLength(1)
    // 기억하는 것보다 오래 돌면 옛 것은 빠지고, 그보다 긴 창을 달라고 하면 잘림이라고 말함
    for (const t of ticks(20, 100)) r.push(frame(t))
    expect(r.window(TRACE_SECONDS + 20).truncated).toBe(true)
  })
  it('끊긴 구간이 있는 포착은 "결정적 재생"이라 하지 않음(전에는 소리 포착이 늘 끊김 없음으로 적혀 이 판정을 지날 수 있었음) · 잘림은 표시', () => {
    const t = [...ticks(0, 4), ...ticks(5, 10)], cov = soundCoverage(t, 10)
    const f = captureFidelity({ t, ...cov, revision: 3, firstRevision: 3 })
    expect(f.level).toBe('approximate'); expect(f.lines.join(' ')).toContain('빈틈 1곳')
    const short = captureFidelity({ t: ticks(0, 3), ...soundCoverage(ticks(0, 3), 10), revision: 3, firstRevision: 3 })
    expect(short.lines.join(' ')).toContain('기록이 짧아')
  })
})
