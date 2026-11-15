/** MUSIC-RACK: ton·vanne을 매뉴얼 절 그대로 확인(엔진 커널을 직접 — 출력 단자 샘플) */
import { describe, expect, it } from 'vitest'
import { rackDefaults, type MusicRack, type RackModule } from '../model/music-rack.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { engineRack } from './music-graph.ts'

const SR = 48000
const mod = (id: string, type: string, params: Record<string, number> = {}): RackModule => ({ id, type, row: 1, x: 0, bypass: false, params: { ...rackDefaults(type), ...params } })
function run(rack: MusicRack, frames: number, notes: { at: number; p: number; off?: number }[] = []) {
  const K = rackKernel(SR, RACK_IMPLS), g = engineRack(rack), r = K.build(g, null, () => null)
  const L = new Float32Array(frames), R = new Float32Array(frames), tr = { beat0: 0, dBeat: 120 / (60 * SR), bpm: 120, frame0: 0 }
  const taps: Record<string, Float32Array> = {}
  for (const k of ['sine', 'tri', 'saw', 'pulse', 'sum']) taps[k] = new Float32Array(frames)
  for (let f = 0; f < frames; f += 128) {
    for (const n of notes) { if (n.at >= f && n.at < f + 128) K.noteOn(r, 1, n.p, 1); if (n.off !== undefined && n.off >= f && n.off < f + 128) K.noteOff(r, 1) }
    const n = Math.min(128, frames - f)
    tr.beat0 = (f * 120) / (60 * SR)
    K.process(r, L, R, f, n, tr)
    const ton = (r as unknown as { mods: { type: string; outs: { L: Float32Array[] }[] }[] }).mods.find((m) => m.type === 'ton')
    if (ton) ['sine', 'tri', 'saw', 'pulse', 'sum'].forEach((k, i) => taps[k]!.set(ton.outs[i]!.L[0]!.subarray(0, n), f))
  }
  return { L, R, taps }
}
const zc = (a: Float32Array, from: number, to: number) => { let c = 0; for (let i = from + 1; i < to; i++) if (a[i - 1]! < 0 && a[i]! >= 0) c++; return c }

describe('ton(매뉴얼: tune −120..+24 · 0반음 = C4 · 피치 1V/oct · 아래로 노멀 · 파형별 단자 · 합계)', () => {
  it('0V·0반음 = 261.6Hz · 파형마다 따로 튜닝(+12 = 두 배) · 네 파형이 각자 단자로 동시에', () => {
    const rack: MusicRack = { policy: 'grid', modules: [mod('t', 'ton', { t3: 12 })], cables: [] }
    const { taps } = run(rack, SR)
    expect(zc(taps.sine!, 0, SR)).toBeGreaterThanOrEqual(260); expect(zc(taps.sine!, 0, SR)).toBeLessThanOrEqual(263)
    expect(zc(taps.saw!, 0, SR)).toBeGreaterThanOrEqual(521); expect(zc(taps.saw!, 0, SR)).toBeLessThanOrEqual(525)
    for (const k of ['tri', 'pulse', 'sum']) expect(Math.max(...taps[k]!.subarray(SR / 2))).toBeGreaterThan(1)
  })
  it('−120반음 ≈ 0.25Hz(바닥) · +24 ≈ 1046Hz(꼭대기)', () => {
    const { taps } = run({ policy: 'grid', modules: [mod('t', 'ton', { t1: 24 })], cables: [] }, SR)
    expect(Math.abs(zc(taps.sine!, 0, SR) - 1046)).toBeLessThanOrEqual(2)
    const low = run({ policy: 'grid', modules: [mod('t', 'ton', { t1: -120 })], cables: [] }, SR * 2).taps.sine!
    expect(zc(low, 0, SR * 2)).toBeLessThanOrEqual(1)
  })
  it('피치 입력 1V/oct: 스텝 노트(C5) → 두 배 · 아래로 노멀: v/o 1만 꽂으면 넷 다 따라감, v/o 3을 따로 꽂으면 3·4는 그것을', () => {
    const keys: RackModule = { ...mod('k', 'keys'), row: 0 }
    const rack: MusicRack = { policy: 'grid', modules: [keys, mod('t', 'ton')], cables: [{ id: 'c1', from: { m: 'k', p: 'vo' }, to: { m: 't', p: 'p1' } }] }
    const a = run(rack, SR, [{ at: 0, p: 72 }]).taps
    expect(Math.abs(zc(a.sine!, 0, SR) - 523)).toBeLessThanOrEqual(2)
    expect(Math.abs(zc(a.saw!, 0, SR) - 523)).toBeLessThanOrEqual(2)
    const q: RackModule = mod('q', 'qmod'); void q
    const two: MusicRack = { ...rack, modules: [...rack.modules, mod('v', 'vanne', { md1: 2, am1: 1 })], cables: [...rack.cables, { id: 'c2', from: { m: 'v', p: 'out1' }, to: { m: 't', p: 'p3' } }] } // 밸브 ofs +5V(1옥 = 1V → +5옥) — 3·4만
    const b = run(two, SR, [{ at: 0, p: 60 }]).taps
    expect(Math.abs(zc(b.tri!, 0, SR) - 262)).toBeLessThanOrEqual(3)
    expect(zc(b.saw!, 0, SR)).toBeGreaterThan(8000)
  })
})

