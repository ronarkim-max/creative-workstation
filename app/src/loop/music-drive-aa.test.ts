/**
 * MUSIC-PRO 항목 7 — 드라이브 앨리어싱 줄이기(1차 ADAA + 다상 반대역 IIR 오버샘플링) 시험.
 * 측정: 사인을 FFT 칸에 정확히 맞춰(주기 신호 · 직사각 창 = 새는 것 없음) 세게 드라이브 → 진짜 배음 칸의 에너지와 그 밖(접혀 들어온 앨리어스)의 에너지 비(dB).
 * 고치기 전(예전 방식 = ADAA 끔·1× — 바뀌기 전 식 그대로)과 새 방식들을 같은 신호로 비교. 잰 값은 아래 '잰 값' 주석과 보고에 적음.
 */
import { describe, expect, it } from 'vitest'
import { driveDsp } from '../worklets/drive-dsp.ts'
import { addTrack, insertModule, paintSteps, setBypass, setModuleParam } from '../model/music-edit.ts'
import { emptyMusic, musicProblems } from '../model/music.ts'
import { renderMusic } from './music-render.ts'
import { MUSIC_WORKLET } from '../worklets/cw-music.ts'
import { rackDef } from '../model/music-rack-defs.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'

const SR = 48000, N = 8192, SKIP = 4096
const DR = driveDsp()

function fftPow(x: Float64Array) {
  const n = x.length, re = Float64Array.from(x), im = new Float64Array(n)
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!] } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(a * k), wi = Math.sin(a * k), u = i + k, v = u + len / 2
      const tr = re[v]! * wr - im[v]! * wi, ti = re[v]! * wi + im[v]! * wr
      re[v] = re[u]! - tr; im[v] = im[u]! - ti; re[u] = re[u]! + tr; im[u] = im[u]! + ti
    }
  }
  const p = new Float64Array(n / 2 + 1); for (let k = 0; k <= n / 2; k++) p[k] = re[k]! * re[k]! + im[k]! * im[k]!
  return p
}
/** 배음(진짜) 에너지 대비 그 밖 에너지(dB). k0 = 기음 칸. 직류 칸은 뺌 */
function aliasDb(y: Float64Array, k0: number) {
  const p = fftPow(y), harm = new Set<number>()
  for (let h = 1; h * k0 <= N / 2; h++) harm.add(h * k0)
  let H = 0, A = 0
  for (let k = 1; k <= N / 2; k++) { if (harm.has(k)) H += p[k]!; else A += p[k]! }
  return 10 * Math.log10(A / H)
}
const harmDb = (y: Float64Array, k0: number, h: number) => 10 * Math.log10(fftPow(y)[h * k0]!)

type Mode = { aa: boolean; os: number }
const LEGACY: Mode = { aa: false, os: 0 }
/** 커널만(마스터·엔벨로프 없이) — 사인 k0칸 · 진폭 amp · 드라이브 pre(배) */
function driven(k0: number, amp: number, pre: number, hard: boolean, m: Mode, mix = 1) {
  const st = DR.make(), L = new Float32Array(SKIP + N), R = new Float32Array(SKIP + N)
  for (let i = 0; i < L.length; i++) L[i] = R[i] = amp * Math.sin((2 * Math.PI * k0 * i) / N)
  if (m.aa || m.os) DR.process(st, L, R, 0, L.length, pre, hard, mix, 1, m.aa, m.os)
  else for (let i = 0; i < L.length; i++) { const x = L[i]! * pre; L[i] = L[i]! * (1 - mix) + (hard ? Math.max(-1, Math.min(1, x)) : Math.tanh(x)) * mix } // 예전 식(엔진의 예전 길과 같은 줄)
  return Float64Array.from(L.subarray(SKIP))
}

