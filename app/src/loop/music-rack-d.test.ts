/**
 * MUSIC-RACK 묶음 D 시험 — corde · crible · essaim · trame · clavier. 커널(rackKernel)을 직접 돌림(묶음 C 시험과 같은 장치:
 * 시험 전용 신호원 'src' · 엔진 표는 정의에서). 트랜스포트 = 120BPM(박당 24000프레임).
 */
import { describe, expect, it } from 'vitest'
import { rackDef } from '../model/music-rack-defs.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'

const SR = 48000, BL = 128, BEAT = SR / 2
type Fn = (out: number, ch: number, frame: number) => number
type Spec = { type?: string; params?: Record<string, number>; src?: { outs: number; ch?: number; fn: Fn } }
type Wire = [number, string, number, string]

function setup(specs: Spec[], wires: Wire[], opt: { bpm?: number; seed?: number } = {}) {
  let frame = 0
  const impls = { ...RACK_IMPLS, src: () => (io: any) => (io2: any, n: number) => { const s = specs[io.mi]!.src!; for (let o = 0; o < io2.outs.length; o++) { const sg = io2.outs[o]; sg.n = s.ch ?? 1; sg.st = false; for (let c = 0; c < sg.n; c++) { for (let i = 0; i < n; i++) sg.L[c][i] = s.fn(o, c, frame + i); sg.R[c].set(sg.L[c].subarray(0, n)) } } } }
  const mods = specs.map((s, mi) => {
    if (s.src) return { id: `m${mi}`, type: 'src', bypass: false, p: [mi], names: ['mi'], nin: 0, nout: s.src.outs, con: [], outCon: [], bus: [], stIn: [], stOut: [], inIx: {}, outIx: {} }
    const d = rackDef(s.type!)!
    return {
      id: opt.seed !== undefined ? `m${mi}-${opt.seed}` : `m${mi}`, type: s.type, bypass: false, names: d.params.map((p) => p.id), p: d.params.map((p) => s.params?.[p.id] ?? p.def), nin: d.ins.length, nout: d.outs.length,
      con: d.ins.map((p) => wires.some((w) => w[2] === mi && w[3] === p.id)), outCon: d.outs.map((p) => wires.some((w) => w[0] === mi && w[1] === p.id)), bus: d.ins.map(() => 0),
      stIn: d.ins.map((p) => !!p.stereo), stOut: d.outs.map((p) => !!p.stereo), inIx: Object.fromEntries(d.ins.map((p, k) => [p.id, k])), outIx: Object.fromEntries(d.outs.map((p, k) => [p.id, k])),
    }
  })
  const outIdx = (mi: number, p: string) => (specs[mi]!.src ? Number(p) : rackDef(specs[mi]!.type!)!.outs.findIndex((x) => x.id === p))
  const inIdx = (mi: number, p: string) => rackDef(specs[mi]!.type!)!.ins.findIndex((x) => x.id === p)
  const cables = wires.map((w, k) => ({ id: `c${k}`, fm: w[0], fo: outIdx(w[0], w[1]), tm: w[2], ti: inIdx(w[2], w[3]), atten: 1, offset: 0, slew: 0, shape: 0, back: false }))
  for (const c of cables) if (c.fo < 0 || c.ti < 0) throw new Error(`단자 없음 ${JSON.stringify(c)}`)
  const K = rackKernel(SR, impls as any)
  const r: any = K.build({ policy: 'chassis', mods, cables, order: specs.map((_, i) => i) }, null, () => null)
  r.mods.forEach((m: any, i: number) => { if (m.type === 'src') m.io.mi = i })
  const tL = new Float32Array(BL), tR = new Float32Array(BL), dBeat = (opt.bpm ?? 120) / (60 * SR)
  const run = (frames: number, taps: [number, string, number?][]) => {
    const got = taps.map(() => ({ L: new Float32Array(frames), R: new Float32Array(frames) }))
    for (let f = 0; f < frames; f += BL) {
      const n = Math.min(BL, frames - f)
      K.process(r, tL, tR, 0, n, { beat0: frame * dBeat, dBeat, bpm: opt.bpm ?? 120, frame0: frame })
      taps.forEach(([mi, p, ch], k) => { const s = r.mods[mi].outs[outIdx(mi, p)]; const c = Math.min(ch ?? 0, s.n - 1); got[k]!.L.set(s.L[c].subarray(0, n), f); got[k]!.R.set(s.R[c].subarray(0, n), f) })
      frame += n
    }
    return got
  }
  return { r, run, setParam: (mi: number, name: string, v: number) => { const m = r.mods[mi]; m.p[m.names.indexOf(name)] = v } }
}
/** 상승 모서리(1V 위로) 프레임 목록 */
const rises = (a: Float32Array) => { const o: number[] = []; let arm = true; for (let i = 0; i < a.length; i++) { if (arm && a[i]! > 1) { o.push(i); arm = false } else if (!arm && a[i]! < 0.1) arm = true } return o }
const sine = (hz: number, amp: number) => (_o: number, _c: number, f: number) => amp * Math.sin((2 * Math.PI * hz * f) / SR)
const konst = (v: number) => () => v
const noise = (amp: number) => (_o: number, _c: number, f: number) => { const x = Math.sin(f * 12.9898 + 78.233) * 43758.5453; return amp * (2 * (x - Math.floor(x)) - 1) }
const rms = (a: Float32Array, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i]! * a[i]!; return Math.sqrt(s / Math.max(1, to - from)) }
/** 한 주파수의 세기(Goertzel, 진폭 단위) */
const tone = (a: Float32Array, hz: number, from: number, to: number) => { let re = 0, im = 0; for (let i = from; i < to; i++) { const w = (2 * Math.PI * hz * i) / SR; re += a[i]! * Math.cos(w); im += a[i]! * Math.sin(w) } return (2 * Math.hypot(re, im)) / (to - from) }
const harm = (a: Float32Array, f0: number, from: number, to: number) => Array.from({ length: 6 }, (_, k) => tone(a, f0 * (k + 1), from, to))
const shape = (h: number[]) => { const s = h.reduce((x, y) => x + y, 0) || 1; return h.map((x) => x / s) }
const dist = (a: number[], b: number[]) => a.reduce((s, x, i) => s + Math.abs(x - b[i]!), 0)

