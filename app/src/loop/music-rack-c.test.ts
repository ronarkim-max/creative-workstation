/**
 * MUSIC-RACK 묶음 C 시험 — volet · grille · sillage · atelier · gamme · qmod+ · quatre · envoi. 커널(rackKernel)을 직접 돌림:
 * 시험 전용 신호원 'src'(값을 함수로)를 RACK_IMPLS 옆에 넣고, 엔진 표는 정의에서 직접 만든다. 트랜스포트 = 120BPM(박당 24000프레임).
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
const same = (a: Float32Array, b: Float32Array) => a.every((x, i) => x === b[i])
const sine = (hz: number, amp: number) => (_o: number, _c: number, f: number) => amp * Math.sin((2 * Math.PI * hz * f) / SR)
const konst = (v: number) => () => v

describe('volet — 여덟 게이트 링', () => {
  it('길이가 다른 두 채널은 다른 주기로 되풀이(공통 시간) · shift가 위상을 밀어 줌', () => {
    // 1/16(박당 4스텝, 스텝 = 6000프레임) · 패턴 = 첫 스텝만 켬
    const { run } = setup([{ type: 'volet', params: { pt1: 1, ln1: 4, rs1: 3, pt2: 1, ln2: 6, rs2: 3, pt3: 1, ln3: 4, rs3: 3, sh3: 1 } }], [])
    const [g1, g2, g3] = run(BEAT * 6, [[0, 'gt1'], [0, 'gt2'], [0, 'gt3']])
    const s = BEAT / 4
    expect(rises(g1!.L)).toEqual([0, 4 * s, 8 * s, 12 * s, 16 * s, 20 * s])
    expect(rises(g2!.L)).toEqual([0, 6 * s, 12 * s, 18 * s])
    expect(rises(g3!.L)).toEqual([1 * s, 5 * s, 9 * s, 13 * s, 17 * s, 21 * s]) // shift 1 = 한 스텝 뒤
  })
  it('엔벨로프: dec 67%·sus 100%면 켠 스텝 동안 10V · dec 길고 sus 0이면 스텝 안에서 내려감 · rel은 꺼진 스텝에서 0으로 · inv·mix', () => {
    const { run } = setup([{ type: 'volet', params: { pt1: 1, ln1: 4, rs1: 3, pt2: 1, ln2: 4, rs2: 3, dc2: 1, su2: 0, pt3: 1, ln3: 4, rs3: 3, rl3: 0.5, su3: 1, pt4: 1, ln4: 4, rs4: 3, iv4: 1, mx4: 0.5 } }], [])
    const [a, b, c, d] = run(BEAT, [[0, 'ln1'], [0, 'ln2'], [0, 'ln3'], [0, 'ln4']])
    const s = BEAT / 4
    expect(a!.L[100]).toBeCloseTo(10, 5); expect(a!.L[s - 1]).toBeCloseTo(10, 5); expect(a!.L[s + 10]).toBe(0)
    expect(b!.L[10]).toBeGreaterThan(9); expect(b!.L[s / 2]).toBeLessThan(b!.L[10]!); expect(b!.L[s - 1]).toBeLessThan(0.1)
    expect(c!.L[s + s / 4]).toBeGreaterThan(0.5); expect(c!.L[s + s / 4]).toBeLessThan(10); expect(c!.L[s + s / 2 + 5]).toBe(0) // rel = 스텝의 반
    expect(d!.L[100]).toBeCloseTo(0, 5); expect(d!.L[s + 100]).toBeCloseTo(5, 5) // inv: 켠 스텝 0, 꺼진 스텝 10×mix
  })
  it('audio gate: 채널 입력 × 레인 엔벨로프 · amount 입력이 곱해짐', () => {
    const { run } = setup([{ src: { outs: 2, fn: (o, c, f) => (o === 0 ? sine(1000, 4)(0, c, f) : 5) } }, { type: 'volet', params: { pt1: 1, ln1: 4, rs1: 3 } }], [[0, '0', 1, 'in1'], [0, '1', 1, 'amt']])
    const [o, l] = run(BEAT, [[1, 'o1'], [1, 'ln1']])
    const s = BEAT / 4
    for (let i = 100; i < 200; i++) expect(o!.L[i]).toBeCloseTo(sine(1000, 4)(0, 0, i) * 0.5, 4) // 엔벨로프 10V × amount 0.5
    expect(l!.L[100]).toBeCloseTo(5, 5)
    for (let i = s + 100; i < s + 200; i++) expect(o!.L[i]).toBeCloseTo(0, 9)
  })
})

describe('grille — XY 드럼 지도(우리 패턴 표)', () => {
  const kickRises = (params: Record<string, number>, bars = 4, seed?: number) => { const { run } = setup([{ type: 'grille', params }], [], seed === undefined ? {} : { seed }); const t = run(BEAT * 4 * bars, [[0, 'tr1'], [0, 'tr2'], [0, 'tr3'], [0, 'tr4']]); return t.map((x) => rises(x.L)) }
  it('같은 씨앗·같은 값 = 같은 트리거(chaos·break가 켜져도) · 다른 씨앗이면 달라짐', () => {
    const p = { chaos: 0.8, bk1: 0.7, bk3: 0.7 }
    const a = kickRises(p), b = kickRises(p), c = kickRises(p, 4, 99)
    expect(a).toEqual(b)
    expect(JSON.stringify(a)).not.toEqual(JSON.stringify(c))
  })
  it('density 0이면 최대 세기 칸만 · 올리면 늘어남 · 레인은 서로 독립(한 레인 density가 다른 레인을 안 바꿈)', () => {
    const lo = kickRises({ x: 0, y: 0, dn1: 0, dn3: 0.5 }, 1), hi = kickRises({ x: 0, y: 0, dn1: 1, dn3: 0.5 }, 1)
    expect(lo[0]!.length).toBe(2) // 킥 표(0,0): 1 · .6 · 1 · .6 → 세기 1인 둘만
    expect(hi[0]!.length).toBe(4)
    expect(lo[2]).toEqual(hi[2]); expect(lo[1]).toEqual(hi[1])
    const sixteenth = BEAT / 4
    expect(lo[0]).toEqual([0, 8 * sixteenth])
  })
  it('x·y가 패턴을 섞음(모서리마다 다른 킥) · fill 게이트가 빈 칸을 채움 · ratchet 높음 = 반 스텝 두 번째 타', () => {
    const c00 = kickRises({ x: 0, y: 0, dn1: 1 }, 1)[0]!, c01 = kickRises({ x: 0, y: 1, dn1: 1 }, 1)[0]!
    expect(c00).not.toEqual(c01)
    const { run } = setup([{ src: { outs: 1, fn: konst(10) } }, { type: 'grille', params: { x: 0, y: 0, dn4: 1, fill: 1 } }], [[0, '0', 1, 'fill']])
    expect(rises(run(BEAT * 4, [[1, 'tr4']])[0]!.L).length).toBe(16) // 보조 레인: fill amt 1 → 빈 칸 전부 + 원래 칸
    const r = kickRises({ x: 0, y: 0, dn1: 0, rt1: 1 }, 1)[0]!
    expect(r).toEqual([0, BEAT / 8, 8 * (BEAT / 4), 8 * (BEAT / 4) + BEAT / 8])
  })
})

describe('sillage — 두 엔벨로프 팔로워', () => {
  it('세기가 크면 env가 높음 · thr을 넘으면 gate · 작은 입력은 gate 없음', () => {
    const { run } = setup([{ src: { outs: 2, fn: (o, c, f) => sine(200, o === 0 ? 5 : 0.05)(0, c, f) } }, { type: 'sillage' }], [[0, '0', 1, 'ina'], [0, '1', 1, 'inb']])
    const [ea, ga, eb, gb] = run(SR / 2, [[1, 'ena'], [1, 'gta'], [1, 'enb'], [1, 'gtb']])
    expect(ea!.L[SR / 2 - 1]).toBeGreaterThan(2); expect(eb!.L[SR / 2 - 1]).toBeLessThan(0.1)
    expect(ga!.L[SR / 2 - 1]).toBe(10); expect(Math.max(...gb!.L)).toBe(0) // 0.05V ≈ −46dBFS < −30
  })
  it('atk·rel 시간: 어택이 길면 늦게 오름 · 소리가 멎으면 rel로 내려가고 히스테리시스 아래에서 gate가 꺼짐', () => {
    const burst = (_o: number, c: number, f: number) => (f < SR / 4 ? sine(500, 8)(0, c, f) : 0)
    const { run } = setup([{ src: { outs: 1, fn: burst } }, { type: 'sillage', params: { ata: 1, atb: 100, rla: 50, rlb: 50 } }], [[0, '0', 1, 'ina'], [0, '0', 1, 'inb']])
    const [ea, eb, ga] = run(SR / 2, [[1, 'ena'], [1, 'enb'], [1, 'gta']])
    const t = (a: Float32Array, v: number) => a.findIndex((x) => x > v)
    expect(t(eb!.L, 3)).toBeGreaterThan(t(ea!.L, 3) * 5)
    expect(ea!.L[SR / 4 + 2400]).toBeLessThan(ea!.L[SR / 4 - 1]! * 0.5)
    const off = ga!.L.findIndex((x, i) => i > SR / 4 && x === 0)
    expect(off).toBeGreaterThan(SR / 4); expect(off).toBeLessThan(SR / 2)
  })
  it('dc-coupled: 켜면 잡은 게이트 동안 env가 유지 · 끄면 내려감', () => {
    const { run } = setup([{ src: { outs: 1, fn: konst(10) } }, { type: 'sillage', params: { dca: 1, dcb: 0 } }], [[0, '0', 1, 'ina'], [0, '0', 1, 'inb']])
    const [a, b] = run(SR, [[1, 'ena'], [1, 'enb']])
    expect(a!.L[SR - 1]).toBeCloseTo(10, 3); expect(b!.L[SR - 1]).toBeLessThan(0.5)
  })
})

describe('atelier — 논리 작업대', () => {
  const cell = (verb: number, a: number, b: number, num = 0.5, extra: Wire[] = []) => {
    const { run } = setup([{ src: { outs: 2, fn: (o) => (o === 0 ? a : b) } }, { type: 'atelier', params: { vb1: verb, nm1: num } }], [[0, '0', 1, 'a1'], [0, '1', 1, 'b1'], ...extra])
    return run(256, [[1, 'o1']])[0]!.L[200]!
  }
  it('진리표(0/10V): and·or·xor·nnd·nor·xnr', () => {
    const T: [number, number[]][] = [[0, [0, 0, 0, 10]], [1, [0, 10, 10, 10]], [2, [0, 10, 10, 0]], [3, [10, 10, 10, 0]], [4, [10, 0, 0, 0]], [5, [10, 0, 0, 10]]]
    for (const [v, want] of T) expect([[0, 0], [0, 10], [10, 0], [10, 10]].map(([a, b]) => cell(v, a!, b!))).toEqual(want)
  })
  it('sum · cmp(문턱) · xfd · 출력은 ±12V로 자름', () => {
    expect(cell(6, 3, 4)).toBe(7); expect(cell(6, 10, 10)).toBe(12); expect(cell(6, -10, -10)).toBe(-12)
    expect(cell(8, 2, 7, 0.55)).toBe(7) // 문턱 1V < 2V → b
    expect(cell(8, 0.5, 7, 0.55)).toBe(0)
    expect(cell(9, 0, 10, 0.25)).toBeCloseTo(2.5, 6)
  })
  it('s+h: b 상승에서만 a를 잡음', () => {
    const { run } = setup([{ src: { outs: 2, fn: (o, _c, f) => (o === 0 ? f / 200 : f % 1000 < 500 ? 10 : 0) } }, { type: 'atelier', params: { vb1: 11 } }], [[0, '0', 1, 'a1'], [0, '1', 1, 'b1']])
    const o = run(3000, [[1, 'o1']])[0]!.L
    expect(o[10]).toBeCloseTo(0, 6); expect(o[999]).toBeCloseTo(0, 6); expect(o[1000]).toBeCloseTo(5, 4); expect(o[1999]).toBeCloseTo(5, 4); expect(o[2500]).toBeCloseTo(10, 4)
  })
  it('클록 줄: 트랜스포트 박에서 ÷8 ÷4 ÷2 ×2(기본) — 상승 간격 = 8·4·2·½박', () => {
    const { run } = setup([{ type: 'atelier' }], [])
    const t = run(BEAT * 16, [[0, 'c1'], [0, 'c2'], [0, 'c3'], [0, 'c4']]).map((x) => rises(x.L))
    const gap = (a: number[]) => a[1]! - a[0]!
    expect(gap(t[0]!)).toBe(BEAT * 8); expect(gap(t[1]!)).toBe(BEAT * 4); expect(gap(t[2]!)).toBe(BEAT * 2)
    expect(Math.abs(gap(t[3]!) - BEAT / 2)).toBeLessThanOrEqual(1)
    expect(t[3]!.length).toBeGreaterThanOrEqual(31)
  })
})

describe('gamme — 여덟 양자화', () => {
  const q = (v: number, params: Record<string, number> = {}) => { const { run } = setup([{ src: { outs: 1, fn: konst(v) } }, { type: 'gamme', params }], [[0, '0', 1, 'in1']]); return run(256, [[1, 'o1']])[0]!.L[200]! * 12 }
  it('C 장조(기본 ionian): 스케일 밖 음은 가장 가까운 스케일 음으로(같은 거리면 아래) · 안의 음은 그대로', () => {
    expect(q(1 / 12)).toBeCloseTo(0, 4) // C# → C(같은 거리 C/D 중 아래)
    expect(q(3 / 12)).toBeCloseTo(2, 4) // D# → D
    expect(q(6 / 12)).toBeCloseTo(5, 4) // F# → F
    expect(q(4.4 / 12)).toBeCloseTo(4, 4); expect(q(4.6 / 12)).toBeCloseTo(5, 4)
    expect(q(7 / 12)).toBeCloseTo(7, 4)
  })
  it('oct는 양자화 뒤 · off는 양자화 전 · 뿌리를 바꾸면 다른 음 · minor pent · chromatic', () => {
    expect(q(1 / 12, { oc1: 2 })).toBeCloseTo(24, 4)
    expect(q(0, { of1: 1 })).toBeCloseTo(0, 4); expect(q(0, { of1: 2 })).toBeCloseTo(2, 4)
    expect(q(1 / 12, { root: 1 })).toBeCloseTo(1, 4) // C# 장조: C#은 스케일 음
    expect(q(2 / 12, { sc: 11 })).toBeCloseTo(3, 4); expect(q(4 / 12, { sc: 11 })).toBeCloseTo(3, 4); expect(q(9 / 12, { sc: 11 })).toBeCloseTo(10, 4) // 마이너 펜타 C·E♭·F·G·B♭
    expect(q(6 / 12, { sc: 0 })).toBeCloseTo(6, 4)
  })
  it('trig가 꽂히면 상승 모서리에서만 새로 잡음', () => {
    const { run } = setup([{ src: { outs: 2, fn: (o, _c, f) => (o === 0 ? (f < 1000 ? 0 : 7 / 12) : f >= 2000 && f < 2050 ? 10 : 0) } }, { type: 'gamme' }], [[0, '0', 1, 'in1'], [0, '1', 1, 'tr1']])
    const o = run(3000, [[1, 'o1']])[0]!.L
    expect(o[1500]! * 12).toBeCloseTo(0, 4); expect(o[2500]! * 12).toBeCloseTo(7, 4)
  })
})

describe('qmod+ — 혼자 쓸 때', () => {
  it('stagger 켬: 칸마다 앞 칸보다 느림(lfo 상승 개수) · 끄면 모두 같은 속도', () => {
    const { run } = setup([{ type: 'qmodp', params: { rate: 40, ma: 4, mb: 4, spr: 0.1 } }], [])
    const t = run(SR, [[0, 'a1'], [0, 'a2'], [0, 'a8'], [0, 'b8']]).map((x) => rises(x.L).length)
    expect(t[0]!).toBeGreaterThan(t[1]!); expect(t[1]!).toBeGreaterThan(t[2]!); expect(t[2]!).toBeGreaterThan(t[3]!)
    expect(Math.abs(t[0]! - 40)).toBeLessThanOrEqual(1)
    const off = setup([{ type: 'qmodp', params: { rate: 40, ma: 4, mb: 4, stg: 0 } }], []).run(SR, [[0, 'a1'], [0, 'b8']]).map((x) => rises(x.L).length)
    expect(off[0]).toBe(off[1])
  })
  it('같은 씨앗 = 같은 출력 · 다른 씨앗 = 다른 랜덤 · 범위 안', () => {
    const a = setup([{ type: 'qmodp' }], []).run(SR / 4, [[0, 'a3']])[0]!.L, b = setup([{ type: 'qmodp' }], []).run(SR / 4, [[0, 'a3']])[0]!.L
    const c = setup([{ type: 'qmodp' }], [], { seed: 5 }).run(SR / 4, [[0, 'a3']])[0]!.L
    expect(same(a, b)).toBe(true); expect(same(a, c)).toBe(false)
    expect(Math.max(...a)).toBeLessThanOrEqual(5); expect(Math.min(...a)).toBeGreaterThanOrEqual(-5)
  })
})

describe('quatre — 네 매크로 곡선', () => {
  it('같은 매크로 위치에서 출력 = 곡선값(칸 50 · 점 8 직선) · cv가 위치를 옮김 · ±5V', () => {
    const pts: Record<string, number> = {}
    for (let j = 1; j <= 8; j++) pts[`p11_${j}`] = (j - 1) / 7 // 경사
    const { run } = setup([{ src: { outs: 1, fn: konst(5) } }, { type: 'quatre', params: { ...pts, m1: 0.3, m2: 0.3 } }], [[0, '0', 1, 'cv2']])
    const [o, o2] = run(256, [[1, 'o11'], [1, 'o21']])
    expect(o!.L[100]).toBeCloseTo(((15 + 0.5) / 50) * 10, 4) // 칸 15 가운데
    void o2
    const bip = setup([{ type: 'quatre', params: { ...pts, m1: 1, rng: 1 } }], []).run(256, [[0, 'o11']])[0]!.L
    expect(bip[100]).toBeCloseTo(((49.5 / 50) * 10) - 5, 4)
    const shifted = setup([{ src: { outs: 1, fn: konst(5) } }, { type: 'quatre', params: { ...pts, m1: 0.3 } }], [[0, '0', 1, 'cv1']]).run(256, [[1, 'o11']])[0]!.L
    expect(shifted[100]).toBeCloseTo(((40 + 0.5) / 50) * 10, 4) // 0.3 + 5V/10 = 0.8 → 칸 40
  })
  it('smooth: 딱딱한 게이트 모서리가 평균으로 무뎌짐(smooth 끔이면 0 또는 10)', () => {
    const gate: Record<string, number> = {}
    for (let j = 1; j <= 8; j++) gate[`p11_${j}`] = j >= 5 ? 1 : 0
    const at = (sm: number, m1: number) => setup([{ type: 'quatre', params: { ...gate, sm, m1 } }], []).run(256, [[0, 'o11']])[0]!.L[100]!
    const edge = 0.5 // 칸 25 근처가 오름
    const hard = [0.4, 0.45, 0.5, 0.55, 0.6].map((m) => at(0, m)), soft = [0.4, 0.45, 0.5, 0.55, 0.6].map((m) => at(5, m))
    void edge
    expect(soft.filter((v) => v > 0.5 && v < 9.5).length).toBeGreaterThan(hard.filter((v) => v > 0.5 && v < 9.5).length)
  })
})

describe('envoi — 공유 센드', () => {
  it('채널 하나만 센드를 낮추면 다른 채널의 센드는 그대로 · out = 채널 합 + 리턴×레벨(가운데 = 1, 위 = 2)', () => {
    const sp = (s2: number, ret: number) => setup([{ src: { outs: 3, fn: (o) => (o === 0 ? 1 : o === 1 ? 2 : 0.5) } }, { type: 'envoi', params: { s1: 0.5, s2, ret } }], [[0, '0', 1, 'in1'], [0, '1', 1, 'in2'], [0, '2', 1, 'ret']]).run(SR / 10, [[1, 'send'], [1, 'out']])
    const [a, ao] = sp(1, 0.5), [b, bo] = sp(0, 1)
    const end = SR / 10 - 1
    expect(a!.L[end]).toBeCloseTo(0.5 + 2, 3)
    expect(b!.L[end]).toBeCloseTo(0.5, 3) // 채널 2만 내림 — 채널 1 몫(0.5)은 그대로
    expect(ao!.L[end]).toBeCloseTo(3 + 0.5, 3); expect(bo!.L[end]).toBeCloseTo(3 + 1, 3)
  })
  it('12ms 디클릭: 센드가 곧바로 뛰지 않고 12ms 안에 거의 다다름', () => {
    const [s] = setup([{ src: { outs: 1, fn: konst(1) } }, { type: 'envoi', params: { s1: 1 } }], [[0, '0', 1, 'in1']]).run(SR / 10, [[1, 'send']])
    expect(s!.L[0]).toBeLessThan(0.1); expect(s!.L[Math.round(0.012 * SR)]).toBeGreaterThan(0.95)
  })
})
