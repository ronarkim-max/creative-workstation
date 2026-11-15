/**
 * MUSIC-RACK 모듈 시험 — fracas(CH-03) · coupe(CH-02) · qmod · tresse. 커널(rackKernel)을 직접 돌림:
 * 시험 전용 신호원 'src'(값을 함수로 정함)를 RACK_IMPLS 옆에 넣고, 엔진 표는 정의(music-rack-defs)에서 직접 만든다.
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
/** 소리가 처음 기준 아래로 떨어지는 표본(길이) */
const decayLen = (a: Float32Array, th = 0.05) => { let last = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i]!) > th) last = i; return last }
/** 0을 지나는 횟수(밝기·음높이 대용) */
const zc = (a: Float32Array, from: number, to: number) => { let c = 0; for (let i = from + 1; i < to; i++) if ((a[i - 1]! <= 0) !== (a[i]! <= 0)) c++; return c }
const pulse = (at: number[], len = 48) => (_o: number, _c: number, f: number) => (at.some((t) => f >= t && f < t + len) ? 10 : 0)

describe('fracas — 네 FM 북(CH-03)', () => {
  it('같은 클록에서 트리거를 따로 넣으면 네 출력이 독립 — 한 보이스의 트리거·cv가 다른 출력을 바꾸지 않음', () => {
    const fn: Fn = (o, _c, f) => { const at = [[0], [4800], [9600], [14400]][o]!; return at.some((t) => f >= t && f < t + 48) ? 10 : 0 }
    const wires: Wire[] = [[0, '0', 1, 'tr1'], [0, '1', 1, 'tr2'], [0, '2', 1, 'tr3'], [0, '3', 1, 'tr4']]
    const a = setup([{ type: 'src', src: { outs: 4, fn } }, { type: 'fracas' }], wires).run(24000, [[1, 'o1'], [1, 'o2'], [1, 'o3'], [1, 'o4'], [1, 'to2']])
    // 보이스 k는 자기 트리거 전까지 조용
    expect(rms(a[1]!.L, 0, 4800)).toBe(0); expect(rms(a[2]!.L, 0, 9600)).toBe(0); expect(rms(a[3]!.L, 0, 14400)).toBe(0)
    for (const k of [0, 1, 2, 3]) expect(rms(a[k]!.L)).toBeGreaterThan(0.05)
    expect(a[4]!.L[4800]).toBe(10) // 트리거 출력 = 받은 트리거
    // 보이스 2 트리거를 빼고, 보이스 2에 cv 라우팅을 걸어도 1·3·4 출력은 바이트까지 같음
    const fn2: Fn = (o, c, f) => (o === 1 ? 0 : o === 4 ? 5 : fn(o, c, f))
    const b = setup([{ type: 'src', src: { outs: 5, fn: fn2 } }, { type: 'fracas', params: { rt1: 2 * 12 - 12 + 1 + 5, ra1: 1 } }], [...wires, [0, '4', 1, 'cv1']]).run(24000, [[1, 'o1'], [1, 'o2'], [1, 'o3'], [1, 'o4']])
    expect(rms(b[1]!.L)).toBe(0)
    for (const k of [0, 2, 3]) expect(same(a[k]!.L, b[k]!.L)).toBe(true)
  })
  it('피드백·두 감쇠(amp·FM)만 바꾸면 길이·스펙트럼이 바뀜 · 라우터 cv가 대상 값을 움직임', () => {
    const go = (params: Record<string, number>) => setup([{ type: 'src', src: { outs: 1, fn: pulse([0]) } }, { type: 'fracas', params: { b1: 0, ...params } }], [[0, '0', 1, 'tr1']]).run(48000, [[1, 'o1']])[0]!.L
    const base = go({}), longer = go({ ad1: 0.08 }), fbOn = go({ fb1: 0.95, ix1: 0, fd1: 2 }), fbOff = go({ fb1: 0, ix1: 0, fd1: 2 }), fmLong = go({ fd1: 1, ix1: 8 })
    expect(decayLen(base)).toBeGreaterThan(decayLen(longer) * 2) // amp 감쇠만 줄이면 짧아짐
    // 인덱스 0이어도 피드백은 모듈레이터만 바꿈 → 캐리어 영향 없음; 인덱스가 있어야 들림
    expect(same(fbOn, fbOff)).toBe(true)
    const fbA = go({ fb1: 0.95, ix1: 4, fd1: 2 }), fbB = go({ fb1: 0, ix1: 4, fd1: 2 })
    expect(zc(fbA, 0, 4800)).not.toBe(zc(fbB, 0, 4800))
    expect(zc(fmLong, 2400, 9600)).toBeGreaterThan(zc(base, 2400, 9600)) // FM 감쇠를 늘리면 뒤쪽까지 밝음(0 지남이 많음)
    // 라우터: 보이스 1 pitch(hz1, 번호 6)에 +5V × 1 → 음이 높아짐
    const routed = setup([{ type: 'src', src: { outs: 2, fn: (o, c, f) => (o === 0 ? pulse([0])(o, c, f) : 5) } }, { type: 'fracas', params: { b1: 0, ix1: 0, rt1: 6, ra1: 0.5 } }], [[0, '0', 1, 'tr1'], [0, '1', 1, 'cv1']]).run(9600, [[1, 'o1']])[0]!.L
    const plain = go({ ix1: 0 })
    expect(zc(routed, 0, 4800)).toBeGreaterThan(zc(plain, 0, 4800) * 3)
  })
  it('bend: + 는 높게 시작해 내려오고 − 는 낮게 시작해 올라옴 · 폴리 트리거 = 채널마다 독립', () => {
    const go = (b: number) => setup([{ type: 'src', src: { outs: 1, fn: pulse([0]) } }, { type: 'fracas', params: { b1: b, tm1: 0.05, ix1: 0, hz1: 200, ad1: 2 } }], [[0, '0', 1, 'tr1']]).run(24000, [[1, 'o1']])[0]!.L
    const up = go(1), dn = go(-1)
    expect(zc(up, 0, 2400)).toBeGreaterThan(zc(up, 19200, 21600))
    expect(zc(dn, 0, 2400)).toBeLessThan(zc(dn, 19200, 21600))
    const poly = setup([{ type: 'src', src: { outs: 1, ch: 2, fn: (_o, c, f) => (c === 0 ? pulse([0])(0, 0, f) : 0) } }, { type: 'fracas' }], [[0, '0', 1, 'tr1']]).run(9600, [[1, 'o1', 0], [1, 'o1', 1]])
    expect(poly[0]!.n).toBe(2)
    expect(rms(poly[0]!.L)).toBeGreaterThan(0.05); expect(rms(poly[1]!.L)).toBe(0)
  })
})