describe('corde — 파동 마당 신스', () => {
  it('고정 표가 아님: 같은 음을 울려 두면 마당이 진화하며 배음 모양이 바뀜 · 왼·오는 다른 마당', () => {
    const { run } = setup([{ type: 'corde', params: { pitch: 220 } }], [])
    const [o] = run(SR, [[0, 'out']])
    const a = shape(harm(o!.L, 220, 4800, 9600)), b = shape(harm(o!.L, 220, 38400, 43200))
    expect(rms(o!.L, 4800, SR)).toBeGreaterThan(0.5)
    expect(dist(a, b)).toBeGreaterThan(0.05)
    const l = shape(harm(o!.L, 220, 24000, 33600)), r = shape(harm(o!.R, 220, 24000, 33600))
    expect(dist(l, r)).toBeGreaterThan(0.02)
  })
  it('지형·모션 XY를 바꾸면 파형 스펙트럼이 바뀜(같은 시각 비교) · 게이트가 꺼져 있으면 조용', () => {
    const at = (params: Record<string, number>) => { const [o] = setup([{ type: 'corde', params: { pitch: 220, ...params } }], []).run(SR / 2, [[0, 'out']]); return shape(harm(o!.L, 220, 14400, 24000)) }
    const base = at({})
    expect(dist(base, at({ land: 3 }))).toBeGreaterThan(0.05)
    expect(dist(base, at({ mx: 1, my: 1 }))).toBeGreaterThan(0.05)
    const silent = setup([{ src: { outs: 1, fn: konst(0) } }, { type: 'corde', params: { pitch: 220 } }], [[0, '0', 1, 'gate']]).run(SR / 4, [[1, 'out']])[0]!
    expect(rms(silent.L)).toBeLessThan(1e-4)
  })
  it('피치 입력 1V/oct: +1V면 한 옥 위(기본 음 C2 = 65.4Hz → 130.8Hz에 세기)', () => {
    const [o] = setup([{ src: { outs: 1, fn: konst(1) } }, { type: 'corde' }], [[0, '0', 1, 'vo']]).run(SR / 2, [[1, 'out']])
    expect(tone(o!.L, 130.81, 4800, 24000)).toBeGreaterThan(tone(o!.L, 65.41, 4800, 24000) * 3)
  })
})

