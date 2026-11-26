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
