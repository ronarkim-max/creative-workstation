/**
 * MUSIC-PRO 8: 오실레이터 앨리어싱 — 4차 B-spline PolyBLEP(+ 삼각파 BLAMP) 대 예전 2차 PolyBLEP.
 * 근거: Välimäki·Pekonen·Nam, "Perceptually informed synthesis of bandlimited classical waveforms using integrated polynomial
 * interpolation", JASA 131(1) 2012 — 2차 PolyBLEP는 44.1k에서 톱니 약 2.1kHz까지, 4차 B-spline은 약 7.8kHz까지 들리는 앨리어싱 없음(표 VIII).
 * BLAMP: Esqueda·Välimäki·Bilbao, "Rounding corners with BLAMP", DAFx 2016. 여기서 잰 값은 '들리는가'가 아니라
 * 배음이 아닌 주파수 에너지(앨리어스+누설) ÷ 배음 에너지(dB) — 논문의 NMR(마스킹 모델)과 같은 척도가 아님. 크기 비교만.
 */
import { describe, expect, it } from 'vitest'
import { addTrack, paintSteps, removeModule, setModuleParam, setStepFields, updateTrack } from '../model/music-edit.ts'
import { emptyMusic, musicProblems, type MusicSection } from '../model/music.ts'
import { renderMusic } from './music-render.ts'
import { rackDefaults, type MusicRack, type RackModule } from '../model/music-rack.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { engineRack } from './music-graph.ts'
import { moduleDef } from '../model/music-modules.ts'
import { rackDef } from '../model/music-rack-defs.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const hash = (...xs: Float32Array[]) => { let h = 2166136261; for (const x of xs) { const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); for (let i = 0; i < b.length; i++) { h ^= b[i]!; h = Math.imul(h, 16777619) } } return (h >>> 0).toString(16) }

/** 원 신스 하나(필터 뺌) — 음 하나를 길게(BPM 60 → 한 스텝 0.25초) */
function oscMusic(preset: 'chord' | 'lead', pitch: number, params: Record<string, number>): MusicSection {
  let m = addTrack(emptyMusic(), preset, id).music
  const t = m.tracks[0]!.id
  for (const c of [...m.tracks[0]!.chain]) if (c.type === 'filter') m = removeModule(m, t, c.id)
  m = paintSteps(m, t, [0], 'on'); m = setStepFields(m, t, [0], { pitches: [pitch], gate: 1 })
  m = updateTrack(m, t, { mix: { gain: 0, pan: 0, send: 0 } }); m = { ...m, bpm: 60, bars: 1, master: { gain: 0 } }
  const inst = m.tracks[0]!.chain.find((c) => c.type === 'osc' || c.type === 'supersaw')!
  for (const [k, v] of Object.entries({ attack: 0.001, decay: 0.01, sustain: 1, release: 0.01, gain: 0.3, ...params })) m = setModuleParam(m, t, inst.id, k, v)
  expect(musicProblems(m)).toEqual([])
  return m
}
const render = (m: MusicSection, sr: number) => renderMusic(m, { sampleRate: sr, bars: 1 })

/** 복소 FFT(제자리, 2의 거듭제곱) */
function fft(re: Float64Array, im: Float64Array) {
  const N = re.length
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!] } }
  for (let len = 2; len <= N; len <<= 1) {
    const a = (-2 * Math.PI) / len
    for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k), xr = re[i + k + len / 2]!, xi = im[i + k + len / 2]!
      const tr = xr * c - xi * s, ti = xr * s + xi * c
      re[i + k + len / 2] = re[i + k]! - tr; im[i + k + len / 2] = im[i + k]! - ti; re[i + k] = re[i + k]! + tr; im[i + k] = im[i + k]! + ti
    }
  }
}
/** 배음이 아닌 에너지 ÷ 배음 에너지(dB). Blackman-Harris 4항 창(주엽 ±4빈) — 배음 ±6빈은 배음으로 셈 */
function aliasDb(x: Float32Array, from: number, f0: number, sr: number, N = 8192) {
  const re = new Float64Array(N), im = new Float64Array(N)
  for (let i = 0; i < N; i++) { const w = 0.35875 - 0.48829 * Math.cos((2 * Math.PI * i) / (N - 1)) + 0.14128 * Math.cos((4 * Math.PI * i) / (N - 1)) - 0.01168 * Math.cos((6 * Math.PI * i) / (N - 1)); re[i] = x[from + i]! * w }
  fft(re, im)
  const harm = new Uint8Array(N / 2)
  for (let k = 1; k * f0 < sr / 2; k++) { const b = Math.round((k * f0 * N) / sr); for (let d = -6; d <= 6; d++) if (b + d >= 0 && b + d < N / 2) harm[b + d] = 1 }
  let h = 0, a = 0
  for (let b = 8; b < N / 2; b++) { const p = re[b]! * re[b]! + im[b]! * im[b]!; if (harm[b]) h += p; else a += p }
  return 10 * Math.log10(a / h)
}
const mtof = (p: number) => 440 * Math.pow(2, (p - 69) / 12)