describe('coupe — 여덟 헤드(CH-02)', () => {
  // 비대칭 램프: 왼 0→1, 오 1→0 (위치를 값으로 읽음)
  const LEN = 48000
  const ramp = { rate: SR, len: LEN, ch: [Float32Array.from({ length: LEN }, (_, i) => i / LEN), Float32Array.from({ length: LEN }, (_, i) => 1 - i / LEN)] }
  const P = (o: Record<string, number>) => ({ xf: 0, ...o })
  it('헤드 트리거: 구간 경계 · 역방향 · 속도 · 팬 · 반복 후 멈춤', () => {
    const r = setup([{ type: 'src', src: { outs: 2, fn: (o, _c, f) => (o === 0 ? pulse([0])(0, 0, f) : pulse([0])(0, 0, f)) } }, { type: 'coupe', sample: 's', params: P({ s1: 0.25, e1: 0.5, s2: 0.5, e2: 0.75, dr2: 1, sp2: 2, pn2: -1 }) }], [[0, '0', 1, 'tr1'], [0, '1', 1, 'tr2']], ramp).run(24000, [[1, 'h1'], [1, 'h2']])
    const h1 = r[0]!.L, h2L = r[1]!.L, h2R = r[1]!.R
    // 헤드 1: 0.25부터 앞으로(×5V, 가운데 팬 → 왼 = 값×5×cos(π/4)·√2 = 값×5)
    expect(h1[0]!).toBeCloseTo(0.25 * 5, 3); expect(h1[1000]!).toBeCloseTo(((12000 + 1000) / LEN) * 5, 3)
    expect(h1[11999]!).toBeGreaterThan(2.4); expect(h1[12001]!).toBe(0) // 구간 끝(12000표본)에서 멈춤(반복 1)
    // 헤드 2: 역방향·2배 속도·왼쪽 끝 팬 → 오른쪽은 0, 왼쪽은 0.75에서 내려감
    expect(h2R.every((x) => Math.abs(x) < 1e-6)).toBe(true)
    expect(h2L[0]!).toBeCloseTo(((36000 - 1) / LEN) * 5 * Math.SQRT2, 2)
    expect(h2L[1000]!).toBeLessThan(h2L[0]!)
    expect(h2L[5990]!).toBeGreaterThan(0); expect(h2L[6010]!).toBe(0) // 12000표본 구간을 2배 → 6000
  })
  it('체인: 게이트로 켜진 첫 헤드부터 → 반복을 마치면 다음 켜진 헤드 · 꺼진 헤드는 건너뜀 · 게이트가 꺼지면 멈춤', () => {
    const off = Object.fromEntries([3, 4, 5, 6, 7, 8].map((k) => [`on${k}`, 0]))
    const gate = (_o: number, _c: number, f: number) => (f < 20000 ? 10 : 0)
    const r = setup([{ type: 'src', src: { outs: 1, fn: gate } }, { type: 'coupe', sample: 's', params: P({ ...off, s1: 0, e1: 0.05, rp1: 2, s2: 0.5, e2: 0.55 }) }], [[0, '0', 1, 'gate']], ramp).run(24000, [[1, 'chain']])[0]!.L
    // 헤드 1(0..2400) 두 번 → 4800에서 헤드 2(24000..26400)로 → 7200에서 다시 헤드 1(켜진 다음 = 1)
    expect(r[100]!).toBeCloseTo((100 / LEN) * 5, 3)
    expect(r[2400 + 100]!).toBeCloseTo((100 / LEN) * 5, 3) // 두 번째 반복
    expect(r[4800 + 100]!).toBeCloseTo(((24000 + 100) / LEN) * 5, 3)
    expect(r[7200 + 100]!).toBeCloseTo((100 / LEN) * 5, 3)
    expect(rms(r, 20100, 24000)).toBe(0) // 게이트 꺼짐 = 멈춤(추정 동작)
  })
  it('clk = 다음 헤드로 바로 · 속도 0 = 멈춤 · 샘플 없으면 무음 · 크로스페이드는 시작에서 0부터 오름', () => {
    const fn = (o: number, _c: number, f: number) => (o === 0 ? 10 : pulse([1000])(0, 0, f))
    const r = setup([{ type: 'src', src: { outs: 2, fn } }, { type: 'coupe', sample: 's', params: P({ s1: 0, e1: 0.5, s2: 0.5, e2: 1, sp3: 0 }) }], [[0, '0', 1, 'gate'], [0, '1', 1, 'clk']], ramp).run(2000, [[1, 'chain']])[0]!.L
    expect(r[999]!).toBeCloseTo((999 / LEN) * 5, 3); expect(r[1001]!).toBeCloseTo(((24000 + 1) / LEN) * 5, 2)
    const frozen = setup([{ type: 'src', src: { outs: 1, fn: pulse([0]) } }, { type: 'coupe', sample: 's', params: P({ sp1: 0 }) }], [[0, '0', 1, 'tr1']], ramp).run(500, [[1, 'h1']])[0]!.L
    expect(frozen[10]!).toBe(frozen[400]!); expect(frozen[10]!).toBe(0) // 시작 위치 0의 값
    const none = setup([{ type: 'src', src: { outs: 1, fn: pulse([0]) } }, { type: 'coupe' }], [[0, '0', 1, 'tr1']]).run(500, [[1, 'h1']])[0]!.L
    expect(rms(none)).toBe(0)
    const xf = setup([{ type: 'src', src: { outs: 1, fn: pulse([0]) } }, { type: 'coupe', sample: 's', params: { s1: 0.5, e1: 0.75, xf: 4 } }], [[0, '0', 1, 'tr1']], ramp).run(1000, [[1, 'h1']])[0]!.L
    expect(Math.abs(xf[0]!)).toBeLessThan(0.05); expect(xf[400]!).toBeCloseTo(((24000 + 400) / LEN) * 5, 2) // 4ms = 192표본 뒤 원래 값
  })
})

