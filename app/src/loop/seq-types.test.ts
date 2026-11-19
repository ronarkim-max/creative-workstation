import { describe, expect, it } from 'vitest'
import { emptyMusic, musicProblems, MUSIC_PPQ, TICKS_PER_BAR, type MusicSection } from '../model/music.ts'
import { addTrack } from '../model/music-edit.ts'
import { laneValueAt, quantizeNotes, type CvLane } from '../model/music-seqtypes.ts'
import { addLane, addNotes, addOut, duplicateNotes, editNotes, putClip, quantizeClip, removeLane, setLanePoint, setSeqKind, updateLane } from '../model/music-edit-seq.ts'
import { readMidi, writeMidi } from './midi-file.ts'
import { planRange } from './music-plan.ts'
import { fudiMessage, SeqOutPlayer } from './seq-out.ts'
import { renderMusic } from './music-render.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
function base(): { m: MusicSection; t: string } {
  const r = addTrack(emptyMusic(7), 'bass', id)
  return { m: setSeqKind(r.music, r.trackId, 'clip'), t: r.trackId }
}

describe('SEQ-TYPES-01 MIDI 클립', () => {
  it('클립 트랙은 검사를 통과하고 음은 계획기에서 나옴(되풀이 · 같은 틱)', () => {
    const { m, t } = base()
    const m2 = addNotes(m, t, [{ tick: 0, dur: 960, pitch: 60, vel: 100 }, { tick: 1920 + 37, dur: 480, pitch: 67, vel: 64 }], id).music
    expect(musicProblems(m2)).toEqual([])
    const ev = planRange(m2, 0, 2 * TICKS_PER_BAR).filter((e) => e.kind === 'on')
    expect(ev.map((e) => [e.tick, e.pitch])).toEqual([[0, 60], [1957, 67], [TICKS_PER_BAR, 60], [TICKS_PER_BAR + 1957, 67]]) // 마이크로 타이밍 37틱 그대로
    expect(ev[1]!.vel).toBeCloseTo(64 / 127)
    const off = planRange(m2, 0, TICKS_PER_BAR).find((e) => e.kind === 'off' && e.pitch === 67)!
    expect(off.tick).toBe(1957 + 480)
  })
  it('스텝으로 되돌리면 스텝 음이 다시 · 클립은 남음(되돌아가면 그대로)', () => {
    const { m, t } = base()
    const m2 = addNotes(m, t, [{ tick: 0, dur: 960, pitch: 60, vel: 100 }], id).music
    const s = setSeqKind(m2, t, 'step')
    expect(s.tracks[0]!.clip?.notes.length).toBe(1)
    expect(planRange(s, 0, TICKS_PER_BAR).some((e) => e.kind === 'on' && e.step === s.tracks[0]!.clip!.notes[0]!.id)).toBe(false)
    expect(planRange(setSeqKind(s, t, 'clip'), 0, TICKS_PER_BAR).filter((e) => e.kind === 'on').length).toBe(1)
  })
  it('재생 시작점이 음 가운데면 그 자리에서 다시 켬(restoreAt)', () => {
    const { m, t } = base()
    const m2 = addNotes(m, t, [{ tick: 0, dur: 3840, pitch: 60, vel: 100 }], id).music
    const ev = planRange(m2, 1000, 2000, { restoreAt: 1000 })
    expect(ev.filter((e) => e.kind === 'on').map((e) => [e.tick, e.restored])).toEqual([[1000, true]])
    expect(ev.find((e) => e.kind === 'off')!.tick).toBe(3840)
  })
  it('옮기기·늘이기·복제·퀀타이즈는 새 음악 칸(원본 그대로) · 범위는 자름', () => {
    const { m, t } = base()
    const r = addNotes(m, t, [{ tick: 970, dur: 400, pitch: 60, vel: 100 }, { tick: 1930, dur: 100, pitch: 62, vel: 90 }], id)
    const e = editNotes(r.music, t, [r.ids[0]!], { dTick: 10, dPitch: 70, dDur: -1000 })
    expect(e.tracks[0]!.clip!.notes.find((x) => x.id === r.ids[0])).toMatchObject({ tick: 980, pitch: 127, dur: 1 })
    expect(r.music.tracks[0]!.clip!.notes[0]!.tick).toBe(970)
    const q = quantizeClip(r.music, t, 960)
    expect(q.tracks[0]!.clip!.notes.map((x) => x.tick)).toEqual([960, 1920])
    const d = duplicateNotes(r.music, t, r.ids, 1920, id)
    expect(d.music.tracks[0]!.clip!.notes.map((x) => x.tick)).toEqual([970, 1930, 2890, 3850])
    expect(musicProblems(d.music)).toEqual([])
  })
  it('quantizeNotes: amount 반만 · 끝도 붙이기', () => {
    const q = quantizeNotes([{ id: 'a', tick: 1000, dur: 900, pitch: 60, vel: 1 }], 960, 0.5, true)
    expect(q[0]!.tick).toBe(980)
    expect(q[0]!.tick + q[0]!.dur).toBe(1920 - 10) // 끝 1900 → 1920의 절반 = 1910
  })
  it('같은 클립을 WAV로 그리면 실시간 계획과 같은 음(같은 함수 — 그 음 높이에 에너지)', () => {
    const { m, t } = base()
    const m2 = addNotes(m, t, [{ tick: 0, dur: 3840 * 3, pitch: 69, vel: 120 }], id).music // A4 = 440Hz
    const r = renderMusic(m2, { sampleRate: 48000, bars: 1 })
    expect(r.plan.filter((e) => e.kind === 'on').map((e) => [e.frame, e.pitch])).toEqual([[0, 69]])
    expect(r.stats.missed).toBe(0)
    const ch = r.L
    const goertzel = (f: number) => { const k = 2 * Math.cos((2 * Math.PI * f) / 48000); let s1 = 0, s2 = 0; for (let i = 4800; i < 40000; i++) { const s0 = ch[i]! + k * s1 - s2; s2 = s1; s1 = s0 } return s1 * s1 + s2 * s2 - k * s1 * s2 }
    expect(goertzel(220)).toBeGreaterThan(0) // 베이스 음원이 낮춰 칠 수도 있으니 기음 주변 비율로
    const pitch = [110, 220, 440, 880].map(goertzel)
    const near = Math.max(...pitch), off = Math.max(goertzel(311), goertzel(622))
    expect(near).toBeGreaterThan(5 * off)
  })
})

