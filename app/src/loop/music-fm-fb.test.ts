/**
 * MUSIC-PRO 9 — FM 피드백 안정(보고서 적용 계획 9번 · 근거: DX7 역공학의 연산자 자기 피드백 = 직전 두 출력 평균 'anti-hunting').
 * 식(코드 기준): 변조기 자기 피드백은 위상 변조 — mod[n] = sin(2π·φm[n] + fb·π·(mod[n−1] + mod[n−2])/2).
 * 운반파는 주파수 변조(운반 주파수 = f0 + mod·지수·변조 주파수). 예전 식은 직전 한 표본만 써서 fb가 크면 표본마다 부호가 뒤집히는 '사냥'(주기 2, fs/2 성분)이 생김.
 * 재는 법: 운반 110Hz · 변조 ×8(880Hz) · 작은 지수 → 운반파 스펙트럼에서 f0 + k·fm 측파대 ∝ 변조기 k번째 배음 ÷ k (작은 지수 선형 근사), fs/2 − f0 측파대 = 변조기의 주기 2 사냥.
 */
import { describe, expect, it } from 'vitest'
import { addTrack, paintSteps, setModuleParam, setStepFields } from '../model/music-edit.ts'
import { emptyMusic, musicProblems, type MusicSection } from '../model/music.ts'
import { planRange } from './music-plan.ts'
import { EventIds, engineGraph, toEngineEvents } from './music-graph.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
/** 간단 DFT 크기 */
const mag = (x: Float32Array, f: number, sr: number, a: number, b: number) => { let re = 0, im = 0; for (let i = a; i < b; i++) { const w = (2 * Math.PI * f * i) / sr; re += x[i]! * Math.cos(w); im -= x[i]! * Math.sin(w) } return Math.hypot(re, im) / (b - a) }
/** 한 주파수의 크기 — Hann 창(새는 성분을 줄여 작은 측파대를 잴 수 있게) */
const magH = (x: Float32Array, f: number, sr: number, a: number, b: number) => { let re = 0, im = 0; const L = b - a; for (let i = a; i < b; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - a)) / L), w = (2 * Math.PI * f * i) / sr; re += h * x[i]! * Math.cos(w); im -= h * x[i]! * Math.sin(w) } return Math.hypot(re, im) / L }
const fmTrack = (pitch: number, p: Record<string, number>): MusicSection => {
  let m = addTrack(emptyMusic(), 'bass', id).music
  const t = m.tracks[0]!.id
  m = paintSteps(m, t, [0], 'on'); m = setStepFields(m, t, [0], { pitches: [pitch], gate: 1 })
  const fm = m.tracks[0]!.chain.find((c) => c.type === 'fm')!
  for (const [k, v] of Object.entries({ idxSustain: 1, sustain: 1, attack: 0.001, ...p })) m = setModuleParam(m, t, fm.id, k, v)
  expect(musicProblems(m)).toEqual([])
  return m
}
/** 음을 켜고 끄지 않은 채(음 끄기 이벤트를 뺌) frames만큼 엔진을 돌림 */
const hold = (m: MusicSection, sr: number, frames: number) => {
  const dsp = musicDsp(sr, 0), seg = { tick: 0, frame: 0 }
  dsp.graph(engineGraph(m, seg)); dsp.events(toEngineEvents(m, planRange(m, 0, 960), sr, seg, new EventIds()).filter((e) => e.k !== 0))
  const out = new Float32Array(frames), L = new Float32Array(128), R = new Float32Array(128)
  for (let f = 0; f < frames; f += 128) { L.fill(0); R.fill(0); dsp.process(L, R, 128, f); out.set(L.subarray(0, Math.min(128, frames - f)), f) }
  return out
}
const GOLD48 = '9f1ac47b', GOLD44 = 'dd49c276'
const F0 = 110, FM = 880 // 음 45 · 변조 비 8
const probe = (fb: number, sr: number, extra: Record<string, number> = {}) => hold(fmTrack(45, { feedback: fb, index: 0.05, ratio: 8, ...extra }), sr, Math.round(sr * 0.5))
/** 변조기 배음 추정 c_k ∝ k · |측파대(f0 + k·fm)| — 2..10번 배음 에너지 / 1번 */
const richness = (out: Float32Array, sr: number) => { const a = Math.round(sr * 0.05), b = Math.round(sr * 0.45), c = (k: number) => mag(out, F0 + k * FM, sr, a, b) * k; let h = 0; for (let k = 2; k <= 10; k++) h += c(k) ** 2; return h / c(1) ** 2 }

