/**
 * MUSIC-RACK 묶음 B 시험 — scie · frappe · nef · pli · presse · biais · foudre · ruban. 커널(rackKernel)을 직접 돌림(신호원 'src' + 정의에서 만든 엔진 표 —
 * music-rack-modules.test.ts와 같은 도우미). 측정은 매뉴얼·명세 대응표의 핵심 동작.
 */
import { describe, expect, it } from 'vitest'
import { rackDef } from '../model/music-rack-defs.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'

const SR = 48000, BL = 128
type Fn = (out: number, ch: number, frame: number) => number
type Spec = { type: string; params?: Record<string, number>; src?: { outs: number; ch?: number; fn: Fn }; sample?: string }
type Wire = [number, string, number, string, { atten?: number; offset?: number; slew?: number }?]

function setup(specs: Spec[], wires: Wire[], sample?: { rate: number; ch: Float32Array[]; len: number }) {
  const fns: (Fn | null)[] = specs.map((s) => s.src?.fn ?? null)
  let frame = 0
  const impls = { ...RACK_IMPLS, src: () => (io: any) => (io2: any, n: number) => { const s = specs[io.mi]!.src!; for (let o = 0; o < io2.outs.length; o++) { const sg = io2.outs[o]; sg.n = s.ch ?? 1; sg.st = false; for (let c = 0; c < sg.n; c++) { for (let i = 0; i < n; i++) sg.L[c][i] = fns[io.mi]!(o, c, frame + i); sg.R[c].set(sg.L[c].subarray(0, n)) } } } }
  const mods = specs.map((s, mi) => {
    if (s.src) return { id: `m${mi}`, type: 'src', bypass: false, p: [mi], names: ['mi'], nin: 0, nout: s.src.outs, con: [], outCon: [], bus: [], stIn: [], stOut: [], inIx: {}, outIx: {}, mi }
    const d = rackDef(s.type)!
    return {
      id: `m${mi}`, type: s.type, bypass: false, names: d.params.map((p) => p.id), p: d.params.map((p) => s.params?.[p.id] ?? p.def), nin: d.ins.length, nout: d.outs.length,
      con: d.ins.map((p) => wires.some((w) => w[2] === mi && w[3] === p.id)), outCon: d.outs.map((p) => wires.some((w) => w[0] === mi && w[1] === p.id)), bus: d.ins.map(() => 0),
      stIn: d.ins.map((p) => !!p.stereo), stOut: d.outs.map((p) => !!p.stereo), inIx: Object.fromEntries(d.ins.map((p, k) => [p.id, k])), outIx: Object.fromEntries(d.outs.map((p, k) => [p.id, k])), ...(s.sample ? { sample: s.sample } : {}),
    }
  })
  const outIdx = (mi: number, p: string) => (specs[mi]!.src ? Number(p) : rackDef(specs[mi]!.type)!.outs.findIndex((x) => x.id === p))
  const inIdx = (mi: number, p: string) => rackDef(specs[mi]!.type)!.ins.findIndex((x) => x.id === p)
  const cables = wires.map((w, k) => ({ id: `c${k}`, fm: w[0], fo: outIdx(w[0], w[1]), tm: w[2], ti: inIdx(w[2], w[3]), atten: w[4]?.atten ?? 1, offset: w[4]?.offset ?? 0, slew: w[4]?.slew ?? 0, shape: 0, back: false }))
  for (const c of cables) { if (c.fo < 0 || c.ti < 0) throw new Error(`단자 없음 ${JSON.stringify(c)}`) }
  const K = rackKernel(SR, impls as any)
  const order = specs.map((_, i) => i) // 신호원 먼저(시험 배치 순서 = 실행 순서)
  const r: any = K.build({ policy: 'chassis', mods, cables, order }, null, () => sample ?? null)
  // 신호원 구현이 자기 번호를 알도록
  r.mods.forEach((m: any, i: number) => { if (m.type === 'src') m.io.mi = i })
  const tL = new Float32Array(BL), tR = new Float32Array(BL)
  /** frames만큼 돌리고 [모듈, 단자, 채널] 출력(L·R)을 모음 */
  const run = (frames: number, taps: [number, string, number?][]) => {
    const got = taps.map(() => ({ L: new Float32Array(frames), R: new Float32Array(frames), n: 0 }))
    for (let f = 0; f < frames; f += BL) {
      const n = Math.min(BL, frames - f)
      K.process(r, tL, tR, 0, n, { beat0: 0, dBeat: 0, bpm: 120, frame0: frame })
      taps.forEach(([mi, p, ch], k) => { const s = r.mods[mi].outs[outIdx(mi, p)]; got[k]!.n = s.n; const c = Math.min(ch ?? 0, s.n - 1); got[k]!.L.set(s.L[c].subarray(0, n), f); got[k]!.R.set(s.R[c].subarray(0, n), f) })
      frame += n
    }
    return got
  }
  return { r, run, setParam: (mi: number, name: string, v: number) => { const m = r.mods[mi]; m.p[m.names.indexOf(name)] = v } }
}
const rms = (a: Float32Array, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i]! * a[i]!; return Math.sqrt(s / Math.max(1, to - from)) }
const same = (a: Float32Array, b: Float32Array) => a.every((x, i) => x === b[i])
/** 0을 지나는 횟수(밝기·음높이 대용) */
const zc = (a: Float32Array, from: number, to: number) => { let c = 0; for (let i = from + 1; i < to; i++) if ((a[i - 1]! <= 0) !== (a[i]! <= 0)) c++; return c }
const pulse = (at: number[], len = 48) => (_o: number, _c: number, f: number) => (at.some((t) => f >= t && f < t + len) ? 10 : 0)

