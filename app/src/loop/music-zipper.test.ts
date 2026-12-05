/**
 * P1-07 ZIP-01 — 파라미터 스무딩이 빠진 곳(지퍼 잡음) 고침 시험.
 * 1) 체인 효과(필터·VCA·드라이브·딜레이·리버브)의 값이 32프레임 격자마다 계단으로 뛰던 것 → 칸 안 직선 보간(music-fx ramp)
 * 2) 마스터·리턴 음량이 그래프 교체 때 한 표본에 뛰던 것 → 5 ms 한 극(트랙 음량과 같음)
 * 잰 지표: 출력의 2차 차분 최댓값(|y[n] − 2y[n−1] + y[n−2]| — 사인만이면 (2πf/fs)²·진폭으로 작고, 계단·뜀이 있으면 그 크기만큼 튐)과 1차 차분 최댓값.
 * 고치기 전 값(이 커밋 직전 엔진 5dc0a378을 같은 시험으로 잼 — 아래 '잰 값')은 주석으로 남기고, 단언은 고친 뒤 값의 상한과 실시간 = WAV(블록 크기 무관) 동일성.
 */
import { describe, expect, it } from 'vitest'
import { addTrack, insertModule, setModuleFields, setModuleParam } from '../model/music-edit.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'
import { engineGraph } from './music-graph.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { musicFx } from '../worklets/music-fx.ts'

const SR = 48000
let n = 0
const id = (p: string) => `${p}${++n}`
function sine(): [MusicSection, string] {
  let m = addTrack(emptyMusic(), 'bass', id).music
  const t = m.tracks[0]!.id, fm = m.tracks[0]!.chain.find((c) => c.type === 'fm')!.id
  m = setModuleParam(m, t, fm, 'index', 0); m = setModuleParam(m, t, fm, 'sustain', 1); m = setModuleParam(m, t, fm, 'attack', 0.001)
  return [m, t]
}
type G = ReturnType<typeof engineGraph>
/** frames 그림. at[frame] = 그 블록 앞에서 바꿀 그래프 */
function run(g0: G, frames: number, at: Record<number, G> = {}, block = 128) {
  const d = musicDsp(SR, 0)
  d.graph(g0)
  d.events([{ f: 0, k: 3, tr: 0, id: 1, p: 45, v: 1 }]) // A2 110 Hz
  const L = new Float32Array(frames), bl = new Float32Array(block), br = new Float32Array(block)
  for (let f = 0; f < frames; f += block) {
    for (const [k, g] of Object.entries(at)) if (+k >= f && +k < f + block) d.graph(g)
    const k = Math.min(block, frames - f)
    d.process(bl, br, k); L.set(bl.subarray(0, k), f)
  }
  return L
}
const d2 = (y: Float32Array, a: number, b: number) => { let j = 0; for (let i = Math.max(2, a); i < b; i++) { const x = Math.abs(y[i]! - 2 * y[i - 1]! + y[i - 2]!); if (x > j) j = x } return j }
const d1 = (y: Float32Array, a: number, b: number) => { let j = 0; for (let i = Math.max(1, a); i < b; i++) { const x = Math.abs(y[i]! - y[i - 1]!); if (x > j) j = x } return j }
const hash = (a: Float32Array) => { let h = 2166136261; const u = new Uint32Array(a.buffer, a.byteOffset, a.length); for (const x of u) { h ^= x; h = Math.imul(h, 16777619) >>> 0 } return h }

/** VCA(slew 0)의 level을 LFO가 크게 흔듦 */
function vcaLfo() {
  let [m, t] = sine()
  const v = insertModule(m, t, 'vca', id); m = v.music
  m = setModuleParam(m, t, v.moduleId, 'slew', 0)
  const l = insertModule(m, t, 'lfo', id); m = l.music
  m = setModuleFields(m, t, l.moduleId, { targets: [{ module: v.moduleId, param: 'level', amount: 1 }] })
  m = setModuleParam(m, t, l.moduleId, 'hz', 8)
  return m
}
/** 드라이브 mix 0 → 1(그래프 교체 → 값 램프) */
function driveMix(mix: number) {
  let [m, t] = sine()
  const d = insertModule(m, t, 'drive', id); m = d.music
  m = setModuleParam(m, t, d.moduleId, 'drive', 18); m = setModuleParam(m, t, d.moduleId, 'mix', mix)
  return { m, t, d: d.moduleId }
}