describe('SEQ-TYPES-01 .mid 읽기·쓰기', () => {
  it('쓰고 다시 읽으면 같은 음(형식 0 · PPQ 3840) · 같은 바이트를 다시 씀', () => {
    const clip = { length: TICKS_PER_BAR * 2, notes: [{ id: 'a', tick: 0, dur: 960, pitch: 60, vel: 100 }, { id: 'b', tick: 0, dur: 1920, pitch: 64, vel: 80 }, { id: 'c', tick: 4000, dur: 77, pitch: 67, vel: 1 }] }
    const bytes = writeMidi(clip, 128)
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd')
    const r = readMidi(bytes, id)
    expect(r.bpm).toBe(128)
    expect(r.clip.length).toBe(TICKS_PER_BAR * 2)
    expect(r.clip.notes.map(({ id: _i, ...x }) => x)).toEqual([{ tick: 0, dur: 960, pitch: 60, vel: 100 }, { tick: 0, dur: 1920, pitch: 64, vel: 80 }, { tick: 4000, dur: 77, pitch: 67, vel: 1 }])
    expect([...writeMidi(r.clip, 128)]).toEqual([...bytes])
  })
  it('다른 분해능(480)·running status·세기 0 끔·형식 1 두 트랙을 읽음', () => {
    const vl = (x: number) => (x < 128 ? [x] : [0x80 | (x >> 7), x & 127])
    const trk = (ev: number[]) => [0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, ev.length, ...ev]
    const t1 = trk([0, 0x90, 60, 100, ...vl(480), 60, 0, ...vl(0), 62, 90, ...vl(240), 0x80, 62, 0, 0, 0xff, 0x2f, 0])
    const t2 = trk([...vl(960), 0x91, 48, 70, ...vl(480), 0x81, 48, 0, 0, 0xff, 0x2f, 0])
    const bytes = new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 2, 0x01, 0xe0, ...t1, ...t2])
    const r = readMidi(bytes, id)
    expect(r.tracks).toBe(2)
    expect(r.clip.notes.map((x) => [x.tick, x.dur, x.pitch])).toEqual([[0, 3840, 60], [3840, 1920, 62], [7680, 3840, 48]])
    expect(readMidi(bytes, id, 1).clip.notes.map((x) => x.pitch)).toEqual([48])
  })
  it('망가진 파일은 이유와 함께 거절', () => {
    expect(() => readMidi(new Uint8Array([1, 2, 3, 4]), id)).toThrow(/MIDI 파일이 아님/)
    expect(() => readMidi(new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0xe7, 0x28]), id)).toThrow(/SMPTE/)
  })
  it('putClip: 읽은 클립을 트랙에 넣으면 트랙이 클립 종류', () => {
    const r = addTrack(emptyMusic(), 'bass', id)
    const m = putClip(r.music, r.trackId, { length: 960, notes: [{ id: 'q1', tick: 0, dur: 10, pitch: 50, vel: 9 }] })
    expect(m.tracks[0]!.seq).toBe('clip')
    expect(musicProblems(m)).toEqual([])
  })
})

