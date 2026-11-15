import { describe, expect, it } from 'vitest'
import { addTrack, setLength, setStepFields, paintSteps, toggleStep, duplicateTrack, removeTrack, moveTrack, ratchetPositions, setDiv, updateTrack } from '../model/music-edit.ts'
import { emptyMusic, musicProblems, type MusicSection } from '../model/music.ts'
import { planRange, tickToFrame, cellPreview, seeded } from './music-plan.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const ons = (m: MusicSection, from: number, to: number, opts = {}) => planRange(m, from, to, opts).filter((e) => e.kind === 'on')

describe('시간 — 명세 고정 데이터(벤치마크 3절)', () => {
  it('127 BPM · 3840 PPQ · 48k/44.1k 절대식', () => {
    const ticks = [0, 240, 480, 960, 1280, 1920, 3840]
    expect(ticks.map((t) => tickToFrame(t, 127, 48000))).toEqual([0, 1417, 2835, 5669, 7559, 11339, 22677])
    expect(ticks.map((t) => tickToFrame(t, 127, 44100))).toEqual([0, 1302, 2604, 5209, 6945, 10417, 20835])
  })
  it('120 BPM 48k 연타 [0,180,320,420] at 5040 → 프레임, 다음 경계 5520 → 34500', () => {
    expect([0, 180, 320, 420].map((x) => tickToFrame(5040 + x, 120, 48000))).toEqual([31500, 32625, 33500, 34125])
    expect(tickToFrame(5520, 120, 48000)).toBe(34500)
  })
  it('누적 오차 없음: 1만 스텝 뒤에도 절대식과 같다', () => {
    expect(tickToFrame(960 * 10000, 127, 48000)).toBe(Math.round((960 * 10000 * 48000 * 60) / (3840 * 127)))
  })
})

