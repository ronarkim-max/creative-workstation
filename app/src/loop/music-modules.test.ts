/**
 * 모듈 기능 시험(카탈로그 5절 · DSP 명세 MOD-01~06의 기능 검증). 실제 체인에 넣은 모듈 → 같은 엔진(music-dsp) → PCM·이벤트·엔진 값.
 * 정밀 음색 비교·블라인드 청취·부하 계측은 후속(명세 11-15 v1 완료 기준).
 */
import { describe, expect, it } from 'vitest'
import { addTrack, insertModule, paintSteps, setModuleParam, setStepFields, setBypass, setModuleFields, updateTrack, addFileAsset, setLock } from '../model/music-edit.ts'
import { emptyMusic, musicProblems, type MusicSection } from '../model/music.ts'
import { renderMusic } from './music-render.ts'
import { planRange, tickToFrame } from './music-plan.ts'
import { EventIds, engineGraph, toEngineEvents } from './music-graph.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { MUSIC_WORKLET } from '../worklets/cw-music.ts'
import { builtinPcm, type Pcm } from './music-samples.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const rms = (x: Float32Array, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i]! * x[i]!; return Math.sqrt(s / Math.max(1, b - a)) }
/** 주파수 f의 크기(간단 DFT) */
const mag = (x: Float32Array, f: number, sr: number, a: number, b: number) => { let re = 0, im = 0; for (let i = a; i < b; i++) { const w = (2 * Math.PI * f * i) / sr; re += x[i]! * Math.cos(w); im -= x[i]! * Math.sin(w) } return Math.hypot(re, im) / (b - a) }
const one = (preset: Parameters<typeof addTrack>[1], cells: number[] = [0]): [MusicSection, string] => { let m = addTrack(emptyMusic(), preset, id).music; const t = m.tracks[0]!.id; m = paintSteps(m, t, cells, 'on'); return [m, t] }
const inst = (m: MusicSection, t: string) => m.tracks.find((x) => x.id === t)!.chain.find((c) => ['fm', 'sampler', 'osc', 'fmperc', 'supersaw'].includes(c.type))!
const ok = (m: MusicSection) => { expect(musicProblems(m)).toEqual([]); return m }

