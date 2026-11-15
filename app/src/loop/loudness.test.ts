import { describe, expect, it } from 'vitest'
import { addTrack, paintSteps } from '../model/music-edit.ts'
import { emptyMusic, musicProblems, type MusicSection } from '../model/music.ts'
import { masterDsp } from '../worklets/master-dsp.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { measureLoudness, truePeak } from './loudness.ts'
import { EventIds, engineGraph, samplesFor, toEngineEvents } from './music-graph.ts'
import { planRange, tickToFrame } from './music-plan.ts'
import { renderMusic } from './music-render.ts'

const sine = (sr: number, sec: number, f: number, amp: number, ph = 0) => { const n = Math.round(sr * sec), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = amp * Math.sin((2 * Math.PI * f * i) / sr + ph); return x }
const db = (x: number) => 20 * Math.log10(x)
const cat = (...xs: Float32Array[]) => { const o = new Float32Array(xs.reduce((a, b) => a + b.length, 0)); let w = 0; for (const x of xs) { o.set(x, w); w += x.length } return o }
let n = 0
const id = (p: string) => `${p}${++n}`

describe('K-가중 계수', () => {
  it('해석식(표본율마다 다시 만듦)이 48 kHz에서 널리 쓰이는 고정 계수와 1e-6 안으로 같음(두 기억의 교차 확인 — 원문 대조 아님)', () => {
    const k = masterDsp(48000).k as { shelf: number[]; hp: number[] }
    const shelf = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]
    const hp = [1, -2, 1, -1.99004745483398, 0.99007225036621]
    shelf.forEach((v, i) => expect(Math.abs(k.shelf[i]! - v)).toBeLessThan(1e-6))
    hp.forEach((v, i) => expect(Math.abs(k.hp[i]! - v)).toBeLessThan(1e-6))
  })
})

describe('LUFS(EBU Tech 3341 꼴 시험 신호)', () => {
  it('1 kHz 사인 −23 dBFS 스테레오 → 통합 −23.0 LUFS ±0.1 (48 kHz · 44.1 kHz)', () => {
    for (const sr of [48000, 44100]) {
      const x = sine(sr, 12, 1000, Math.pow(10, -23 / 20))
      const r = measureLoudness([x, x], sr)
      expect(Math.abs(r.integrated + 23)).toBeLessThan(0.1)
      expect(Math.abs(r.shortTermMax + 23)).toBeLessThan(0.1)
      expect(Math.abs(r.momentaryMax + 23)).toBeLessThan(0.1)
    }
  })
  it('게이트: −36 / −23 / −36 dBFS(10·20·10초) → −23 ±0.1(상대 게이트), 사이 무음·−80은 절대 게이트로 빠짐', () => {
    const sr = 48000, a = (d: number, s: number) => sine(sr, s, 1000, Math.pow(10, d / 20))
    const x = cat(a(-36, 10), a(-23, 20), a(-36, 10))
    expect(Math.abs(measureLoudness([x, x], sr).integrated + 23)).toBeLessThan(0.1)
    // 앞 무음 20초 + −23 10초 + −80 5초: 무음·−80 블록은 절대 게이트로 빠짐. 무음↔소리 경계에 걸친 블록 몇 개(−24..−29)는 상대 게이트(약 −33)를 넘어 남으므로 ±0.2.
    // 게이트가 없었다면(전체 평균) 약 −28 LUFS — 게이트가 실제로 일함을 그 차이로 확인
    const y = cat(new Float32Array(sr * 20), a(-23, 10), a(-80, 5))
    const iy = measureLoudness([y, y], sr).integrated
    expect(Math.abs(iy + 23)).toBeLessThan(0.2)
    expect(-0.691 + 10 * Math.log10(y.reduce((s, v) => s + v * v, 0) * 2 / y.length)).toBeLessThan(-27)
    expect(measureLoudness([new Float32Array(sr), new Float32Array(sr)], sr).integrated).toBe(-Infinity)
  })
})

