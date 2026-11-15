import { describe, expect, it } from 'vitest'
import { analyze, describe as describeP, fft, harmonicGain, noiseGain, rng32, sineBaseline, spectralLoss, synth, synthHarmonic, synthNoise, tilt, transpose, yin } from './ddsp.ts'
import { musicExample } from '../model/music-examples.ts'
import { renderMusic } from './music-render.ts'

const rms = (x: ArrayLike<number>) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i]! * x[i]!; return Math.sqrt(s / x.length) }
const SR = 16000

/** 시험 신호: 220 Hz 톱니(1/k 하모닉, 5 Hz 비브라토 ±1%) + 흰 잡음 σ≈0.0115 */
function sawPlusNoise(n = SR, seed = 7) {
  const r = rng32(seed), x = new Float32Array(n); let ph = 0
  for (let i = 0; i < n; i++) {
    const f = 220 * (1 + 0.01 * Math.sin((2 * Math.PI * 5 * i) / SR)); ph = (ph + f / SR) % 1
    let y = 0; for (let k = 1; k * 220 < SR / 2.2; k++) y += Math.sin(2 * Math.PI * k * ph) / k
    x[i] = 0.3 * y + (r() * 2 - 1) * 0.02
  }
  return x
}

describe('DDSP-01 분석·재합성(학습 없는 DDSP 신호 구조)', () => {
  it('FFT: 사인 한 빈에 몰림', () => {
    const n = 64, re = new Float64Array(n), im = new Float64Array(n)
    for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 5 * i) / n)
    fft(re, im)
    expect(Math.hypot(re[5]!, im[5]!)).toBeCloseTo(n / 2, 6)
    expect(Math.hypot(re[6]!, im[6]!)).toBeLessThan(1e-9)
  })

  it('YIN: 사인 f0 ±0.5% · 잡음은 무성', () => {
    for (const f of [82.4, 220, 440, 880]) {
      const x = new Float32Array(2048); for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * f * i) / SR)
      const [p] = yin(x, 0, 1024, SR)
      expect(Math.abs(p - f) / f).toBeLessThan(0.005)
    }
    const r = rng32(3), z = new Float32Array(2048); for (let i = 0; i < z.length; i++) z[i] = r() * 2 - 1
    expect(yin(z, 0, 1024, SR)[0]).toBe(0)
  })

  it('톱니+잡음 → 잰 구조가 실제 만든 값과 맞음(f0·하모닉 1/k·잡음 σ)', () => {
    const p = analyze(sawPlusNoise(), SR)
    const d = describeP(p)
    expect(d.voicedRatio).toBeGreaterThan(0.95)
    expect(Math.abs(d.medianF0 - 220) / 220).toBeLessThan(0.01)
    // 프레임마다 잰 하모닉 k의 상대 오차 — 프레임들의 중앙값(비브라토로 f0가 창 안에서 움직이는 프레임의 번짐은 중앙값에서 빠짐)
    for (let k = 1; k <= 6; k++) {
      const errs = p.harm.filter((_, f) => p.voiced[f]).map((h) => Math.abs(h[k - 1]! - 0.3 / k) / (0.3 / k)).sort((a, b) => a - b)
      expect(errs[errs.length >> 1]!).toBeLessThan(0.05)
    }
    // 흰 잡음 σ = 0.02/√3 ≈ 0.01155 — 대역 값(σ 단위)이 그 근처(하모닉 자리 뺀 빈 평균)
    const z = p.noise[Math.floor(p.frames / 2)]!, avg = z.reduce((s, v) => s + v, 0) / z.length
    expect(avg).toBeGreaterThan(0.006); expect(avg).toBeLessThan(0.02)
  })

  it('흰 잡음만: 다시 합성한 잡음의 RMS가 원래와 ±5%', () => {
    const r = rng32(11), x = new Float32Array(SR); for (let i = 0; i < SR; i++) x[i] = (r() * 2 - 1) * 0.1
    const p = analyze(x, SR)
    expect(describeP(p).voicedRatio).toBe(0)
    expect(Math.abs(rms(synthNoise(p, SR)) / rms(x) - 1)).toBeLessThan(0.05)
  })

  it('재합성 오차(다중 스케일 스펙트럼 손실): 하모닉+잡음 < 하모닉만 < 사인(f0·음량만) < 무음 — 구조의 각 부분이 실제로 이득', () => {
    const x = sawPlusNoise(), p = analyze(x, SR)
    const full = spectralLoss(x, synth(p, x.length)), harm = spectralLoss(x, synthHarmonic(p, x.length)), sine = spectralLoss(x, sineBaseline(p, x.length)), silence = spectralLoss(x, new Float32Array(x.length))
    expect(full).toBeLessThan(harm); expect(harm).toBeLessThan(sine); expect(sine).toBeLessThan(silence)
    expect(full).toBeLessThan(sine * 0.3) // 측정(11-16): full 0.281 · harm 0.399 · sine 1.442 · 무음 2.021
  })

  it('결정적: 같은 소리·시드 = 같은 값·같은 합성', () => {
    const x = sawPlusNoise(4000), a = analyze(x, SR), b = analyze(x, SR)
    expect(Array.from(a.f0)).toEqual(Array.from(b.f0))
    expect(Array.from(synth(a, 4000, 5))).toEqual(Array.from(synth(b, 4000, 5)))
  })

  it('구조 고치기: 이조 +12 = f0 정확히 2배 · 음색(하모닉 분포) 그대로 · 잡음 0배 = 잡음 없음 · 기울기 −6 dB/oct = 2번 하모닉 절반 · 하모닉 하나 끄기', () => {
    const p = analyze(sawPlusNoise(8000), SR)
    const up = transpose(p, 12)
    for (let f = 0; f < p.frames; f++) expect(up.f0[f]).toBeCloseTo(p.f0[f]! * 2, 9)
    expect(up.harm).toEqual(p.harm)
    const q = analyze(synthHarmonic(up, 8000), SR)
    expect(Math.abs(describeP(q).medianF0 - 440) / 440).toBeLessThan(0.01) // 다시 재도 440
    expect(rms(synthNoise(noiseGain(p, 0), 8000))).toBe(0)
    const t = tilt(p, -6), m = Math.floor(p.frames / 2)
    expect(t.harm[m]![1]! / p.harm[m]![1]!).toBeCloseTo(Math.pow(10, -6 / 20), 9)
    expect(harmonicGain(p, 3, 0).harm[m]![2]).toBe(0)
    expect(p.harm[m]![2]).toBeGreaterThan(0) // 원래는 그대로(복사본을 고침)
  })

  it('우리 음악 엔진의 실제 소리(예시 FM 베이스 트랙 혼자)를 뜯고 다시 합성 — 오차가 사인 기준선보다 작음', () => {
    let n = 0
    const m = musicExample('drums-fm', () => `id-${n++}`)
    const bass = m.tracks.find((t) => t.name.includes('베이스') || t.chain.some((c) => c.type === 'fm'))!
    const solo = { ...m, tracks: [bass] }
    const r = renderMusic(solo, { sampleRate: SR, bars: 1, tail: 0 })
    const x = r.L
    expect(rms(x)).toBeGreaterThan(0.01)
    const p = analyze(x, SR)
    const full = spectralLoss(x, synth(p, x.length)), sine = spectralLoss(x, sineBaseline(p, x.length))
    expect(describeP(p).voicedRatio).toBeGreaterThan(0.1) // 베이스는 1마디에 음 4개 — 사이가 비어 유성 비율이 낮음(측정 0.2)
    expect(full).toBeLessThan(sine)
  })
})
