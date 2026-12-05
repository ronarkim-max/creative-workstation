/**
 * ARRANGE-2(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고"): 앞 자르기 · 트랙 사이 옮기기 · 여러 클립 · 편곡 길이 오토메이션 · AI의 시퀀서 말(app_music).
 * 등급: unit(같은 계획기·같은 엔진 — 소리 장치 없음). 실시간 = WAV는 같은 계획기를 쓰는 재생기와 렌더의 표본을 직접 견줌.
 */
import { describe, expect, it } from 'vitest'
import { addTrack, insertModule, paintSteps, setLock } from '../model/music-edit.ts'
import { addLane, setLanePoint, setLaneSpan, updateLane } from '../model/music-edit-seq.ts'
import { laneValueAt } from '../model/music-seqtypes.ts'
import { emptyMusic, musicProblems, TICKS_PER_BAR, type MusicSection } from '../model/music.ts'
import { addClip, arrangementEnd, moveClipToTrackReport, moveClips, removeClips, splitClip, startArrange, trimClipLeft } from '../model/music-arrange.ts'
import { planRange } from './music-plan.ts'
import { renderMusic } from './music-render.ts'
import { MusicPlayer } from './music-player.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { applyMusicOps, describeMusic } from './ai-music-ops.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const BAR = TICKS_PER_BAR, BEAT = 3840
const ons = (m: MusicSection, from: number, to: number) => planRange(m, from, to, {}).filter((e) => e.kind === 'on').map((e) => e.tick)
const kick = (hits = [0, 4, 8, 12]): MusicSection => { let m = addTrack(emptyMusic(), 'kick', id).music; m = paintSteps(m, m.tracks[0]!.id, hits, 'on'); return m }

describe('ARRANGE-2 앞 자르기(left-trim)', () => {
  it('앞을 자르면 남은 부분의 음은 같은 틱에 그대로(내용이 시간줄에 붙어 있음) · 다시 늘이면 원래대로', () => {
    let m = kick([0, 6, 12]); const t = m.tracks[0]!.id
    m = startArrange(m, t, 4 * BAR, id); const c = m.tracks[0]!.arr![0]!.id
    const before = ons(m, 0, 4 * BAR)
    const cut = trimClipLeft(m, t, c, BAR + 2 * BEAT, id)
    expect(musicProblems(cut)).toEqual([])
    expect(cut.tracks[0]!.arr![0]).toMatchObject({ start: BAR + 2 * BEAT, length: 4 * BAR - (BAR + 2 * BEAT), from: BAR + 2 * BEAT })
    expect(ons(cut, 0, 4 * BAR)).toEqual(before.filter((x) => x >= BAR + 2 * BEAT))
    const back = trimClipLeft(cut, t, c, 0, id)
    expect(back.tracks[0]!.arr![0]).toEqual(m.tracks[0]!.arr![0]) // from 0은 칸을 남기지 않음
    expect(ons(back, 0, 4 * BAR)).toEqual(before)
  })
  it('끝은 안 움직임 · 최소 길이 아래로 안 줄어듦 · 한 번짜리 클립은 내용의 처음보다 앞으로 못 늘임 · 되풀이 클립은 거꾸로 감아 채움', () => {
    let m = kick(); const t = m.tracks[0]!.id
    m = startArrange(m, t, 8 * BAR, id)
    m = splitClip(m, t, m.tracks[0]!.arr![0]!.id, 2 * BAR, id).music // 뒤 조각: start 2마디 · from 2마디
    const right = m.tracks[0]!.arr![1]!
    m = { ...m, tracks: m.tracks.map((x) => ({ ...x, arr: [right] })) }
    const tiny = trimClipLeft(m, t, right.id, 99 * BAR, id).tracks[0]!.arr![0]!
    expect(tiny.start + tiny.length).toBe(8 * BAR); expect(tiny.length).toBe(240)
    const grown = trimClipLeft(m, t, right.id, BAR + BEAT, id).tracks[0]!.arr![0]! // 되풀이: 한 마디 내용을 거꾸로 감음
    expect(grown).toMatchObject({ start: BAR + BEAT, length: 8 * BAR - (BAR + BEAT), from: BAR + BEAT })
    const whole = kick(); expect(ons({ ...m, tracks: [{ ...m.tracks[0]!, arr: [grown] }] }, 0, 8 * BAR)).toEqual(ons(startArrange(whole, whole.tracks[0]!.id, 8 * BAR, id), 0, 8 * BAR).filter((x) => x >= BAR + BEAT))
    const once = { ...m, tracks: [{ ...m.tracks[0]!, arr: [{ ...right, loop: false, from: BEAT }] }] }
    expect(trimClipLeft(once, t, right.id, 0, id).tracks[0]!.arr![0]).toMatchObject({ start: 2 * BAR - BEAT }) // from 0까지만(그 앞은 내용이 없음)
  })
  it('실시간 = WAV: 앞을 자른 클립을 재생기가 그린 표본과 렌더가 같다', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music; const t = m.tracks[0]!.id // FM 베이스: 샘플 없이 엔진이 바로 냄
    m = paintSteps(m, t, [0, 6, 12], 'on')
    m = startArrange(m, t, 2 * BAR, id); m = trimClipLeft(m, t, m.tracks[0]!.arr![0]!.id, BEAT + 960, id)
    const sr = 12000, frames = sr * 4
    const w = renderMusic(m, { sampleRate: sr, range: { from: 0, to: 2 * BAR } })
    const p = new MusicPlayer(sr, () => musicDsp(sr, m.seed))
    p.play(m, 0, 0)
    const L = new Float32Array(frames), R = new Float32Array(frames), bl = new Float32Array(128), br = new Float32Array(128)
    for (let f = 0; f + 128 <= frames; f += 128) { bl.fill(0); br.fill(0); p.process(bl, br, 128, f); L.set(bl, f); R.set(br, f) }
    let peak = 0, diff = 0
    for (let i = 0; i < frames - 128; i++) { peak = Math.max(peak, Math.abs(L[i]!)); diff = Math.max(diff, Math.abs(L[i]! - w.L[i]!)) }
    expect(peak).toBeGreaterThan(0.01); expect(diff).toBe(0)
  })
})

