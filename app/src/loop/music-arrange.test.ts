/** ARRANGE-01 편곡: 클립 모델 · 옛 작품 그대로 · 아무 위치에서 계획 · 범위 그리기 · 되풀이 구간. 등급: unit(같은 계획기·같은 엔진 — 소리 장치 없음). */
import { describe, expect, it } from 'vitest'
import { addTrack, paintSteps, templateMusic, toggleStep } from '../model/music-edit.ts'
import { emptyMusic, musicProblems, TICKS_PER_BAR, type MusicSection } from '../model/music.ts'
import { addClip, arrangementEnd, carve, duplicateClip, lensIn, lensOut, moveClip, playingAt, removeClip, resizeClip, setLoopRegion, splitClip, startArrange, stopArrange, unlinkClip } from '../model/music-arrange.ts'
import { planRange } from './music-plan.ts'
import { renderMusic } from './music-render.ts'
import { MusicPlayer } from './music-player.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const BAR = TICKS_PER_BAR
const ons = (m: MusicSection, from: number, to: number, opts = {}) => planRange(m, from, to, opts).filter((e) => e.kind === 'on')
const kick = (): MusicSection => { let m = addTrack(emptyMusic(), 'kick', id).music; m = paintSteps(m, m.tracks[0]!.id, [0, 4, 8, 12], 'on'); return m }
const same = (a: Float32Array, b: Float32Array, at = 0) => { for (let i = 0; i < b.length; i++) if (a[at + i] !== b[i]) return i; return -1 }