describe('qmod — 열여섯 조절기', () => {
  it('행마다 다른 속도 · 범위 lo..hi · 같은 시드 = 같은 출력 · trig 입력이 위상을 0으로', () => {
    const mk = (fn?: Fn) => setup(fn ? [{ type: 'src', src: { outs: 1, fn } }, { type: 'qmod', params: { ma: 1, rate: 10, r2: 4, alo1: 0, ahi1: 2 } }] : [{ type: 'qmod', params: { ma: 1, rate: 10, r2: 4, alo1: 0, ahi1: 2 } }], fn ? [[0, '0', 1, 'trig']] : [])
    const q = mk().run(48000, [[0, 'a1'], [0, 'a2'], [0, 'b1']])
    const a1 = q[0]!.L, a2 = q[1]!.L
    const peaks = (x: Float32Array) => { let c = 0; for (let i = 1; i < x.length - 1; i++) if (x[i]! > x[i - 1]! && x[i]! >= x[i + 1]!) c++; return c }
    expect(peaks(a1)).toBe(10); expect(peaks(a2)).toBe(40) // 1초에 10Hz · 40Hz
    expect(Math.max(...a1)).toBeLessThanOrEqual(2); expect(Math.min(...a1)).toBeGreaterThanOrEqual(0); expect(Math.max(...a1)).toBeGreaterThan(1.99)
    expect(q[2]!.L[0]!).not.toBeCloseTo(a1[0]!, 3) // b는 1/4주기 늦음(추정)
    // smo(기본) — 같은 시드(같은 모듈 ID)면 같은 출력
    const s1 = setup([{ type: 'qmod' }], []).run(9600, [[0, 'a3']])[0]!.L, s2 = setup([{ type: 'qmod' }], []).run(9600, [[0, 'a3']])[0]!.L
    expect(same(s1, s2)).toBe(true)
    // trig: 10000에서 리셋하면 그 뒤 = 처음부터의 모양
    const t = mk(pulse([10000])).run(20000, [[1, 'a1']])[0]!.L
    for (const k of [1, 500, 3000]) expect(t[10000 + k]!).toBeCloseTo(a1[k]!, 4)
  })
  it('방식: s+h 계단 · trg 1ms 펄스 · gat 반 주기 · tsh는 trig 입력마다만 바뀜', () => {
    const q = setup([{ type: 'qmod', params: { rate: 10, ma: 2, mb: 3 } }], []).run(48000, [[0, 'a1'], [0, 'b1']])
    const sh = q[0]!.L, trg = q[1]!.L
    let changes = 0; for (let i = 1; i < sh.length; i++) if (sh[i] !== sh[i - 1]) changes++
    expect(changes).toBe(10)
    const hi = [...trg].filter((x) => x === 5).length
    expect(hi).toBeGreaterThan(10 * 40); expect(hi).toBeLessThan(10 * 56) // 10번 × 약 48표본
    const g = setup([{ type: 'qmod', params: { rate: 10, ma: 4 } }], []).run(4800, [[0, 'a1']])[0]!.L
    expect(g[100]!).toBe(5); expect(g[2500]!).toBe(0)
    const tsh = setup([{ type: 'src', src: { outs: 1, fn: pulse([20000]) } }, { type: 'qmod', params: { rate: 10, ma: 5 } }], [[0, '0', 1, 'trig']]).run(40000, [[1, 'a1']])[0]!.L
    let tc = 0; for (let i = 1; i < tsh.length; i++) if (tsh[i] !== tsh[i - 1]) tc++
    expect(tc).toBe(1)
  })
})

