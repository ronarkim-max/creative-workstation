/** FX-06 스템: 그 트랙만 들리게(솔로 — 계획기·엔진의 audible과 같은 뜻). 센드 리턴·마스터는 그대로라 스템 = 그 트랙이 섞은 것에 보탠 소리(리미터는 따로 걸려 스템의 합 ≠ 섞은 것일 수 있음) */
import type { PlayMusic } from './music-player.ts'
export function stemMusic(m: PlayMusic, trackId: string): PlayMusic { return { ...m, tracks: m.tracks.map((t) => ({ ...t, solo: t.id === trackId, mute: t.id === trackId ? false : t.mute })) } }
/** 섞은 것에서 들리는 트랙(뮤트·솔로를 따름) — 스템을 낼 트랙 */
export function audibleTracks(m: Pick<PlayMusic, 'tracks'>): string[] { const solo = m.tracks.some((t) => t.solo); return m.tracks.filter((t) => !t.mute && (!solo || t.solo)).map((t) => t.id) }