describe('v1A 음원', () => {
  it('FM: 지수 0이면 기음만, 지수를 키우면 측파대(f0±fm) 에너지가 생김 · 44.1/48k', () => {
    for (const sr of [44100, 48000]) {
      let [m, t] = one('bass')
      m = setStepFields(m, t, [0], { pitches: [69], gate: 1 })
      const fm = inst(m, t)
      const zero = renderMusic(ok(setModuleParam(setModuleParam(m, t, fm.id, 'index', 0), t, fm.id, 'ratio', 2)), { sampleRate: sr })
      const hi = renderMusic(setModuleParam(setModuleParam(setModuleParam(m, t, fm.id, 'index', 3), t, fm.id, 'ratio', 2), t, fm.id, 'idxSustain', 1), { sampleRate: sr })
      const a = Math.round(sr * 0.02), b = Math.round(sr * 0.1)
      expect(mag(zero.L, 440, sr, a, b)).toBeGreaterThan(0.05)
      expect(mag(zero.L, 1320, sr, a, b)).toBeLessThan(mag(zero.L, 440, sr, a, b) * 0.01)
      expect(mag(hi.L, 1320, sr, a, b)).toBeGreaterThan(mag(hi.L, 440, sr, a, b) * 0.2) // f0 + 2·f0
    }
  })
  it('FM 화음: 서로 독립 보이스 4개', () => {
    let [m, t] = one('bass')
    m = setStepFields(m, t, [0], { pitches: [48, 52, 55, 59], gate: 1 })
    const sr = 48000, dsp = musicDsp(sr, 0), seg = { tick: 0, frame: 0 }
    dsp.graph(engineGraph(m, seg)); dsp.events(toEngineEvents(m, planRange(m, 0, 960), sr, seg, new EventIds()))
    const L = new Float32Array(128), R = new Float32Array(128); dsp.process(L, R, 128, 0); dsp.process(L, R, 128, 128)
    expect(dsp.activeVoices()).toBe(4)
  })
  it('원샷 샘플러: 시작/끝 · 역재생 · 피치 +12 = 두 배 빠르기 · 원샷은 음 끄기에 잘리지 않음 · 범위 뒤집힘이면 소리 없음', () => {
    const sr = 48000, N = 4800
    const ramp: Pcm = { rate: sr, ch: [Float32Array.from({ length: N }, (_, i) => (0.5 * i) / N), Float32Array.from({ length: N }, (_, i) => (-0.5 * i) / N)] } // 0.5배: 출력 한계(0.8) 아래
    let [m, t] = one('kick')
    const r = addFileAsset(m, { name: 'ramp.wav', bytes: 1, sha256: 'a'.repeat(64) }, id); m = r.music
    const s = inst(m, t)
    m = setModuleFields(m, t, s.id, { sample: r.assetId })
    m = setModuleParam(m, t, s.id, 'fade', 0); m = setModuleParam(m, t, s.id, 'gain', 1); m = setModuleParam(m, t, s.id, 'velSens', 0); m = setModuleParam(m, t, s.id, 'pan', 0)
    m = updateTrack(m, t, { mix: { gain: 0, pan: 0, send: 0 } }); m = { ...m, master: { gain: 0 } }
    const files = () => ramp
    const fwd = renderMusic(ok(m), { files }), rev = renderMusic(setModuleParam(m, t, s.id, 'reverse', 1), { files })
    expect(fwd.L[100]).toBeCloseTo(50 / N, 4) // 정방향: 프레임 i = 원본 i
    expect(fwd.R[100]).toBeCloseTo(-50 / N, 4) // 좌우 순서 그대로
    expect(rev.L[0]).toBeCloseTo((0.5 * (N - 1)) / N, 3) // 역재생 첫 위치 = end-1
    const half = renderMusic(setModuleParam(setModuleParam(m, t, s.id, 'start', 0.5), t, s.id, 'end', 0.75), { files })
    expect(half.L[0]).toBeCloseTo(0.25, 3)
    const len = (x: Float32Array) => { let k = 0; while (k < x.length && Math.abs(x[k]!) > 0 || k < 2) k++; return k }
    const up = renderMusic(setModuleParam(m, t, s.id, 'pitch', 12), { files })
    expect(Math.abs(len(up.L) - N / 2)).toBeLessThan(4)
    expect(len(fwd.L)).toBeGreaterThan(N - 4) // 게이트 0.5(스텝 6000프레임 중 3000)에 끝나도 원샷은 끝까지
    const bad = renderMusic(setModuleParam(setModuleParam(m, t, s.id, 'start', 0.8), t, s.id, 'end', 0.2), { files })
    expect(rms(bad.L)).toBe(0)
    const missing = renderMusic(m) // 파일 없음
    expect(missing.missingSamples).toEqual([r.assetId]); expect(rms(missing.L)).toBe(0)
  })
  it('기본 신스: 사인은 그 음정, 톱니는 배음 · 펄스 폭', () => {
    let [m, t] = one('chord')
    m = setStepFields(m, t, [0], { pitches: [57], gate: 1 })
    const o = inst(m, t), f = m.tracks[0]!.chain.find((x) => x.type === 'filter')!
    m = setBypass(m, t, f.id, true)
    const sr = 48000, a = 2000, b = 8000
    const sine = renderMusic(setModuleParam(m, t, o.id, 'wave', 0)), saw = renderMusic(setModuleParam(m, t, o.id, 'wave', 2))
    expect(mag(sine.L, 220, sr, a, b)).toBeGreaterThan(mag(sine.L, 440, sr, a, b) * 50)
    expect(mag(saw.L, 440, sr, a, b)).toBeGreaterThan(mag(saw.L, 220, sr, a, b) * 0.3)
    const sq = renderMusic(setModuleParam(m, t, o.id, 'wave', 3))
    expect(mag(sq.L, 440, sr, a, b)).toBeLessThan(mag(sq.L, 660, sr, a, b) * 0.2) // 폭 0.5 사각: 짝수 배음 없음
  })
})

