/**
 * ARRANGE-3(사용자 2026-11-21 15:27 "진짜 에이블톤 같은 시퀀서" · 19:09 "아직 안된것 일단 구현하고"): 여러 클립을 다른 트랙으로 같이 · 여러 클립 복제 · 클립 이름 — AI 말(app_music)도 같은 함수.
 * 등급: unit(같은 계획기·같은 엔진 — 소리 장치 없음). 실시간 = WAV는 재생기와 렌더의 표본을 직접 견줌.
 */
import { describe, expect, it } from 'vitest'
import { addTrack, insertModule, paintSteps, setLock } from '../model/music-edit.ts'
import { emptyMusic, musicProblems, TICKS_PER_BAR, type MusicSection } from '../model/music.ts'
import { addClip, moveClips, startArrange } from '../model/music-arrange.ts'
import { clampShift, duplicateClips, moveClipsAcross, renameClip } from '../model/music-arrange3.ts'
import { planRange } from './music-plan.ts'
import { renderMusic } from './music-render.ts'
import { MusicPlayer } from './music-player.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { applyMusicOps } from './ai-music-ops.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const BAR = TICKS_PER_BAR, BEAT = 3840
const onsOf = (m: MusicSection, track: string, from: number, to: number) => planRange(m, from, to, {}).filter((e) => e.kind === 'on' && e.track === track).map((e) => [e.tick, e.pitch])
/** 킥(0·8) · 하이햇(2·6·10·14) · 베이스(0·6·12) — 셋째는 편곡 전 · sampleFree = 셋 다 FM 베이스(샘플 없이 엔진이 바로 냄 — 표본 견주기용) */
const three = (sampleFree = false): MusicSection => {
  let m = addTrack(emptyMusic(), sampleFree ? 'bass' : 'kick', id).music; m = paintSteps(m, m.tracks[0]!.id, [0, 8], 'on')
  const h = addTrack(m, sampleFree ? 'bass' : 'hat', id); m = paintSteps(h.music, h.trackId, [2, 6, 10, 14], 'on')
  const b = addTrack(m, 'bass', id); m = paintSteps(b.music, b.trackId, [0, 6, 12], 'on')
  return m
}

describe('ARRANGE-3 여러 클립을 다른 트랙으로 같이', () => {
  it('묶음이 트랙 간격·시간 간격 그대로 아래로: 연결 클립은 원래 패턴 사본을 갖고 감 · 받는 트랙이 편곡 전이면 그 되풀이를 연결 클립으로 남김 · 락은 빠지고 셈 · 옮긴 음은 같은 음이 delta만큼 뒤에', () => {
    let m = three(); const [k, h, b] = m.tracks.map((t) => t.id) as [string, string, string]
    const mod = insertModule(m, k, 'filter', id); m = setLock(mod.music, k, [0], mod.moduleId, 'cutoff', 500)
    m = { ...m, tracks: m.tracks.map((t, i) => (i < 2 ? { ...t, arr: [] } : t)) }
    const c1 = addClip(m, k, 0, BAR, id, true); m = c1.music // 킥 연결 클립(0~1마디)
    const c2 = addClip(m, h, 2 * BAR, BAR, id); m = c2.music // 하이햇 자기 내용(빈) — 내용을 채움
    m = { ...m, tracks: m.tracks.map((t) => (t.id !== h ? t : { ...t, arr: t.arr!.map((c) => ({ ...c, steps: { ...c.steps!, steps: c.steps!.steps.map((s, i) => (i % 4 === 1 ? { ...s, state: 'on' as const } : s)) } })) })) }
    const kickBefore = onsOf(m, k, 0, BAR), hatBefore = onsOf(m, h, 2 * BAR, 3 * BAR)
    const sel = [{ track: k, clip: c1.clipId }, { track: h, clip: c2.clipId }]
    const r = moveClipsAcross(m, sel, BAR, 1, id)
    expect(musicProblems(r.music)).toEqual([])
    expect(r).toMatchObject({ shift: 1, delta: BAR, locksDropped: 1, startedArrange: [b] })
    expect(r.moved).toEqual([{ track: h, clip: c1.clipId }, { track: b, clip: c2.clipId }])
    const [K, H, B] = r.music.tracks
    expect(K!.arr).toEqual([])
    expect(H!.arr!.map((c) => [c.id, c.start / BAR, !!c.steps])).toEqual([[c1.clipId, 1, true]]) // 연결 → 자기 내용(킥 패턴 사본)
    expect(B!.arr!.map((c) => [c.start / BAR, c.length / BAR, !!c.steps])).toEqual([[0, 3, false], [3, 1, true]]) // 받는 트랙: 앞부분은 그대로 되풀이
    // 옮긴 음: 트랙만 바뀌고 같은 자리(+1마디) — 음정은 받는 트랙의 소리가 정함, 틱은 그대로
    expect(onsOf(r.music, h, BAR, 2 * BAR).map((x) => x[0])).toEqual(kickBefore.map((x) => x[0]! + BAR))
    expect(onsOf(r.music, b, 3 * BAR, 4 * BAR).map((x) => x[0])).toEqual(hatBefore.map((x) => x[0]! + BAR))
    expect(onsOf(r.music, b, 0, 3 * BAR)).toEqual(onsOf(m, b, 0, 3 * BAR)) // 받는 트랙의 앞부분 소리 그대로
    expect(onsOf(r.music, k, 0, 4 * BAR)).toEqual([])
  })
  it('트랙 밖·0 아래로는 닿는 만큼만(묶음 모양 그대로) · shift 0은 moveClips 그대로 · 위로도 · 받는 자리의 다른 클립은 비켜남', () => {
    let m = three(); const [k, h, b] = m.tracks.map((t) => t.id) as [string, string, string]
    for (const t of [k, h, b]) m = startArrange(m, t, 4 * BAR, id)
    const a = m.tracks[1]!.arr![0]!.id, c = m.tracks[2]!.arr![0]!.id
    const sel = [{ track: h, clip: a }, { track: b, clip: c }]
    expect(clampShift(m, sel, 5)).toBe(0); expect(clampShift(m, sel, -5)).toBe(-1)
    expect(moveClipsAcross(m, sel, 0, 5, id).music).toBe(m) // 아래로 갈 줄이 없음 → 그대로
    expect(moveClipsAcross(m, sel, 2 * BAR, 0, id).music).toEqual(moveClips(m, sel, 2 * BAR, id))
    const up = moveClipsAcross(m, sel, -BAR, -3, id) // 위로 한 줄만 · 0 아래로 안 감
    expect(up).toMatchObject({ shift: -1, delta: 0 })
    expect(musicProblems(up.music)).toEqual([])
    expect(up.music.tracks.map((t) => t.arr!.map((x) => x.id))).toEqual([[a], [c], []]) // 킥의 4마디 클립은 덮여 빠짐(나중 것이 이김)
  })
})