describe('드라이브 앨리어싱 — 커널 측정', () => {
  // 잰 값(48k, k0 = 853칸 ≈ 4998Hz, 진폭 1, 드라이브 +24dB, 앨리어스/배음 dB): 부드럽게 예전 −11.4 → ADAA −18.3 · 2× −22.8 · ADAA+2×(기본) −37.7 · ADAA+4× −51.0
  //                                                                        단단하게 예전 −10.8 → ADAA −18.0 · 2× −20.6 · ADAA+2×(기본) −35.8 · ADAA+4× −50.5
  // (보고에 그대로 옮김 — 다시 재면 이 줄을 같이 고칠 것. 아래 단언은 '줄어드는가'와 최소 폭만 잠금)
  const k0 = 853, pre = Math.pow(10, 24 / 20)
  for (const hard of [false, true]) {
    it(`${hard ? '단단하게' : '부드럽게'}: 예전 > ADAA > ADAA+2× > ADAA+4× (앨리어스/배음 dB)`, () => {
      const legacy = aliasDb(driven(k0, 1, pre, hard, LEGACY), k0)
      const adaa = aliasDb(driven(k0, 1, pre, hard, { aa: true, os: 0 }), k0)
      const os2 = aliasDb(driven(k0, 1, pre, hard, { aa: false, os: 1 }), k0)
      const both2 = aliasDb(driven(k0, 1, pre, hard, { aa: true, os: 1 }), k0)
      const both4 = aliasDb(driven(k0, 1, pre, hard, { aa: true, os: 2 }), k0)
      console.log(`[drive-aa] ${hard ? 'hard' : 'soft'} legacy ${legacy.toFixed(1)} adaa ${adaa.toFixed(1)} os2 ${os2.toFixed(1)} adaa+os2 ${both2.toFixed(1)} adaa+os4 ${both4.toFixed(1)}`)
      expect(adaa).toBeLessThan(legacy - 5)
      expect(os2).toBeLessThan(legacy - 3)
      expect(both2).toBeLessThan(Math.min(adaa, os2) - 3)
      expect(both4).toBeLessThan(both2 - 6)
    })
  }
  it('7kHz·높은 드라이브(+36dB)에서도 기본(ADAA+2×)이 예전보다 10dB 넘게 적음', () => {
    const k = 1195 // ≈ 7002Hz
    const hi = Math.pow(10, 36 / 20)
    for (const hard of [false, true]) expect(aliasDb(driven(k, 1, hi, hard, { aa: true, os: 1 }), k)).toBeLessThan(aliasDb(driven(k, 1, hi, hard, LEGACY), k) - 10)
  })
  it('낮은 음(≈100Hz): 음색(배음 1·3·5·7 크기)이 예전과 0.5dB 안 — 곡선은 같고 앨리어싱만 줄어듦', () => {
    const k = 17, p12 = Math.pow(10, 12 / 20)
    for (const hard of [false, true]) {
      const a = driven(k, 0.8, p12, hard, LEGACY), b = driven(k, 0.8, p12, hard, { aa: true, os: 1 }), c = driven(k, 0.8, p12, hard, { aa: true, os: 2 })
      for (const h of [1, 3, 5, 7]) {
        expect(Math.abs(harmDb(a, k, h) - harmDb(b, k, h))).toBeLessThan(0.5)
        expect(Math.abs(harmDb(a, k, h) - harmDb(c, k, h))).toBeLessThan(0.5)
      }
    }
  })
  it('섞기: 건조 신호가 젖은 길과 같은 위상 → 작은 신호(거의 선형)에서 젖은·건조 위상차 오버샘플링 < 10° · 1× < 20°(50% 섞기 손실 각각 < 0.04dB · < 0.13dB — 1×의 반 샘플 Thiran은 15kHz에서 17°로 덜 맞음; 처음 시도한 정수+분수 지연 맞춤은 15kHz에서 −4dB 넘게 패였음) (5·10·15kHz) · 건조 길 크기 평탄 ±0.05dB', () => {
    const phase = (y: Float64Array, k: number) => { let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = (2 * Math.PI * k * (i + SKIP)) / N; re += y[i]! * Math.cos(w); im += y[i]! * Math.sin(w) } return { ph: Math.atan2(im, re), m: Math.hypot(re, im) / (N / 2) } }
    for (const m of [{ aa: true, os: 0 }, { aa: true, os: 1 }, { aa: true, os: 2 }, { aa: false, os: 1 }]) {
      for (const k of [853, 1707, 2560]) {
        const w = phase(driven(k, 0.001, 1, false, m, 1), k), d = phase(driven(k, 0.001, 1, false, m, 0), k)
        let dp = Math.abs(w.ph - d.ph); if (dp > Math.PI) dp = 2 * Math.PI - dp
        console.log(`[drive-aa] phase ${JSON.stringify(m)} k${k} ${((dp * 180) / Math.PI).toFixed(2)}°`)
        expect((dp * 180) / Math.PI).toBeLessThan(m.os ? 10 : 20)
        expect(Math.abs(20 * Math.log10(d.m / 0.001))).toBeLessThan(0.05)
      }
    }
  })
  it('알려진 한계 잠금: ADAA 젖은 길의 높은 음 줄어듦(작은 신호) — 기본 2×에서 10kHz −0.6dB 안 · 15kHz −1.3dB 안', () => {
    const lvl = (k: number) => { const y = driven(k, 0.001, 1, false, { aa: true, os: 1 }); return 10 * Math.log10(fftPow(y)[k]!) - 10 * Math.log10(((0.001 * N) / 2) ** 2) }
    expect(lvl(1707)).toBeGreaterThan(-0.6)
    expect(lvl(2560)).toBeGreaterThan(-1.3)
  })
  it('지연 값이 실제 임펄스 무게중심과 맞음 · 예전 방식 지연 0', () => {
    expect(DR.latency(1, false)).toBe(0)
    expect(DR.latency(1, true)).toBeCloseTo(0.5, 6)
    expect(DR.latency(2, true)).toBeGreaterThan(2); expect(DR.latency(2, true)).toBeLessThan(5)
    // 작은 임펄스(선형 구간)로 젖은 길만 재기
    for (const [osIdx, os] of [[1, 2], [2, 4]] as const) {
      const st = DR.make(), L = new Float32Array(4000), R = new Float32Array(4000); L[0] = 1e-4; R[0] = 1e-4
      DR.process(st, L, R, 0, 4000, 1, false, 1, 1, true, osIdx)
      let s = 0, sn = 0; for (let i = 0; i < 4000; i++) { s += L[i]!; sn += i * L[i]! }
      expect(sn / s).toBeCloseTo(DR.latency(os, true), 2)
    }
  })
  it('넘침 없음: 드라이브 +48dB · 큰 입력 · 갑자기 0 — 모두 유한 · 1×는 ±1 안 · 오버샘플링은 대역 제한 네모파의 넘침(깁스)만큼 < 1.8', () => {
    for (const hard of [false, true]) for (const os of [0, 1, 2]) {
      const st = DR.make(), L = new Float32Array(4096), R = new Float32Array(4096)
      for (let i = 0; i < 4096; i++) L[i] = R[i] = i < 2000 ? 50 * Math.sin(i * 0.9) : 0
      DR.process(st, L, R, 0, 4096, 251, hard, 1, 1, true, os)
      expect(L.every((v) => Number.isFinite(v) && Math.abs(v) <= (os ? 1.8 : 1))).toBe(true) // 6.9kHz를 네모파로 → 대역 제한하면 기음 4/π + 3배음이 겹쳐 ≈1.7(올바른 대역 제한 결과)
      expect(Math.abs(L[4095]!)).toBeLessThan(1e-3)
    }
  })
  it('반대역 계수: 1단 8개 · 2단 5개, 모두 0..1(안정한 올패스)', () => {
    expect(DR.coefs.C1.length).toBe(8); expect(DR.coefs.C2.length).toBe(5)
    for (const c of [...DR.coefs.C1, ...DR.coefs.C2]) { expect(c).toBeGreaterThan(0); expect(c).toBeLessThan(1) }
  })
})