/** 한 주파수의 크기(괴르첼) */
const mag = (a: Float32Array, f: number, from = 0, to = a.length) => { const w = (2 * Math.PI * f) / SR, c = 2 * Math.cos(w); let s1 = 0, s2 = 0; for (let i = from; i < to; i++) { const s0 = a[i]! + c * s1 - s2; s2 = s1; s1 = s0 } return Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / ((to - from) / 2) }
const sine = (hz: number[], amp = 2) => (_o: number, _c: number, f: number) => hz.reduce((s, h) => s + amp * Math.sin((2 * Math.PI * h * f) / SR), 0)
const imp = (at = 0, v = 5) => (_o: number, _c: number, f: number) => (f === at ? v : 0)

describe('biais — 주파수 이동(모든 부분음에 같은 Hz)', () => {
  it('300·600Hz 두 사인 + 100Hz → 400·700Hz(비율 유지인 피치 시프트라면 800) · 아래 옆띠는 눌림', () => {
    const { run } = setup([{ type: 'src', src: { outs: 1, fn: sine([300, 600]) } }, { type: 'biais', params: { shift: 100, bal: 0, mix: 1, dir: 1 } }], [[0, '0', 1, 'in']])
    const [o] = run(SR, [[1, 'out']]); const L = o!.L, a = 4800, b = SR
    expect(mag(L, 400, a, b)).toBeGreaterThan(1.5)
    expect(mag(L, 700, a, b)).toBeGreaterThan(1.5)
    expect(mag(L, 800, a, b)).toBeLessThan(0.05)
    expect(mag(L, 200, a, b)).toBeLessThan(0.15) // 아래 옆띠(300−100) 억제
    expect(mag(L, 300, a, b)).toBeLessThan(0.15) // 원래 음 없음
  })
  it('dir −1 = 아래로 · 가운데 = 링 변조(위아래 둘 다) · 0Hz = 그대로', () => {
    const go = (p: Record<string, number>) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: sine([500]) } }, { type: 'biais', params: { bal: 0, mix: 1, ...p } }], [[0, '0', 1, 'in']]); return run(SR / 2, [[1, 'out']])[0]!.L }
    const dn = go({ shift: 150, dir: -1 }); expect(mag(dn, 350, 4800)).toBeGreaterThan(1.5); expect(mag(dn, 650, 4800)).toBeLessThan(0.15)
    const ring = go({ shift: 150, dir: 0 }); expect(mag(ring, 350, 4800)).toBeGreaterThan(0.6); expect(mag(ring, 650, 4800)).toBeGreaterThan(0.6)
    const zero = go({ shift: 0, dir: 1 }); expect(mag(zero, 500, 4800)).toBeGreaterThan(1.5)
  })
})

