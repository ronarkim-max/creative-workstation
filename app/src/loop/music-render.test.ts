import { describe, expect, it } from 'vitest'
import { addTrack, paintSteps, setStepFields, insertModule, setModuleParam, setBypass } from '../model/music-edit.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'
import { renderMusic } from './music-render.ts'
import { planRange, tickToFrame } from './music-plan.ts'
import { EventIds, engineGraph, toEngineEvents } from './music-graph.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { readWav, stereoWav } from './music-wav.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
/** 처음으로 |x| > eps인 프레임 */
const firstSound = (x: Float32Array, from = 0, eps = 1e-4) => { for (let i = from; i < x.length; i++) if (Math.abs(x[i]!) > eps) return i; return -1 }
const rms = (x: Float32Array, a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += x[i]! * x[i]!; return Math.sqrt(s / Math.max(1, b - a)) }

describe('소리 — WAV와 이벤트 로그', () => {
  it('원샷 킥 + FM 베이스: 목표 프레임에서 정확히 소리가 시작(실제 적용 = 목표)', () => {
    let m = addTrack(emptyMusic(), 'kick', id).music
    m = addTrack(m, 'bass', id).music
    const [k, b] = m.tracks
    m = paintSteps(m, k!.id, [0, 4, 8, 12], 'on'); m = paintSteps(m, b!.id, [2], 'on')
    for (const sr of [44100, 48000]) {
      const r = renderMusic(m, { sampleRate: sr })
      expect(r.frames).toBe(tickToFrame(3840 * 4, 120, sr))
      expect(r.stats.missed).toBe(0)
      expect(r.applied.length).toBe(5)
      for (const a of r.applied) expect(a.actual).toBe(a.target)
      // 목표 프레임(0)에서 재생 시작 — 생성음 킥의 첫 샘플 값이 0(사인 위상 0)이라 처음 0이 아닌 값은 다음 프레임
      expect(firstSound(r.L, 0, 1e-12)).toBe(1)
      const kick2 = tickToFrame(3840, 120, sr)
      // 두 번째 킥 직전은 첫 킥 꼬리 — 직후 에너지가 크게 오름
      expect(rms(r.L, kick2, kick2 + 200)).toBeGreaterThan(rms(r.L, kick2 - 200, kick2) * 3)
    }
  })
  it('FM 베이스만: 목표 프레임 전 0, 그 프레임부터 소리 · 음 끄기 뒤 릴리즈로 조용해짐', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music
    const b = m.tracks[0]!
    m = paintSteps(m, b.id, [5], 'on')
    const r = renderMusic(m, { sampleRate: 48000, tail: 1 })
    const at = tickToFrame(960 * 5, 120, 48000)
    expect(firstSound(r.L, 0, 1e-9)).toBe(at)
    const off = tickToFrame(960 * 5 + 480, 120, 48000)
    expect(rms(r.L, off + 48000 * 0.5, off + 48000 * 0.6)).toBeLessThan(1e-4)
    expect(r.stats.voicesLeft).toBe(0)
  })
  it('같은 작품 두 번 그리면 같은 PCM(시드·계획 같음)', () => {
    let m = addTrack(emptyMusic(3), 'hat', id).music
    const h = m.tracks[0]!
    m = paintSteps(m, h.id, Array.from({ length: 16 }, (_, i) => i), 'on')
    m = setStepFields(m, h.id, [1, 3, 5, 7], { prob: 0.5 })
    const a = renderMusic(m), b = renderMusic(m)
    expect(a.L).toEqual(b.L)
  })
  it('한 샘플 늦추면 시험이 잡는다(1샘플 차이 감지)', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music
    m = paintSteps(m, m.tracks[0]!.id, [3], 'on')
    const r = renderMusic(m)
    const target = tickToFrame(960 * 3, 120, 48000)
    expect(firstSound(r.L, 0, 1e-9)).toBe(target)
    expect(firstSound(r.L, 0, 1e-9)).not.toBe(target + 1)
  })
  it('바이패스·필터: 저역 필터는 높은 소리 에너지를 줄이고, 바이패스하면 원래대로', () => {
    let m = addTrack(emptyMusic(), 'chord', id).music
    const t = m.tracks[0]!, f = t.chain.find((x) => x.type === 'filter')!
    m = setStepFields(m, t.id, [0], { state: 'on', pitches: [84], gate: 1 })
    const open = renderMusic(setModuleParam(m, t.id, f.id, 'cutoff', 20000), { bars: 1 })
    const shut = renderMusic(setModuleParam(m, t.id, f.id, 'cutoff', 200), { bars: 1 })
    const byp = renderMusic(setBypass(setModuleParam(m, t.id, f.id, 'cutoff', 200), t.id, f.id, true), { bars: 1 })
    expect(rms(shut.L, 0, 20000)).toBeLessThan(rms(open.L, 0, 20000) * 0.2)
    expect(rms(byp.L, 0, 20000)).toBeCloseTo(rms(open.L, 0, 20000), 2)
  })
  it('스텝 락: 락 걸린 셀에서만 필터값이 바뀜(엔진 값으로 확인) · 다음 셀에서 기반값으로', () => {
    let m = addTrack(emptyMusic(), 'chord', id).music
    const t = m.tracks[0]!, f = t.chain.find((x) => x.type === 'filter')!
    m = paintSteps(m, t.id, [0, 1, 2], 'on')
    m = setStepFields(m, t.id, [1], { locks: [{ module: f.id, param: 'cutoff', value: 300 }] })
    const music: MusicSection = m
    // 엔진을 직접 돌려 각 셀 가운데의 실제 값 읽기
    const sr = 48000, dsp = musicDsp(sr, 0), seg = { tick: 0, frame: 0 }
    dsp.graph(engineGraph(music, seg)); dsp.events(toEngineEvents(music, planRange(music, 0, 3840), sr, seg, new EventIds()))
    const L = new Float32Array(128), R = new Float32Array(128), cut: number[] = []
    const cell = tickToFrame(960, 120, sr)
    for (let f2 = 0; f2 < cell * 3; f2 += 128) { dsp.process(L, R, 128, f2); if (f2 <= cell * 0.5 && cell * 0.5 < f2 + 128) cut.push(dsp.paramOf(t.id, f.id, 'cutoff')); if (f2 <= cell * 1.5 && cell * 1.5 < f2 + 128) cut.push(dsp.paramOf(t.id, f.id, 'cutoff')); if (f2 <= cell * 2.5 && cell * 2.5 < f2 + 128) cut.push(dsp.paramOf(t.id, f.id, 'cutoff')) }
    expect(cut).toEqual([2000, 300, 2000])
  })
  it('시작 마디부터 내보내기: 길이는 그대로, 첫 음은 그 마디 기준 프레임', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music
    const t = m.tracks[0]!
    m = paintSteps(m, t.id, [2], 'on')
    const r = renderMusic(m, { fromBar: 3, bars: 1 })
    expect(r.frames).toBe(96000)
    expect(r.applied[0]!.target).toBe(tickToFrame(960 * 2, 120, 48000))
  })
  it('스테레오 WAV 쓰기 → 읽기 왕복', () => {
    const L = new Float32Array([0, 0.5, -0.5, 1.2]), R = new Float32Array([0.25, -0.25, 0, -2])
    const w = stereoWav(L, R, 44100)
    expect(w.clipped).toBe(2)
    const back = readWav(w.bytes)
    expect(back.rate).toBe(44100); expect(back.ch.length).toBe(2)
    expect(Math.abs(back.ch[0]![1]! - 0.5)).toBeLessThan(1e-4); expect(Math.abs(back.ch[1]![0]! - 0.25)).toBeLessThan(1e-4)
  })
  it('모듈 넣기 순서 규칙: 음표 → 음원 → 효과, 음원은 하나(바꿈)', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music
    const t = m.tracks[0]!
    m = insertModule(m, t.id, 'filter', id).music
    m = insertModule(m, t.id, 'transpose', id).music
    m = insertModule(m, t.id, 'osc', id).music
    expect(m.tracks[0]!.chain.map((x) => x.type)).toEqual(['transpose', 'osc', 'filter'])
  })
})
