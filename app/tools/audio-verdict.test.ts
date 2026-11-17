/** AUDIO-KIT-01 판정기 — 기록이 없으면 PASS 아님 · 사람 칸 · 기준 경계. 등급 unit. */
import { describe, expect, it } from 'vitest'
import { AUDIO_LIMITS, judgeAudio } from './audio-verdict.ts'
import type { Line } from './device-verdict.ts'

const note = (n: object, t = 1): Line => ({ t, kind: 'note', note: n as Record<string, unknown> })
const good = (): Line[] => [
  note({ audio: 'env', sampleRate: 48000, baseLatency: 0.01, outputLatency: 0.02, quantum: 128, parts: [{ id: 'base', s: 0.01, basis: 'reported' }, { id: 'output', s: 0.02, basis: 'reported' }, { id: 'acoustic', s: null, basis: 'unknown' }], perceptual: { seconds: 0.033, basis: 'estimate', lowerBound: true } }),
  note({ audio: 'clock', n: 40, ppm: 12, jitterMs: 0.4 }),
  note({ audio: 'play', seconds: 620, missed: 0, late: 0, overflow: 0, jumps: 0, heapStartMB: 80, heapEndMB: 82, heapSlopeMBperMin: 0.2, sampleMB: 1, applied: { n: 400, exact: 400, maxDiff: 0 }, frames: { n: 37000, p50: 16.7, p95: 17, max: 80, over50: 3, over100: 0, over250: 0 } }),
  note({ audio: 'stress', seconds: 20, missed: 12, late: 0, tracks: 30, frames: { max: 120 }, honest: { shownMissed: 12, reportMissed: 12, shownLate: 0, reportLate: 0 }, policyEnd: 'running' }),
  note({ audio: 'flood', sent: 1000, perSecond: 4000, lastReached: true, uiMaxGapMs: 90, missedDelta: 0, lateDelta: 0 }),
  note({ audio: 'hotplug', seconds: 60, midiAvailable: false, events: [{ kind: 'start', policy: 'running' }, { kind: 'devicechange', policy: 'running' }, { kind: 'devicechange', policy: 'running' }, { kind: 'end', policy: 'running' }] }),
]
const by = (v: ReturnType<typeof judgeAudio>) => Object.fromEntries(v.map((x) => [x.id, x.grade]))

describe('AUDIO-KIT-01 판정기', () => {
  it('기록이 없으면 전부 NO-DATA(PASS 아님)', () => {
    expect(Object.values(by(judgeAudio([], {})))).toEqual(Array(8).fill('NO-DATA'))
  })
  it('좋은 기록 + 사람 칸 빈칸 → 자동 PASS 항목과 NEEDS-MANUAL 항목이 나뉨', () => {
    expect(by(judgeAudio(good(), {}))).toEqual({ 'CW-108': 'NEEDS-MANUAL', 'CW-401': 'NEEDS-MANUAL', 'CW-402': 'PASS', 'CW-403': 'PASS', 'CW-404': 'NEEDS-MANUAL', 'CW-406': 'NEEDS-MANUAL', 'CW-407': 'PASS', 'PD-12': 'NEEDS-MANUAL' })
  })
  it('사람 칸을 채우면 PASS · 하나라도 false면 FAIL', () => {
    const checks = Object.fromEntries(['cw108.listen', 'cw401.realDevice', 'cw404.listen', 'cw406.unplug', 'cw406.replug', 'pd12.shadow'].map((k) => [k, { pass: true }]))
    expect(new Set(Object.values(by(judgeAudio(good(), { checks }))))).toEqual(new Set(['PASS']))
    expect(by(judgeAudio(good(), { checks: { ...checks, 'cw108.listen': { pass: false, note: '틱 소리' } } }))['CW-108']).toBe('FAIL')
  })
  it('경계: 놓침·샘플 어긋남·힙 새기·짧은 재생·상태 줄이 숨김·폭주에 마지막 값 안 닿음', () => {
    const mut = (phase: string, f: (n: Record<string, unknown>) => void) => good().map((l) => { if ((l.note as Record<string, unknown>).audio === phase) { const n = structuredClone(l.note!) as Record<string, unknown>; f(n); return { ...l, note: n } } return l })
    expect(by(judgeAudio(mut('play', (n) => { n.missed = 1 }), {}))['CW-108']).toBe('FAIL')
    expect(by(judgeAudio(mut('play', (n) => { n.applied = { n: 400, exact: 399, maxDiff: 1 } }), {}))['CW-402']).toBe('FAIL')
    expect(by(judgeAudio(mut('play', (n) => { n.heapSlopeMBperMin = AUDIO_LIMITS.heapSlope + 1 }), {}))['CW-407']).toBe('FAIL')
    expect(by(judgeAudio(mut('play', (n) => { n.seconds = 120 }), {}))['CW-407']).toBe('NO-DATA') // 장시간 아님
    expect(by(judgeAudio(mut('stress', (n) => { n.honest = { shownMissed: 0, reportMissed: 12, shownLate: 0, reportLate: 0 } }), {}))['CW-404']).toBe('FAIL')
    expect(by(judgeAudio(mut('flood', (n) => { n.lastReached = false }), {}))['CW-401']).toBe('FAIL')
    expect(by(judgeAudio(mut('hotplug', (n) => { n.events = [{ kind: 'start', policy: 'running' }, { kind: 'end', policy: 'running' }] }), {}))['CW-406']).toBe('NO-DATA')
    expect(by(judgeAudio([note({ audio: 'env', failed: '장치 없음' })], {}))['CW-108']).toBe('FAIL')
  })
})