describe('ARRANGE-3 여러 클립 복제 · 이름', () => {
  it('고른 것 전부를 묶음 길이만큼 뒤에: 간격·트랙 그대로 · 새 ID · 내용 사본(따로 고칠 수 있음) · 소리가 같은 모양으로 되풀이', () => {
    let m = three(); const [k, h] = m.tracks.map((t) => t.id) as [string, string]
    m = { ...m, tracks: m.tracks.map((t, i) => (i < 2 ? { ...t, arr: [] } : t)) }
    const a = addClip(m, k, 0, BAR, id); m = a.music
    m = { ...m, tracks: m.tracks.map((t) => (t.id !== k ? t : { ...t, arr: t.arr!.map((c) => ({ ...c, steps: { ...c.steps!, steps: c.steps!.steps.map((s, i) => (i === 0 || i === 8 ? { ...s, state: 'on' as const } : s)) } })) })) }
    const c = addClip(m, h, BAR, 2 * BAR, id, true); m = c.music
    const r = duplicateClips(m, [{ track: k, clip: a.clipId }, { track: h, clip: c.clipId }], id)
    expect(musicProblems(r.music)).toEqual([])
    expect(r.ids.map((x) => x.track)).toEqual([k, h])
    const K = r.music.tracks[0]!.arr!, H = r.music.tracks[1]!.arr!
    expect(K.map((x) => x.start / BAR)).toEqual([0, 3]); expect(H.map((x) => [x.start / BAR, x.length / BAR, !!x.steps])).toEqual([[1, 2, false], [4, 2, false]]) // 묶음 길이 3마디 · 연결 클립의 복제는 연결
    expect(K[1]!.id).toBe(r.ids[0]!.clip); expect(K[1]!.steps!.steps[0]!.id).not.toBe(K[0]!.steps!.steps[0]!.id)
    for (const t of [k, h]) expect(onsOf(r.music, t, 3 * BAR, 6 * BAR).map((x) => x[0]! - 3 * BAR)).toEqual(onsOf(m, t, 0, 3 * BAR).map((x) => x[0]))
    expect(duplicateClips(m, [], id).music).toBe(m)
  })
  it('이름: 앞뒤 빈칸 빼고 80자 · 빈 글이면 이름을 뺌 · 검사 통과 · 없는 클립은 던짐', () => {
    let m = kickArr(); const t = m.tracks[0]!.id, c = m.tracks[0]!.arr![0]!.id
    m = renameClip(m, t, c, '  인트로  ')
    expect(m.tracks[0]!.arr![0]!.name).toBe('인트로'); expect(musicProblems(m)).toEqual([])
    expect(renameClip(m, t, c, 'x'.repeat(200)).tracks[0]!.arr![0]!.name!.length).toBe(80)
    expect('name' in renameClip(m, t, c, '   ').tracks[0]!.arr![0]!).toBe(false)
    expect(() => renameClip(m, t, 'nope', 'a')).toThrow(/없는 클립/)
  })
})
const kickArr = (): MusicSection => { const m = three(); return startArrange(m, m.tracks[0]!.id, 2 * BAR, id) }