describe('FM 피드백 — 두 표본 평균(사냥 방지)', () => {
  it('높은 피드백(0.5~1)에서 주기 2 사냥이 없음 · 44.1/48k (예전 한 표본 식에서는 실패했음: 측정비 6.9e−3 ~ 2e+1)', () => {
    // 변조기의 fs/2 성분 → 운반파 측파대 fs/2 − f0. 크기를 변조기 기본 측파대(f0 + fm)와 비교. 새 식 측정 ≤ 2.3e−4
    for (const sr of [44100, 48000]) for (const fb of [0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
      const x = probe(fb, sr), a = Math.round(sr * 0.05), b = Math.round(sr * 0.45)
      expect(magH(x, sr / 2 - F0, sr, a, b) / magH(x, F0 + FM, sr, a, b)).toBeLessThan(1e-3)
    }
  })
  it('피드백 0이면 사인 변조기 그대로(배음 거의 없음) · 피드백을 올릴수록 변조기 배음이 늘어남', () => {
    const sr = 48000, r = [0, 0.2, 0.4, 0.6].map((fb) => richness(probe(fb, sr), sr))
    expect(r[0]!).toBeLessThan(0.01)
    for (let i = 1; i < r.length; i++) expect(r[i]!).toBeGreaterThan(r[i - 1]!)
  })
  it('kscale 0(기본)이면 그대로 · 켜면 높은 음(C4 위)의 측파대가 줄고 낮은 음은 비트 같음', () => {
    const sr = 48000
    const side = (pitch: number, ks: number) => { const f0 = 440 * 2 ** ((pitch - 69) / 12), out = hold(fmTrack(pitch, { feedback: 0, index: 3, ratio: 1, kscale: ks }), sr, sr / 4), a = sr / 20, b = sr / 5; let num = 0, den = 0; for (let k = 1; k <= 12; k++) { const e = mag(out, f0 * k, sr, a, b) ** 2; num += k * k * e; den += e } return num / den }
    expect(side(84, 1)).toBeLessThan(side(84, 0) * 0.5)
    expect(side(84, 0.5)).toBeLessThan(side(84, 0))
    const lo0 = hold(fmTrack(48, { index: 3, kscale: 0 }), sr, 4800), lo1 = hold(fmTrack(48, { index: 3, kscale: 1 }), sr, 4800)
    expect(lo1.every((x, i) => x === lo0[i])).toBe(true)
  })
})

/** PCM 비트 해시(FNV-1a, float32 비트) */
const hash = (x: Float32Array) => { const u = new Uint32Array(x.buffer, x.byteOffset, x.length); let h = 0x811c9dc5; for (let i = 0; i < u.length; i++) { h ^= u[i]!; h = Math.imul(h, 0x01000193) >>> 0 } return h.toString(16) }
describe('피드백 0 = 예전과 비트 같음', () => {
  it('피드백 0 · kscale 0의 PCM 해시가 바꾸기 전(bbfa0e4) 엔진에서 잰 값과 같음', () => {
    // GOLD: 바꾸기 전 엔진으로 같은 시험을 돌려 얻은 해시(바꾼 뒤 어긋나면 피드백 0 경로가 바뀐 것)
    expect(hash(probe(0, 48000))).toBe(GOLD48)
    expect(hash(hold(fmTrack(57, { feedback: 0, index: 2.5, ratio: 1 }), 44100, 22050))).toBe(GOLD44)
  })
})

describe('랙 fracas — 같은 두 표본 평균', () => {
  it('fracas 피드백 식이 두 표본 평균임(소스 고정 — 한 표본 식으로 되돌아가지 않게)', () => {
    expect(String(RACK_IMPLS.fracas)).toMatch(/\(\s*fbm\[s\]\s*\+\s*fbm2\[s\]\s*\)\s*\*\s*0?\.5/)
  })
})