describe('crible — 체 보코더', () => {
  it('depth 0 = 평평한 필터뱅크: 캐리어(ext)만 거르고, 분석 입력이 조용하든 크든 출력이 같음', () => {
    const run = (amp: number) => setup([{ src: { outs: 1, fn: sine(1000, amp) } }, { src: { outs: 1, fn: noise(3) } }, { type: 'crible', params: { depth: 0, car: 1 } }], [[0, '0', 2, 'in'], [1, '0', 2, 'car']]).run(SR / 4, [[2, 'out']])[0]!
    const q = run(0), loud = run(5)
    expect(rms(q.L)).toBeGreaterThan(0.1)
    expect(q.L.every((x, i) => Math.abs(x - loud.L[i]!) < 1e-9)).toBe(true)
  })
  it('depth 1 보코더: 분석이 조용하면 캐리어도 거의 막힘 · 1kHz 분석이면 캐리어의 1kHz 근처만 지남', () => {
    const run = (amp: number) => setup([{ src: { outs: 1, fn: sine(1000, amp) } }, { src: { outs: 1, fn: noise(3) } }, { type: 'crible', params: { depth: 1, car: 1, bands: 32 } }], [[0, '0', 2, 'in'], [1, '0', 2, 'car']]).run(SR / 2, [[2, 'out']])[0]!
    const q = run(0), s = run(5)
    expect(rms(q.L, 4800)).toBeLessThan(rms(s.L, 4800) * 0.05)
    expect(tone(s.L, 1000, 4800, 24000)).toBeGreaterThan(tone(s.L, 300, 4800, 24000) * 4)
    expect(tone(s.L, 1000, 4800, 24000)).toBeGreaterThan(tone(s.L, 4000, 4800, 24000) * 4)
  })
  it('캐리어 바꾸기: self · tone(조성 뿌리 톱니) — 같은 분석에서 출력이 다름 · tone은 뿌리 음(C2 근처 65.4Hz의 배음)에 세기', () => {
    const run = (car: number) => setup([{ src: { outs: 1, fn: noise(4) } }, { type: 'crible', params: { car, depth: 1 } }], [[0, '0', 1, 'in']]).run(SR / 2, [[1, 'out']])[0]!
    const self = run(0), ton = run(2)
    let d = 0; for (let i = 4800; i < 24000; i++) d += Math.abs(self.L[i]! - ton.L[i]!)
    expect(d / 19200).toBeGreaterThan(0.2)
    expect(rms(self.L, 4800, 24000)).toBeGreaterThan(0.5); expect(rms(ton.L, 4800, 24000)).toBeGreaterThan(0.5)
    const h = [4, 6, 8, 12].map((k) => tone(ton.L, 65.406 * k, 4800, 24000)), off = [4.5, 6.5, 8.5, 12.5].map((k) => tone(ton.L, 65.406 * k, 4800, 24000)) // 배음 위 vs 배음 사이
    expect(h.reduce((a, b) => a + b, 0)).toBeGreaterThan(off.reduce((a, b) => a + b, 0) * 3)
  })
})