describe('드라이브 — 엔진 안(같은 엔진 = 실시간·WAV)', () => {
  let n = 0
  const id = (p: string) => `${p}${++n}`
  const base = () => { let m = addTrack(emptyMusic(), 'bass', id).music; const t = m.tracks[0]!.id; m = paintSteps(m, t, [0, 4, 8, 12], 'on'); return { m, t } }
  it('새 값 기본: ADAA 켬 · 2× · 작품 검사 통과 · 예전 방식과 소리가 다름(값이 엔진까지 감)', () => {
    const { m, t } = base(); const r = insertModule(m, t, 'drive', id)
    const mm = setModuleParam(r.music, t, r.moduleId, 'drive', 30)
    expect(musicProblems(mm)).toEqual([])
    const nw = renderMusic(mm), old = renderMusic(setModuleParam(setModuleParam(mm, t, r.moduleId, 'aa', 0), t, r.moduleId, 'os', 0))
    expect(nw.L.every(Number.isFinite)).toBe(true)
    expect(nw.L.some((v, i) => v !== old.L[i])).toBe(true)
  })
  it('바이패스 = 드라이브 없음(비트 같음) · 여러 번 그려도 같음', () => {
    const { m, t } = base(); const r = insertModule(m, t, 'drive', id)
    const none = renderMusic(m), byp = renderMusic(setBypass(r.music, t, r.moduleId, true))
    expect(byp.L.every((v, i) => v === none.L[i])).toBe(true)
    const a = renderMusic(r.music), b = renderMusic(r.music)
    expect(a.L.every((v, i) => v === b.L[i])).toBe(true)
  })
  it('처리기 글에 드라이브 커널이 실림(실시간 길 = WAV 길)', () => {
    expect(MUSIC_WORKLET).toContain('const driveDsp = ')
    expect(MUSIC_WORKLET).toContain('(r) => rackKernel(r, RACK_IMPLS), masterDsp, driveDsp)') // 처리기가 커널을 넘김
    expect(MUSIC_WORKLET).not.toMatch(/__vite_ssr_import|drive_dsp/) // 엔진 글 안에서 바깥 이름을 부르지 않음
  })
})

