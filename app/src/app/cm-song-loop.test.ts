// SONG-LOOP-01 · CM-WHY-01 (P77 PC: 채택한 곡의 베이스 클립이 4마디 뒤 멎음 · 다른 안 후보 거절 이유가 영어)
import { describe, expect, it } from 'vitest'
import { musicTxOps } from './cm-candidates.ts'
import { cmWhy } from './cm-adopt.ts'
import { aiCanvasProject } from '../loop/templates.ts'

let n = 0
const id = (p: string) => `${p}-${++n}`
const ops = [
  { op: 'bpm', bpm: 100 },
  { op: 'track', preset: 'kick', as: 'k' }, { op: 'pattern', track: '$k', steps: 'x...x...x...x...' },
  { op: 'track', preset: 'bass', as: 'b' }, { op: 'clip', track: '$b', start: 0, length: 16, notes: [{ at: 0, dur: 1, pitch: 36 }] },
]

describe('SONG-LOOP-01', () => {
  it('클립이 처음 생기고 구간이 없으면 곡 전체를 되풀이(같은 music.set 한 칸)', () => {
    const d = aiCanvasProject()
    const r = musicTxOps(d, ops, undefined, id)
    expect(r.music.loop).toEqual({ from: 0, to: 16 * 3840 })
    expect(r.summary).toMatch(/곡 1\.1–5\.1 되풀이/)
    expect(r.ops.filter((o) => o.type === 'music.set')).toHaveLength(1)
  })
  it('클립 없는 곡 · 이미 편곡이 있던 곡 · 구간이 이미 있으면 건드리지 않음', () => {
    const d = aiCanvasProject()
    expect(musicTxOps(d, ops.slice(0, 3), undefined, id).music.loop).toBeUndefined()
    const first = musicTxOps(d, ops, undefined, id).music
    const noLoop = { ...first }; delete (noLoop as { loop?: unknown }).loop
    expect(musicTxOps({ ...d, music: noLoop }, [{ op: 'clip', track: first.tracks[1]!.id, start: 16, length: 4 }], noLoop, id).music.loop).toBeUndefined()
    const withTl = { ...d, timeline: { ...(d.timeline ?? {}), loop: { startBeat: 0, lengthBeats: 4 } } } as typeof d
    expect(musicTxOps(withTl, ops, undefined, id).music.loop).toBeUndefined()
  })
})

describe('CM-WHY-01', () => {
  it('결과 입력이 차 있다는 영어 이유를 사람 말로', () => {
    const w = cmWhy('안 넣었어요(작품 그대로): 명령 검사에서 거절: input "node-result"/"image" is occupied by "2437b21e"')
    expect(w).toMatch(/결과 화면의 그림 입력에 이미/)
    expect(w).toMatch(/Ctrl\+Z/)
    expect(cmWhy('다른 이유')).toBe('다른 이유')
  })
})

describe('SONG-LOOP-01 검토 반영', () => {
  it('직접 길로 두 번 부르면 앞 부름이 만든 곡 구간이 새 끝으로 늘어남', () => {
    const d = aiCanvasProject()
    const a = musicTxOps(d, ops, undefined, id).music
    const bass = a.tracks[1]!.id
    const b = musicTxOps({ ...d, music: a }, [{ op: 'clip', track: bass, start: 16, length: 16, notes: [{ at: 0, dur: 1, pitch: 40 }] }], a, id)
    expect(b.music.loop).toEqual({ from: 0, to: 32 * 3840 })
  })
  it('사람이 정한 구간(곡 전체가 아님)은 늘리지 않음', () => {
    const d = aiCanvasProject()
    const a = { ...musicTxOps(d, ops, undefined, id).music, loop: { from: 0, to: 8 * 3840 } }
    const b = musicTxOps({ ...d, music: a }, [{ op: 'clip', track: a.tracks[1]!.id, start: 16, length: 16 }], a, id)
    expect(b.music.loop).toEqual({ from: 0, to: 8 * 3840 })
  })
  it("같은 부름에 op 'loop'(끔)이 있으면 구간을 만들지 않음", () => {
    const d = aiCanvasProject()
    const r = musicTxOps(d, [...ops, { op: 'loop', off: true }], undefined, id)
    expect(r.music.loop).toBeUndefined()
  })
})
