/** D1: Pd 트랙 저장 꼴 넣기(검사 → music.set 한 칸) — Pd 구조 칸·계층 묶음이 함께 씀 */
import type { MusicApi } from './music-shared.ts'
import type { MusicTrack } from '../model/music.ts'
import type { PdStore } from '../model/pd-defs.ts'
import { pdProblems } from '../model/music-pd.ts'
import { pdStoreProblems } from '../model/pd-defs.ts'

/** 그 트랙 pd를 새 저장 꼴로(검사 → 한 칸). 실패하면 이유 */
export function putPd(api: MusicApi, t: MusicTrack, next: PdStore, label: string): string {
  const bad = [...pdProblems(next, 'Pd'), ...pdStoreProblems(next, 'Pd')]
  if (bad.length) return bad.slice(0, 2).join(' · ')
  return api.apply((m) => ({ ...m, tracks: m.tracks.map((x) => (x.id === t.id ? { ...x, pd: next } : x)) }), `${label} · ${t.name}`) ? '' : '넣지 못했어요'
}