describe('ARRANGE-01 클립 모델', () => {
  it('옛 작품(arr 없음)은 검사·계획이 그대로 · 편곡 시작 = 0틱의 연결 클립 하나(그 길이 안의 계획은 음 글만 다르고 틱·음정·세기가 같음)', () => {
    const m = templateMusic(id)
    expect(musicProblems(m)).toEqual([]); expect(arrangementEnd(m)).toBeNull()
    let a = m
    for (const t of m.tracks) a = startArrange(a, t.id, 4 * BAR, id)
    expect(musicProblems(a)).toEqual([]); expect(arrangementEnd(a)).toBe(4 * BAR)
    const strip = (e: { tick: number; kind: string; track: string; pitch?: number; vel?: number }) => `${e.tick}|${e.kind}|${e.track}|${e.pitch}|${e.vel}`
    expect(planRange(a, 0, 4 * BAR).map(strip)).toEqual(planRange(m, 0, 4 * BAR).map(strip))
    expect(ons(a, 4 * BAR, 8 * BAR)).toEqual([]) // 클립 뒤는 조용함(끝없이 돌지 않음)
    expect(ons(m, 4 * BAR, 8 * BAR).length).toBeGreaterThan(0)
    expect(stopArrange(a, a.tracks[0]!.id).tracks[0]).toEqual(m.tracks[0])
  })
  it('새 클립은 자기 내용(빈 스텝) · 놓는 자리의 클립은 비켜남(덮이면 빠지고 걸치면 줄고 가운데면 둘로) · 겹침은 검사가 거절', () => {
    let m = kick(); const t = m.tracks[0]!.id
    m = startArrange(m, t, 8 * BAR, id)
    const r = addClip(m, t, 2 * BAR, 2 * BAR, id); m = r.music
    const arr = m.tracks[0]!.arr!
    expect(arr.map((c) => [c.start / BAR, c.length / BAR, c.from ?? 0])).toEqual([[0, 2, 0], [2, 2, 0], [4, 4, 4 * BAR]])
    expect(arr[1]!.steps!.steps.every((s) => s.state === 'off')).toBe(true)
    expect(new Set(arr.map((c) => c.id)).size).toBe(3)
    expect(musicProblems(m)).toEqual([])
    expect(ons(m, 0, 8 * BAR).map((e) => e.tick / 3840)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, ...Array.from({ length: 16 }, (_, i) => 16 + i)]) // 가운데 2마디(8~15박)는 빈 클립
    const bad = { ...m, tracks: [{ ...m.tracks[0]!, arr: [arr[0]!, { ...arr[1]!, start: BAR }] }] }
    expect(musicProblems(bad).join()).toMatch(/클립이 겹침/)
    expect(carve(arr, 0, 100 * BAR, id)).toEqual([])
  })
  it('옮기기·길이·복제(내용 사본 새 ID)·자르기(뒤 조각 from)·지우기 — 자른 앞뒤 계획이 자르기 전과 같은 틱', () => {
    let m = kick(); const t = m.tracks[0]!.id
    m = startArrange(m, t, 2 * BAR, id)
    const c0 = m.tracks[0]!.arr![0]!.id
    m = unlinkClip(m, t, c0, id)
    expect(m.tracks[0]!.arr![0]!.steps!.steps[0]!.id).not.toBe(m.tracks[0]!.steps[0]!.id)
    const before = ons(m, 0, 4 * BAR).map((e) => e.tick)
    const sp = splitClip(m, t, c0, BAR + 1920, id); m = sp.music // 2마디 3박에서 자름
    expect(m.tracks[0]!.arr!.map((c) => [c.start, c.length, c.from ?? 0])).toEqual([[0, BAR + 1920, 0], [BAR + 1920, BAR - 1920, BAR + 1920]])
    expect(ons(m, 0, 4 * BAR).map((e) => e.tick)).toEqual(before)
    expect(musicProblems(m)).toEqual([])
    const d = duplicateClip(m, t, sp.rightId!, id); m = d.music
    expect(m.tracks[0]!.arr!.length).toBe(3); expect(arrangementEnd(m)).toBe(2 * BAR + (BAR - 1920))
    m = moveClip(m, t, d.clipId, 39 * BAR, id); m = resizeClip(m, t, d.clipId, 2 * BAR, id)
    expect(arrangementEnd(m)).toBe(41 * BAR) // 길이 제한 없음 — 40번째 마디
    expect(ons(m, 39 * BAR, 41 * BAR).length).toBeGreaterThan(0)
    m = removeClip(m, t, d.clipId, id)
    expect(arrangementEnd(m)).toBe(2 * BAR); expect(musicProblems(m)).toEqual([])
  })
  it('되풀이 끈 클립: 내용 한 바퀴 뒤 조용함 · 클립 끝을 넘는 음은 끝에서 끊김 · playingAt이 같은 규칙', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music; const t = m.tracks[0]!.id
    m = paintSteps(m, t, [15], 'on') // 마지막 16분음표
    m = { ...m, tracks: [{ ...m.tracks[0]!, gate: 1 }] }
    m = startArrange(m, t, 3 * BAR, id)
    m = { ...m, tracks: [{ ...m.tracks[0]!, arr: [{ ...m.tracks[0]!.arr![0]!, loop: false }] }] }
    expect(ons(m, 0, 3 * BAR).map((e) => e.tick)).toEqual([15 * 960])
    expect(playingAt(m.tracks[0]!, BAR - 1)!.local).toBe(BAR - 1); expect(playingAt(m.tracks[0]!, BAR)).toBeNull(); expect(playingAt(m.tracks[0]!, 5 * BAR)).toBeNull()
    let k = addTrack(emptyMusic(), 'bass', id).music; const kt = k.tracks[0]!.id
    k = paintSteps(k, kt, [15], 'on'); k = { ...k, tracks: [{ ...k.tracks[0]!, gate: 1 }] }
    k = startArrange(k, kt, 15 * 960 + 480, id) // 음 가운데에서 클립이 끝남
    const ev = planRange(k, 0, 2 * BAR)
    expect(ev.filter((e) => e.kind === 'off').map((e) => e.tick)).toEqual([15 * 960 + 480])
  })
  it('렌즈: 클립 내용을 기존 스텝 편집 함수로 고침 — 트랙 기본 패턴은 그대로 · 연결 클립이면 기본 패턴을 고침', () => {
    let m = kick(); const t = m.tracks[0]!.id
    m = startArrange(m, t, BAR, id)
    const r = addClip(m, t, BAR, BAR, id); m = r.music
    const lens = { track: t, clip: r.clipId }
    const view = lensIn(m, lens)
    expect(view.tracks[0]!.steps.every((s) => s.state === 'off')).toBe(true)
    const out = lensOut(toggleStep(view, t, 3), m, lens)
    expect(out.tracks[0]!.steps).toEqual(m.tracks[0]!.steps) // 기본 패턴 그대로
    expect(out.tracks[0]!.arr![1]!.steps!.steps[3]!.state).toBe('on')
    expect(musicProblems(out)).toEqual([])
    expect(ons(out, BAR, 2 * BAR).map((e) => e.tick)).toEqual([BAR + 3 * 960])
    const linked = { track: t, clip: m.tracks[0]!.arr![0]!.id }
    expect(lensIn(m, linked)).toBe(m)
    expect(lensOut(toggleStep(m, t, 1), m, linked).tracks[0]!.steps[1]!.state).toBe('on')
  })
})