describe('ruban — BBD 메아리(지연이 대역도 정함)', () => {
  const echo = (p: Record<string, number>, frames = SR) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: imp(0) } }, { type: 'ruban', params: { inst: 0, pp: 0, mix: 1, spread: 0, ...p } }], [[0, '0', 1, 'in']]); return run(frames, [[1, 'out']])[0]!.L }
  const peakAt = (a: Float32Array, from: number, to: number) => { let k = from, m = 0; for (let i = from; i < to; i++) if (Math.abs(a[i]!) > m) { m = Math.abs(a[i]!); k = i } return { k, m } }
  it('임펄스 → 첫 반복이 delay ms 위치(BBD 대역 필터 지연 몇 ms 안) · 피드백이면 둘째 반복', () => {
    const a = echo({ delay: 100, fb: 0.6 })
    const p1 = peakAt(a, 1000, 7200), p2 = peakAt(a, 7300, 12000)
    expect(Math.abs(p1.k - 4800)).toBeLessThan(48 * 2)
    expect(Math.abs(p2.k - 9600)).toBeLessThan(48 * 4)
    expect(p2.m).toBeGreaterThan(p1.m * 0.2)
    const none = echo({ delay: 100, fb: 0 }); expect(peakAt(none, 7300, 12000).m).toBeLessThan(p1.m * 0.01)
  })
  it('지연이 길수록 어두움(클록이 느려짐): 반복의 퍼짐(고역 손실) — 600ms가 20ms보다 넓게 번짐', () => {
    const spreadOf = (a: Float32Array, at: number) => { const { m } = peakAt(a, at - 2000, at + 2000); let w = 0; for (let i = at - 2000; i < at + 2000; i++) if (Math.abs(a[i]!) > m * 0.5) w++; return w }
    const short = echo({ delay: 20, fb: 0 }, 4800), long = echo({ delay: 600, fb: 0 }, SR)
    expect(spreadOf(long, Math.round(0.6 * SR))).toBeGreaterThan(spreadOf(short, Math.round(0.02 * SR)) * 4)
  })
})

describe('nef — 초기 반사 + 후기 그물 + freeze', () => {
  const tail = (p: Record<string, number>, frames: number, frz = false) => {
    const { run } = setup([{ type: 'src', src: { outs: 1, fn: imp(0, 5) } }, { type: 'src', src: { outs: 1, fn: () => (frz ? 10 : 0) } }, { type: 'nef', params: { mix: 1, ...p } }], [[0, '0', 2, 'in'], [1, '0', 2, 'frz']])
    return run(frames, [[2, 'out']])[0]!
  }
  it('임펄스 → 7ms쯤 초기 반사 → 그 뒤 꼬리 에너지 · time 4s가 0.3s보다 1초 뒤에 훨씬 큼', () => {
    const a = tail({ time: 4 }, SR * 2)
    expect(rms(a.L, 0, 300)).toBeLessThan(1e-6) // 반사 전 조용(젖은 소리만)
    expect(Math.max(...a.L.subarray(330, 400).map(Math.abs))).toBeGreaterThan(0.5) // 7ms 갈래
    const b = tail({ time: 0.3 }, SR * 2)
    expect(rms(a.L, SR, SR + 4800)).toBeGreaterThan(rms(b.L, SR, SR + 4800) * 20)
    expect(rms(a.L, SR, SR + 4800)).toBeGreaterThan(1e-4)
  })
  it('freeze: 꼬리가 줄지 않고 유지(입력은 막음)', () => {
    const { run, setParam } = setup([{ type: 'src', src: { outs: 1, fn: imp(0, 5) } }, { type: 'nef', params: { mix: 1, time: 0.5 } }], [[0, '0', 1, 'in']])
    run(2400, [[1, 'out']]) // 50ms 쌓음
    setParam(1, 'frz', 1)
    const [o] = run(SR * 2, [[1, 'out']])
    const e1 = rms(o!.L, 4800, 9600), e2 = rms(o!.L, SR * 2 - 4800, SR * 2)
    expect(e1).toBeGreaterThan(1e-3); expect(e2).toBeGreaterThan(e1 * 0.5)
    const { run: run2 } = setup([{ type: 'src', src: { outs: 1, fn: imp(0, 5) } }, { type: 'nef', params: { mix: 1, time: 0.5 } }], [[0, '0', 1, 'in']])
    const [p] = run2(SR * 2 + 2400, [[1, 'out']])
    expect(rms(p!.L, SR * 2 - 2400, SR * 2 + 2400)).toBeLessThan(e2 * 0.01) // 안 얼리면 사라짐
  })
})

