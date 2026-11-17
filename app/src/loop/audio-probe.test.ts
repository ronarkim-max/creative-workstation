/** AUDIO-KIT-01: 실장치 측정 요약(순수 계산) + 판정기(tools/audio-verdict.ts) — 기록이 없으면 PASS 아님 · 사람 칸 · 기준 경계. 등급 unit. */
import { describe, expect, it } from 'vitest'
import { appliedExactness, clockDrift, deviceCounts, floodSummary, frameGaps, loadSummary } from './audio-probe.ts'

describe('AUDIO-KIT-01 측정 요약', () => {
  it('두 시계 표류: 100 ppm 빠른 앱 시계 → ppm≈100 · 짝이 없으면 모름(0이라 하지 않음)', () => {
    const pairs = Array.from({ length: 41 }, (_, i) => ({ ctx: 1 + i * 0.25, perf: 50 + (i * 0.25) * (1 + 100e-6) }))
    const d = clockDrift(pairs)
    expect(d.n).toBe(41); expect(d.ppm!).toBeCloseTo(100, 0); expect(d.jitterMs!).toBeLessThan(0.01)
    expect(clockDrift([])).toEqual({ n: 0, ppm: null, jitterMs: null, spanS: 0 })
    expect(clockDrift([{ ctx: 0, perf: 1 }, { ctx: 0, perf: 2 }]).ppm).toBeNull() // 소리 시계가 안 움직임(장치 안 돎)
  })
  it('부하·메모리: 늘어난 놓침만 셈 · 힙 기울기(MB/분) · 힙을 못 읽으면 null', () => {
    const s = Array.from({ length: 61 }, (_, i) => ({ t: i, missed: 3 + (i > 30 ? 2 : 0), late: 0, overflow: 0, jumps: 0, policy: 'running', heapMB: 100 + i / 60 * 2, sampleMB: 1.5 }))
    const r = loadSummary(s)
    expect(r.missed).toBe(2); expect(r.seconds).toBe(60); expect(r.heapSlopeMBperMin!).toBeCloseTo(2, 2); expect(r.policies).toEqual(['running'])
    expect(loadSummary(s.map((x) => ({ ...x, heapMB: null }))).heapSlopeMBperMin).toBeNull()
  })
  it('바퀴 간격: 0.25초 이하 빠짐도 셈(50·100·250 넘음 따로)', () => {
    const t = [0, 16, 33, 50, 130, 146, 400, 416]
    const g = frameGaps(t)
    expect(g.n).toBe(7); expect(g.over50).toBe(2); expect(g.over100).toBe(1); expect(g.over250).toBe(1); expect(g.max).toBe(254)
  })
  it('적용 샘플 정확 · 폭주 요약 · 장치 수만(이름 없음)', () => {
    expect(appliedExactness([{ target: 10, actual: 10 }, { target: 20, actual: 21 }])).toEqual({ n: 2, exact: 1, maxDiff: 1 })
    const f = floodSummary({ sent: 1000, ms: 500, finalExpected: -1, finalSeen: -1, uiGaps: [0, 16, 40], missedDelta: 0, lateDelta: 0 })
    expect(f).toMatchObject({ perSecond: 2000, lastReached: true, uiMaxGapMs: 24 })
    expect(deviceCounts([{ kind: 'audiooutput' }, { kind: 'audiooutput' }, { kind: 'audioinput' }])).toEqual({ audiooutput: 2, audioinput: 1 })
  })
})