describe('vanne(매뉴얼: vca 0..2 가운데 = 1 · atn −1..+1 · ofs −5..+5V · slw 0..500ms · rct · s+h(cv 1V 상승) · off · 합계 규칙)', () => {
  const ramp = (): MusicRack => ({ policy: 'chassis', modules: [mod('t', 'ton'), mod('v', 'vanne')], cables: [] })
  function vrun(params: Record<string, number>, wire: [string, string, string, string][], frames = 4800) {
    const rack: MusicRack = { policy: 'chassis', modules: [mod('t', 'ton'), mod('v', 'vanne', params), { ...mod('o', 'out'), row: 2 }], cables: wire.map(([fm, fp, tm, tp], i) => ({ id: `c${i}`, from: { m: fm, p: fp }, to: { m: tm, p: tp } })) }
    return run(rack, frames)
  }
  it('vca: amt 0.5 = 그대로 · 1 = 두 배 · 0 = 무음 / atn: amt 0 = 뒤집음 / rct: 음수 없음 / off·자기 out이 꽂힌 행은 합계에서 빠짐', () => {
    const ref = vrun({ md1: 0, am1: 0.5 }, [['t', 'sine', 'v', 'in1'], ['v', 'sum', 'o', 'in']])
    const sine = ref.taps.sine!
    for (let i = 100; i < 200; i++) expect(ref.L[i]! * 5).toBeCloseTo(sine[i]!, 4)
    const dbl = vrun({ md1: 0, am1: 1 }, [['t', 'sine', 'v', 'in1'], ['v', 'sum', 'o', 'in']])
    for (let i = 100; i < 200; i++) expect(dbl.L[i]! * 5).toBeCloseTo(sine[i]! * 2, 4)
    const inv = vrun({ md1: 1, am1: 0 }, [['t', 'sine', 'v', 'in1'], ['v', 'sum', 'o', 'in']])
    for (let i = 100; i < 200; i++) expect(inv.L[i]! * 5).toBeCloseTo(-sine[i]!, 4)
    const rct = vrun({ md1: 4 }, [['t', 'sine', 'v', 'in1'], ['v', 'sum', 'o', 'in']])
    expect(Math.min(...rct.L)).toBeGreaterThanOrEqual(0)
    const off = vrun({ md1: 6 }, [['t', 'sine', 'v', 'in1'], ['v', 'sum', 'o', 'in']])
    expect(Math.max(...off.L.map(Math.abs))).toBe(0)
    const own = vrun({ md1: 0, am1: 0.5 }, [['t', 'sine', 'v', 'in1'], ['v', 'out1', 'v', 'in2'], ['v', 'sum', 'o', 'in']]) // 행1 out이 꽂힘 → 행1은 빠지고 행2(같은 신호를 자기 출력에서 — 한 구간 128프레임 늦게)가 들어감
    for (let i = 300; i < 400; i++) expect(own.L[i]! * 5).toBeCloseTo(sine[i - 128]!, 3)
  })
  it('vca cv: 꽂으면 cv/10V를 곱함(0V면 무음) · ofs: 입력 없이도 직류 · s+h: cv가 1V를 넘을 때만 잡음', () => {
    const zero = vrun({ md1: 0, am1: 1, md2: 2, am2: 0.5 }, [['t', 'sine', 'v', 'in1'], ['v', 'out2', 'v', 'cv1'], ['v', 'out1', 'o', 'in']]) // cv1 = 행2 ofs 0V
    expect(Math.max(...zero.L.map(Math.abs))).toBeLessThan(1e-6)
    const dc = vrun({ md1: 2, am1: 1 }, [['v', 'sum', 'o', 'in']])
    expect(dc.L[1000]! * 5).toBeCloseTo(5, 3)
    const sh = vrun({ md1: 5, md2: 2, am2: 0.5 }, [['t', 'saw', 'v', 'in1'], ['t', 'pulse', 'v', 'cv1'], ['v', 'out1', 'o', 'in']])
    let steps = 0; for (let i = 1; i < sh.L.length; i++) if (sh.L[i] !== sh.L[i - 1]) steps++
    expect(steps).toBeGreaterThan(5); expect(steps).toBeLessThan(40) // 펄스 상승마다 한 번(0.1초에 26번 남짓) — 매 샘플 바뀌지 않음
    void ramp
  })
})
