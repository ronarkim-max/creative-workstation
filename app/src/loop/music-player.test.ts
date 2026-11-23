/**
 * 음악 재생기(MUSIC-PRO 3 — 시퀀서 시계를 소리 스레드 안으로). 실시간 처리기와 WAV가 같은 MusicPlayer를 쓴다.
 * - 블록마다 나눠 계획해도 범위 전체를 한 번에 계획한 것과 같은 소리(예전 WAV 방식과 비트 같음)
 * - 편집은 다음 블록에 들림(경계 = 다음에 그릴 프레임) · 소리 스레드가 늦으면 놓침으로 세고 몰아 치지 않음(예전 e2e SEQ-05의 메인 정지 판정을 여기로 옮김 —
 *   이제 메인 정지는 놓침을 만들지 않으므로 "늦으면 놓침" 성질은 소리 스레드 쪽 지연으로만 생긴다)
 * - 조건 상태 규칙: 회차는 절대 틱에서 · Fill은 그 회차를 처음 계획할 때 고정
 */
import { describe, expect, it } from 'vitest'
import { addTrack, paintSteps, setStepFields, templateMusic } from '../model/music-edit.ts'
import { emptyMusic, TICKS_PER_BAR, type MusicSection } from '../model/music.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { EventIds, engineGraph, samplesFor, toEngineEvents } from './music-graph.ts'
import { MusicPlayer, PLAN_AHEAD, type SentEvent } from './music-player.ts'
import { planRange, tickToFrame } from './music-plan.ts'
import { renderMusic } from './music-render.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const SR = 48000
const one = (preset: Parameters<typeof addTrack>[1], cells: number[]): [MusicSection, string] => { let m = addTrack(emptyMusic(), preset, id).music; const t = m.tracks[0]!.id; m = paintSteps(m, t, cells, 'on'); return [m, t] }
const rack = (r: number) => rackKernel(r, RACK_IMPLS)
const mk = () => musicDsp(SR, 0, rack)

/** 예전 WAV 방식(MUSIC-PRO 3 전): 범위 전체를 한 번에 계획해 넣고 그림 — 기준값 */
function wholePlan(music: MusicSection, bars: number): Float32Array {
  const end = bars * TICKS_PER_BAR, seg = { tick: 0, frame: 0 }, frames = tickToFrame(end, music.bpm, SR, seg)
  const dsp = musicDsp(SR, 0, rack)
  for (const [k, p] of samplesFor(music, () => null).pcm) dsp.setSample(k, p.rate, p.ch)
  dsp.graph(engineGraph(music, seg)); dsp.events(toEngineEvents(music, planRange(music, 0, end), SR, seg, new EventIds()))
  const out = new Float32Array(frames), L = new Float32Array(128), R = new Float32Array(128)
  for (let f = 0; f < frames; f += 128) { const k = Math.min(128, frames - f); dsp.process(L.subarray(0, k), R.subarray(0, k), k, f); out.set(L.subarray(0, k), f) }
  return out
}
function run(p: MusicPlayer, from: number, to: number, block = 128) { const L = new Float32Array(block), R = new Float32Array(block); for (let f = from; f < to; f += block) p.process(L, R, block, f) }
const applied = (p: MusicPlayer) => { const r = p.dsp.report() as { applied: number[]; missed: number }; const a: { id: number; target: number; actual: number }[] = []; for (let i = 0; i < r.applied.length; i += 3) a.push({ id: r.applied[i]!, target: r.applied[i + 1]!, actual: r.applied[i + 2]! }); return { a, missed: r.missed } }