describe('pli — 비대칭 접힘', () => {
  const shape = (p: Record<string, number>, hz = 200) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: sine([hz], 3) } }, { type: 'pli', params: { mix: 1, ...p } }], [[0, '0', 1, 'in']]); return run(SR / 2, [[1, 'out']])[0]! }
  it('bias 0 = 대칭(짝수 고조파 거의 없음) · bias 0.8 = 2배음이 생김 · 드라이브가 홀수 배음을 키움', () => {
    const sym = shape({ drive: 0.6, bias: 0 }), asym = shape({ drive: 0.3, bias: 0.8 }), sym3 = shape({ drive: 0.3, bias: 0 })
    const a = 4800, b = SR / 2
    expect(mag(sym.L, 400, a, b)).toBeLessThan(mag(sym.L, 200, a, b) * 0.01)
    expect(mag(sym3.L, 400, a, b)).toBeLessThan(mag(sym3.L, 200, a, b) * 0.01)
    expect(mag(asym.L, 400, a, b)).toBeGreaterThan(mag(asym.L, 200, a, b) * 0.05)
    const soft = shape({ drive: 0, bias: 0 })
    expect(mag(sym.L, 600, a, b) / mag(sym.L, 200, a, b)).toBeGreaterThan((mag(soft.L, 600, a, b) / mag(soft.L, 200, a, b)) * 4) // 사각에 가까워짐(최대 1/3) vs 거의 사인
  })
  it('spread: 오른쪽은 반대 bias → 좌우 파형이 거울(양·음 비대칭이 뒤집힘) · 5V 천장', () => {
    const s = shape({ drive: 0.3, bias: 0.7, spread: 1 }) // 드라이브를 끝까지 올리면 직류 제거 뒤 천장에서 양쪽이 같이 잘려 비대칭이 숨음
    const a = 4800
    let lp = 0, ln = 0, rp = 0, rn = 0
    for (let i = a; i < s.L.length; i++) { lp = Math.max(lp, s.L[i]!); ln = Math.min(ln, s.L[i]!); rp = Math.max(rp, s.R[i]!); rn = Math.min(rn, s.R[i]!) }
    expect(Math.abs(lp + ln)).toBeGreaterThan(0.2) // 왼쪽 비대칭
    expect(lp).toBeCloseTo(-rn, 1); expect(ln).toBeCloseTo(-rp, 1) // 오른쪽은 거울
    expect(Math.max(lp, rp, -ln, -rn)).toBeLessThanOrEqual(5)
  })
})

