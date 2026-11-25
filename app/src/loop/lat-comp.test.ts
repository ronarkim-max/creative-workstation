/** LAT-COMP-01 지연 보정 계산 — 등급: unit(순수 계산 · 시각은 시험이 넣음). */
import { describe, expect, it } from 'vitest'
import { LAT_VALID_MS, LatSampler, aheadWorld, defaultLatSettings, estimateText, leadFor, leadTicks, parseLatSettings } from './lat-comp.ts'
import type { WorldState } from './world-clock.ts'

const W = (p: Partial<WorldState> = {}): WorldState => ({ playing: true, bpm: 120, beatsPerBar: 4, positionBeats: 8, positionSeconds: 4, loop: null, ...p })

describe('LAT-COMP-01 지연 보정 계산', () => {
  it('왕복 표본 → p50/p95/지터 · 한쪽 지연 = 왕복의 반(추정) · 표본이 모자라거나 낡으면 모름', () => {
    const s = new LatSampler()
    for (const ms of [10, 12, 14]) s.record('touchdesigner', ms, 0)
    expect(s.estimate('touchdesigner', 0)).toBeNull() // 5개 미만
    for (const ms of [16, 18, 40]) s.record('touchdesigner', ms, 0)
    const e = s.estimate('touchdesigner', 1000)!
    expect(e.n).toBe(6); expect(e.rtt.p50).toBe(14); expect(e.rtt.p95).toBe(40); expect(e.oneWayP50).toBe(7); expect(e.errMs).toBe(20)
    expect(estimateText(e)).toContain('p50 14.0')
    expect(s.estimate('touchdesigner', LAT_VALID_MS + 1)).toBeNull() // 낡음
    expect(s.estimate('max', 0)).toBeNull()
    expect(s.record('max', NaN, 0)).toBe(false); expect(s.record('max', -1, 0)).toBe(false)
  })
  it('방식: 끔 = 0 · 직접 = 사람이 정한 ms(범위 −1000~1000 · 음수 = 늦춤) · 잰 값 = p50 한쪽 · 잰 값이 없으면 0 + 정확도 모름 · Pd는 잴 길 없음', () => {
    const s = new LatSampler(); for (let i = 0; i < 8; i++) s.record('max', 20, 0)
    const e = s.estimate('max', 0)
    expect(leadFor('max', { mode: 'off', manualMs: 55 }, e)).toMatchObject({ ms: 0, basis: 'off' })
    expect(leadFor('max', { mode: 'manual', manualMs: 55 }, e)).toMatchObject({ ms: 55, basis: 'manual' })
    expect(leadFor('max', { mode: 'manual', manualMs: -30 }, e).text).toContain('30 ms 늦춤')
    expect(leadFor('max', { mode: 'manual', manualMs: 9999 }, e).ms).toBe(1000)
    expect(leadFor('max', { mode: 'measured', manualMs: 0 }, e)).toMatchObject({ ms: 10, basis: 'measured' })
    expect(leadFor('max', { mode: 'measured', manualMs: 0 }, null)).toMatchObject({ ms: 0, basis: 'unknown' })
    expect(leadFor('max', { mode: 'measured', manualMs: 0 }, null).text).toContain('정확도 모름')
    expect(leadFor('pd', { mode: 'measured', manualMs: 0 }, e)).toMatchObject({ ms: 0, basis: 'unknown' })
  })
  it('저장 글 읽기: 기본 모두 끔 · 깨진 글·모르는 방식은 끔 · Pd 잰 값은 끔으로', () => {
    expect(parseLatSettings(null)).toEqual(defaultLatSettings())
    expect(parseLatSettings('{bad')).toEqual(defaultLatSettings())
    const p = parseLatSettings(JSON.stringify({ touchdesigner: { mode: 'manual', manualMs: 12.34 }, max: { mode: 'zzz', manualMs: 5 }, pd: { mode: 'measured', manualMs: 3 }, blender: { mode: 'measured', manualMs: 'x' } }))
    expect(p).toEqual({ touchdesigner: { mode: 'manual', manualMs: 12.3 }, max: { mode: 'off', manualMs: 5 }, pd: { mode: 'off', manualMs: 3 }, blender: { mode: 'measured', manualMs: 0 } })
  })
  it('월드 시간 앞당김: 재생 중일 때만 · 템포 지도대로 박 · 반복 구간 끝을 넘으면 처음 쪽으로 · 음수는 0 아래로 안 감', () => {
    const tempo = [{ atBeat: 0, bpm: 120 }]
    expect(aheadWorld(W({ playing: false }), tempo, 100)).toEqual(W({ playing: false }))
    expect(aheadWorld(W(), tempo, 0)).toEqual(W())
    const a = aheadWorld(W(), tempo, 250)
    expect(a.positionSeconds).toBeCloseTo(4.25); expect(a.positionBeats).toBeCloseTo(8.5)
    const t2 = [{ atBeat: 0, bpm: 120 }, { atBeat: 8, bpm: 60 }] // 8박부터 느려짐 → 0.25초 = 0.25박
    expect(aheadWorld(W(), t2, 250).positionBeats).toBeCloseTo(8.25)
    const lp = aheadWorld(W({ positionBeats: 7.8, positionSeconds: 3.9, loop: { startBeat: 4, lengthBeats: 4 } }), tempo, 200) // 7.8 + 0.4 = 8.2 → 4.2
    expect(lp.positionBeats).toBeCloseTo(4.2); expect(lp.positionSeconds).toBeCloseTo(2.1)
    expect(aheadWorld(W({ positionBeats: 0.1, positionSeconds: 0.05 }), tempo, -500).positionSeconds).toBe(0)
  })
  it('ms → 틱(3840/박): 120 BPM에서 500 ms = 1박', () => {
    expect(leadTicks(500, 120)).toBe(3840); expect(leadTicks(-250, 120)).toBe(-1920)
  })
})
