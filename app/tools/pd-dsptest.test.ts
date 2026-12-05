/**
 * PD-MCP-PORT-01 6B 분석 라이브러리(등급: unit — 순수 함수, 합성 신호로 정답이 알려진 값과 비교).
 */
import { describe, expect, it } from 'vitest'
import { bursts, cutoff3db, decay, delayBetween, dominant, envelopeTimes, harmonics, peaks, spectrum, stats, transfer, transients, windows } from './pd-dsptest/analysis.ts'

const SR = 48000
const gen = (n: number, f: (i: number) => number) => Float32Array.from({ length: n }, (_, i) => f(i))
const sin = (hz: number, a = 1, n = SR) => gen(n, (i) => a * Math.sin((2 * Math.PI * hz * i) / SR))
let seed = 1; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) * 2 - 1

describe('PD-MCP-PORT-01 신호 분석(합성 신호)', () => {
  it('stats: RMS·Peak·DC·클리핑·NaN·Inf·비정상(denormal)·무음', () => {
    const s = stats(sin(100, 0.5)); expect(s.rms).toBeCloseTo(0.5 / Math.SQRT2, 4); expect(s.peak).toBeCloseTo(0.5, 3); expect(Math.abs(s.dc)).toBeLessThan(1e-6); expect(s.silent).toBe(false)
    const d = stats(gen(1000, () => 0.25)); expect(d.dc).toBeCloseTo(0.25, 6)
    const bad = Float32Array.from([0, 1.5, -1, NaN, Infinity, 1e-40, 0.2])
    const b = stats(bad); expect(b.clipped).toBe(2); expect(b.nan).toBe(1); expect(b.inf).toBe(1); expect(b.denormal).toBe(1)
    expect(stats(new Float32Array(100)).silent).toBe(true)
  })
  it('FFT 스펙트럼: 주 성분 주파수(보간 ±0.5Hz)·진폭·배음(톱니는 1/k)·여러 봉우리', () => {
    const sp = spectrum(sin(441.3, 0.3), SR, 16384), d = dominant(sp)!
    expect(Math.abs(d.hz - 441.3)).toBeLessThan(0.5); expect(d.amp).toBeGreaterThan(0.27); expect(d.amp).toBeLessThan(0.31)
    const saw = gen(SR, (i) => 2 * ((i * 200 / SR) % 1) - 1), h = harmonics(spectrum(saw, SR, 16384), 200, 4)
    expect(h[1]).toBeCloseTo(-6.02, 0); expect(h[2]).toBeCloseTo(-9.54, 0)
    const two = gen(SR, (i) => Math.sin(2 * Math.PI * 300 * i / SR) + 0.5 * Math.sin(2 * Math.PI * 1700 * i / SR))
    const pk = peaks(spectrum(two, SR, 16384), -40, 2).map((p) => Math.round(p.hz)).sort((a, b) => a - b)
    expect(pk).toEqual([300, 1700])
  })
  it('창별 시간 변화 · 트랜지언트(클릭 3개) · 낟알 세기(Hann 창 25/초) · 엔벨로프 어택/릴리스', () => {
    const w = windows(gen(SR, (i) => (i < SR / 2 ? 0.1 : 0.5)), SR, 0.1); expect(w).toHaveLength(10); expect(w[0]!.rms).toBeCloseTo(0.1, 5); expect(w[9]!.rms).toBeCloseTo(0.5, 5)
    const clicks = gen(SR, (i) => ([4800, 19200, 33600].some((c) => i >= c && i < c + 200) ? 0.8 : 0.001 * rnd()))
    const t = transients(clicks, SR); expect(t.map((x) => Math.round(x * 10) / 10)).toEqual([0.1, 0.4, 0.7])
    const g = gen(SR * 2, (i) => (0.5 - 0.5 * Math.cos(2 * Math.PI * ((i * 25 / SR) % 1))) * Math.sin(2 * Math.PI * 900 * i / SR))
    expect(bursts(g, SR).length).toBe(50)
    const env = gen(SR, (i) => { const t = i / SR; return t < 0.1 ? t / 0.1 : t < 0.5 ? 1 : t < 0.9 ? 1 - (t - 0.5) / 0.4 : 0 })
    const e = envelopeTimes(env, SR); expect(e.attack).toBeCloseTo(0.08, 2); expect(e.release).toBeCloseTo(0.32, 2)
  })
  it('지연(교차 상관): 잡음을 12000샘플 늦춤 → 250ms · 감쇠 기울기(−60dB/s → T60 1s)', () => {
    const x = gen(SR, rnd), y = gen(SR, (i) => (i >= 12000 ? x[i - 12000]! : 0))
    const d = delayBetween(x, y, 20000); expect(d.lag).toBe(12000); expect(d.corr).toBeGreaterThan(0.7)
    const dec = decay(gen(SR * 2, (i) => Math.pow(10, (-60 * i / SR) / 20) * Math.sin(2 * Math.PI * 500 * i / SR)), SR, 0.02, -90)
    expect(dec.t60).toBeGreaterThan(0.95); expect(dec.t60).toBeLessThan(1.05)
  })
  it('주파수 응답: 잡음 → 한 극 저역 통과(계수로 −3dB 계산값) · 2배 지점 감쇠', () => {
    const fc = 2000, a = Math.exp(-2 * Math.PI * fc / SR), x = gen(SR * 2, rnd), y = new Float32Array(x.length)
    for (let i = 0, z = 0; i < x.length; i++) { z = (1 - a) * x[i]! + a * z; y[i] = z }
    const want = (SR / (2 * Math.PI)) * Math.acos(1 - ((1 - a) ** 2) / (2 * a)) // |H|²=½ 정확 해(이산 한 극)
    const r = transfer(x, y, SR, 8192), got = cutoff3db(r, 50)
    expect(Math.abs(got - want) / want).toBeLessThan(0.03)
  })
})