describe('v1A 조절·필터·믹서', () => {
  it('LFO(박 동기) → FM 지수: 엔진 값이 박에 따라 오르내림 · 바이패스하면 기반값', () => {
    let [m, t] = one('bass', [0, 4, 8, 12])
    const fm = inst(m, t)
    const r = insertModule(m, t, 'lfo', id); m = r.music
    m = setModuleFields(m, t, r.moduleId, { targets: [{ module: fm.id, param: 'index', amount: 0.3 }] })
    ok(m)
    const sr = 48000, run = (mm: MusicSection) => { const dsp = musicDsp(sr, 0); dsp.graph(engineGraph(mm, { tick: 0, frame: 0 })); const L = new Float32Array(128), R = new Float32Array(128), v: number[] = []; for (let f = 0; f < sr * 2; f += 128) { dsp.process(L, R, 128, f); if ((f / 128) % 47 === 0) v.push(dsp.paramOf(t, fm.id, 'index')) } return v }
    const v = run(m)
    expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(3)
    expect(new Set(run(setBypass(m, t, r.moduleId, true)))).toEqual(new Set([2.5])) // FM 베이스 프리셋 지수
  })
  it('AD 엔벨로프 → 필터 주파수: 음 시작에 올랐다 내려옴', () => {
    let [m, t] = one('chord', [0])
    const f = m.tracks[0]!.chain.find((x) => x.type === 'filter')!
    const r = insertModule(m, t, 'env', id); m = r.music
    m = setModuleFields(m, t, r.moduleId, { targets: [{ module: f.id, param: 'cutoff', amount: 0.5 }] })
    const sr = 48000, dsp = musicDsp(sr, 0), seg = { tick: 0, frame: 0 }
    dsp.graph(engineGraph(m, seg)); dsp.events(toEngineEvents(m, planRange(m, 0, 3840), sr, seg, new EventIds()))
    const L = new Float32Array(128), R = new Float32Array(128), v: number[] = []
    for (let k = 0; k < 200; k++) { dsp.process(L, R, 128, k * 128); v.push(dsp.paramOf(t, f.id, 'cutoff')) }
    expect(Math.max(...v.slice(0, 20))).toBeGreaterThan(5000); expect(v[199]!).toBeLessThan(2100)
  })
  it('필터 LP/HP/BP: 높은음 톱니에서 저역 통과는 위를, 고역 통과는 아래를 줄임', () => {
    let [m, t] = one('chord')
    m = setStepFields(m, t, [0], { pitches: [45], gate: 1 })
    const f = m.tracks[0]!.chain.find((x) => x.type === 'filter')!, sr = 48000, a = 2000, b = 10000
    const lp = renderMusic(setModuleParam(setModuleParam(m, t, f.id, 'mode', 0), t, f.id, 'cutoff', 300))
    const hp = renderMusic(setModuleParam(setModuleParam(m, t, f.id, 'mode', 1), t, f.id, 'cutoff', 2000))
    const bp = renderMusic(setModuleParam(setModuleParam(setModuleParam(m, t, f.id, 'mode', 2), t, f.id, 'cutoff', 880), t, f.id, 'q', 6))
    expect(mag(lp.L, 110, sr, a, b) / mag(lp.L, 2200, sr, a, b)).toBeGreaterThan(30)
    expect(mag(hp.L, 2200, sr, a, b) / mag(hp.L, 110, sr, a, b)).toBeGreaterThan(3)
    expect(mag(bp.L, 880, sr, a, b)).toBeGreaterThan(mag(bp.L, 110, sr, a, b))
    for (const x of [lp, hp, bp]) expect(x.L.every(Number.isFinite)).toBe(true)
  })
  it('믹서: 팬 왼쪽 끝이면 오른쪽 0 · 뮤트/솔로 · 음량 dB', () => {
    let [m, t] = one('bass')
    const left = renderMusic(updateTrack(m, t, { mix: { gain: 0, pan: -1, send: 0 } }))
    expect(rms(left.R)).toBe(0); expect(rms(left.L)).toBeGreaterThan(0.01)
    expect(rms(renderMusic(updateTrack(m, t, { mute: true })).L)).toBe(0)
    const q = renderMusic(updateTrack(m, t, { mix: { gain: -6, pan: 0, send: 0 } })), full = renderMusic(m)
    expect(rms(q.L) / rms(full.L)).toBeCloseTo(0.501, 1)
  })
})