describe('계획기', () => {
  it('빈 작품에서 트랙 추가 → 스텝 → 계획에 음이 생김 · 검사 통과', () => {
    let m = addTrack(undefined, 'kick', id).music
    const t = m.tracks[0]!
    m = toggleStep(m, t.id, 0); m = toggleStep(m, t.id, 4)
    expect(musicProblems(m)).toEqual([])
    const e = ons(m, 0, 3840 * 4)
    expect(e.map((x) => x.tick)).toEqual([0, 3840])
  })
  it('16스텝 킥 + 7스텝 햇: 각자 순환, 112스텝(7마디)에 다시 맞음 · 마디선에서 리셋하지 않음', () => {
    let m = addTrack(emptyMusic(), 'kick', id).music
    m = addTrack(m, 'hat', id).music
    const [k, h] = m.tracks
    m = paintSteps(m, k!.id, [0], 'on')
    m = setLength(m, h!.id, 7, id); m = paintSteps(m, h!.id, [0], 'on')
    const all = ons(m, 0, 960 * 112 + 1)
    const kick = all.filter((e) => e.track === k!.id).map((e) => e.tick / 960), hat = all.filter((e) => e.track === h!.id).map((e) => e.tick / 960)
    expect(kick).toEqual([0, 16, 32, 48, 64, 80, 96, 112])
    expect(hat).toEqual([0, 7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84, 91, 98, 105, 112])
    expect(hat.filter((x) => kick.includes(x))).toEqual([0, 112])
  })
  it('창 나누기와 상관없이 같은 결과(실시간 25ms 창 ↔ 한 번에)', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music
    const t = m.tracks[0]!
    m = paintSteps(m, t.id, [0, 3, 5, 9, 14], 'on')
    m = setStepFields(m, t.id, [3], { offset: -0.3, ratchet: { n: 3, at: [0, 0.3, 0.6] } })
    m = setStepFields(m, t.id, [5], { prob: 0.5 })
    const whole = planRange(m, 0, 960 * 64)
    const parts = []
    for (let a = 0; a < 960 * 64; a += 137) parts.push(...planRange(m, a, Math.min(960 * 64, a + 137)))
    const key = (e: { tick: number; kind: string; note?: string }) => `${e.tick}:${e.kind}:${e.note}`
    expect(parts.map(key).sort()).toEqual(whole.map(key).sort())
  })
  it('강세 = 세기 +24(127에서 자름) · 화음은 음마다 · 연타 위치', () => {
    let m = addTrack(emptyMusic(), 'chord', id).music
    const t = m.tracks[0]!
    m = setStepFields(m, t.id, [0], { state: 'accent', velocity: 110, pitches: [60, 64, 67, 71] })
    m = setStepFields(m, t.id, [1], { state: 'on', ratchet: { n: 4, at: [0, 0.1875, 0.3333, 0.4375] } })
    const e = ons(m, 0, 960 * 2)
    expect(e.filter((x) => x.tick === 0).map((x) => [x.pitch, Math.round(x.vel! * 127)])).toEqual([[60, 127], [64, 127], [67, 127], [71, 127]])
    expect(e.filter((x) => x.tick >= 960).map((x) => x.tick)).toEqual([960, 1140, 1280, 1380])
  })
  it('이음(tie): 4음 화음 → 다음 셀 공통 2음은 다시 치지 않고 이어짐', () => {
    let m = addTrack(emptyMusic(), 'chord', id).music
    const t = m.tracks[0]!
    m = setStepFields(m, t.id, [0], { state: 'on', pitches: [48, 55, 60, 64], tie: true })
    m = setStepFields(m, t.id, [1], { state: 'on', pitches: [55, 60, 67] })
    const plan = planRange(m, 0, 960 * 2)
    const on = plan.filter((e) => e.kind === 'on'), off = plan.filter((e) => e.kind === 'off')
    expect(on.filter((e) => e.tick === 960).map((e) => e.pitch)).toEqual([67])
    const offOf = (p: number) => off.find((e) => e.pitch === p && e.tick < 960 * 3)!.tick
    expect(offOf(48)).toBe(480) // 이어지지 않는 음: 게이트 0.5
    expect(offOf(55)).toBe(960 + 480) // 이어진 음: 다음 셀의 게이트 끝
  })
  it('확률: 0은 안 침 · 1은 침 · 중간값은 시드 고정(다시 계산·시크해도 같음) · 복제 트랙은 다른 시드 계열', () => {
    let m = addTrack(emptyMusic(5), 'hat', id).music
    const t = m.tracks[0]!
    m = paintSteps(m, t.id, Array.from({ length: 16 }, (_, i) => i), 'on')
    m = setStepFields(m, t.id, [0], { prob: 0 }); m = setStepFields(m, t.id, [1], { prob: 1 }); m = setStepFields(m, t.id, [2], { prob: 0.5 })
    const hits = (mm: MusicSection, tid: string, s: number) => Array.from({ length: 32 }, (_, c) => cellPreview(mm, tid, s, c).skip === null)
    expect(hits(m, t.id, 0).every((x) => !x)).toBe(true)
    expect(hits(m, t.id, 1).every((x) => x)).toBe(true)
    const a = hits(m, t.id, 2), b = hits(structuredClone(m), t.id, 2)
    expect(a).toEqual(b)
    expect(a.filter(Boolean).length).toBeGreaterThan(5); expect(a.filter(Boolean).length).toBeLessThan(27)
    const d = duplicateTrack(m, t.id, id)
    expect(hits(d.music, d.trackId, 2)).not.toEqual(a)
    expect(seeded(5, 'x', 'y', 3, 'prob')).toBe(seeded(5, 'x', 'y', 3, 'prob'))
  })
  it('조건: 첫 회차 · 4회차 중 4번째 · Fill — 생략 사유', () => {
    let m = addTrack(emptyMusic(), 'snare', id).music
    const t = m.tracks[0]!
    m = setStepFields(m, t.id, [0], { state: 'on', cond: { kind: 'first' } })
    m = setStepFields(m, t.id, [1], { state: 'on', cond: { kind: 'nth', at: 4, of: 4 } })
    m = setStepFields(m, t.id, [2], { state: 'on', cond: { kind: 'fill' } })
    expect([0, 1, 2].map((c) => cellPreview(m, t.id, 0, c).skip)).toEqual([null, 'cond', 'cond'])
    expect([0, 1, 2, 3, 7].map((c) => cellPreview(m, t.id, 1, c).skip)).toEqual(['cond', 'cond', 'cond', null, null])
    expect(cellPreview(m, t.id, 2, 0).skip).toBe('fill')
    expect(cellPreview(m, t.id, 2, 0, { fill: () => true }).skip).toBe(null)
  })
  it('미세 타이밍: 첫 셀을 앞당기면 첫 재생에선 건너뛰고 다음 회차부터 앞당겨 침', () => {
    let m = addTrack(emptyMusic(), 'kick', id).music
    const t = m.tracks[0]!
    m = setStepFields(m, t.id, [0], { state: 'on', offset: -0.25 })
    expect(ons(m, 0, 960 * 32).map((e) => e.tick)).toEqual([960 * 16 - 240, 960 * 32 - 240])
  })
  it('락: 셀 첫 타격에 걸고 max(셀 끝, 마지막 타격+1)에 풂 · 주인 = 셀', () => {
    let m = addTrack(emptyMusic(), 'chord', id).music
    const t = m.tracks[0]!, filt = t.chain.find((x) => x.type === 'filter')!
    m = setStepFields(m, t.id, [2], { state: 'on', offset: -0.25, locks: [{ module: filt.id, param: 'cutoff', value: 500 }] })
    const p = planRange(m, 0, 960 * 4)
    const lock = p.find((e) => e.kind === 'lock')!, unlock = p.find((e) => e.kind === 'unlock')!
    expect(lock.tick).toBe(960 * 2 - 240); expect(unlock.tick).toBe(960 * 3); expect(lock.owner).toBe(unlock.owner)
  })
  it('트랙 순서 이동·복제·삭제: 다른 트랙의 확률·음은 그대로(ID 기준)', () => {
    let m = addTrack(emptyMusic(), 'kick', id).music
    m = addTrack(m, 'hat', id).music
    const [k, h] = m.tracks
    m = paintSteps(m, h!.id, [1, 3, 5], 'on'); m = setStepFields(m, h!.id, [3], { prob: 0.4 })
    const before = ons(m, 0, 960 * 160).filter((e) => e.track === h!.id).map((e) => e.tick)
    const moved = moveTrack(m, h!.id, -1)
    expect(moved.tracks[0]!.id).toBe(h!.id)
    expect(ons(moved, 0, 960 * 160).filter((e) => e.track === h!.id).map((e) => e.tick)).toEqual(before)
    const gone = removeTrack(m, k!.id)
    expect(ons(gone, 0, 960 * 160).filter((e) => e.track === h!.id).map((e) => e.tick)).toEqual(before)
  })
  it('뮤트·솔로: 들리지 않는 트랙은 음을 내지 않음', () => {
    let m = addTrack(emptyMusic(), 'kick', id).music
    m = addTrack(m, 'hat', id).music
    const [k, h] = m.tracks
    m = paintSteps(m, k!.id, [0], 'on'); m = paintSteps(m, h!.id, [0], 'on')
    expect(new Set(ons(updateTrack(m, k!.id, { mute: true }), 0, 960).map((e) => e.track))).toEqual(new Set([h!.id]))
    expect(new Set(ons(updateTrack(m, k!.id, { solo: true }), 0, 960).map((e) => e.track))).toEqual(new Set([k!.id]))
  })
  it('셋잇단 분할: 16분 셋잇단 = 640틱', () => {
    let m = addTrack(emptyMusic(), 'hat', id).music
    const t = m.tracks[0]!
    m = setDiv(paintSteps(m, t.id, [0, 1, 2], 'on'), t.id, '1/16t')
    expect(ons(m, 0, 1920).map((e) => e.tick)).toEqual([0, 640, 1280])
  })
  it('연타 곡선: 균등·가속·감속은 단조 · 너무 촘촘하면 null', () => {
    expect(ratchetPositions(4, 'even', 960)).toEqual([0, 0.25, 0.5, 0.75])
    const acc = ratchetPositions(4, 'accel', 960)!, dec = ratchetPositions(4, 'decel', 960)!
    expect(acc[1]! < 0.25 && dec[1]! > 0.25).toBe(true)
    expect(ratchetPositions(8, 'accel', 4)).toBeNull()
  })
  it('재생 시작점 복원: 시작점을 덮는 지속음은 시작점에서 다시', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music
    const t = m.tracks[0]!
    m = updateTrack(m, t.id, { mode: 'gate' })
    m = paintSteps(m, t.id, [0, 1, 2, 3], 'on')
    const p = planRange(m, 1920, 3840, { restoreAt: 1920 })
    const r = p.filter((e) => e.kind === 'on' && e.restored)
    expect(r.map((e) => e.tick)).toEqual([1920])
  })
  it('시작점 앞 셀의 뒤 타격(앞당긴 연타의 뒤쪽)은 시작점 뒤에서 그대로 울림', () => {
    let m = addTrack(emptyMusic(), 'hat', id).music
    const t = m.tracks[0]!
    m = setStepFields(m, t.id, [4], { state: 'on', offset: -0.4, ratchet: { n: 4, at: [0, 0.25, 0.5, 0.75] } })
    const start = 960 * 4 // 셀 4의 첫 타격(3840 − 384)은 시작점 앞
    const p = planRange(m, start, start + 3840, { restoreAt: start }).filter((e) => e.kind === 'on').map((e) => e.tick)
    expect(p).toEqual([start - 384 + 480, start - 384 + 720]) // 3456·3696 타격은 시작점 앞에서 끝남(울리지 않음)
  })
})