describe('SEQ-TYPES-01 CV 레인', () => {
  const lane: CvLane = { id: 'l', name: 'CV', length: 3840, points: [{ tick: 0, value: 0, curve: 'linear' }, { tick: 1920, value: 1, curve: 'smooth' }, { tick: 2880, value: 0.5, curve: 'hold' }] }
  it('곧게 · 부드럽게 · 머물기 · 되풀이 경계를 넘어 첫 점으로', () => {
    expect(laneValueAt(lane, 960)).toBeCloseTo(0.5)
    expect(laneValueAt(lane, 1920 + 480)).toBeCloseTo(1 - 0.5 * 0.5) // smooth x=0.5 → 0.5
    expect(laneValueAt(lane, 1920 + 240)).toBeCloseTo(1 - 0.5 * (0.25 * 0.25 * (3 - 0.5)))
    expect(laneValueAt(lane, 3000)).toBe(0.5)
    expect(laneValueAt(lane, 3840 + 960)).toBeCloseTo(0.5)
    expect(laneValueAt({ ...lane, points: [] }, 5)).toBe(0)
  })
  it('대상이 있는 레인은 계획기에 lock(값이 바뀐 곳만) · 대상 없으면 출력 전용', () => {
    const r = addTrack(emptyMusic(), 'bass', id)
    const mod = r.music.tracks[0]!.chain.find((x) => x.type !== 'transpose')!
    const pid = Object.keys(mod.params)[0]!
    let m = addLane(r.music, r.trackId, id, 'Cut', { module: mod.id, param: pid, min: 0, max: 1 }).music
    const lid = m.tracks[0]!.lanes![0]!.id
    m = setLanePoint(m, r.trackId, lid, 1920, 1, 'linear')
    expect(musicProblems(m)).toEqual([])
    const locks = planRange(m, 0, 3840).filter((e) => e.kind === 'lock')
    expect(locks[0]).toMatchObject({ tick: 0, module: mod.id, param: pid })
    expect(locks.length).toBeGreaterThan(10)
    const out = updateLane(m, r.trackId, lid, { param: null })
    expect(planRange(out, 0, 3840).some((e) => e.kind === 'lock')).toBe(false)
  })
  it('레인을 지우면 그 레인 출력도 같이 지움(검사가 깨지지 않게)', () => {
    const r = addTrack(emptyMusic(), 'bass', id)
    let m = addLane(r.music, r.trackId, id).music
    const lid = m.tracks[0]!.lanes![0]!.id
    m = addOut(m, { track: r.trackId, what: 'lane', lane: lid, app: 'touchdesigner', name: 'cv1', min: 0, max: 1, on: true }, id).music
    expect(musicProblems(m)).toEqual([])
    const g = removeLane(m, r.trackId, lid)
    expect(g.outs).toBeUndefined()
    expect(musicProblems(g)).toEqual([])
  })
})