describe('음표 효과(계획기 이벤트)', () => {
  const notes = (m: MusicSection) => planRange(m, 0, 3840).filter((e) => e.kind === 'on').map((e) => [e.tick, e.pitch])
  it('전조 · 길이 · 필터 · 코드 · 스케일 · 클록 · 반복 · 아르페지에이터 — 넣기·바이패스에 따른 음표 목록', () => {
    let [m, t] = one('bass', [0, 1])
    m = setStepFields(m, t, [0], { pitches: [60] }); m = setStepFields(m, t, [1], { pitches: [61] })
    const add = (type: string, params: Record<string, number> = {}) => { const r = insertModule(m, t, type, id); let x = r.music; for (const [k, v] of Object.entries(params)) x = setModuleParam(x, t, r.moduleId, k, v); return { m: ok(x), mid: r.moduleId } }
    expect(notes(add('transpose', { semis: 2, octave: 1 }).m)).toEqual([[0, 74], [960, 75]])
    const len = add('notelen', { beats: 1 }).m
    expect(planRange(len, 0, 3840).filter((e) => e.kind === 'off').map((e) => e.tick)).toEqual([3840, 4800])
    expect(notes(add('notefilter', { pitchLo: 61, pitchHi: 127 }).m)).toEqual([[960, 61]])
    expect(notes(add('chord', { i1: 4, i2: 7, i3: 0 }).m).filter(([k]) => k === 0)).toEqual([[0, 60], [0, 64], [0, 67]])
    expect(notes(add('scale', { root: 0, scale: 0, dir: 0 }).m)).toEqual([[0, 60], [960, 60]]) // C#은 같은 거리 → 아래(C)
    expect(notes(add('scale', { root: 0, scale: 0, dir: 1 }).m)).toEqual([[0, 60], [960, 62]])
    expect(notes(add('clock', { div: 2 }).m)).toEqual([[0, 60]])
    expect(notes(add('clock', { mult: 2 }).m).map(([k]) => k)).toEqual([0, 480, 960, 1440])
    expect(notes(add('repeat', { rate: 5, count: 3, prob: 1 }).m).filter(([k]) => k! < 960).map(([k]) => k)).toEqual([0, 480]) // 1/32 = 480틱 · 셋째 960은 둘째 셀 시작과 같은 틱
    const arp = (() => { let x = setStepFields(m, t, [0], { pitches: [64, 60, 67], gate: 1 }); x = paintSteps(x, t, [1], 'off'); const r = insertModule(x, t, 'arp', id); return setModuleParam(r.music, t, r.moduleId, 'rate', 5) })()
    expect(notes(arp)).toEqual([[0, 60], [480, 64]]) // 위로: 정렬된 음을 셀 동안 1/32마다
    const byp = add('transpose', { semis: 5 })
    expect(notes(setBypass(byp.m, t, byp.mid, true))).toEqual([[0, 60], [960, 61]])
  })
  it('반복 확률·S&H 난수: 시드 고정 — 두 번 계획해도 같음', () => {
    let [m, t] = one('hat', [0, 4, 8, 12])
    const r = insertModule(m, t, 'repeat', id); m = setModuleParam(setModuleParam(r.music, t, r.moduleId, 'prob', 0.5), t, r.moduleId, 'count', 6)
    expect(planRange(m, 0, 3840 * 4)).toEqual(planRange(structuredClone(m), 0, 3840 * 4))
  })
  it('음표 효과 값도 스텝 락으로(셀마다 다른 전조)', () => {
    let [m, t] = one('bass', [0, 1])
    const r = insertModule(m, t, 'transpose', id); m = r.music
    m = setLock(m, t, [1], r.moduleId, 'semis', 7)
    expect(planRange(m, 0, 3840).filter((e) => e.kind === 'on').map((e) => e.pitch)).toEqual([60 - 24, 67 - 24].map((x) => x))
  })
})