describe('MusicPlayer — 소리 스레드 안의 시퀀서 시계', () => {
  it('블록마다 나눠 계획 = 범위 전체를 한 번에 계획(예시 템플릿 4마디 · 화음·연타 트랙) — PCM 비트 같음', () => {
    const songs: MusicSection[] = [{ ...templateMusic(id), bars: 4 }]
    let [m, t] = one('chord', [0, 3, 6, 9, 12])
    m = setStepFields(m, t, [3], { offset: 0.37, velocity: 0.6 }); songs.push(m)
    for (const s of songs) {
      const a = wholePlan(s, 4), b = renderMusic(s, { bars: 4, sampleRate: SR })
      expect(b.frames).toBe(a.length)
      let maxd = 0; for (let i = 0; i < a.length; i++) maxd = Math.max(maxd, Math.abs(a[i]! - b.L[i]!))
      expect(maxd).toBe(0)
      expect(b.stats.missed).toBe(0)
    }
  })
  it('편집은 다음 블록에 들림: 재생 중 스텝을 끄면 경계 = 다음에 그릴 프레임 · 그 뒤 계획·적용에 그 셀이 없음', () => {
    const sent: SentEvent[] = []
    const [m, t] = one('hat', Array.from({ length: 16 }, (_, i) => i))
    const p = new MusicPlayer(SR, mk, { onSent: (e) => sent.push(e) })
    p.play(m, 0, 0)
    run(p, 0, 128 * 40) // 약 107ms
    const s2 = m.tracks[0]!.steps[8]!.id
    const before = sent.length
    p.setMusic(paintSteps(m, t, [8], 'off'))
    const edit = (p.report().edits as { cutTick: number; sentFrom: number; frame: number }[])[0]!
    expect(edit.frame).toBe(128 * 40) // 다음 블록 시작이 경계
    expect(edit.sentFrom).toBe(before)
    run(p, 128 * 40, 48000 * 2)
    const later = sent.slice(edit.sentFrom).filter((e) => e.kind === 'on')
    expect(later.length).toBeGreaterThan(3)
    expect(later.some((e) => e.step === s2)).toBe(false)
    // 엔진이 실제로 적용한 것: 경계 뒤에 그 셀의 음 번호가 없음(취소됨)
    const s2ids = new Set(sent.filter((e) => e.step === s2 && e.kind === 'on').map((e) => e.id))
    const { a } = applied(p)
    expect(a.filter((x) => s2ids.has(x.id) && x.target >= edit.frame)).toEqual([])
    for (const x of a) expect(x.actual).toBe(x.target)
  })
  it('계획은 앞으로 PLAN_AHEAD 프레임까지만 · 블록 크기와 무관하게 남은 계획이 바닥나지 않음(128·256·77)', () => {
    for (const block of [128, 256, 77]) {
      const sent: SentEvent[] = []
      const [m] = one('hat', Array.from({ length: 16 }, (_, i) => i))
      const p = new MusicPlayer(SR, mk, { onSent: (e) => sent.push(e) })
      p.play(m, 0, 0)
      const L = new Float32Array(block), R = new Float32Array(block)
      for (let f = 0; f < SR; f += block) { p.process(L, R, block, f); expect(Math.max(...sent.map((e) => e.frame))).toBeLessThanOrEqual(f + block + PLAN_AHEAD + 6000) }
      const r = applied(p)
      expect(r.missed).toBe(0); expect(r.a.length).toBeGreaterThan(6)
      for (const x of r.a) expect(x.actual).toBe(x.target)
    }
  })
  it('소리 스레드가 늦으면(블록이 30000프레임 건너뜀) 지난 켜기는 놓침으로 세고 몰아 치지 않음 · 그 뒤는 다시 목표 프레임', () => {
    const [m] = one('hat', Array.from({ length: 16 }, (_, i) => i))
    const p = new MusicPlayer(SR, mk)
    p.play(m, 0, 0)
    run(p, 0, 128 * 20)
    run(p, 128 * 20 + 30000, 128 * 20 + 30000 + SR) // 30000프레임(625ms)을 건너뜀
    const r = applied(p)
    expect(r.missed).toBeGreaterThan(0)
    for (const x of r.a) expect(x.actual).toBe(x.target) // 늦은 것을 늦게 치지 않음
    expect(r.a.some((x) => x.target > 128 * 20 + 30000)).toBe(true) // 그 뒤는 이어서
  })
  it('아주 오래(2초 넘게) 멈췄다 돌아오면 그 사이는 계획하지 않고 건너뜀(jumps) — 수천 개를 한꺼번에 넣지 않음', () => {
    const sent: SentEvent[] = []
    const [m] = one('hat', Array.from({ length: 16 }, (_, i) => i))
    const p = new MusicPlayer(SR, mk, { onSent: (e) => sent.push(e) })
    p.play(m, 0, 0); run(p, 0, 1280)
    const k = sent.length
    run(p, 10 * SR, 10 * SR + 1280)
    expect(p.jumps).toBe(1)
    expect(sent.length - k).toBeLessThan(12)
  })
  it('조건 상태: 회차는 절대 틱 — 2마디부터 재생하면 "처음 회차만" 스텝은 울리지 않고 "2회차 중 2번째"는 울림', () => {
    let [m, t] = one('hat', [0, 1])
    m = setStepFields(m, t, [0], { cond: { kind: 'first' } }); m = setStepFields(m, t, [1], { cond: { kind: 'nth', at: 2, of: 2 } })
    const r = renderMusic(m, { fromBar: 1, bars: 1 })
    const steps = m.tracks[0]!.steps
    const ons = r.plan.filter((e) => e.kind === 'on')
    expect(ons.some((e) => e.step === steps[0]!.id)).toBe(false)
    expect(ons.filter((e) => e.step === steps[1]!.id).map((e) => e.cycle)).toEqual([1])
  })
  it('Fill: 그 회차를 처음 계획할 때 고정 — 회차 가운데서 켜면 다음 회차부터', () => {
    const sent: SentEvent[] = []
    let [m, t] = one('hat', [0, 8])
    m = setStepFields(m, t, [0, 8], { cond: { kind: 'fill' } })
    const p = new MusicPlayer(SR, mk, { onSent: (e) => sent.push(e) })
    p.play(m, 0, 0)
    run(p, 0, 128 * 10) // 회차 0 계획 시작(Fill 끔으로 고정)
    p.setFill(true)
    run(p, 128 * 10, tickToFrame(2 * TICKS_PER_BAR, m.bpm, SR))
    const cycles = sent.filter((e) => e.kind === 'on').map((e) => e.cycle)
    expect(cycles.includes(0)).toBe(false)
    expect(cycles.filter((c) => c === 1).length).toBe(2)
  })
})