describe('tresse — 방 믹서', () => {
  const tone: Fn = (o, _c, f) => (o === 0 ? 4 : 2) * Math.sin((2 * Math.PI * 440 * f) / SR)
  const mk = (params: Record<string, number>, frames = 4800) => setup([{ type: 'src', src: { outs: 2, fn: tone } }, { type: 'tresse', params: { lim: 0, ...params } }], [[0, '0', 1, 'in1'], [0, '1', 1, 'in2']]).run(frames, [[1, 'out']])[0]!
  it('점을 옮기면 레벨·좌우가 바뀜(35px에서 반) · 뮤트 · 솔로', () => {
    const solo1 = { so1: 1, f1: 1 }
    const near = mk({ ...solo1, x1: 100, y1: 100 }), half = mk({ ...solo1, x1: 100, y1: 135 }), right = mk({ ...solo1, x1: 160, y1: 100 })
    expect(rms(half.L, 2400) / rms(near.L, 2400)).toBeCloseTo(0.5, 2)
    expect(rms(right.R, 2400)).toBeGreaterThan(rms(right.L, 2400) * 2)
    expect(rms(near.L, 2400)).toBeCloseTo(rms(near.R, 2400), 3)
    const muted = mk({ ...solo1, mu1: 1 })
    expect(rms(muted.L, 2400)).toBe(0)
    const both = mk({ f1: 1, f2: 1, x1: 100, y1: 100, x2: 100, y2: 100 }), only2 = mk({ f2: 1, so2: 1, x2: 100, y2: 100 })
    expect(rms(both.L, 2400)).toBeCloseTo(rms(only2.L, 2400) * 3, 1) // 4 + 2 진폭 = 6, 솔로 2만 = 2
  })
  it('레벨 변화는 12ms에 걸쳐 · 한계기 천장 4.83V', () => {
    const s = setup([{ type: 'src', src: { outs: 1, fn: () => 4 } }, { type: 'tresse', params: { lim: 0, so1: 1, f1: 1, x1: 100, y1: 100 } }], [[0, '0', 1, 'in1']])
    s.run(2400, [[1, 'out']])
    s.setParam(1, 'f1', 0)
    const o = s.run(2400, [[1, 'out']])[0]!.L
    expect(o[0]!).toBeGreaterThan(3) // 바로 0이 아님
    expect(o[300]!).toBeGreaterThan(0.1) // 6ms 뒤에도 남음
    expect(o[700]!).toBeLessThan(0.3) // 12ms 넘어 거의 0
    const loud = setup([{ type: 'src', src: { outs: 1, fn: (_o, _c, f) => 20 * Math.sin((2 * Math.PI * 100 * f) / SR) } }, { type: 'tresse', params: { so1: 1, f1: 1, x1: 100, y1: 100 } }], [[0, '0', 1, 'in1']]).run(9600, [[1, 'out']])[0]!
    expect(Math.max(...loud.L.map(Math.abs))).toBeLessThanOrEqual(4.83 + 1e-6)
    expect(Math.max(...loud.L.map(Math.abs))).toBeGreaterThan(4.5)
  })
})