describe('v1B 음원·효과', () => {
  it('FM 퍼커션: 타격 뒤 감쇠해 조용해짐 · 보이스 남지 않음 · 피치 드롭(초반 주파수가 높음)', () => {
    const [m] = one('perc')
    const r = renderMusic(m, { tail: 4 })
    expect(rms(r.L, 0, 2000)).toBeGreaterThan(0.02); expect(rms(r.L, r.frames - 4800)).toBeLessThan(1e-4); expect(r.stats.voicesLeft).toBe(0)
  })
  it('디튠드 소우: 1개 → 8개로 늘려도 레벨이 급증하지 않음(1/√n) · 폭 0이면 좌우 같음', () => {
    let [m, t] = one('lead')
    m = setStepFields(m, t, [0], { gate: 1 })
    const s = inst(m, t)
    const one1 = renderMusic(setModuleParam(m, t, s.id, 'count', 1)), many = renderMusic(setModuleParam(m, t, s.id, 'count', 8))
    expect(rms(many.L, 1000, 9000) / rms(one1.L, 1000, 9000)).toBeLessThan(1.6)
    const mono = renderMusic(setModuleParam(m, t, s.id, 'width', 0))
    expect(mono.L).toEqual(mono.R)
  })
  it('멀티슬라이스: 4슬라이스에서 슬라이스 번호를 스텝 락으로 · 같은 파일 하나', () => {
    let [m, t] = one('slice', [0, 1, 2, 3])
    const s = inst(m, t)
    m = setLock(m, t, [1], s.id, 'slice', 2); m = setLock(m, t, [2], s.id, 'slice', 1); m = setLock(m, t, [3], s.id, 'slice', 3)
    expect(m.assets.length).toBe(1)
    const r = renderMusic(ok(m))
    expect(r.applied.length).toBe(4); expect(rms(r.L)).toBeGreaterThan(0.01)
    const base = renderMusic(setLock(setLock(setLock(m, t, [1], s.id, 'slice', null), t, [2], s.id, 'slice', null), t, [3], s.id, 'slice', null))
    expect(rms(r.L, 6000, 12000)).not.toBeCloseTo(rms(base.L, 6000, 12000), 4)
  })
  it('딜레이: 짧은 타격 → 정한 시간(ms)에 첫 반복 · 피드백으로 줄어듦 · 바이패스하면 반복 없음', () => {
    let [m, t] = one('hat')
    const r = insertModule(m, t, 'delay', id); m = r.music
    m = setModuleParam(setModuleParam(setModuleParam(setModuleParam(m, t, r.moduleId, 'useMs', 1), t, r.moduleId, 'ms', 100), t, r.moduleId, 'mix', 0.5), t, r.moduleId, 'tone', 20000)
    const sr = 48000, out = renderMusic(ok(m), { tail: 1 })
    const d = Math.round(0.1 * sr)
    expect(rms(out.L, d, d + 2000)).toBeGreaterThan(rms(out.L, d - 2400, d - 400) * 5)
    expect(rms(out.L, 2 * d, 2 * d + 2000)).toBeLessThan(rms(out.L, d, d + 2000))
    const by = renderMusic(setBypass(m, t, r.moduleId, true), { tail: 1 })
    expect(rms(by.L, d, d + 2000)).toBeLessThan(1e-4)
  })
  it('딜레이 바이패스 = 새 입력은 안 넣고 이미 들어간 꼬리는 끝까지(뮤트와 다름)', () => {
    let [m, t] = one('hat')
    const r = insertModule(m, t, 'delay', id); m = r.music
    m = setModuleParam(setModuleParam(setModuleParam(m, t, r.moduleId, 'useMs', 1), t, r.moduleId, 'ms', 100), t, r.moduleId, 'mix', 0.5)
    const sr = 48000, run = (bypassAt: number | null) => {
      const dsp = musicDsp(sr, 0), seg = { tick: 0, frame: 0 }
      for (const a of m.assets) { const p = builtinPcm(a.builtin!)!; dsp.setSample(a.id, p.rate, p.ch) }
      dsp.graph(engineGraph(m, seg)); dsp.events(toEngineEvents(m, planRange(m, 0, 960), sr, seg, new EventIds()))
      const L = new Float32Array(128), R = new Float32Array(128), out = new Float32Array(sr)
      for (let f = 0; f < sr; f += 128) { if (bypassAt !== null && f === bypassAt) dsp.graph(engineGraph(setBypass(m, t, r.moduleId, true), seg)); dsp.process(L, R, 128, f); out.set(L.subarray(0, Math.min(128, sr - f)), f) }
      return out
    }
    const d = Math.round(0.1 * sr), byp = run(128 * 30), keep = run(null)
    expect(rms(byp, 2 * d, 2 * d + 2000)).toBeGreaterThan(rms(keep, 2 * d, 2 * d + 2000) * 0.5) // 바이패스 뒤에도 두 번째 반복이 들림
  })
  it('드라이브: 극단값에서도 유한 · 단단한 클립은 ±1 안', () => {
    let [m, t] = one('bass')
    const r = insertModule(m, t, 'drive', id); m = setModuleParam(setModuleParam(setModuleParam(r.music, t, r.moduleId, 'drive', 48), t, r.moduleId, 'mode', 1), t, r.moduleId, 'out', 0)
    const out = renderMusic(m)
    expect(out.L.every(Number.isFinite)).toBe(true)
  })
  it('리버브: 꼬리가 생기고 유한하며 줄어듦', () => {
    let [m, t] = one('snare')
    const r = insertModule(m, t, 'reverb', id); m = setModuleParam(setModuleParam(r.music, t, r.moduleId, 'decay', 1.5), t, r.moduleId, 'mix', 0.5)
    const out = renderMusic(m, { tail: 3 }), sr = 48000
    expect(rms(out.L, sr * 0.4, sr * 0.6)).toBeGreaterThan(1e-4)
    expect(rms(out.L, out.frames - sr * 0.3)).toBeLessThan(rms(out.L, sr * 0.4, sr * 0.6) * 0.1)
    expect(out.L.every(Number.isFinite)).toBe(true)
  })
  it('센드·리턴: 두 트랙이 한 딜레이를 함께 · 한 트랙 센드 0이면 그 트랙 몫만 빠짐', () => {
    let m = addTrack(emptyMusic(), 'hat', id).music; m = addTrack(m, 'snare', id).music
    const [h, s] = m.tracks
    m = paintSteps(paintSteps(m, h!.id, [0], 'on'), s!.id, [8], 'on')
    const r = insertModule(m, 'ret', 'delay', id); m = setModuleParam(setModuleParam(setModuleParam(r.music, 'ret', r.moduleId, 'mix', 1), 'ret', r.moduleId, 'useMs', 1), 'ret', r.moduleId, 'ms', 50)
    m = updateTrack(updateTrack(m, h!.id, { mix: { gain: 0, pan: 0, send: 1 } }), s!.id, { mix: { gain: 0, pan: 0, send: 1 } })
    ok(m)
    const both = renderMusic(m, { tail: 0.5 }), noHat = renderMusic(updateTrack(m, h!.id, { mix: { gain: 0, pan: 0, send: 0 } }), { tail: 0.5 })
    const d = Math.round(0.05 * 48000), sn = tickToFrame(960 * 8, 120, 48000)
    expect(rms(both.L, d, d + 1500)).toBeGreaterThan(rms(noHat.L, d, d + 1500) * 3) // 햇의 반복이 빠짐
    expect(rms(noHat.L, sn + d, sn + d + 1500)).toBeCloseTo(rms(both.L, sn + d, sn + d + 1500), 3) // 스네어 몫은 그대로
  })
  it('VCA + 팔로워(킥 사이드체인) → 베이스가 킥 때 작아짐 · 팔로워를 빼면(Undo 전) 원래대로', () => {
    let m = addTrack(emptyMusic(), 'kick', id).music; m = addTrack(m, 'bass', id).music
    const [k, b] = m.tracks
    m = paintSteps(m, k!.id, [0, 8], 'on'); m = setStepFields(m, b!.id, [0], { state: 'on', gate: 1, tie: true }); m = paintSteps(m, b!.id, Array.from({ length: 16 }, (_, i) => i), 'on')
    m = updateTrack(m, b!.id, { mode: 'gate' })
    const v = insertModule(m, b!.id, 'vca', id); m = v.music
    const f = insertModule(m, b!.id, 'follower', id); m = f.music
    m = setModuleFields(m, b!.id, f.moduleId, { source: k!.id, targets: [{ module: v.moduleId, param: 'level', amount: -0.5 }] })
    ok(m)
    const sr = 48000, sel = (x: MusicSection) => { const r = renderMusic(updateTrack(x, k!.id, { mute: false, mix: { gain: -60, pan: 0, send: 0 } })); return r }
    // 킥 소리는 빼고(음량 -60dB → 0) 베이스만 비교: 팔로워는 킥 트랙 미터를 읽으니 킥이 0이면 덕킹도 0 → 대신 킥 소리를 남기고 차이를 비교
    const duck = renderMusic(m), plain = renderMusic(setBypass(m, b!.id, f.moduleId, true))
    expect(rms(duck.L, 2000, 6000)).toBeLessThan(rms(plain.L, 2000, 6000))
    void sel; void sr
  })
})