const SR_RACK = 48000
const rmod = (mid: string, type: string, params: Record<string, number> = {}): RackModule => ({ id: mid, type, row: 1, x: 0, bypass: false, params: { ...rackDefaults(type), ...params } })
function runRack(rack: MusicRack, frames: number, sr = SR_RACK) {
  const K = rackKernel(sr, RACK_IMPLS), g = engineRack(rack), r = K.build(g, null, () => null)
  const L = new Float32Array(frames), R = new Float32Array(frames), tr = { beat0: 0, dBeat: 120 / (60 * sr), bpm: 120, frame0: 0 }
  const taps: Record<string, Float32Array> = {}
  for (const k of ['sine', 'tri', 'saw', 'pulse', 'sum', 'scieL', 'scieR']) taps[k] = new Float32Array(frames)
  for (let f = 0; f < frames; f += 128) {
    const nn = Math.min(128, frames - f)
    tr.beat0 = (f * 120) / (60 * sr)
    K.process(r, L, R, f, nn, tr)
    const mods = (r as unknown as { mods: { type: string; outs: { L: Float32Array[]; R: Float32Array[] }[] }[] }).mods
    const ton = mods.find((m) => m.type === 'ton'), sc = mods.find((m) => m.type === 'scie')
    if (ton) ['sine', 'tri', 'saw', 'pulse', 'sum'].forEach((k, i) => taps[k]!.set(ton.outs[i]!.L[0]!.subarray(0, nn), f))
    if (sc) { taps.scieL!.set(sc.outs[0]!.L[0]!.subarray(0, nn), f); taps.scieR!.set(sc.outs[0]!.R[0]!.subarray(0, nn), f) }
  }
  return { L, R, taps }
}

/** 고치기 전(bbfa0e4) 출력의 해시 — 'aa' = 0(예전 2차)이면 비트 그대로여야 함 */
const BEFORE: Record<string, string> = {
  'osc-saw-107': '7c8fcc25', 'osc-tri-107': '8bc367e9', 'osc-pulse-95': '4e008645', 'supersaw-96': '2e918f21', 'ton': '364c8186', 'scie': 'b7b4443f',
}
const legacy = (aa: number | undefined): Record<string, number> => (aa === undefined ? {} : { aa })
function snapshots(aa: number | undefined) {
  return {
    'osc-saw-107': hash(...(({ L, R }) => [L, R])(render(oscMusic('chord', 107, { wave: 2, ...legacy(aa) }), 44100))),
    'osc-tri-107': hash(...(({ L, R }) => [L, R])(render(oscMusic('chord', 107, { wave: 1, ...legacy(aa) }), 44100))),
    'osc-pulse-95': hash(...(({ L, R }) => [L, R])(render(oscMusic('chord', 95, { wave: 3, pw: 0.3, ...legacy(aa) }), 48000))),
    'supersaw-96': hash(...(({ L, R }) => [L, R])(render(oscMusic('lead', 96, legacy(aa)), 48000))),
    'ton': (() => { const t = runRack({ policy: 'grid', modules: [rmod('t', 'ton', { t1: 24, t2: 24, t3: 24, t4: 12, pw: 0.3, ...legacy(aa) })], cables: [] }, 9600).taps; return hash(t.sine!, t.tri!, t.saw!, t.pulse!, t.sum!) })(),
    'scie': (() => { const t = runRack({ policy: 'grid', modules: [rmod('s', 'scie', { tune: 24, sub: 0.5, ...legacy(aa) })], cables: [] }, 9600).taps; return hash(t.scieL!, t.scieR!) })(),
  }
}

describe("MUSIC-PRO 8 — 'aa' 값(0 = 예전 2차 PolyBLEP · 1 = 4차 B-spline + BLAMP, 기본 1)", () => {
  it("모듈 정의: osc·supersaw·랙 ton·scie에 'aa'(기본 1) — 옛 작품은 값이 없으면 기본 1(ASSUMPTION: 미세한 음색 변화)", () => {
    for (const t of ['osc', 'supersaw']) expect(moduleDef(t)!.params.find((p) => p.id === 'aa')).toMatchObject({ def: 1, min: 0, max: 1 })
    for (const t of ['ton', 'scie']) expect(rackDef(t)!.params.find((p) => p.id === 'aa')).toMatchObject({ def: 1, min: 0, max: 1 })
  })
  it("'aa' = 0이면 고치기 전 출력과 비트 같음(osc 톱니·삼각·펄스 · supersaw · 랙 ton 네 파형 · scie)", () => {
    expect(snapshots(0)).toEqual(BEFORE)
  })
})

