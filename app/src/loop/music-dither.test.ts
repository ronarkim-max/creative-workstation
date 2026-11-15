/**
 * MUSIC-PRO-6: WAV 내보내기 형식(16·24비트 PCM · 32비트 실수) + 마지막 단계 TPDF 디더(시드 고정) + 선택 1차 노이즈 셰이핑.
 * 근거: Lukin "Dither comparison"(2 LSB p-p TPDF가 고조파 왜곡·잡음 변조를 없앰). 디더는 정수로 줄일 때 한 번만 — 엔진 출력은 그대로.
 */
import { describe, expect, it } from 'vitest'
import { quantize, readWav, stereoWav, WAV_FORMATS } from './music-wav.ts'

/** 이 작업 전의 stereoWav(16비트, 디더 없음)를 그대로 옮긴 기준 — 형식을 안 주면 이것과 비트 같아야 함. */
function legacyWav(L: Float32Array, R: Float32Array, sampleRate: number): Uint8Array {
  const n = Math.min(L.length, R.length), buf = new ArrayBuffer(44 + n * 4), d = new DataView(buf)
  const text = (o: number, s: string) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)) }
  text(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); text(8, 'WAVE'); text(12, 'fmt ')
  d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, sampleRate, true)
  d.setUint32(28, sampleRate * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); text(36, 'data'); d.setUint32(40, n * 4, true)
  const put = (o: number, x: number) => { let v = x; if (!Number.isFinite(v)) v = 0; else if (v > 1 || v < -1) v = v > 0 ? 1 : -1; d.setInt16(o, Math.round(v * 32767), true) }
  for (let i = 0; i < n; i++) { put(44 + i * 4, L[i]!); put(46 + i * 4, R[i]!) }
  return new Uint8Array(buf)
}

function testSignal(n: number): [Float32Array, Float32Array] {
  const L = new Float32Array(n), R = new Float32Array(n)
  let s = 12345
  for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) >>> 0; L[i] = Math.sin(i * 0.013) * 0.7 + (s / 2 ** 32 - 0.5) * 0.1; R[i] = Math.cos(i * 0.021) * 0.9 }
  L[3] = 1.5; L[4] = -2; R[5] = NaN; R[6] = Infinity; L[7] = 0.5 / 32767; L[8] = -0.5 / 32767
  return [L, R]
}

/** 한 주파수 칸의 세기(Goertzel, 칸에 딱 맞는 주파수). */
function binPower(x: Float32Array | Int32Array, k: number): number {
  const w = (2 * Math.PI * k) / x.length, c = 2 * Math.cos(w)
  let s1 = 0, s2 = 0
  for (let i = 0; i < x.length; i++) { const s0 = x[i]! + c * s1 - s2; s2 = s1; s1 = s0 }
  return s1 * s1 + s2 * s2 - c * s1 * s2
}

/** 바이트 같음(Node Buffer 타입 없이). */
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.prototype.every.call(a, (v: number, i: number) => v === b[i])
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length