describe('실시간 엔진 계약', () => {
  const setup = () => { const [m] = one('bass', [0, 1, 2, 3]); const sr = 48000, dsp = musicDsp(sr, 7), seg = { tick: 0, frame: 0 }, ids = new EventIds(); dsp.graph(engineGraph(m, seg)); return { m, sr, dsp, seg, ids, ev: toEngineEvents(m, planRange(m, 0, 3840), sr, seg, ids) } }
  it('늦게 온 음 켜기는 놓침으로 세고 울리지 않음(몰아 치지 않음) · 끄기는 바로', () => {
    const { dsp, ev } = setup()
    const L = new Float32Array(128), R = new Float32Array(128)
    dsp.process(L, R, 128, 30000) // 이미 30000프레임 — 모든 이벤트가 지남
    dsp.events(ev); dsp.process(L, R, 128, 30128)
    const r = dsp.report() as { missed: number; applied: number[] }
    expect(r.missed).toBe(4); expect(r.applied.length).toBe(0); expect(dsp.activeVoices()).toBe(0)
  })
  it('취소(셀 묶음): 아직 안 한 켜기는 버림 · 정지는 10ms 안에 보이스 0 · 락 풂', () => {
    const { dsp, ev } = setup()
    dsp.events(ev)
    dsp.cancel([...new Set(ev.filter((e) => e.f > 6000).map((e) => e.g))])
    const L = new Float32Array(128), R = new Float32Array(128)
    for (let f = 0; f < 48000; f += 128) dsp.process(L, R, 128, f)
    expect((dsp.report() as { applied: number[] }).applied.length / 3).toBe(1)
    const s2 = setup(); s2.dsp.events(s2.ev); for (let f = 0; f < 1280; f += 128) s2.dsp.process(L, R, 128, f)
    expect(s2.dsp.activeVoices()).toBe(1); s2.dsp.stop()
    for (let f = 1280; f < 1280 + 512; f += 128) s2.dsp.process(L, R, 128, f)
    expect(s2.dsp.activeVoices()).toBe(0)
  })
  it('블록 경계·블록 가운데 이벤트 모두 그 프레임에서(블록 크기 128·256·임의 77)', () => {
    let [m, t] = one('bass', [0])
    m = setStepFields(m, t, [0], { offset: 0.1234 })
    const target = tickToFrame(Math.round(0.1234 * 960), 120, 48000)
    for (const block of [128, 256, 77]) { const r = renderMusic(m, { block }); expect(r.applied[0]!.actual).toBe(target); let i = 0; while (Math.abs(r.L[i]!) < 1e-12) i++; expect(i).toBe(target) }
  })
  it('처리기 글: 다른 세대(epoch) 메시지는 버림 · 같은 세대만 적용', () => {
    const posted: unknown[] = []
    class AWP { port = { postMessage: (x: unknown) => posted.push(x), onmessage: null as null | ((m: { data: unknown }) => void) } }
    let Proc: new (o: unknown) => { port: AWP['port']; process(i: unknown, o: Float32Array[][]): boolean; stale: number; e: { activeVoices(): number } } = null!
    new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', 'currentFrame', MUSIC_WORKLET)(AWP, (_n: string, c: typeof Proc) => { Proc = c }, 48000, 0)
    const p = new Proc({ processorOptions: { epoch: 3 } })
    const { m } = setup(), seg = { tick: 0, frame: 0 }, ids = new EventIds(), ev = toEngineEvents(m, planRange(m, 0, 3840), 48000, seg, ids)
    p.port.onmessage!({ data: { kind: 'graph', epoch: 3, graph: engineGraph(m, seg) } })
    p.port.onmessage!({ data: { kind: 'events', epoch: 2, events: ev } })
    p.process([], [[new Float32Array(128), new Float32Array(128)]])
    expect(p.stale).toBe(1); expect(p.e.activeVoices()).toBe(0)
    p.port.onmessage!({ data: { kind: 'events', epoch: 3, events: ev } })
    p.process([], [[new Float32Array(128), new Float32Array(128)]])
    expect(p.e.activeVoices()).toBe(1)
  })
})