/**
 * 잰 값(2026-11-15, 배음 아닌 ÷ 배음 dB, 2차 → 4차): 톱니 @44.1k 1976Hz −29.1→−39.6 · 3951Hz −24.4→−34.0 · 7040Hz −25.5→−38.5
 * @48k 1976Hz −29.5→−39.9 · 3951Hz −27.3→−38.6 · 7040Hz −23.0→−33.8 (개선 9.6~13.0dB) · 삼각 3951Hz@44.1k −31.4(보정 없음)→−59.8(BLAMP)
 * 펄스 0.3 3951Hz@48k −30.7→−44.2 · 디튠드 소우(1개) 2093Hz −28.4→−38.4 · 랙 ton 1046Hz 톱니 −31.1→−40.6 · 펄스 −33.0→−43.1 · 삼각(새는 적분) −54.6→−68.5 · scie −29.5→−36.6.
 * 논문(NMR, 들리는가)과 척도가 다름 — 논문은 2차가 2.1kHz, 4차가 7.8kHz까지 들리지 않는다고 함. 여기 수치는 고주파 앨리어스까지 다 더한 에너지라 개선 폭이 작게 보임.
 */
const ALIAS: Record<string, number> = {}
const from = (sr: number) => Math.round(sr * 0.03)
function oscAlias(preset: 'chord' | 'lead', pitch: number, sr: number, params: Record<string, number>, f0 = mtof(pitch)) {
  const r = render(oscMusic(preset, pitch, params), sr)
  return aliasDb(r.L, from(sr), f0, sr)
}

describe('MUSIC-PRO 8 — 앨리어스 에너지(배음 아닌 ÷ 배음, dB): 4차 < 2차', () => {
  for (const sr of [44100, 48000]) for (const pitch of [95, 107, 117]) {
    it(`톱니 ${Math.round(mtof(pitch))}Hz @ ${sr}`, () => {
      const old = oscAlias('chord', pitch, sr, { wave: 2, aa: 0 }), neu = oscAlias('chord', pitch, sr, { wave: 2, aa: 1 })
      ALIAS[`saw-${pitch}-${sr}`] = Number((old - neu).toFixed(1)); ALIAS[`saw-${pitch}-${sr}-old`] = Number(old.toFixed(1)); ALIAS[`saw-${pitch}-${sr}-new`] = Number(neu.toFixed(1))
      expect(neu).toBeLessThan(old - 8) // 잰 개선 9.6~13.0dB(주석 아래 표)
    })
  }
  it('삼각(BLAMP) 3951Hz @ 44.1k · 펄스 폭 0.3 두 모서리 3951Hz @ 48k · 디튠드 소우 2093Hz @ 48k', () => {
    const tO = oscAlias('chord', 107, 44100, { wave: 1, aa: 0 }), tN = oscAlias('chord', 107, 44100, { wave: 1, aa: 1 })
    const pO = oscAlias('chord', 107, 48000, { wave: 3, pw: 0.3, aa: 0 }), pN = oscAlias('chord', 107, 48000, { wave: 3, pw: 0.3, aa: 1 })
    Object.assign(ALIAS, { triOld: tO, triNew: tN, pulseOld: pO, pulseNew: pN })
    expect(tN).toBeLessThan(tO - 15); expect(pN).toBeLessThan(pO - 8)
    // 디튠드 소우: 발진 1개(디튠 없음)로 배음 위치를 고정해 잼
    const sO = oscAlias('lead', 96, 48000, { count: 1, aa: 0 }), sN = oscAlias('lead', 96, 48000, { count: 1, aa: 1 })
    Object.assign(ALIAS, { supOld: sO, supNew: sN })
    expect(sN).toBeLessThan(sO - 6)
  })
})

const peak = (x: Float32Array, a: number, b: number) => { let p = 0; for (let i = a; i < b; i++) p = Math.max(p, Math.abs(x[i]!)); return p }
const mean = (x: Float32Array, a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += x[i]!; return s / (b - a) }