describe('MUSIC-PRO-6 WAV 형식·TPDF 디더', () => {
  it('형식을 안 주면 예전 16비트 쓰기와 비트 같음 · "디더 없음(예전 방식)"도 같음', () => {
    const [L, R] = testSignal(5000)
    const old = legacyWav(L, R, 48000)
    expect(same(stereoWav(L, R, 48000).bytes, old)).toBe(true)
    const f16 = WAV_FORMATS.find((f) => f.id === '16')!.format
    expect(same(stereoWav(L, R, 48000, f16).bytes, old)).toBe(true)
    expect(stereoWav(L, R, 48000).clipped).toBe(4) // 1.5 · −2 · NaN · Infinity — 말없이 자르지 않고 셈
  })

  it('디더 끄면 정확한 반올림 양자화(16·24비트)', () => {
    const x = new Float32Array([0, 0.1, -0.1, 0.49 / 32767, 0.51 / 32767, -0.99, 1, -1])
    for (const full of [32767, 8388607]) {
      const { q } = quantize(x, full, false, false, 1)
      for (let i = 0; i < x.length; i++) expect(q[i]).toBe(Math.round(x[i]! * full))
    }
  })

  it('디더 켜면 오차 평균 ≈ 0 · 분산 ≈ 1/4 LSB² — 신호 값과 무관(잡음 변조 없음)', () => {
    // 비감산 TPDF(±1 LSB 삼각, 분산 1/6) + 반올림 오차(균등, 1/12) → 전체 오차 분산 1/6 + 1/12 = 1/4 LSB².
    // 2 LSB p-p TPDF에서는 전체 오차의 1·2차 모멘트가 신호와 무관 — 그래서 DC 0·0.25·0.5 LSB 어디서나 같은 값이어야 함.
    // (디더 없으면 오차가 신호에 매여 있음: DC 0이면 분산 0, 0.5 LSB면 0.25 — 잡음 변조)
    const n = 200_000, full = 32767
    for (const off of [0, 0.25, 0.5, 0.77]) {
      const x = new Float32Array(n).fill((off + 3) / full)
      const { q } = quantize(x, full, true, false, 7)
      let m = 0, v = 0
      for (let i = 0; i < n; i++) { const e = q[i]! - x[i]! * full; m += e; v += e * e }
      m /= n; v = v / n - m * m
      expect(Math.abs(m)).toBeLessThan(0.01)
      expect(Math.abs(v - 0.25)).toBeLessThan(0.01)
      const { q: q0 } = quantize(x, full, false, false, 7)
      let v0 = 0; for (let i = 0; i < n; i++) { const e = q0[i]! - x[i]! * full; v0 += e * e }
      expect(v0 / n).toBeLessThan(0.25) // 디더 없음 = 같은 값이 늘 같은 오차(잡음이 아니라 왜곡)
    }
  })

  it('TPDF 폭: 디더 값은 −1..+1 LSB 안(2 LSB p-p), 삼각 분포', () => {
    const n = 100_000, x = new Float32Array(n) // 0 → q = round(d)
    const { q } = quantize(new Float32Array(n).fill(0.5 / 32767), 32767, true, false, 3) // 0.5 + d ∈ (−0.5, 1.5) → q ∈ {0, 1}
    for (let i = 0; i < n; i++) expect(q[i] === 0 || q[i] === 1).toBe(true)
    const { q: z } = quantize(x, 32767, true, false, 3)
    const c = { '-1': 0, '0': 0, '1': 0 } as Record<string, number>
    for (let i = 0; i < n; i++) c[String(z[i])]!++
    // 0 + 삼각(−1..1) 반올림: P(±1) = (0.5)²/2 = 1/8 각각, P(0) = 3/4
    expect(Math.abs(c['0']! / n - 0.75)).toBeLessThan(0.01)
    expect(Math.abs(c['1']! / n - 0.125)).toBeLessThan(0.01); expect(Math.abs(c['-1']! / n - 0.125)).toBeLessThan(0.01)
  })

  it('시드 고정: 같은 소리·같은 형식 = 같은 파일 · 시드가 다르면 다른 파일 · 좌우는 서로 다른 잡음', () => {
    const [L, R] = testSignal(20_000)
    const f = WAV_FORMATS.find((x) => x.id === '16d')!.format
    const a = stereoWav(L, R, 48000, f).bytes, b = stereoWav(L, R, 48000, f).bytes
    expect(same(a, b)).toBe(true)
    expect(same(stereoWav(L, R, 48000, { ...f, seed: 99 }).bytes, a)).toBe(false)
    const z = new Float32Array(1000), w = new DataView(stereoWav(z, z, 48000, f).bytes.buffer)
    let eqLR = 0; for (let i = 0; i < 1000; i++) if (w.getInt16(44 + i * 4, true) === w.getInt16(46 + i * 4, true)) eqLR++
    expect(eqLR).toBeLessThan(800) // 같은 난수를 좌우에 쓰면 1000
  })

  it('−90 dBFS 사인: 디더 없으면 홀수 고조파 왜곡 · 디더 있으면 고조파가 잡음 바닥 아래(+ 기본음은 살아 있음)', () => {
    const sr = 48000, n = 48000, f0 = 1000, amp = 10 ** (-90 / 20)
    const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = amp * Math.sin((2 * Math.PI * f0 * i) / sr)
    const noiseBins = (q: Int32Array) => { const out: number[] = []; for (let k = 1003; k < 23000; k += 997) out.push(binPower(q, k)); return mean(out) }
    const harm = (q: Int32Array) => [3, 5, 7, 9].map((h) => binPower(q, f0 * h))
    const fund = (q: Int32Array) => binPower(q, f0)
    const ideal = binPower(Float32Array.from(x, (v) => v * 32767), f0)

    const { q: raw } = quantize(x, 32767, false, false, 1)
    const { q: dit } = quantize(x, 32767, true, false, 1)
    const rawFloor = noiseBins(raw), ditFloor = noiseBins(dit)
    // 디더 없음: 소리가 −1·0·1 계단 → 3·5·7·9 배음이 강하고, 그 밖의 칸은 사실상 0(잡음이 아니라 왜곡)
    expect(Math.min(...harm(raw))).toBeGreaterThan(1000 * Math.max(rawFloor, 1e-9))
    expect(10 * Math.log10(harm(raw)[0]! / ideal)).toBeGreaterThan(-30) // 3배음이 기본음보다 30 dB 안쪽(잰 값 약 −21.9 dB ≈ 8% — 심한 왜곡)
    // 디더: 배음 칸이 잡음 바닥과 같은 크기(바닥의 3배 = +4.8 dB 안) — 왜곡이 잡음으로 바뀜
    for (const h of harm(dit)) expect(h).toBeLessThan(3 * ditFloor)
    // 기본음은 디더로 선형화되어 원래 세기(±1.5 dB)
    expect(Math.abs(10 * Math.log10(fund(dit) / ideal))).toBeLessThan(1.5)
  })

  it('노이즈 셰이핑(선택): 잡음이 고역으로 — 저역 바닥이 평범한 TPDF보다 낮고 고역은 높음 · 평균 0 유지', () => {
    const n = 48000, x = new Float32Array(n).fill(0.3 / 32767)
    const { q: flat } = quantize(x, 32767, true, false, 5), { q: sh } = quantize(x, 32767, true, true, 5)
    const e = (q: Int32Array) => Float32Array.from(q, (v, i) => v - x[i]! * 32767)
    const band = (s: Float32Array, a: number, b: number) => { const o: number[] = []; for (let k = a; k < b; k += 37) o.push(binPower(s, k)); return mean(o) }
    const ef = e(flat), es = e(sh)
    expect(band(es, 20, 2000)).toBeLessThan(band(ef, 20, 2000) / 10) // 1 − z⁻¹: 1 kHz 근처 |H|² ≈ (2 sin(πf/fs))² ≈ 0.017
    expect(band(es, 20000, 23900)).toBeGreaterThan(band(ef, 20000, 23900) * 2)
    expect(Math.abs(mean(Array.from(es)))).toBeLessThan(0.01)
  })

  it('헤더: 16·24비트 = PCM 형식 1 · 32비트 = 실수 형식 3 · 크기·블록 맞음 · readWav로 다시 읽음', () => {
    const L = new Float32Array([0, 0.5, -0.5, 0.25, -1, 1]), R = new Float32Array([0.1, -0.1, 0.3, -0.3, 0.9, -0.9])
    for (const [bits, fmtTag] of [[16, 1], [24, 1], [32, 3]] as const) {
      const w = stereoWav(L, R, 44100, { bits, dither: bits !== 32 }), d = new DataView(w.bytes.buffer)
      const block = (bits / 8) * 2
      expect(d.getUint16(20, true)).toBe(fmtTag); expect(d.getUint16(22, true)).toBe(2); expect(d.getUint16(34, true)).toBe(bits)
      expect(d.getUint16(32, true)).toBe(block); expect(d.getUint32(28, true)).toBe(44100 * block)
      expect(d.getUint32(40, true)).toBe(6 * block); expect(d.getUint32(4, true)).toBe(36 + 6 * block); expect(w.bytes.length).toBe(44 + 6 * block)
      const back = readWav(w.bytes)
      expect(back.rate).toBe(44100)
      const tol = bits === 16 ? 2 / 32768 : bits === 24 ? 2 / 8388608 : 1e-7 // 디더 ±1 LSB + 배율(32767 쓰기 / 32768 읽기)
      for (let i = 0; i < 6; i++) { expect(Math.abs(back.ch[0]![i]! - L[i]!)).toBeLessThan(tol + Math.abs(L[i]!) / 32767); expect(Math.abs(back.ch[1]![i]! - R[i]!)).toBeLessThan(tol + Math.abs(R[i]!) / 32767) }
    }
  })

  it('24비트 음수 바이트 순서 · 경계값(−1 → −8388607, +1 → 8388607)', () => {
    const L = new Float32Array([-1, 1, -1 / 8388607]), w = stereoWav(L, L, 48000, { bits: 24, dither: false })
    const at = (i: number) => { const o = 44 + i * 6, b = w.bytes; return b[o]! | (b[o + 1]! << 8) | (((b[o + 2]! << 24) >> 24) << 16) }
    expect(at(0)).toBe(-8388607); expect(at(1)).toBe(8388607); expect(at(2)).toBe(-1)
  })

  it('32비트 실수: 소리 그대로(디더 없음) · 1 넘는 값은 자르지 않고 셈만', () => {
    const L = new Float32Array([0.123456789, 1.5, -1e-9]), w = stereoWav(L, L, 48000, { bits: 32, dither: true })
    const back = readWav(w.bytes)
    for (let i = 0; i < 3; i++) expect(back.ch[0]![i]).toBe(L[i])
    expect(w.clipped).toBe(2)
  })

  it('엔진 출력(입력 배열)은 바꾸지 않음 — 디더는 파일 쓰기에서만', () => {
    const [L, R] = testSignal(3000), L0 = L.slice(), R0 = R.slice()
    for (const f of WAV_FORMATS) stereoWav(L, R, 48000, f.format)
    expect(same(new Uint8Array(L.buffer), new Uint8Array(L0.buffer))).toBe(true); expect(same(new Uint8Array(R.buffer), new Uint8Array(R0.buffer))).toBe(true)
  })
})