describe('essaim — 공진 무리', () => {
  const gain = (params: Record<string, number>, hz: number) => { const [o] = setup([{ src: { outs: 1, fn: sine(hz, 1) } }, { type: 'essaim', params }], [[0, '0', 1, 'in']]).run(SR / 4, [[1, 'out']]); return rms(o!.L, 4800) / (1 / Math.SQRT2) }
  it('bandpass 상태: 800Hz는 키우고 3kHz는 깎음 · shift +1옥이면 봉우리가 1600Hz로', () => {
    expect(gain({ pa: 3, morph: 0 }, 800)).toBeGreaterThan(4)
    expect(gain({ pa: 3, morph: 0 }, 3000)).toBeLessThan(0.5)
    expect(gain({ pa: 3, morph: 0, shift: 1 }, 1600)).toBeGreaterThan(4)
    expect(gain({ pa: 3, morph: 0, shift: 1 }, 800)).toBeLessThan(gain({ pa: 3, morph: 0 }, 800) / 3)
  })
  it('morph a → b: bandpass(800) → comb(220 배음) — 220Hz 이득이 오르고 800Hz가 내려감 · 가운데는 그 사이', () => {
    const p = (m: number) => ({ pa: 3, pb: 5, morph: m })
    const g0 = gain(p(0), 220), g1 = gain(p(1), 220), gh = gain(p(0.5), 220)
    expect(g1).toBeGreaterThan(g0 * 4)
    expect(gh).toBeGreaterThan(g0); expect(gh).toBeLessThan(g1)
    expect(gain(p(1), 800)).toBeLessThan(gain(p(0), 800) / 2)
  })
  it('rake: 배음 쪽으로 마디가 늘어남 — flat 상태에서 rake 1이면 첫 마디(100Hz)의 배음 1200Hz가 커짐', () => {
    expect(gain({ pa: 0, morph: 0 }, 1200)).toBeCloseTo(1, 1)
    expect(gain({ pa: 0, morph: 0, rake: 1 }, 1200)).toBeGreaterThan(1.8)
  })
})

describe('trame — 스펙트럼 베틀', () => {
  it('thru: 입력이 정확히 FFT 크기(even = 1024)만큼 늦게 그대로 · 지연을 기록함', () => {
    const { r, run } = setup([{ src: { outs: 1, fn: noise(2) } }, { type: 'trame' }], [[0, '0', 1, 'in']])
    const [o, x] = run(SR / 4, [[1, 'out'], [0, '0']])
    expect(r.mods[1].io.latency).toBe(1024)
    let err = 0; for (let i = 4096; i < SR / 4; i++) err = Math.max(err, Math.abs(o!.L[i]! - x!.L[i - 1024]!))
    expect(err).toBeLessThan(1e-6)
  })
  const run = (params: Record<string, number>, fn = sine(1000, 2), frames = SR / 2) => setup([{ src: { outs: 1, fn } }, { type: 'trame', params }], [[0, '0', 1, 'in']]).run(frames, [[1, 'out']])[0]!.L
  it('모드마다 다름: shift(+1kHz) 1k → 2k · bandpass(낮은 곳)는 1kHz를 막음 · lofi·corrupt·smear는 thru와 다른 출력', () => {
    const s = run({ mode: 1, r1: 0.75 })
    expect(tone(s, 2000, 8000, 24000)).toBeGreaterThan(tone(s, 1000, 8000, 24000) * 5)
    const thru = run({})
    expect(tone(thru, 1000, 8000, 24000)).toBeGreaterThan(1.5)
    expect(tone(run({ mode: 5, r1: 0.1, r2: 0.1 }), 1000, 8000, 24000)).toBeLessThan(0.05)
    const nz = (p: Record<string, number>) => run(p, noise(2), SR / 4)
    const base = nz({})
    for (const m of [{ mode: 9, r1: 0.9, r2: 0.6 }, { mode: 8, r1: 0.8, r2: 0.5 }, { mode: 13, r1: 0.9, r2: 0.5 }] as Record<string, number>[]) { const o = nz(m); let d = 0; for (let i = 4096; i < SR / 4; i++) d += Math.abs(o[i]! - base[i]!); expect(d / (SR / 4 - 4096)).toBeGreaterThan(0.05) }
  })
  it('freeze: 입력이 멈춰도 붙든 스펙트럼이 계속 울림(그 음에 세기) · thru면 조용해짐', () => {
    const fn = (o: number, c: number, f: number) => (f < SR / 4 ? sine(1000, 2)(o, c, f) : 0)
    const fz = run({ mode: 15, r1: 1 }, fn, SR), th = run({}, fn, SR)
    // 붙든 칸은 제 칸 주파수로 돎(1kHz는 칸 21·22 = 984.4·1031.3Hz 사이 — 두 칸에 세기)
    expect(rms(fz, SR * 0.7, SR * 0.9)).toBeGreaterThan(0.3)
    expect(Math.max(tone(fz, 984.375, SR * 0.7, SR * 0.9), tone(fz, 1031.25, SR * 0.7, SR * 0.9))).toBeGreaterThan(0.2)
    expect(tone(fz, 3000, SR * 0.7, SR * 0.9)).toBeLessThan(0.02)
    expect(rms(th, SR * 0.7, SR * 0.9)).toBeLessThan(1e-6)
  })
})

