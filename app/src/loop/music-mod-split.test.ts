/**
 * MUSIC-PRO 항목 4 — 서브블록 조절 + 기본값/모듈레이션 분리(CLAP PARAM_VALUE·PARAM_MOD 원칙: 들리는 값 = 기본값 + 조절, 조절은 기본값을 덮지 않음).
 * 엔진(music-dsp)을 작품에서 만든 엔진 표(engineGraph)로 직접 돌린다 — 실시간·WAV가 같은 함수.
 */
import { describe, expect, it } from 'vitest'
import { addTrack, insertModule, setModuleFields, setModuleParam } from '../model/music-edit.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'
import { setQmapTarget, rackDefaults, type MusicRack, type RackModule } from '../model/music-rack.ts'
import { engineGraph, engineRack } from './music-graph.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'

const SR = 48000, BL = 128
let n = 0
const id = (p: string) => `${p}${++n}`
/** FM 베이스(지수 0 = 사인)를 계속 울리는 트랙 */
function sine(): [MusicSection, string, string] {
  let m = addTrack(emptyMusic(), 'bass', id).music
  const t = m.tracks[0]!.id, fm = m.tracks[0]!.chain.find((c) => c.type === 'fm')!.id
  m = setModuleParam(m, t, fm, 'index', 0); m = setModuleParam(m, t, fm, 'sustain', 1); m = setModuleParam(m, t, fm, 'attack', 0.001)
  return [m, t, fm]
}
type Ev = { f: number; k: number; tr: number; id?: number; p?: number; v?: number; m?: number; pi?: number; val?: number; own?: number }
/** frames만큼 그림 · at[frame] = 그 블록 앞에 부를 일 */
function run(m: MusicSection, frames: number, evs: Ev[], at: Record<number, (d: ReturnType<typeof musicDsp>) => void> = {}, block = BL) {
  const d = musicDsp(SR, 0)
  d.graph(engineGraph(m))
  d.events(evs)
  const L = new Float32Array(frames), R = new Float32Array(frames), bl = new Float32Array(block), br = new Float32Array(block)
  for (let f = 0; f < frames; f += block) {
    at[f]?.(d)
    const k = Math.min(block, frames - f)
    d.process(bl, br, k); L.set(bl.subarray(0, k), f); R.set(br.subarray(0, k), f)
  }
  return { L, R, d }
}
const note = (tr = 0): Ev => ({ f: 0, k: 3, tr, id: 1, p: 69, v: 1 })
const maxJump = (a: Float32Array, b: Float32Array, from: number, to: number) => { let j = 0; for (let i = from + 1; i < to; i++) { const x = Math.abs((a[i]! - b[i]!) - (a[i - 1]! - b[i - 1]!)); if (x > j) j = x } return j }

