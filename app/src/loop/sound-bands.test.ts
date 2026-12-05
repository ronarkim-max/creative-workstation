/** BAND-LINK-01: 분석기 글자 → 크기·대역 값 넷(0..1) · 작품 설정 검사 */
import { describe, expect, it } from 'vitest'
import { BAND_RANGES, bandValues, bandsProblems } from './sound-bands.ts'
import { musicProblems, emptyMusic } from '../model/music.ts'

const SR = 48000, BINS = 1024 // fftSize 2048
const spectrum = (loud: readonly [number, number] | null, db = -20, floor = -120) => Float32Array.from({ length: BINS }, (_, i) => { const hz = (i * SR) / (2 * BINS); return loud && hz >= loud[0] && hz <= loud[1] ? db : floor })
const sine = (amp: number) => Float32Array.from({ length: 2048 }, (_, i) => amp * Math.sin((2 * Math.PI * 440 * i) / SR))

describe('BAND-LINK-01 bandValues', () => {
  it('조용하면 넷 다 0', () => { expect(bandValues(spectrum(null), new Float32Array(2048), SR)).toEqual({ level: 0, low: 0, mid: 0, high: 0 }) })
  it('그 대역만 크면 그 값만 1(다른 대역 0)', () => {
    for (const k of ['low', 'mid', 'high'] as const) {
      const v = bandValues(spectrum(BAND_RANGES[k], 0), sine(0.5), SR)
      expect(v[k]).toBe(1)
      for (const o of (['low', 'mid', 'high'] as const).filter((x) => x !== k)) expect(v[o]).toBe(0)
    }
  })
  it('대역 세기 = 칸 파워 합의 dB(−80 = 0 · −50 = 0.5 · −20 이상 = 1) — 넓은 대역도 칸 수로 깎이지 않음', () => {
    const one = (hz: number, db: number) => Float32Array.from({ length: BINS }, (_, i) => (i === Math.round((hz * 2 * BINS) / SR) ? db : -200))
    expect(bandValues(one(100, -50), sine(0.1), SR).low).toBeCloseTo(0.5, 2)
    expect(bandValues(one(5000, -50), sine(0.1), SR).high).toBeCloseTo(0.5, 2) // 고음(칸 341개)도 같은 크기의 소리면 같은 값
    expect(bandValues(one(100, -15), sine(0.1), SR).low).toBe(1)
  })
  it('크기 = RMS dBFS(−60..0): 진폭 1 사인(−3 dB) ≈ 0.95 · 진폭 0.001 ≈ 0', () => {
    expect(bandValues(spectrum(null), sine(1), SR).level).toBeCloseTo(0.95, 2)
    expect(bandValues(spectrum(null), sine(0.001), SR).level).toBeLessThan(0.01)
  })
  it('-Infinity 칸(무음 분석기)에도 수가 깨지지 않음', () => { expect(bandValues(new Float32Array(BINS).fill(-Infinity), new Float32Array(2048), SR)).toEqual({ level: 0, low: 0, mid: 0, high: 0 }) })
})

describe('BAND-LINK-01 작품 설정 music.bands', () => {
  it('검사: TD·Max·Pd만 · 겹침·모르는 칸 거절 · 없으면 옛 작품 그대로', () => {
    expect(bandsProblems(undefined)).toEqual([])
    expect(bandsProblems({ to: ['touchdesigner', 'pd'] })).toEqual([])
    expect(bandsProblems({ to: ['blender'] })).toHaveLength(1)
    expect(bandsProblems({ to: ['max', 'max'] })).toHaveLength(1)
    expect(bandsProblems({ to: [], x: 1 })).toHaveLength(1)
    expect(musicProblems({ ...emptyMusic(), bands: { to: ['max'] } })).toEqual([])
    expect(musicProblems({ ...emptyMusic(), bands: { to: ['nope'] } }).join()).toContain('music.bands.to')
  })
})