describe('ARRANGE-2 트랙 사이 옮기기 · 여러 클립', () => {
  it('클립이 내용을 갖고 다른 트랙으로: 연결 클립은 원래 트랙 패턴의 사본을 갖고 감 · 받는 트랙이 편곡 전이면 그 되풀이를 연결 클립으로 남김 · 락은 빠지고 셈', () => {
    let m = kick([0, 8]); const a = m.tracks[0]!.id
    const r2 = addTrack(m, 'hat', id); m = paintSteps(r2.music, r2.trackId, [2, 6, 10, 14], 'on'); const b = r2.trackId
    const mod = insertModule(m, a, 'filter', id); m = setLock(mod.music, a, [0], mod.moduleId, 'cutoff', 500)
    m = startArrange(m, a, 4 * BAR, id); const c = m.tracks[0]!.arr![0]!.id
    const hatBefore = planRange(m, 0, 4 * BAR, {}).filter((e) => e.kind === 'on' && e.track === b).map((e) => e.tick)
    const r = moveClipToTrackReport(m, a, c, b, 2 * BAR, id)
    expect(musicProblems(r.music)).toEqual([])
    expect(r).toMatchObject({ locksDropped: 1, startedArrange: true })
    expect(r.music.tracks[0]!.arr).toEqual([])
    const hat = r.music.tracks[1]!.arr!
    expect(hat.map((x) => [x.start / BAR, x.length / BAR, !!x.steps])).toEqual([[0, 2, false], [2, 4, true]])
    expect(hat[1]!.steps!.steps.filter((s) => s.state === 'on').length).toBe(2) // 킥의 패턴(0·8)이 따라옴
    const after = planRange(r.music, 0, 6 * BAR, {}).filter((e) => e.kind === 'on')
    expect(after.every((e) => e.track === b)).toBe(true)
    expect(after.filter((e) => e.tick < 2 * BAR).map((e) => e.tick)).toEqual(hatBefore.filter((x) => x < 2 * BAR)) // 받는 트랙의 앞부분은 그대로
    expect(after.filter((e) => e.tick >= 2 * BAR).map((e) => (e.tick - 2 * BAR) % BAR)).toEqual([0, 2 * BEAT, 0, 2 * BEAT, 0, 2 * BEAT, 0, 2 * BEAT])
  })
  it('여러 클립을 같은 만큼 옮김(자기들끼리 자리를 지킴 · 0 아래로 안 감 · 놓인 자리의 다른 클립은 비켜남) · 같이 지움', () => {
    let m = kick(); const t = m.tracks[0]!.id
    m = { ...m, tracks: m.tracks.map((x) => ({ ...x, arr: [] })) }
    const ids: string[] = []
    for (const s of [1, 2, 6]) { const r = addClip(m, t, s * BAR, BAR, id); m = r.music; ids.push(r.clipId) }
    const two = [{ track: t, clip: ids[0]! }, { track: t, clip: ids[1]! }]
    const left = moveClips(m, two, -5 * BAR, id)
    expect(left.tracks[0]!.arr!.map((c) => c.start / BAR)).toEqual([0, 1, 6]) // 가장 앞이 0에 닿는 만큼만
    const right = moveClips(m, two, 4 * BAR, id)
    expect(musicProblems(right)).toEqual([])
    expect(right.tracks[0]!.arr!.map((c) => [c.id, c.start / BAR])).toEqual([[ids[0], 5], [ids[1], 6]]) // 6마디에 있던 클립은 덮여 빠짐
    expect(removeClips(m, two).tracks[0]!.arr!.map((c) => c.id)).toEqual([ids[2]])
  })
})