describe('ARRANGE-3 실시간 = WAV · AI 말', () => {
  it('묶음째 트랙 사이로 옮기고 복제한 편곡을 재생기가 그린 표본과 렌더가 같다(표본 차 0)', () => {
    let m = three(true); const [k, h, b] = m.tracks.map((t) => t.id) as [string, string, string]
    for (const t of [k, h]) m = startArrange(m, t, BAR, id)
    const sel = [{ track: k, clip: m.tracks[0]!.arr![0]!.id }, { track: h, clip: m.tracks[1]!.arr![0]!.id }]
    const moved = moveClipsAcross(m, sel, BEAT, 1, id); m = moved.music
    m = duplicateClips(m, moved.moved, id).music
    expect(musicProblems(m)).toEqual([]); expect(m.tracks[2]!.id).toBe(b)
    const sr = 12000, frames = sr * 5
    const w = renderMusic(m, { sampleRate: sr, range: { from: 0, to: 3 * BAR } })
    const p = new MusicPlayer(sr, () => musicDsp(sr, m.seed))
    p.play(m, 0, 0)
    const L = new Float32Array(frames), bl = new Float32Array(128), br = new Float32Array(128)
    for (let f = 0; f + 128 <= frames; f += 128) { bl.fill(0); br.fill(0); p.process(bl, br, 128, f); L.set(bl, f) }
    let peak = 0, diff = 0
    for (let i = 0; i < frames - 128; i++) { peak = Math.max(peak, Math.abs(L[i]!)); diff = Math.max(diff, Math.abs(L[i]! - w.L[i]!)) }
    expect(peak).toBeGreaterThan(0.01); expect(diff).toBe(0)
  })
  it('app_music rename · shift(박·트랙 줄) · dup — 사람과 같은 함수 · 틀리면 아무것도 안 바뀜', () => {
    const r = applyMusicOps(undefined, [
      { op: 'track', preset: 'kick', as: 'k' }, { op: 'track', preset: 'hat', as: 'h' }, { op: 'track', preset: 'bass', as: 'b' },
      { op: 'clip', track: '$k', start: 0, length: 4, steps: 'x...x...x...x...', as: 'c1' },
      { op: 'clip', track: '$h', start: 4, length: 4, steps: '..x...x...x...x.', as: 'c2' },
    ], id)
    const [k, h, b] = r.music.tracks.map((t) => t.id) as [string, string, string]
    const next = applyMusicOps(r.music, [
      { op: 'rename', track: k, clip: r.alias.$c1, name: '드롭' },
      { op: 'shift', clips: [{ track: k, clip: r.alias.$c1 }, { track: h, clip: r.alias.$c2 }], by: 4, tracks: 1 },
      { op: 'dup', clips: [{ track: h, clip: r.alias.$c1 }, { track: b, clip: r.alias.$c2 }] },
    ], id)
    expect(musicProblems(next.music)).toEqual([])
    const [K, H, B] = next.music.tracks
    expect(K!.arr).toEqual([])
    expect(H!.arr!.map((c) => [c.start / BEAT, c.name ?? ''])).toEqual([[4, '드롭'], [12, '드롭']]) // 이름도 복제를 따라감
    expect(B!.arr!.filter((c) => c.steps).map((c) => c.start / BEAT)).toEqual([8, 16])
    const frozen = JSON.stringify(r.music)
    expect(() => applyMusicOps(r.music, [{ op: 'rename', track: k, clip: r.alias.$c1, name: 'ok' }, { op: 'shift', clips: [{ track: k, clip: 'nope' }] }], id)).toThrow(/ops\[1\]\.clips\[0\]: 없는 클립/)
    expect(() => applyMusicOps(r.music, [{ op: 'dup', clips: [] }], id)).toThrow(/clips/)
    expect(JSON.stringify(r.music)).toBe(frozen)
  })
})