describe('presse — 세 대역', () => {
  const bands = (p: Record<string, number>) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: sine([80, 800, 8000], 1) } }, { type: 'presse', params: { amount: 0, ...p } }], [[0, '0', 1, 'in']]); return run(SR / 2, [[1, 'out']])[0]!.L }
  it('세 기준음을 따로 넣고: 중역 +12dB는 800Hz만 약 4배 · 저·고는 그대로 · 고역 끄기 = 고역 그대로 지나감', () => {
    const flat = bands({}), mid = bands({ g2: 12 })
    const a = 9600, b = SR / 2
    for (const f of [80, 800, 8000]) expect(mag(flat, f, a, b)).toBeGreaterThan(0.7) // 합쳐도 거의 평탄
    expect(mag(mid, 800, a, b) / mag(flat, 800, a, b)).toBeGreaterThan(3); expect(mag(mid, 800, a, b) / mag(flat, 800, a, b)).toBeLessThan(4.6)
    expect(mag(mid, 80, a, b) / mag(flat, 80, a, b)).toBeLessThan(1.2)
    expect(mag(mid, 8000, a, b) / mag(flat, 8000, a, b)).toBeLessThan(1.2)
    const lowCut = bands({ g1: -24 })
    expect(mag(lowCut, 80, a, b)).toBeLessThan(mag(flat, 80, a, b) * 0.15)
    expect(mag(lowCut, 8000, a, b) / mag(flat, 8000, a, b)).toBeGreaterThan(0.85)
  })
  it('amount: 큰 대역만 눌림(문턱 위) — 작은 대역은 그대로', () => {
    const go = (amount: number) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: (_o, _c, f) => 4 * Math.sin((2 * Math.PI * 80 * f) / SR) + 0.1 * Math.sin((2 * Math.PI * 8000 * f) / SR) } }, { type: 'presse', params: { amount } }], [[0, '0', 1, 'in']]); return run(SR / 2, [[1, 'out']])[0]!.L }
    const off = go(0), on = go(1)
    expect(mag(on, 80, 9600) / mag(off, 80, 9600)).toBeLessThan(0.7)
    expect(mag(on, 8000, 9600) / mag(off, 8000, 9600)).toBeGreaterThan(0.95)
  })
})

describe('foudre — 두 SVF · 라우팅 넷 · 스스로 울림', () => {
  const noise = (_o: number, _c: number, f: number) => { let x = (f * 2654435761) >>> 0; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) / 4294967296 - 0.5) * 4 }
  it('같은 잡음에 라우팅마다 출력이 다름(série 저역 · meute 고역 섞임)', () => {
    const outs = [0, 1, 2, 3].map((route) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: noise } }, { type: 'foudre', params: { route, cut: 800, res: 0.3 } }], [[0, '0', 1, 'in']]); return run(SR / 4, [[1, 'out']])[0]!.L })
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { let d = 0; for (let k = 0; k < outs[i]!.length; k++) d += Math.abs(outs[i]![k]! - outs[j]![k]!); expect(d / outs[i]!.length).toBeGreaterThan(0.05) }
    expect(zc(outs[2]!, 0, outs[2]!.length)).toBeGreaterThan(zc(outs[0]!, 0, outs[0]!.length) * 2) // 고역이 섞인 meute가 더 밝음
  })
  it('boucle·공진 1: 입력이 없어도 스스로 울려 1초 뒤에도 소리 · 공진 0.3이면 조용', () => {
    const go = (res: number) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: () => 0 } }, { type: 'foudre', params: { route: 3, res, cut: 500 } }], [[0, '0', 1, 'in']]); return run(SR, [[1, 'out']])[0]!.L }
    const self = go(1), calm = go(0.3)
    expect(rms(self, SR - 4800, SR)).toBeGreaterThan(0.3)
    expect(rms(calm, SR - 4800, SR)).toBeLessThan(1e-3)
    expect(Math.max(...self.map(Math.abs))).toBeLessThanOrEqual(5) // 드라이브가 묶음
  })
})