describe('SEQ-OUT-01 시퀀서 출력', () => {
  function withOuts() {
    const { m, t } = base()
    let mm = addNotes(m, t, [{ tick: 0, dur: 960, pitch: 60, vel: 127 }, { tick: 1920, dur: 960, pitch: 72, vel: 64 }], id).music
    mm = addLane(mm, t, id, 'CV').music
    const lid = mm.tracks[0]!.lanes![0]!.id
    mm = setLanePoint(mm, t, lid, 1920, 1, 'linear')
    for (const o of [
      { what: 'note', app: 'max', name: 'note' }, { what: 'gate', app: 'touchdesigner', name: 'gate' }, { what: 'pitch', app: 'pd', name: 'pitch', min: 0, max: 127 },
      { what: 'vel', app: 'blender', name: 'vel' }, { what: 'lane', lane: lid, app: 'touchdesigner', name: 'cv', min: 0, max: 10 },
    ] as const) mm = addOut(mm, { track: t, min: 0, max: 1, on: true, ...o }, id).music
    expect(musicProblems(mm)).toEqual([])
    return mm
  }
  it('음 켬/끔 · 게이트 · 음높이 · 세기 · 레인 값이 사건 틱과 함께 나옴(순서 · 범위 바꿈)', () => {
    const m = withOuts(), p = new SeqOutPlayer()
    p.reset(0)
    const all = [] as ReturnType<SeqOutPlayer['advance']>
    for (let tick = 0; tick <= 3840; tick += 240) all.push(...p.advance(m, tick))
    const notes = all.filter((x) => x.address === '/cw/seq/note')
    expect(notes.map((x) => [x.tick, ...x.args])).toEqual([[0, 60, 127], [960, 60, 0], [1920, 72, 64], [2880, 72, 0]])
    expect(all.filter((x) => x.address === '/cw/seq/gate').map((x) => [x.tick, x.args[0]])).toEqual([[0, 1], [960, 0], [1920, 1], [2880, 0]])
    expect(all.filter((x) => x.address === '/cw/seq/pitch').map((x) => x.args[0])).toEqual([60, 72])
    const vel = all.filter((x) => x.app === 'blender')
    expect(vel[0]!.address).toMatch(/^seq:/)
    expect(vel.map((x) => x.args[0])).toEqual([1, 64 / 127]) // Blender는 0..1(잇기 map이 범위를 바꿈)
    const cv = all.filter((x) => x.address === '/cw/seq/cv')
    expect(cv.find((x) => x.tick === 960)!.args[0]).toBeCloseTo(7.5) // 첫 점 0.5(addLane 기본) → 1920에서 1
    expect(cv.find((x) => x.tick === 1920)!.args[0]).toBeCloseTo(10)
  })
  it('끌 때 켜진 음은 끔·게이트 0을 보냄(바깥 앱에 음이 걸려 남지 않게)', () => {
    const m = withOuts(), p = new SeqOutPlayer()
    p.reset(0); p.advance(m, 100)
    const rel = p.release(m, 100)
    expect(rel.map((x) => [x.address, ...x.args])).toEqual([['/cw/seq/note', 60, 0], ['/cw/seq/gate', 0]])
  })
  it('같은 사건은 한 번만(잘게 나눠 불러도 · 한 번에 불러도 음 사건은 같음)', () => {
    const m = withOuts()
    const a = new SeqOutPlayer(), b = new SeqOutPlayer()
    const fine = [] as ReturnType<SeqOutPlayer['advance']>
    for (let t = 0; t <= 3840; t += 7) fine.push(...a.advance(m, t))
    const coarse = b.advance(m, 3840)
    const notes = (l: typeof fine) => l.filter((x) => x.address === '/cw/seq/note').map((x) => `${x.tick}:${x.args.join(',')}`)
    expect(notes(fine)).toEqual(notes(coarse))
    expect(notes(fine).length).toBe(4)
    expect(fine.filter((x) => x.address === '/cw/seq/gate').map((x) => x.args[0])).toEqual([1, 0, 1, 0])
  })
  it('FUDI 한 줄(Pd)', () => {
    expect(fudiMessage('/cw/seq/pitch', [60, 0.1234567])).toBe('cw/seq/pitch 60 0.123457;\n')
    expect(() => fudiMessage('/x', [1])).toThrow()
    expect(() => fudiMessage('/cw/seq/a', [NaN])).toThrow()
  })
  it('출력 검사: 없는 트랙·잘못된 이름·레인 없는 lane 출력은 거절', () => {
    const m = withOuts()
    expect(musicProblems({ ...m, outs: [{ ...m.outs![0]!, name: 'Bad Name' }] }).join()).toMatch(/name/)
    expect(musicProblems({ ...m, outs: [{ ...m.outs![0]!, track: 'nope' }] }).join()).toMatch(/없는 트랙/)
    expect(musicProblems({ ...m, outs: [{ ...m.outs![4]!, lane: 'nope' }] }).join()).toMatch(/레인/)
  })
  it('박 정확도 표시용 틱: 음 사건은 그 음의 틱(부른 틱이 아님)', () => {
    const m = withOuts(), p = new SeqOutPlayer()
    const msgs = p.advance(m, MUSIC_PPQ * 3)
    expect(msgs.filter((x) => x.address === '/cw/seq/note').map((x) => x.tick)).toEqual([0, 960, 1920, 2880])
  })
})