describe('ARRANGE-01 엔진: 아무 위치에서 · 범위 그리기 · 되풀이', () => {
  it('옛 작품의 WAV는 편곡 코드가 들어와도 표본까지 같다(연결 클립으로 편곡한 것도 그 길이 안에서 같은 표본)', () => {
    const m = templateMusic(id)
    const a = renderMusic(m, { sampleRate: 24000, bars: 2 })
    let arr = m
    for (const t of m.tracks) arr = startArrange(arr, t.id, 2 * BAR, id)
    const b = renderMusic(arr, { sampleRate: 24000, bars: 2 })
    expect(same(a.L, b.L)).toBe(-1); expect(same(a.R, b.R)).toBe(-1)
    expect(b.stats.missed).toBe(0)
  })
  it('40번째 마디의 클립: 범위(range)로 그리면 그 자리에서 소리 · 통째로 그린 것의 같은 자리와 표본까지 같음(시작점을 덮는 음 없음)', () => {
    let m = kick(); const t = m.tracks[0]!.id
    m = startArrange(m, t, BAR, id)
    m = moveClip(m, t, m.tracks[0]!.arr![0]!.id, 39 * BAR, id)
    const sr = 12000
    const part = renderMusic(m, { sampleRate: sr, range: { from: 39 * BAR, to: 40 * BAR } })
    expect(part.frames).toBe(sr * 2); expect(part.peak).toBeGreaterThan(0.05); expect(part.applied.length).toBe(4)
    const quiet = renderMusic(m, { sampleRate: sr, range: { from: 10 * BAR, to: 11 * BAR } })
    expect(quiet.peak).toBe(0)
    const whole = renderMusic(m, { sampleRate: sr, range: { from: 38 * BAR, to: arrangementEnd(m)! } })
    expect(same(whole.L, part.L, sr * 2)).toBe(-1)
  })
  it('되풀이 구간: 재생기가 끝 틱의 프레임에서 시작 틱으로 넘어감(표본 정확) — 두 번째 바퀴의 음이 첫 바퀴와 같은 간격 · WAV는 되풀이를 따르지 않음', () => {
    let m = kick(); const t = m.tracks[0]!.id
    m = startArrange(m, t, 8 * BAR, id)
    m = setLoopRegion(m, { from: BAR, to: 2 * BAR })
    expect(musicProblems(m)).toEqual([])
    const sr = 12000, sent: { tick: number; frame: number; kind: string }[] = []
    const p = new MusicPlayer(sr, () => musicDsp(sr, 0), { onSent: (e) => sent.push(e) })
    p.play(m, 0, 0)
    const L = new Float32Array(128), R = new Float32Array(128)
    for (let f = 0; f < sr * 2 * 4; f += 128) p.process(L, R, 128, f) // 4마디만큼 그림: 1마디 + 되풀이 3바퀴
    const on = sent.filter((e) => e.kind === 'on' && e.frame < sr * 2 * 4) // 그린 데까지(그 뒤는 미리 계획한 것)
    expect(on.map((e) => e.frame)).toEqual(Array.from({ length: 16 }, (_, i) => i * (sr / 2))) // 0.5초마다 한 번도 어긋나지 않음
    expect(on.map((e) => e.tick / 3840)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 4, 5, 6, 7, 4, 5, 6, 7])
    expect(p.loops).toBe(3)
    const w = renderMusic(m, { sampleRate: sr, range: { from: 0, to: 3 * BAR } })
    expect(w.plan.filter((e) => e.kind === 'on').map((e) => e.tick / 3840)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    // 구간 끝 뒤에서 시작하면 되풀이하지 않음
    const q = new MusicPlayer(sr, () => musicDsp(sr, 0), { onSent: () => undefined })
    q.play(m, 3 * BAR, 0); for (let f = 0; f < sr * 2; f += 128) q.process(L, R, 128, f)
    expect(q.loops).toBe(0)
  })
  it('아무 위치에서 시작: 클립 가운데(지속음 위)에서 재생하면 그 음을 시작점에서 다시 냄', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music; const t = m.tracks[0]!.id
    m = paintSteps(m, t, [0], 'on'); m = { ...m, tracks: [{ ...m.tracks[0]!, div: '1/4' as const, length: 4, gate: 1 }] }
    m = startArrange(m, t, BAR, id); m = moveClip(m, t, m.tracks[0]!.arr![0]!.id, 20 * BAR, id)
    const at = 20 * BAR + 1000
    const ev = planRange(m, at, at + 4000, { restoreAt: at })
    expect(ev.filter((e) => e.kind === 'on').map((e) => [e.tick, e.restored])).toEqual([[at, true]])
    expect(ev.filter((e) => e.kind === 'off').map((e) => e.tick)).toEqual([20 * BAR + 3840])
  })
})

