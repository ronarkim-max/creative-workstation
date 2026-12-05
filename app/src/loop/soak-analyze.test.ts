// SOAK-01: 장시간 구동 판정 — 기울기(데우기 뺌) · 짧으면 '모름'(통과라 하지 않음) · 오디오 놓침 늘어남 · 긴 일 · 재생 멈춤 · 되풀이 수
import { describe, expect, it } from 'vitest'
import { analyzeSoak, countWraps, frameStats, longOutside, percentile, slope, soakTable, type SoakSample } from './soak-analyze.ts'

const MB = 1024 * 1024
const run = (minutes: number, f: (t: number, i: number) => Partial<SoakSample> = () => ({}), every = 10): SoakSample[] =>
  Array.from({ length: Math.floor(minutes * 60 / every) + 1 }, (_, i) => {
    const t = i * every
    return { t, heap: 50 * MB, dom: 2000, longN: 0, longMax: 0, longSum: 0, frames: 600, frameP95: 18, frameMax: 30, audio: { missed: 0, late: 0, overflow: 0, jumps: 0 }, audioRate: 1, playing: true, beat: (t * 2) % 16, ...f(t, i) }
  })

describe('SOAK-01 장시간 구동 판정', () => {
  it('기울기·백분위 기본 셈', () => {
    expect(slope([{ t: 0, y: 1 }, { t: 60, y: 3 }])).toBe(2 / 60)
    expect(slope([{ t: 1, y: 1 }])).toBeNull()
    expect(percentile([1, 2, 3, 4, 100], 0.5)).toBe(3)
  })
  it('평평한 힙·DOM · 놓침 0 → 통과 · 되풀이 셈', () => {
    const r = analyzeSoak(run(5))
    expect(r.pass).toBe(true)
    expect(r.heap.slopeMbPerMin).toBe(0)
    expect(r.world.wraps).toBeGreaterThan(0) // 표본 박만으로는 덜 셈(간격 10 s > 구간 8 s) — 기록기 누적 수가 있으면 그것
    expect(analyzeSoak(run(5, (_t, i) => ({ wraps: 3 + i * 1.25 }))).world.wraps).toBe(37.5)
    expect(soakTable(r)).toContain('판정 통과')
  })
  it('누수(분당 3 MB) → JS 힙 넘음 · 데우기 몫의 뜀은 기울기에 안 들어감', () => {
    const leak = analyzeSoak(run(5, (t) => ({ heap: (50 + 3 * t / 60) * MB })))
    expect(leak.checks.find((c) => c.name.startsWith('JS 힙'))!.verdict).toBe('over')
    expect(leak.pass).toBe(false)
    const warm = analyzeSoak(run(5, (t) => ({ heap: (t < 30 ? 20 : 80) * MB })))
    expect(warm.heap.slopeMbPerMin).toBe(0)
    expect(warm.pass).toBe(true)
  })
  it('짧은 판(데우기 뺀 1.5분 미만)은 기울기 "모름" → 전체 판정 null(통과라 하지 않음)', () => {
    const r = analyzeSoak(run(1, (t) => ({ heap: (50 + 30 * t / 60) * MB })))
    expect(r.checks.find((c) => c.name.startsWith('JS 힙'))!.verdict).toBe('unknown')
    expect(r.pass).toBeNull()
  })
  it('오디오 놓침이 늘거나 처리기 시계가 멈추면 넘음 · 재생이 저절로 멈춰도 넘음', () => {
    expect(analyzeSoak(run(3, (_t, i) => ({ audio: { missed: i > 5 ? 2 : 0, late: 0, overflow: 0, jumps: 0 } }))).checks.find((c) => c.name.startsWith('오디오 놓침'))!).toMatchObject({ value: 2, verdict: 'over' })
    expect(analyzeSoak(run(3, (_t, i) => ({ audioRate: i === 7 ? 0.2 : 1 }))).checks.find((c) => c.name.startsWith('오디오 시계'))!.verdict).toBe('over')
    expect(analyzeSoak(run(3, (_t, i) => ({ playing: i < 10 }))).checks.find((c) => c.name.startsWith('재생이'))!).toMatchObject({ value: 1, verdict: 'over' })
  })
  it('긴 일 하나 1.5 s → UI 멈춤 넘음 · DOM이 분당 100개 늘면 넘음', () => {
    const r = analyzeSoak(run(3, (_t, i) => (i === 4 ? { longN: 1, longMax: 1500, longSum: 1500 } : {})))
    expect(r.checks.find((c) => c.name.startsWith('긴 일 최대'))!.verdict).toBe('over')
    expect(analyzeSoak(run(3, (t) => ({ dom: 2000 + Math.round(100 * t / 60) }))).checks.find((c) => c.name.startsWith('DOM'))!.verdict).toBe('over')
  })
  it('앱 프로세스 메모리(데스크톱)가 있으면 그 기울기도 판정', () => {
    const r = analyzeSoak(run(4, (t) => ({ appMem: (400 + 10 * t / 60) * MB })))
    expect(r.checks.find((c) => c.name.startsWith('앱 프로세스'))!).toMatchObject({ verdict: 'over', value: 10 })
  })
  it('숨은 창의 프레임은 판정에서 뺌(다 숨었으면 모름)', () => {
    expect(analyzeSoak(run(3, (_t, i) => ({ visible: i > 3, frameP95: i > 3 ? 18 : 900 }))).checks.find((c) => c.name.startsWith('프레임'))!).toMatchObject({ verdict: 'ok', value: 18 })
    expect(analyzeSoak(run(3, () => ({ visible: false }))).checks.find((c) => c.name.startsWith('프레임'))!.verdict).toBe('unknown')
  })
  it('되풀이: 재생 중 박이 뒤로 가면 한 번', () => {
    const s = run(1).map((x, i) => ({ ...x, beat: [0, 8, 15, 1, 9, 2, 3][i] ?? 0 }))
    expect(countWraps(s.slice(0, 7))).toBe(2)
  })
  it('기록기 순수 몫: 프레임 p95 · GC 창과 겹친 긴 일은 뺌', () => {
    expect(frameStats([16, 16, 17, 100])).toEqual({ frames: 4, frameP95: 100, frameMax: 100 })
    expect(frameStats([])).toEqual({ frames: 0, frameP95: 0, frameMax: 0 })
    expect(longOutside([{ s: 100, d: 80 }, { s: 1000, d: 60 }], [[90, 120]])).toEqual({ longN: 1, longMax: 60, longSum: 60 })
  })
})