describe('랙 pli — 단계마다 ADAA', () => {
  const BL = 128
  /** 사인(5V 기준 진폭 a) → pli 하나. 출력 L */
  function pliRun(params: Record<string, number>, k0: number, a: number) {
    const d = rackDef('pli')!
    const frames = SKIP + N
    const fn = (f: number) => a * Math.sin((2 * Math.PI * k0 * f) / N)
    let frame = 0
    const impls = { ...RACK_IMPLS, src: () => () => (io2: any, n: number) => { const sg = io2.outs[0]; sg.n = 1; sg.st = false; for (let i = 0; i < n; i++) sg.L[0][i] = fn(frame + i); sg.R[0].set(sg.L[0].subarray(0, n)) } }
    const mods: any[] = [
      { id: 'm0', type: 'src', bypass: false, p: [0], names: ['mi'], nin: 0, nout: 1, con: [], outCon: [true], bus: [], stIn: [], stOut: [false], inIx: {}, outIx: {} },
      { id: 'm1', type: 'pli', bypass: false, names: d.params.map((p) => p.id), p: d.params.map((p) => params[p.id] ?? p.def), nin: d.ins.length, nout: d.outs.length,
        con: d.ins.map((p) => p.id === 'in'), outCon: d.outs.map(() => false), bus: d.ins.map(() => 0), stIn: d.ins.map((p) => !!p.stereo), stOut: d.outs.map((p) => !!p.stereo),
        inIx: Object.fromEntries(d.ins.map((p, k) => [p.id, k])), outIx: Object.fromEntries(d.outs.map((p, k) => [p.id, k])) },
    ]
    const cables = [{ id: 'c0', fm: 0, fo: 0, tm: 1, ti: d.ins.findIndex((p) => p.id === 'in'), atten: 1, offset: 0, slew: 0, shape: 0, back: false }]
    const K = rackKernel(SR, impls as any), r: any = K.build({ policy: 'chassis', mods, cables, order: [0, 1] }, null, () => null)
    const tL = new Float32Array(BL), tR = new Float32Array(BL), out = new Float64Array(frames)
    for (let f = 0; f < frames; f += BL) { const n = Math.min(BL, frames - f); K.process(r, tL, tR, 0, n, { beat0: 0, dBeat: 0, bpm: 120, frame0: frame }); const s = r.mods[1].outs[0]; for (let i = 0; i < n; i++) out[f + i] = s.L[0][i]; frame += n }
    return out.subarray(SKIP)
  }
  /** 예전 식(ADAA 없음)을 시험 안에서 같은 순서로 — 비교 기준 */
  function naive(params: { drive: number; stages: number }, k0: number, a: number) {
    const gain = Math.pow(10, (1 + 39 * params.drive) / 20), y = new Float64Array(SKIP + N)
    let dc = 0, dcx = 0
    for (let i = 0; i < y.length; i++) {
      let v = ((a * Math.sin((2 * Math.PI * k0 * i) / N)) / 5) * gain
      for (let s = 0; s < params.stages; s++) v = Math.tanh(v)
      const y0 = v * 5, hp = y0 - dcx + 0.9987 * dc; dcx = y0; dc = hp
      y[i] = Math.max(-5, Math.min(5, hp))
    }
    return y.subarray(SKIP)
  }
  it('pli 5kHz 세게(drive 0.6 ≈ +24dB): ADAA가 예전 식보다 앨리어스 4dB 넘게 적음 · 1단·3단', () => {
    for (const stages of [1, 3]) {
      const p = { drive: 0.6, stages, bias: 0, mix: 1, noise: 0, spread: 0 }
      const nw = aliasDb(pliRun(p, 853, 5), 853), old = aliasDb(naive(p, 853, 5), 853)
      console.log(`[drive-aa] pli stages ${stages} legacy ${old.toFixed(1)} adaa ${nw.toFixed(1)}`)
      expect(nw).toBeLessThan(old - 4)
    }
  })
  it('pli 낮은 음(≈100Hz): 배음 크기 예전과 0.5dB 안', () => {
    const p = { drive: 0.3, stages: 2, bias: 0, mix: 1, noise: 0, spread: 0 }
    const a = naive(p, 17, 4), b = pliRun(p, 17, 4)
    for (const h of [1, 3, 5]) expect(Math.abs(harmDb(a, 17, h) - harmDb(b, 17, h))).toBeLessThan(0.5)
  })
})