describe('ZIP-01 지퍼 잡음 — 고친 뒤 상한(고치기 전 값은 주석)', () => {
  it('VCA level을 LFO가 흔들 때: 32프레임 계단 → 칸 안 직선', () => {
    const y = run(engineGraph(vcaLfo()), SR)
    const j = d2(y, SR / 4, SR)
    // 잰 값(2차 차분 최대): 전 0.00507 → 후 0.000180(−29 dB). 사인만의 바탕 ≈ (2π·110/48000)²·0.3 ≈ 6e−5
    expect(j).toBeLessThan(0.0005)
  })
  it('드라이브 mix 0 → 1 바꿈(그래프 교체): 값 램프 계단 → 직선', () => {
    const a = driveMix(0), b = driveMix(1)
    const g1 = engineGraph(a.m), g2 = engineGraph({ ...b.m, tracks: [{ ...b.m.tracks[0]!, id: a.t, chain: b.m.tracks[0]!.chain.map((c) => c.type === 'drive' ? { ...c, id: a.d } : c) }] } as MusicSection)
    // 같은 모듈 ID여야 이어 쓰는 모듈(램프)이 됨 — 위에서 맞춤
    g2.tracks[0]!.chain = g2.tracks[0]!.chain.map((c, i) => ({ ...c, id: g1.tracks[0]!.chain[i]!.id }))
    const at = 12032
    const y = run(g1, 24000, { [at]: g2 })
    const j = d2(y, at - 8, at + 2400)
    // 잰 값(2차 차분 최대): 전 0.0221 → 후 0.000914(−28 dB)
    expect(j).toBeLessThan(0.003)
  })
  it('마스터 음량 0 dB → −20 dB(그래프 교체): 한 표본 뜀 → 5 ms 한 극', () => {
    const [m] = sine()
    const g1 = engineGraph(m), g2 = { ...g1, master: g1.master * 0.1 }
    const at = 12032 // 블록(128) 첫 프레임 — 교체가 정확히 여기
    const y = run(g1, 24000, { [at]: g2 })
    const j = d1(y, at - 8, at + 2400), base = d1(y, at - 2400, at - 8)
    // 잰 값(1차 차분 최대 ÷ 바꾸기 전 사인 기울기 최대): 전 27.7(한 표본에 0.120 뜀) → 후 0.938(뜀 없음 — 사인 기울기 안)
    expect(j / base).toBeLessThan(1.05)
  })
})

describe('ZIP-01 실시간 = WAV — 값이 움직이는 작품도 블록 크기와 무관하게 비트 같음', () => {
  it('VCA·LFO + 마스터 바꿈: 블록 64 · 128 · 333 · 한 번에(오프라인)', () => {
    const g1 = engineGraph(vcaLfo()), g2 = { ...g1, master: g1.master * 0.3 }
    const at = 9984 // 128·64의 배수(교체 순간을 같은 프레임에 — 333은 그 블록 앞에서 교체되므로 따로 아래)
    const hs = [64, 128].map((b) => hash(run(g1, 20000, { [at]: g2 }, b)))
    expect(new Set(hs).size).toBe(1)
    const ss = [64, 128, 333, 20000].map((b) => hash(run(g1, 20000, {}, b)))
    expect(new Set(ss).size).toBe(1)
  })
})

describe('DEN-01 소리가 멎은 뒤 되먹임 상태가 아주 작은 수(denormal)에 머물지 않음', () => {
  // 잰 값(충격 하나 → 120초 고요 · 마지막 10초 계산 시간, 이 컨테이너 · 참고만 — 단언 안 함): 필터 259.7 ms → 22.9 ms
  // 고치기 전: 필터 상태 [3e−323, −1.2e−322]에서 영영 멈춤(비정규 4개) · 리버브 저역 상태 float32 비정규 5개
  const FX = musicFx(SR, null)
  const cases: [string, string[], number[]][] = [
    ['filter', ['mode', 'cutoff', 'q'], [0, 1000, 0.7]],
    ['reverb', ['predelay', 'decay', 'damping', 'mix'], [0.01, 2, 0.3, 1]],
    ['delay', ['useMs', 'ms', 'rate', 'feedback', 'mix', 'pingpong', 'tone'], [1, 100, 0, 0.6, 1, 0, 8000]],
  ]
  for (const [type, names, eff] of cases) {
    it(`${type}: 120초 뒤 상태에 비정규 수 0개 · 되먹임 저역 상태는 정확히 0`, () => {
      const m = { type, names, eff, st: FX.fxState(type) }
      const L = new Float32Array(32), R = new Float32Array(32)
      for (let b = 0, f = 0; b < (SR * 120) / 32; b++, f += 32) { L.fill(0); R.fill(0); if (b === 0) { L[0] = 1; R[0] = 1 } FX.renderFx(m, L, R, 0, 32, 120, f) }
      const st = m.st as Record<string, unknown>, all: number[] = []
      for (const v of Object.values(st)) {
        if (typeof v === 'number') all.push(v)
        else if (ArrayBuffer.isView(v)) all.push(...Array.from(v as Float64Array))
        else if (Array.isArray(v)) for (const a of v) if (ArrayBuffer.isView(a)) all.push(...Array.from(a as Float32Array))
      }
      expect(all.filter((x) => x !== 0 && Math.abs(x) < 1.1754944e-38).length).toBe(0)
      if (type === 'filter') expect([st.l1, st.l2, st.r1, st.r2]).toEqual([0, 0, 0, 0])
      if (type === 'delay') expect([st.lpL, st.lpR]).toEqual([0, 0])
      if (type === 'reverb') expect(Array.from(st.lp as Float64Array).every((x) => x === 0)).toBe(true)
    })
  }
})
