/** SEQ-LINK-01: 시퀀서 박·음을 정해진 이름(beat·note)으로 고른 프로그램에 잇는 순수 함수 */
import { describe, expect, it } from 'vitest'
import { emptyMusic } from './music.ts'
import { addTrack } from './music-edit.ts'
import { seqLinkTracks, withSeqLinks } from './seq-link.ts'
import { musicProblems } from './music.ts'

let n = 0
const id = (p: string) => `${p}-${++n}`
const twoTracks = () => {
  let m = emptyMusic()
  m = addTrack(m, 'bass', id, 'bass').music
  m = addTrack(m, 'kick', id, 'kick').music
  return m
}

describe('SEQ-LINK-01', () => {
  it('리듬 = 이름(kick)으로 · 선율 = 나머지(bass) · 소리 끈 트랙은 뺌', () => {
    const m = twoTracks(), p = seqLinkTracks(m)!
    expect(p.rhythm.name).toBe('kick'); expect(p.melody.name).toBe('bass')
    const muted = { ...m, tracks: m.tracks.map((t) => (t.name === 'kick' ? { ...t, mute: true } : t)) }
    expect(seqLinkTracks(muted)!.rhythm.name).toBe('bass')
    expect(seqLinkTracks({ ...m, tracks: [] })).toBeNull()
  })
  it('앱마다 beat(게이트)·note(음높이 0..1) 출력 · 작품 검사 통과 · 두 번 해도 늘지 않음(사람이 고친 것을 덮지 않음)', () => {
    const m = twoTracks()
    const r = withSeqLinks(m, ['touchdesigner', 'max', 'pd'], id)!
    expect(r.music.outs).toHaveLength(6)
    const kick = m.tracks.find((t) => t.name === 'kick')!.id, bass = m.tracks.find((t) => t.name === 'bass')!.id
    expect(r.music.outs!.filter((o) => o.name === 'beat').every((o) => o.track === kick && o.what === 'gate' && o.on && o.min === 0 && o.max === 1)).toBe(true)
    expect(r.music.outs!.filter((o) => o.name === 'note').every((o) => o.track === bass && o.what === 'pitch')).toBe(true)
    expect(musicProblems(r.music)).toEqual([])
    expect(withSeqLinks(r.music, ['touchdesigner', 'max', 'pd'], id)).toBeNull()
    const edited = { ...r.music, outs: r.music.outs!.map((o) => (o.app === 'max' && o.name === 'beat' ? { ...o, max: 0.5 } : o)) }
    expect(withSeqLinks(edited, ['max'], id)).toBeNull()
  })
  it('이을 앱이 없거나 트랙이 없으면 아무것도 안 함', () => {
    expect(withSeqLinks(twoTracks(), [], id)).toBeNull()
    expect(withSeqLinks(emptyMusic(), ['max'], id)).toBeNull()
  })
})