describe('트루피크(4배 보간)', () => {
  it('fs/4 위상 45° 사인: 표본 피크는 실제보다 3 dB 낮지만 트루피크는 실제 피크 ±0.2 dB', () => {
    const sr = 48000, A = 0.5, x = sine(sr, 1, sr / 4, A, Math.PI / 4)
    const r = measureLoudness([x, x], sr)
    expect(Math.abs(r.samplePeakDb - (db(A) - 3.0103))).toBeLessThan(0.05)
    expect(Math.abs(r.truePeakDb - db(A))).toBeLessThan(0.2)
    expect(r.truePeakDb).toBeGreaterThan(r.samplePeakDb + 2.5)
  })
})

/** 마스터 단계만 돌림 */
function runMaster(sr: number, cfg: object, L: Float32Array, R: Float32Array) {
  const m = masterDsp(sr); m.set(cfg)
  const oL = new Float32Array(L.length), oR = new Float32Array(R.length)
  for (let i = 0; i < L.length; i++) { m.step(L[i]!, R[i]!); oL[i] = m.io.l; oR[i] = m.io.r }
  return { m, oL, oR }
}

describe('룩어헤드 트루피크 리미터', () => {
  const LIM = { limOn: true, ceiling: -1, release: 0.1, clipOn: false }
  it('세게 넘치는 신호(잡음 버스트 +6 dB · fs/4 45° 사인 1.5)도 출력 트루피크(4배 기준)가 천장 −1 dBTP를 0.1 dB 넘지 않음', () => {
    const sr = 48000
    let s = 7
    const noise = new Float32Array(sr), sn = sine(sr, 1, sr / 4, 1.5, Math.PI / 4)
    for (let i = 0; i < sr; i++) { s = (s * 1103515245 + 12345) >>> 0; const env = (i % 9600) < 300 ? 2 : 0.3; noise[i] = ((s / 4294967296) * 2 - 1) * env }
    // 끝에 무음 0.1초: 신호가 넘친 채 잘려 끝나면(파일 끝 = 0으로 뚝 떨어짐) 리미터가 보지 못한 계단이 보간에서 넘침을 만든다 — 리미터가 그 끝까지 보게 함
    const pad = (x: Float32Array) => cat(x, new Float32Array(sr / 10))
    for (const [L, R] of [[pad(noise), pad(noise.map((v) => -v))], [pad(sn), pad(sn)]] as [Float32Array, Float32Array][]) {
      const { m, oL, oR } = runMaster(sr, LIM, L, R)
      expect(db(m.truePeakAll)).toBeLessThan(-1 + 0.01) // 실시간 미터 기준
      expect(db(truePeak([oL, oR], sr))).toBeLessThan(-1 + 0.1)
    }
  })
  it('지연이 일정(L = 룩어헤드 − 1 표본): 천장 아래 신호는 그 지연만큼 늦게 값 그대로(이득 1)', () => {
    for (const sr of [44100, 48000]) {
      const x = new Float32Array(4000); x[100] = 0.5; x[1500] = -0.3; x[1501] = 0.2
      const { m, oL } = runMaster(sr, LIM, x, x)
      const lat = m.latency
      expect(lat).toBe(Math.round(0.0015 * sr) - 1)
      for (let i = 0; i < x.length - lat; i++) expect(oL[i + lat]).toBe(x[i])
    }
  })
  it('끄면 비트 그대로·지연 0 · 클립 끔', () => {
    const sr = 48000, x = sine(sr, 0.2, 440, 1.7)
    const { m, oL } = runMaster(sr, { limOn: false, clipOn: false }, x, x)
    expect(m.latency).toBe(0)
    for (let i = 0; i < x.length; i++) expect(oL[i]).toBe(x[i])
  })
  it('실시간 미터(단기 LUFS·트루피크)가 내보내기 계량과 같은 값(같은 계수·같은 보간)', () => {
    const sr = 48000, x = sine(sr, 4, 1000, Math.pow(10, -23 / 20))
    const { m } = runMaster(sr, { limOn: false, clipOn: false }, x, x)
    const r = m.read()
    expect(Math.abs(r.lufsS + 23)).toBeLessThan(0.05)
    expect(Math.abs(r.tpDb - db(Math.pow(10, -23 / 20)))).toBeLessThan(0.05)
  })
})