describe('ARRANGE-2 편곡 길이 오토메이션', () => {
  it('옛 레인(span 없음)은 값이 그대로(레인 길이로 되풀이) · 편곡 길이 레인은 되풀이하지 않고 마지막 값을 지킴 · 64마디를 넘는 점도 검사 통과', () => {
    let m = kick(); const t = m.tracks[0]!.id
    const f = insertModule(m, t, 'filter', id); m = f.music
    const l = addLane(m, t, id, 'cut', { module: f.moduleId, param: 'cutoff', min: 100, max: 8000 }); m = l.music
    m = updateLane(m, t, l.laneId, { length: BAR })
    m = setLanePoint(m, t, l.laneId, 0, 0, 'linear'); m = setLanePoint(m, t, l.laneId, BAR / 2, 1, 'linear')
    const old = m.tracks[0]!.lanes![0]!
    const v0 = [0, BAR / 4, BAR / 2, BAR + BAR / 4, 5 * BAR + BAR / 4].map((x) => laneValueAt(old, x))
    expect(v0[1]).toBeCloseTo(0.5); expect(v0[3]).toBeCloseTo(0.5); expect(v0[4]).toBeCloseTo(0.5) // 되풀이
    const a = setLaneSpan(m, t, l.laneId, true, 100 * BAR); m = a.music
    expect(m.tracks[0]!.lanes![0]).toMatchObject({ span: 'arr', length: 100 * BAR })
    m = setLanePoint(m, t, l.laneId, 80 * BAR, 0.25, 'hold')
    expect(musicProblems(m)).toEqual([])
    const lane = m.tracks[0]!.lanes![0]!
    expect(laneValueAt(lane, BAR / 4)).toBeCloseTo(0.5)
    expect(laneValueAt(lane, 40 * BAR + BAR / 4)).toBeCloseTo(1 - 0.75 * ((40 * BAR - BAR / 4) / (80 * BAR - BAR / 2)), 6) // 한 번의 긴 곡선
    expect(laneValueAt(lane, 99 * BAR)).toBe(0.25); expect(laneValueAt(lane, 5000 * BAR)).toBe(0.25)
    // 계획기: 70마디 근처에서도 값이 계속 바뀜(옛 방식이면 같은 한 마디가 되풀이)
    const locks = planRange(m, 70 * BAR, 70 * BAR + BEAT, {}).filter((e) => e.kind === 'lock' && e.param === 'cutoff')
    expect(locks.length).toBeGreaterThan(1)
    expect(locks[0]!.value!).toBeGreaterThan(locks[locks.length - 1]!.value!)
    // 되풀이로 되돌리면 64마디 뒤 점은 빠지고 셈
    const b = setLaneSpan(m, t, l.laneId, false, 0)
    expect(b.dropped).toBe(1); expect(b.music.tracks[0]!.lanes![0]!.span).toBeUndefined(); expect(musicProblems(b.music)).toEqual([])
    expect(musicProblems({ ...m, tracks: [{ ...m.tracks[0]!, lanes: [{ ...lane, span: 'x' as 'arr' }] }] }).join()).toContain('span')
  })
})