describe('기본값/조절 분리', () => {
  it('LFO가 cutoff를 움직이다 LFO를 빼면 들리는 값 = 기본값 정확(조절이 기본값을 덮지 않음)', () => {
    let [m, t] = sine()
    const f = insertModule(m, t, 'filter', id); m = f.music
    const l = insertModule(m, t, 'lfo', id); m = l.music
    m = setModuleFields(m, t, l.moduleId, { targets: [{ module: f.moduleId, param: 'cutoff', amount: 0.5 }] })
    m = setModuleParam(m, t, l.moduleId, 'hz', 3)
    const base = engineGraph(m).tracks[0]!.chain.find((c) => c.id === f.moduleId)!.p[engineGraph(m).tracks[0]!.chain.find((c) => c.id === f.moduleId)!.names.indexOf('cutoff')]!
    const seen: number[] = []
    const off = setModuleParam(m, t, l.moduleId, 'hz', 3)
    const noLfo = setModuleFields(off, t, l.moduleId, { targets: [] })
    const at: Record<number, (d: any) => void> = {}
    for (let k = 0; k < 40; k++) at[k * BL] = (d) => seen.push(d.paramOf(t, f.moduleId, 'cutoff'))
    at[40 * BL] = (d) => d.graph(engineGraph(noLfo))
    const r = run(m, 60 * BL, [note()], at)
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(base * 0.1) // LFO가 실제로 움직였음
    expect(r.d.paramOf(t, f.moduleId, 'cutoff')).toBe(base)
  })
  it('조절 신호는 서브블록(32프레임)마다 갱신 — 한 블록 안에서도 값이 바뀜', () => {
    let [m, t, fm] = sine()
    const l = insertModule(m, t, 'lfo', id); m = l.music
    m = setModuleFields(m, t, l.moduleId, { targets: [{ module: fm, param: 'gain', amount: 0.5 }] })
    m = setModuleParam(m, t, l.moduleId, 'hz', 20)
    // 블록 크기 128과 32로 그린 결과가 같아야 함(갱신 격자가 블록이 아니라 절대 32프레임)
    const a = run(m, 40 * BL, [note()]), b = run(m, 40 * BL, [note()], {}, 32)
    let diff = 0; for (let i = 0; i < a.L.length; i++) diff = Math.max(diff, Math.abs(a.L[i]! - b.L[i]!))
    expect(diff).toBe(0)
  })
  it('값 계단 변경(그래프 교체) → 짧은 램프: 바로 다음 블록은 아직 중간 · 몇십 ms 뒤 새 값 정확 · 바꾸기 전은 비트 같음', () => {
    const [m, t, fm] = sine()
    const lo = setModuleParam(m, t, fm, 'gain', 0.2), hi = setModuleParam(m, t, fm, 'gain', 1)
    const F = 20 * BL, seen: number[] = []
    const at: Record<number, (d: any) => void> = { [F]: (d) => d.graph(engineGraph(hi)) }
    for (let k = 21; k < 80; k++) at[k * BL] = (d) => seen.push(d.paramOf(t, fm, 'gain'))
    const a = run(lo, 80 * BL, [note()]), b = run(lo, 80 * BL, [note()], at)
    for (let i = 0; i < F; i++) expect(b.L[i]).toBe(a.L[i])
    expect(seen[0]!).toBeGreaterThan(0.2); expect(seen[0]!).toBeLessThan(0.8) // 한 블록(2.7ms) 뒤 = 중간(5ms 램프)
    for (let k = 1; k < seen.length; k++) expect(seen[k]!).toBeGreaterThanOrEqual(seen[k - 1]!) // 단조
    expect(seen[seen.length - 1]).toBe(1) // 수렴 뒤 새 값 정확(근사가 남지 않음)
  })
  it('락 계단(사인 꼭대기 프레임) → 차이 신호의 최대 샘플 간 점프가 계단 크기의 30% 미만', () => {
    const [m, , fm] = sine()
    const g = engineGraph(m), mi = g.tracks[0]!.chain.findIndex((c) => c.id === fm), pi = g.tracks[0]!.chain[mi]!.names.indexOf('gain')
    const gain = g.tracks[0]!.chain[mi]!.p[pi]!
    const a = run(m, 60 * BL, [note()])
    let F = 20 * BL; for (let i = 20 * BL; i < 20 * BL + 120; i++) if (Math.abs(a.L[i]!) > Math.abs(a.L[F]!)) F = i
    const b = run(m, 60 * BL, [note(), { f: F, k: 2, tr: 0, m: mi, pi, val: 0, own: 3 }])
    const step = Math.abs(a.L[F]!) // 즉시 바뀌면 차이 신호가 F에서 이만큼 뜀(gain → 0)
    expect(maxJump(b.L, a.L, F - 1, F + 3000)).toBeLessThan(step * 0.3)
    void gain
  })
  it('고르는 값·정수 값은 램프 없이 즉시', () => {
    let [m, t] = sine()
    const f = insertModule(m, t, 'filter', id); m = f.music
    const g2 = engineGraph(setModuleParam(m, t, f.moduleId, 'mode', 1))
    const r = run(m, 4 * BL, [note()], { [2 * BL]: (d) => d.graph(g2) })
    expect(r.d.paramOf(t, f.moduleId, 'mode')).toBe(1)
  })
})