describe('ARRANGE-01 클립에서 나가는 신호(시퀀서 출력 · 3D 잇기)', () => {
  it('시퀀서 출력(TD·Max·Pd·Blender로 가는 gate): 클립 안에서만 1 · 클립 밖은 0 — 소리와 같은 계획기', async () => {
    const { SeqOutPlayer } = await import('./seq-out.ts')
    let m = kick()
    const t = m.tracks[0]!.id
    m = startArrange(m, t, BAR, id); m = moveClip(m, t, m.tracks[0]!.arr![0]!.id, 20 * BAR, id)
    m = { ...m, outs: [{ id: 'o1', on: true, track: t, what: 'gate', app: 'touchdesigner', name: 'gate1', min: 0, max: 1 }] }
    const p = new SeqOutPlayer(); p.reset(19 * BAR)
    const msgs: { tick: number; args: number[] }[] = []
    for (let k = 19 * BAR; k < 22 * BAR; k += 240) msgs.push(...p.advance(m, k))
    const ones = msgs.filter((x) => x.args[0] === 1)
    expect(ones.length).toBeGreaterThan(0)
    expect(ones.every((x) => x.tick >= 20 * BAR && x.tick < 21 * BAR)).toBe(true)
  })
  it('3D 잇기 박 봉우리(stepEnvelope): 편곡한 트랙은 클립 안의 내용·위치로 · 클립 밖은 0 · 편곡 안 한 트랙은 예전 그대로', async () => {
    const { stepEnvelope } = await import('./blend-link.ts')
    const base = kick(), t = base.tracks[0]!.id
    const before = [0, 960, 3840, 5 * BAR + 480].map((k) => stepEnvelope(base, t, k))
    let m = startArrange(base, t, BAR, id); m = moveClip(m, t, m.tracks[0]!.arr![0]!.id, 20 * BAR, id)
    expect(stepEnvelope(m, t, 0)).toBe(0); expect(stepEnvelope(m, t, 19 * BAR + 960)).toBe(0); expect(stepEnvelope(m, t, 21 * BAR)).toBe(0)
    expect([0, 960, 3840].map((k) => stepEnvelope(m, t, 20 * BAR + k))).toEqual(before.slice(0, 3))
    expect([0, 960, 3840, 5 * BAR + 480].map((k) => stepEnvelope(base, t, k))).toEqual(before)
  })
})

describe('ARRANGE-01 저장 · 다시 열기 · 실행 취소', () => {
  it('편곡(클립·자른 조각·되풀이 구간)이 작품 파일에 그대로 저장되고 다시 열면 같은 소리 · 옛 작품(arr 없음)은 파일 글자도 그대로 · 편집 한 번 = 실행 취소 한 칸', () => {
    const store = createDocumentStore(createSeedProject())
    const set = (m: MusicSection, label: string) => store.dispatch({ id: id('tx'), label, origin: 'user', ops: [{ type: 'music.set', args: { music: m } }] })
    const old = kick()
    expect(set(old, '옛 음악').ok).toBe(true)
    const oldText = serializeProject(store.getSnapshot().document)
    expect(oldText).not.toContain('"arr"'); expect(oldText).not.toContain('"loop"')
    const back0 = parseProject(oldText); expect(back0.ok && serializeProject(back0.document) === oldText).toBe(true)
    const t = old.tracks[0]!.id
    let m = startArrange(old, t, 2 * BAR, id); m = unlinkClip(m, t, m.tracks[0]!.arr![0]!.id, id)
    m = splitClip(m, t, m.tracks[0]!.arr![0]!.id, BAR + 1920, id).music
    m = duplicateClip(m, t, m.tracks[0]!.arr![1]!.id, id, 39 * BAR).music
    m = setLoopRegion(m, { from: 39 * BAR, to: 40 * BAR })
    expect(set(m, '편곡').ok).toBe(true)
    const text = serializeProject(store.getSnapshot().document), back = parseProject(text)
    expect(back.ok).toBe(true)
    if (!back.ok) return
    expect(back.document.music).toEqual(m)
    const a = renderMusic(m, { sampleRate: 24000, range: { from: 38 * BAR, to: 40 * BAR } }), b = renderMusic(back.document.music!, { sampleRate: 24000, range: { from: 38 * BAR, to: 40 * BAR } })
    expect(same(a.L, b.L)).toBe(-1); expect(a.applied.length).toBeGreaterThan(0)
    store.undo(); expect(store.getSnapshot().document.music).toEqual(old); expect(serializeProject(store.getSnapshot().document)).toBe(oldText)
    store.redo(); expect(store.getSnapshot().document.music).toEqual(m)
  })
})