describe('ARRANGE-2 AI의 시퀀서 말(app_music)', () => {
  it('트랙·기본 패턴·클립(스텝/음표)·옮기기·되풀이 구간·템포를 한 부름에 — 별명으로 잇고 검사를 통과 · 계획기가 그 음을 냄', () => {
    const r = applyMusicOps(undefined, [
      { op: 'bpm', bpm: 120 },
      { op: 'track', preset: 'kick', as: 'k' },
      { op: 'track', preset: 'bass', name: '베이스', as: 'b' },
      { op: 'pattern', track: '$k', steps: 'x...x...x...x...' },
      { op: 'clip', track: '$k', start: 0, length: 16, steps: 'x..x..x...x.X...', as: 'intro' },
      { op: 'clip', track: '$b', start: 8, length: 8, notes: [{ at: 0, dur: 1, pitch: 36 }, { at: 2.5, dur: 0.5, pitch: 43, vel: 90 }], content: 4, name: 'riff' },
      { op: 'clip', track: '$k', start: 400, length: 4 },
      { op: 'loop', from: 0, to: 16 },
    ], id)
    expect(musicProblems(r.music)).toEqual([])
    expect(Object.keys(r.alias).sort()).toEqual(['$b', '$intro', '$k'])
    const [k, b] = r.music.tracks
    expect(k!.arr!.map((c) => [c.start / BEAT, c.length / BEAT, !!c.steps])).toEqual([[0, 16, true], [400, 4, false]]) // 100마디 뒤에도 — 길이 제한 없음
    expect(k!.steps.slice(0, 16).filter((s) => s.state === 'on').length).toBe(4)
    expect(b!.arr![0]).toMatchObject({ start: 8 * BEAT, length: 8 * BEAT, loop: true, name: 'riff' })
    expect(b!.arr![0]!.midi).toMatchObject({ length: 4 * BEAT })
    expect(r.music.loop).toEqual({ from: 0, to: 16 * BEAT })
    expect(arrangementEnd(r.music)).toBe(404 * BEAT)
    const bass = planRange(r.music, 0, 16 * BEAT, {}).filter((e) => e.kind === 'on' && e.track === b!.id).map((e) => [e.tick / BEAT, e.pitch])
    expect(bass).toEqual([[8, 36], [10.5, 43], [12, 36], [14.5, 43]]) // 4박 내용이 8박 클립 안에서 두 바퀴
    // 다음 부름: 진짜 id로 옮기고(다른 트랙으로도) 지움
    const next = applyMusicOps(r.music, [{ op: 'move', track: k!.id, clip: r.alias.$intro, start: 4 }, { op: 'resize', track: k!.id, clip: r.alias.$intro, length: 8 }, { op: 'remove', track: k!.id, clip: k!.arr![1]!.id }], id)
    expect(next.music.tracks[0]!.arr!.map((c) => [c.start / BEAT, c.length / BEAT])).toEqual([[4, 8]])
    const moved = applyMusicOps(next.music, [{ op: 'move', track: k!.id, clip: r.alias.$intro, to: b!.id, start: 0 }], id)
    expect(musicProblems(moved.music)).toEqual([]); expect(moved.music.tracks[1]!.arr!.map((c) => c.id)).toContain(r.alias.$intro)
    const d = describeMusic(r.music)!
    expect(d).toMatchObject({ bpm: 120, barSeconds: 2, end: 404, loop: { from: 0, to: 16 } })
    expect(d.tracks[0]).toMatchObject({ id: k!.id, pattern: 'x...x...x...x...' })
  })
  it('틀린 부름은 던짐(아무것도 안 바뀜 — 순수) · 이유에 어느 op·무엇이 틀렸는지', () => {
    const base = kick(), frozen = JSON.stringify(base)
    const bad = (ops: unknown[]) => { try { applyMusicOps(base, ops, id); return '' } catch (e) { return (e as Error).message } }
    expect(bad([{ op: 'clip', track: 'nope', start: 0, length: 4 }])).toMatch(/ops\[0\]\.track: 없는 트랙 nope/)
    expect(bad([{ op: 'track', preset: 'kick' }, { op: 'clip', track: '$x', start: 0, length: 4 }])).toMatch(/ops\[1\].*별명/)
    expect(bad([{ op: 'clip', track: base.tracks[0]!.id, start: 0, length: 4, notes: [{ at: 9, dur: 1, pitch: 60 }] }])).toMatch(/내용 길이/)
    expect(bad([{ op: 'bpm', bpm: 9000 }])).toMatch(/bpm/)
    expect(bad([{ op: 'dance' }])).toMatch(/op:/)
    expect(bad([])).toMatch(/1~64/)
    expect(JSON.stringify(base)).toBe(frozen)
  })
  it('ART-TIDEWELL-01: 스텝 말에 확률·미세 타이밍·세기·게이트(사람 스텝 칸과 같은 칸) · 계획기가 확률대로 거르고 미세 타이밍만큼 옮김 · 틀린 값·없는 스텝은 던짐', () => {
    const r = applyMusicOps(undefined, [{ op: 'track', preset: 'perc', as: 'p' }, { op: 'clip', track: '$p', start: 0, length: 64, steps: { length: 16, hits: [0, 4, 8, 12], prob: { 4: 0.5 }, offset: { 8: 0.25 }, vel: { 0: 30 }, gate: { 12: 0.2 } } }], id)
    expect(musicProblems(r.music)).toEqual([])
    const st = r.music.tracks[0]!.arr![0]!.steps!.steps
    expect(st[4]!.prob).toBe(0.5); expect(st[8]!.offset).toBe(0.25); expect(st[0]!.velocity).toBe(30); expect(st[12]!.gate).toBe(0.2)
    expect(st[0]!.prob).toBeUndefined()
    const on = planRange(r.music, 0, 16 * BAR, {}).filter((e) => e.kind === 'on')
    const at = (k: number) => on.filter((e) => e.tick % BAR === k).length
    expect(at(0)).toBe(16); expect(at(8 * 960 + 240)).toBe(16) // 미세 타이밍 0.25 × 1/16(960틱) = 240틱 늦게 · 16회 모두
    expect(at(4 * 960)).toBeGreaterThan(2); expect(at(4 * 960)).toBeLessThan(14) // 확률 0.5 — 16회 중 일부(시드 고정이라 늘 같은 수)
    const bad = (steps: unknown) => { try { applyMusicOps(r.music, [{ op: 'pattern', track: r.music.tracks[0]!.id, steps }], id); return '' } catch (e) { return (e as Error).message } }
    expect(bad({ hits: [0], prob: { 0: 2 } })).toMatch(/prob\.0: 0\.\.1/)
    expect(bad({ hits: [0], offset: { 0: 0.6 } })).toMatch(/offset/)
    expect(bad({ hits: [0], vel: { 40: 90 } })).toMatch(/vel: 없는 스텝 40/)
  })
})
