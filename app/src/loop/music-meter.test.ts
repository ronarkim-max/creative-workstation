/** FX-10(D-C6 · C-05): 월드 박자 3/4·7/8에서 편곡 마디 번호·내보내기 마디 수가 작품 박자를 따른다(엔진 틱은 그대로 — 1박 = 3840틱) */
import { describe, expect, it } from 'vitest'
import { barBeat } from '../model/music-arrange.ts'
import { MUSIC_PPQ, emptyMusic, ticksPerBar } from '../model/music.ts'
import { musicBeatsPerBar } from '../model/timeline.ts'
import { barBeatText } from './world-clock.ts'
import { renderMusic } from './music-render.ts'
import { snapTicks } from '../app/arrange-view-state.ts'

describe('FX-10 작품 박자', () => {
  it('편곡 마디.박 = 월드 타임라인 마디.박(3/4 · 7/8 · 4/4)', () => {
    for (const bpb of [3, 7, 4]) for (const beats of [0, 1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 29]) expect(barBeat(beats * MUSIC_PPQ, bpb), `${bpb}박 ${beats}`).toBe(barBeatText(beats, bpb))
    expect(barBeat(4 * MUSIC_PPQ)).toBe('2.1') // 박자를 안 주면 예전 4/4
  })
  it('마디 틱 · 마디 맞춤', () => {
    expect(ticksPerBar(3)).toBe(3 * MUSIC_PPQ); expect(ticksPerBar()).toBe(4 * MUSIC_PPQ); expect(ticksPerBar(0)).toBe(MUSIC_PPQ); expect(ticksPerBar(99)).toBe(32 * MUSIC_PPQ)
    expect(snapTicks('bar', 3)).toBe(3 * MUSIC_PPQ); expect(snapTicks('beat', 3)).toBe(MUSIC_PPQ)
  })
  it('작품 박자 = 시간축 → timing → 4', () => {
    expect(musicBeatsPerBar({})).toBe(4)
    expect(musicBeatsPerBar({ timing: { on: true, bpm: 120, beatsPerBar: 5 } })).toBe(5)
    expect(musicBeatsPerBar({ timing: { on: true, bpm: 120, beatsPerBar: 5 }, timeline: { tempo: [{ atBeat: 0, bpm: 120 }], beatsPerBar: 3, loop: null, leader: 'app-result', tempoOwner: 'app' } })).toBe(3)
  })
  it('내보내기 마디 수: 3/4에서 2마디 = 6박(120 BPM 48k → 144000프레임) · 시작 마디도 3박 단위', () => {
    const m = { ...emptyMusic(), bars: 2 }
    expect(renderMusic(m, { sampleRate: 48000, ticksPerBar: ticksPerBar(3) }).frames).toBe(144000)
    expect(renderMusic(m, { sampleRate: 48000, ticksPerBar: ticksPerBar(3), fromBar: 1, bars: 1 }).frames).toBe(72000)
    expect(renderMusic(m, { sampleRate: 48000 }).frames).toBe(192000) // 옛 4/4 그대로
  })
})

describe('FX-10 AI 읽기 요약', () => {
  it('describeMusic에 작품 박자를 주면 마디 수·마디 초가 그 박자로(안 주면 예전 4/4)', async () => {
    const { describeMusic } = await import('./ai-music-ops.ts')
    const m = { ...emptyMusic(), tracks: [] }
    expect(describeMusic(m, 3)).toMatchObject({ beatsPerBar: 3, barSeconds: 1.5 })
    expect(describeMusic(m)).toMatchObject({ beatsPerBar: 4, barSeconds: 2 })
  })
})

describe('FX-10 검토 11-26', () => {
  it('마디 맞춤 = ticksPerBar 정규화와 같음(소수·0·NaN·큰 수 박자도)', () => {
    for (const b of [3, 4, 7, 3.4, 0, -2, Number.NaN, 99]) expect(snapTicks('bar', b), String(b)).toBe(ticksPerBar(b))
  })
  it('재생기 되풀이 길이 = 내보내기 길이(3/4 · 4마디 = 12박): 같은 구간을 실시간 재생기가 되풀이하는 프레임 = WAV 프레임 수', async () => {
    const { addTrack, paintSteps } = await import('../model/music-edit.ts')
    const { setLoopRegion } = await import('../model/music-arrange.ts')
    const { MusicPlayer } = await import('./music-player.ts')
    const { musicDsp } = await import('../worklets/music-dsp.ts')
    let k = 0
    let m = addTrack(emptyMusic(), 'kick', (p) => `${p}${++k}`).music
    m = paintSteps(m, m.tracks[0]!.id, [0], 'on')
    const TPB = ticksPerBar(3), loop = { from: 0, to: 4 * TPB }
    m = setLoopRegion(m, loop)
    const wav = renderMusic(m, { sampleRate: 48000, tail: 0, ticksPerBar: TPB, range: loop }).frames
    expect(wav).toBe(12 * 24000) // 120 BPM · 12박 = 6초
    const sent: number[] = []
    const p = new MusicPlayer(48000, () => musicDsp(48000, 0), { onSent: (e) => { if (e.kind === 'on') sent.push(e.frame) } })
    p.play(m, 0, 0)
    const L = new Float32Array(128), R = new Float32Array(128)
    for (let f = 0; f < wav * 2 + 48000; f += 128) p.process(L, R, 128, f)
    const starts = [...new Set(sent)].sort((a, b) => a - b)
    // 스텝 0의 음은 0, 한 바퀴(=wav 프레임) 뒤, 두 바퀴 뒤에 다시 남
    expect(starts).toContain(0); expect(starts).toContain(wav); expect(starts).toContain(2 * wav)
  })
})

describe('FX-10 검토 2차: 루프·range 없는 옛 3/4 · bars=4 작품의 새 MIDI 클립·CV 레인·박 애니메이션 길이 = bars × 작품 박자', () => {
  it('새 MIDI 클립 길이 = 4마디 × 3박(예전: 4/4로 16박 → 실시간 클립이 16박마다 되풀이, 내보내기는 12박)', async () => {
    const { addTrack } = await import('../model/music-edit.ts')
    const { setSeqKind, addLane } = await import('../model/music-edit-seq.ts')
    let k = 0; const nid = (p: string) => `${p}${++k}`
    const r = addTrack({ ...emptyMusic(), bars: 4 }, 'bass', nid)
    expect(setSeqKind(r.music, r.trackId, 'clip', 3).tracks[0]!.clip!.length).toBe(12 * MUSIC_PPQ)
    expect(setSeqKind(r.music, r.trackId, 'clip').tracks[0]!.clip!.length).toBe(16 * MUSIC_PPQ) // 박자를 안 주면 예전 4/4
    expect(addLane(r.music, r.trackId, nid, 'CV', undefined, 3).music.tracks[0]!.lanes![0]!.length).toBe(12 * MUSIC_PPQ)
  })
  it('박 → SVG 애니메이션 한 번 = bars × 작품 박자', async () => {
    const { beatAnimation } = await import('./beat-animation.ts')
    const m = { ...emptyMusic(), bars: 4 }
    const a = beatAnimation(m as never, 'l', { kind: 'step-envelope' } as never, 3)
    expect(a.summary).toContain('작품의 12박')
    expect(a.svg).toContain('dur="6s"') // 120 BPM · 12박
  })
})
