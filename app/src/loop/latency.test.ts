import { describe, expect, it } from 'vitest'
import { budget, budgetText, elapsed, elapsedAcross, musicLatencyParts, toClock, type ClockMap } from './latency.ts'

describe('CW-403 시계가 다른 시각을 잘못 빼지 않음 · 부품별 지연과 지각 지연을 나눔', () => {
  it('같은 시계끼리만 뺌 — 소리 시계 3.0초와 앱 시계 1000.0초를 빼면 997초 "지연"이 되는 실수를 막음', () => {
    expect(elapsed({ clock: 'audio', t: 3 }, { clock: 'audio', t: 3.05 })).toBeCloseTo(0.05, 9)
    expect(elapsed({ clock: 'audio', t: 3 }, { clock: 'app', t: 1000 })).toBeNull()
    expect(elapsed({ clock: 'ext:td', t: 1 }, { clock: 'ext:blender', t: 1 })).toBeNull() // 바깥 앱끼리도 다른 시계
  })
  it('같은 순간에 읽은 짝(getOutputTimestamp)이 있을 때만 옮겨서 뺌 · 짝 방향 둘 다', () => {
    const maps: ClockMap[] = [{ a: 'audio', b: 'app', at: [2.0, 500.0] }] // 소리 2.0초 = 앱 500.0초
    expect(toClock({ clock: 'audio', t: 2.5 }, 'app', maps)).toEqual({ clock: 'app', t: 500.5 })
    expect(toClock({ clock: 'app', t: 500.25 }, 'audio', maps)!.t).toBeCloseTo(2.25, 9)
    expect(elapsedAcross({ clock: 'audio', t: 2.5 }, { clock: 'app', t: 500.52 }, maps)).toBeCloseTo(0.02, 9)
    expect(elapsedAcross({ clock: 'audio', t: 2.5 }, { clock: 'ext:td', t: 9 }, maps)).toBeNull() // 짝 없는 시계는 모름
  })
  it('음악 길 부품: 설계값(정확)·브라우저 보고값·모름을 나눔 · 지각 지연은 실측이 아니면 "추정"이고 모르는 부품이 있으면 하한(≥)', () => {
    const b = budget(musicLatencyParts({ sampleRate: 48000, quantum: 128, limiterFrames: 72, baseLatency: 0.005, outputLatency: 0.02 }))
    const by = Object.fromEntries(b.parts.map((p) => [p.id, p]))
    expect(by.master!.seconds).toBeCloseTo(0.0015, 9); expect(by.master!.basis).toBe('design')
    expect(by.block!.seconds).toBeCloseTo(128 / 48000, 9)
    expect(by.base!.basis).toBe('reported'); expect(by.output!.basis).toBe('reported')
    expect(by.acoustic!.basis).toBe('unknown')
    expect(b.known).toBeCloseTo(0.0015 + 128 / 48000 + 0.025, 9)
    expect(b.perceptual).toEqual({ seconds: b.known, basis: 'estimate', lowerBound: true })
    expect(b.missing).toEqual(['실제 귀까지(장치 왕복 실측)'])
    expect(budgetText(b)).toMatch(/^지연 추정 ≥ 29\.2 ms = 마스터 리미터 1\.50 ms \+ 처리기 블록 2\.67 ms \+ 브라우저 버퍼 5\.00 ms\(보고\) \+ 장치 출력 20\.0 ms\(보고\)/)
  })
  it('브라우저가 값을 안 주면(outputLatency 없음 — 일부 브라우저) 0이라 하지 않고 "모름"', () => {
    const b = budget(musicLatencyParts({ sampleRate: 44100, quantum: 128, limiterFrames: 0 }))
    expect(b.missing).toEqual(['브라우저 버퍼', '장치 출력', '실제 귀까지(장치 왕복 실측)'])
    expect(budgetText(b)).toContain('모름: 브라우저 버퍼·장치 출력·실제 귀까지(장치 왕복 실측)')
  })
  it('모든 부품을 실제로 쟀을 때만 "실측"', () => {
    const b = budget([{ id: 'x', label: 'x', seconds: 0.01, basis: 'measured' }, { id: 'y', label: 'y', seconds: 0.002, basis: 'measured' }])
    expect(b.perceptual).toEqual({ seconds: 0.012, basis: 'measured', lowerBound: false })
    expect(budget([{ id: 'x', label: 'x', seconds: 0.01, basis: 'measured' }, { id: 'y', label: 'y', seconds: 0.002, basis: 'design' }]).perceptual.basis).toBe('estimate')
  })
})