/** 예전 엔진 길(마스터 단계 없이 musicDsp — 늘 0.8 한계)로 직접 그림 */
function oldRender(music: MusicSection, sr: number) {
  const seg = { tick: 0, frame: 0 }, ids = new EventIds()
  const dsp = musicDsp(sr, 0, (r: number) => rackKernel(r, RACK_IMPLS))
  for (const [k, p] of samplesFor(music, () => null).pcm) dsp.setSample(k, p.rate, p.ch)
  dsp.graph(engineGraph(music, seg)); dsp.events(toEngineEvents(music, planRange(music, 0, music.bars * 3840 * 4), sr, seg, ids))
  const frames = tickToFrame(music.bars * 3840 * 4, music.bpm, sr, seg), L = new Float32Array(frames), bl = new Float32Array(128), br = new Float32Array(128)
  for (let f = 0; f < frames; f += 128) { const k = Math.min(128, frames - f); dsp.process(bl.subarray(0, k), br.subarray(0, k), k, f); L.set(bl.subarray(0, k), f) }
  return L
}

describe('작품 소리', () => {
  const loud = () => {
    let m = addTrack(emptyMusic(), 'kick', id).music
    m = addTrack(m, 'bass', id).music
    m = paintSteps(m, m.tracks[0]!.id, [0, 4, 8, 12], 'on'); m = paintSteps(m, m.tracks[1]!.id, [2, 6, 10, 14], 'on')
    return { ...m, master: { gain: 12 } } as MusicSection // 일부러 크게 → 예전 한계가 일함
  }
  it('옛 작품(clip·limiter 칸 없음): 새 엔진(마스터 단계 있음)으로 그려도 예전 엔진과 비트까지 같음 · 리미터 지연 0', () => {
    const m = loud(), sr = 48000
    const r = renderMusic(m, { sampleRate: sr })
    expect(r.latency).toBe(0)
    expect(r.stats.clipped).toBeGreaterThan(0)
    const old = oldRender(m, sr)
    expect(r.L.length).toBe(old.length)
    let diff = 0
    for (let i = 0; i < old.length; i++) diff = Math.max(diff, Math.abs(r.L[i]! - old[i]!))
    expect(diff).toBe(0)
  })
  it('새 작품 기본(리미터 켬 −1 dBTP · 클립 끔): 크게 키워도 트루피크 ≤ −0.9 dBTP · WAV는 지연을 보정해 계획 프레임과 맞음', () => {
    const base = emptyMusic()
    expect(base.master.limiter?.on).toBe(true); expect(base.master.clip?.on).toBe(false)
    let m = addTrack(base, 'kick', id).music
    m = paintSteps(m, m.tracks[0]!.id, [0, 4, 8, 12], 'on')
    m = { ...m, master: { ...m.master, gain: 12 } }
    const sr = 48000, r = renderMusic(m, { sampleRate: sr })
    expect(r.latency).toBe(Math.round(0.0015 * sr) - 1)
    expect(r.stats.clipped).toBe(0)
    expect(db(truePeak([r.L, r.R], sr))).toBeLessThan(-0.9)
    // 킥의 첫 0이 아닌 값은 목표(0)의 다음 프레임 — 보정 없이 썼다면 lat만큼 뒤
    let first = -1; for (let i = 0; i < r.L.length; i++) if (Math.abs(r.L[i]!) > 1e-12) { first = i; break }
    expect(first).toBe(1)
  })
  it('형식 검사: 새 칸 받음 · 범위 밖·모르는 칸은 문제', () => {
    const m = emptyMusic()
    expect(musicProblems(m)).toEqual([])
    expect(musicProblems({ ...m, master: { gain: -6 } })).toEqual([])
    expect(musicProblems({ ...m, master: { gain: -6, limiter: { on: true, ceiling: 3, release: 0.1 } } }).join()).toMatch(/ceiling/)
    expect(musicProblems({ ...m, master: { gain: -6, clip: { on: true, at: 1.2 } } }).join()).toMatch(/clip\.at/)
    expect(musicProblems({ ...m, master: { gain: -6, x: 1 } }).join()).toMatch(/모르는 칸/)
  })
})