describe('scie — 톱니 떼', () => {
  const st = (p: Record<string, number>, pitches: number[] = [0]) => { const { run } = setup([{ type: 'src', src: { outs: 1, ch: pitches.length, fn: (_o, c) => pitches[c]! } }, { type: 'scie', params: p }], [[0, '0', 1, 'vo']]); return run(SR, [[1, 'out', 0], [1, 'out', 1]]) }
  it('보이스 1 = 깨끗한 261.6Hz 주기 · 7보이스·디튠 = 주기 상관이 무너짐(퍼짐) · width 0이면 L = R', () => {
    const one = st({ voices: 1, detune: 0, width: 0 })[0]!, many = st({ voices: 7, detune: 60, width: 0 })[0]!
    const lag = Math.round((20 * SR) / 261.6256) // 20주기 뒤
    const corr = (a: Float32Array) => { let s = 0, e = 0; for (let i = SR / 2; i < SR / 2 + 20000; i++) { s += a[i]! * a[i + lag]!; e += a[i]! * a[i]! } return s / e }
    expect(corr(one.L)).toBeGreaterThan(0.95)
    expect(corr(many.L)).toBeLessThan(0.7)
    expect(same(many.L, many.R)).toBe(true)
    const wide = st({ voices: 7, detune: 60, width: 1 })[0]!
    expect(same(wide.L, wide.R)).toBe(false)
    expect(rms(many.L, SR / 2)).toBeGreaterThan(rms(one.L, SR / 2) * 0.6) // 레벨이 보이스 수에 크게 휘지 않음
    expect(rms(many.L, SR / 2)).toBeLessThan(rms(one.L, SR / 2) * 1.6)
  })
  it('폴리: 피치 케이블 두 채널 = 두 노트가 독립(C4·C5 — 채널마다 자기 주기)', () => {
    const [a, b] = st({ voices: 1, detune: 0, width: 0 }, [0, 1])
    expect(Math.abs(zc(a!.L, 0, SR) / 2 - 261.6)).toBeLessThan(3)
    expect(Math.abs(zc(b!.L, 0, SR) / 2 - 523.3)).toBeLessThan(4)
  })
})

describe('frappe — 모달 공진', () => {
  const hit = (p: Record<string, number>, frames = SR) => { const { run } = setup([{ type: 'src', src: { outs: 1, fn: pulse([0], 48) } }, { type: 'frappe', params: { bend: 0, noiz: 0, matr: 0, pos: 0, ...p } }], [[0, '0', 1, 'trig']]); return run(frames, [[1, 'out']])[0]!.L }
  it('막대(rod)는 2.756배 모드 · 원형 막(drum)은 1.594배 모드 — 형상마다 모드 비가 다름', () => {
    const f = 200, rod = hit({ body: 7, pitch: f, decay: 1 }), drum = hit({ body: 4, pitch: f, decay: 1 })
    const a = 480, b = SR / 4
    expect(mag(rod, f * 2.756, a, b)).toBeGreaterThan(mag(rod, f * 1.594, a, b) * 5)
    expect(mag(drum, f * 1.594, a, b)).toBeGreaterThan(mag(drum, f * 2.756, a, b) * 5)
    expect(mag(rod, f, a, b)).toBeGreaterThan(0.01)
  })
  it('decay가 길수록 오래 · 트리거가 없으면 무음 · 외부 오디오가 공진기를 울림', () => {
    const shortD = hit({ decay: 0.1 }), longD = hit({ decay: 2 })
    expect(rms(longD, SR / 2, SR)).toBeGreaterThan(rms(shortD, SR / 2, SR) * 100)
    const { run } = setup([{ type: 'src', src: { outs: 1, fn: () => 0 } }, { type: 'frappe', params: {} }], [[0, '0', 1, 'trig']])
    expect(rms(run(SR / 4, [[1, 'out']])[0]!.L)).toBe(0)
    const { run: r2 } = setup([{ type: 'src', src: { outs: 1, fn: sine([110], 2) } }, { type: 'frappe', params: { pitch: 110, decay: 1, body: 7 } }], [[0, '0', 1, 'in']])
    expect(rms(r2(SR / 2, [[1, 'out']])[0]!.L, SR / 4)).toBeGreaterThan(0.05)
  })
})