describe('락 시작·끝 샘플 정확(램프는 정확한 프레임에서 시작)', () => {
  it('음 없는 락: 시작 프레임 전은 비트 같고 그 프레임부터 달라짐 · 풀기도 그 프레임부터', () => {
    const [m, , fm] = sine()
    const g = engineGraph(m), mi = g.tracks[0]!.chain.findIndex((c) => c.id === fm), pi = g.tracks[0]!.chain[mi]!.names.indexOf('gain')
    const F = 10 * BL + 37, U = 30 * BL + 5
    const a = run(m, 50 * BL, [note()])
    const b = run(m, 50 * BL, [note(), { f: F, k: 2, tr: 0, m: mi, pi, val: 0.1, own: 7 }])
    const c = run(m, 50 * BL, [note(), { f: F, k: 2, tr: 0, m: mi, pi, val: 0.1, own: 7 }, { f: U, k: 1, tr: 0, m: mi, pi, own: 7 }])
    for (let i = 0; i < F; i++) expect(b.L[i]).toBe(a.L[i])
    expect(b.L[F]).not.toBe(a.L[F])
    for (let i = 0; i < U; i++) expect(c.L[i]).toBe(b.L[i])
    expect(c.L[U]).not.toBe(b.L[U])
  })
  it('음과 같은 프레임의 락: 그 음은 처음부터 락 값 정확(트리그 락은 즉시 — Elektron p-lock)', () => {
    const [m, t, fm] = sine()
    const g = engineGraph(m), mi = g.tracks[0]!.chain.findIndex((c) => c.id === fm), pi = g.tracks[0]!.chain[mi]!.names.indexOf('gain')
    const F = 4 * BL + 9
    let seen = NaN
    run(m, 8 * BL, [{ f: F, k: 2, tr: 0, m: mi, pi, val: 0.33, own: 1 }, { ...note(), f: F }], { [5 * BL]: (d) => { seen = d.paramOf(t, fm, 'gain') } })
    expect(seen).toBe(0.33)
  })
})

describe('랙: 케이블 조절과 노브 값이 섞이지 않음', () => {
  const mod = (mid: string, type: string, params: Record<string, number> = {}, extra: Partial<RackModule> = {}): RackModule => ({ id: mid, type, row: 1, x: 0, bypass: false, params: { ...rackDefaults(type), ...params }, ...extra })
  it('qmap이 ton tune을 움직이다 케이블을 빼면 노브 값으로 정확히 돌아옴', () => {
    let r: MusicRack = { policy: 'chassis', modules: [mod('t', 'ton', { t1: 3 }), mod('v', 'vanne', { md1: 2, am1: 1 }, { row: 2 }), mod('q', 'qmap', { at1: 0.1 }, { row: 2, x: 1 })], cables: [{ id: 'a', from: { m: 'v', p: 'out1' }, to: { m: 'q', p: 'cv1' } }] }
    r = setQmapTarget(r, 'q', 1, { m: 't', p: 't1' })
    const K = rackKernel(SR, RACK_IMPLS)
    const L = new Float32Array(BL), R = new Float32Array(BL), tr = { beat0: 0, dBeat: 120 / (60 * SR), bpm: 120, frame0: 0 }
    let rk = K.build(engineRack(r), null, () => null) as any
    for (let i = 0; i < 20; i++) K.process(rk, L, R, 0, BL, tr)
    expect(K.paramOf(rk, 't', 't1')).not.toBe(3)
    rk = K.build(engineRack({ ...r, cables: [] }), rk, () => null) as any
    for (let i = 0; i < 4; i++) K.process(rk, L, R, 0, BL, tr)
    expect(K.paramOf(rk, 't', 't1')).toBe(3)
  })
})