describe('clavier — 화음·아르페지오', () => {
  it('화음 7th(기본): 한 노트 → 보이스 넷(뿌리·장3·완5·단7) · strum 30ms 간격으로 켜짐', () => {
    const { run } = setup([{ src: { outs: 2, fn: (o) => (o === 0 ? 10 : 0) } }, { type: 'clavier' }], [[0, '0', 1, 'gate'], [0, '1', 1, 'vo']])
    const taps = run(SR / 4, [0, 1, 2, 3].flatMap((c) => [[1, 'gate', c], [1, 'vo', c]] as [number, string, number][]))
    const pairs = [0, 1, 2, 3].map((c) => ({ at: rises(taps[c * 2]!.L)[0]!, p: Math.round(taps[c * 2 + 1]!.L[SR / 8]! * 12) })).sort((a, b) => a.at - b.at)
    expect(pairs.map((x) => x.p)).toEqual([0, 4, 7, 10])
    expect(pairs[0]!.at).toBe(0)
    for (let k = 1; k < 4; k++) expect(Math.abs(pairs[k]!.at - k * 1440)).toBeLessThanOrEqual(1)
  })
  const arp = (params: Record<string, number>) => {
    const { run } = setup([{ src: { outs: 2, ch: 2, fn: (o, c) => (o === 0 ? 10 : c === 0 ? 0 : 4 / 12) } }, { type: 'clavier', params: { arp: 1, oct: 1, amode: 0, swing: 0.5, ...params } }], [[0, '0', 1, 'gate'], [0, '1', 1, 'vo']])
    const [g, p] = run(BEAT * 2, [[1, 'gate', 0], [1, 'vo', 0]])
    const at = rises(g!.L)
    return { at, pitch: at.map((f) => Math.round(p!.L[f + 10]! * 12)), g: g!.L }
  }
  it('arp up · 16분: 스텝 6000프레임마다 C·E·C·E · 게이트 = 스텝의 0.55', () => {
    const a = arp({})
    expect(a.at.slice(0, 4)).toEqual([0, 6000, 12000, 18000])
    expect(a.pitch.slice(0, 4)).toEqual([0, 4, 0, 4])
    let open = 0; for (let i = 0; i < 6000; i++) if (a.g[i]! > 1) open++
    expect(Math.abs(open - 3300)).toBeLessThanOrEqual(2)
  })
  it('arp up-dn(매뉴얼 기본) · 2옥: C E C\' E\' C\' E · rate 1/8이면 스텝 12000 · 스윙 60%면 둘째 스텝이 1200프레임 늦음', () => {
    expect(arp({ amode: 2, oct: 2 }).pitch.slice(0, 6)).toEqual([0, 4, 12, 16, 12, 4])
    expect(arp({ rate: 5 }).at.slice(0, 3)).toEqual([0, 12000, 24000])
    expect(arp({ swing: 0.6 }).at.slice(0, 3)).toEqual([0, 7200, 12000])
  })
})