describe('MUSIC-PRO 8 — 모양·레벨', () => {
  it('톱니 220Hz: 피크 레벨 예전과 ±0.3dB · 직류 없음(정수 주기 평균 ≈ 0)', () => {
    const sr = 48000, a = from(sr), b = a + 218 * 100 // 220Hz ≈ 218.18샘플 — 100주기 근사
    const o = render(oscMusic('chord', 57, { wave: 2, aa: 0 }), sr).L, nw = render(oscMusic('chord', 57, { wave: 2, aa: 1 }), sr).L
    expect(Math.abs(20 * Math.log10(peak(nw, a, b) / peak(o, a, b)))).toBeLessThan(0.3)
    expect(Math.abs(mean(nw, a, b))).toBeLessThan(peak(nw, a, b) * 0.01)
  })
  it('펄스 폭 0.3: 두 모서리 보정이 면적을 보존 — 평균이 예전(2차)과 같음(엔진 뒤 단의 직류 처리와 무관하게 비교)', () => {
    const sr = 48000, a = from(sr), b = a + 48000 / 4 // 0.25초
    const o = render(oscMusic('chord', 69, { wave: 3, pw: 0.3, aa: 0 }), sr).L, nw = render(oscMusic('chord', 69, { wave: 3, pw: 0.3, aa: 1 }), sr).L
    const amp = peak(o, a, b)
    expect(mean(nw, a, b) / amp).toBeLessThan(-0.3) // 폭 0.3 = 음 쪽이 김
    expect(Math.abs(mean(nw, a, b) - mean(o, a, b))).toBeLessThan(amp * 0.005)
  })
  it('삼각(osc): 상태 없는 BLAMP — 높은 음 오래(0.2초) 평균 ≈ 0 · 피크 레벨 저음에서 예전과 ±0.3dB', () => {
    const sr = 44100, a = from(sr), b = a + Math.round(sr * 0.2)
    const hi = render(oscMusic('chord', 107, { wave: 1, aa: 1 }), sr).L
    expect(Math.abs(mean(hi, a, b))).toBeLessThan(peak(hi, a, b) * 0.005)
    const o = render(oscMusic('chord', 57, { wave: 1, aa: 0 }), sr).L, nw = render(oscMusic('chord', 57, { wave: 1, aa: 1 }), sr).L
    expect(Math.abs(20 * Math.log10(peak(nw, a, b) / peak(o, a, b)))).toBeLessThan(0.3)
  })
})

describe("MUSIC-PRO 8 — 랙 ton·scie도 같은 식('aa')", () => {
  it('ton: 톱니·펄스·삼각 앨리어스 4차 < 2차 · 삼각은 새는 적분 대신 BLAMP(4초 뒤에도 평균 ≈ 0, 진폭 ±1 × 5V)', () => {
    const sr = SR_RACK // 피치 입력 없이 가능한 최고 = +24반음(1046.5Hz)
    const go = (aa: number) => runRack({ policy: 'grid', modules: [rmod('t', 'ton', { t1: 24, t2: 24, t3: 24, t4: 24, pw: 0.3, aa })], cables: [] }, 16384 + 4800).taps
    const o = go(0), nw = go(1), f = 261.6256 * 4
    for (const k of ['saw', 'pulse', 'tri'] as const) {
      const ao = aliasDb(o[k]!, 4800, f, sr), an = aliasDb(nw[k]!, 4800, f, sr)
      ALIAS[`ton-${k}-old`] = Number(ao.toFixed(1)); ALIAS[`ton-${k}-new`] = Number(an.toFixed(1))
      expect(an).toBeLessThan(ao - 3)
    }
    const long = runRack({ policy: 'grid', modules: [rmod('t', 'ton', { t2: 0, aa: 1 })], cables: [] }, sr * 4).taps.tri!
    const a = sr * 4 - Math.round(sr / 261.6256) * 20, b = sr * 4
    expect(Math.abs(mean(long, a, b))).toBeLessThan(0.025) // 진폭 5V의 0.5%(창이 정수 주기가 아니라 생기는 치우침 포함)
    expect(peak(long, a, b)).toBeGreaterThan(4.9); expect(peak(long, a, b)).toBeLessThan(5.01)
  })
  it('scie(보이스 1개 · +24반음): 앨리어스 4차 < 2차', () => {
    const go = (aa: number) => runRack({ policy: 'grid', modules: [rmod('s', 'scie', { tune: 24, voices: 1, detune: 0, aa })], cables: [] }, 16384 + 4800).taps.scieL!
    const ao = aliasDb(go(0), 4800, 261.6256 * 4, SR_RACK), an = aliasDb(go(1), 4800, 261.6256 * 4, SR_RACK)
    ALIAS['scie-old'] = Number(ao.toFixed(1)); ALIAS['scie-new'] = Number(an.toFixed(1))
    expect(an).toBeLessThan(ao - 3)
  })
})
