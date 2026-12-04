/**
 * SEQ-LINK-01(사용자 2026-12-04 12:37 "우리 음악 프로그램도 선택하게 … ai가 우리 음악시퀀서도 쓰게 … 중요한건 서로 상호작용 되게"):
 * AI가 지은 작품의 시퀀서를 다른 프로그램에 **정해진 두 이름**으로 잇는다 — 따로 지은 TD·Max·Pd 부분이 서로를 못 봐도 같은 이름을 들으면 이어진다.
 *  - beat = 리듬 트랙의 게이트(치면 1 · 끝나면 0) → TD op('/cw_probe/seq_beat') · Max [route /cw/seq/beat] · Pd [r cw_seq_beat]
 *  - note = 선율 트랙의 음높이(MIDI 0..127 → 0..1) → seq_note · /cw/seq/note · [r cw_seq_note]
 * 기존 시퀀서 출력(SEQ-OUT-01, music.outs)을 쓰는 것뿐(새 엔진 없음) — 같은 앱·같은 이름의 출력이 이미 있으면 그대로 둠(사람이 고친 것을 덮지 않음).
 * 순수 함수: 음악을 받아 새 음악을 돌려줌(바뀐 것이 없으면 null).
 */
import type { MusicSection, MusicTrack } from './music.ts'
import { addOut } from './music-edit-seq.ts'
import { OUTS_MAX, type OutApp } from './music-seqtypes.ts'

export const SEQ_LINK_NAMES = { beat: 'beat', note: 'note' } as const
const RHYTHM = /킥|kick|드럼|drum|perc|퍼커|snare|스네어|hat|햇|beat|비트/i
const MELODY = /bass|베이스|lead|리드|chord|화음|코드|melod|멜로|pad|패드|arp|아르프/i

/** 리듬 트랙(이름으로 · 없으면 첫 트랙)과 선율 트랙(이름 또는 MIDI 클립 · 없으면 리듬 트랙) — 소리 끈 트랙은 뺌 */
export function seqLinkTracks(m: MusicSection): { rhythm: MusicTrack; melody: MusicTrack } | null {
  const live = m.tracks.filter((t) => !t.mute)
  if (!live.length) return null
  const rhythm = live.find((t) => RHYTHM.test(t.name)) ?? live[0]!
  const melody = live.find((t) => t !== rhythm && (MELODY.test(t.name) || t.seq === 'clip')) ?? live.find((t) => t !== rhythm && !RHYTHM.test(t.name)) ?? rhythm
  return { rhythm, melody }
}

/** apps에 beat·note 출력을 더한 음악(이미 있는 앱·이름 짝은 건너뜀) · 더할 것이 없으면 null */
export function withSeqLinks(m: MusicSection, apps: readonly OutApp[], newId: (p: string) => string): { music: MusicSection; added: string[] } | null {
  const pick = seqLinkTracks(m)
  if (!pick || !apps.length) return null
  let music = m
  const added: string[] = []
  for (const app of apps) {
    for (const [name, track, what] of [[SEQ_LINK_NAMES.beat, pick.rhythm, 'gate'], [SEQ_LINK_NAMES.note, pick.melody, 'pitch']] as const) {
      if ((music.outs ?? []).some((o) => o.app === app && o.name === name)) continue
      if ((music.outs?.length ?? 0) >= OUTS_MAX) return added.length ? { music, added } : null
      music = addOut(music, { track: track.id, what, app, name, min: 0, max: 1, on: true }, newId).music
      added.push(`${app}:${name}←${track.name}`)
    }
  }
  return added.length ? { music, added } : null
}
