/**
 * ARRANGE-3(사용자 2026-11-21 15:27 "진짜 에이블톤 같은 시퀀서" · 19:09 "아직 안된것 일단 구현하고"): 편곡의 남은 편집 — 사람 화면(app/music-arrange.tsx)과
 * AI 말(loop/ai-music-ops.ts app_music)이 같은 함수를 부른다. 모두 새 값을 돌려줌(한 번의 music.set = 실행 취소 한 칸).
 *  - moveClipsAcross: 고른 여러 클립을 같이 시간(delta 틱)·트랙(shift 줄)으로 — 묶음의 트랙 간격·시간 간격을 그대로 지킴(Ableton처럼).
 *    다른 트랙으로 가는 클립은 moveClipToTrackReport와 같은 규칙(연결 클립은 원래 패턴 사본 · 락은 뺌 · 받는 트랙이 편곡 전이면 그 되풀이를 연결 클립으로 남김).
 *  - duplicateClips: 고른 것 전부를 묶음 길이(맨 앞 시작 ~ 맨 뒤 끝)만큼 뒤에 한 번에 복제(Ableton Ctrl+D) — 새 ID·내용 사본.
 *  - renameClip: 클립 이름(80자 · 빈 글 = 이름 없음).
 */
import type { ArrClip, MusicSection } from './music.ts'
import { arrangementEnd, clipEnd, dropLocks, freshContent, moveClips, place, unlinkClip, type ClipRef } from './music-arrange.ts'

type NewId = (prefix: string) => string
export const CLIP_NAME_MAX = 80

interface Found { ref: ClipRef; ti: number; c: ArrClip }
const resolve = (music: MusicSection, items: readonly ClipRef[]): Found[] => {
  const out: Found[] = [], seen = new Set<string>()
  for (const r of items) {
    if (seen.has(r.clip)) continue
    const ti = music.tracks.findIndex((t) => t.id === r.track), c = music.tracks[ti]?.arr?.find((x) => x.id === r.clip)
    if (c) { out.push({ ref: r, ti, c }); seen.add(r.clip) }
  }
  return out
}

/** 묶음이 갈 수 있는 트랙 줄 수(맨 위·맨 아래 트랙을 넘지 않게 — 넘으면 닿는 만큼만) */
export function clampShift(music: MusicSection, items: readonly ClipRef[], shift: number): number {
  const f = resolve(music, items)
  if (!f.length) return 0
  const lo = Math.min(...f.map((x) => x.ti)), hi = Math.max(...f.map((x) => x.ti))
  return Math.max(-lo, Math.min(music.tracks.length - 1 - hi, Math.round(shift)))
}

export interface MoveAcrossReport { music: MusicSection; shift: number; delta: number; moved: ClipRef[]; locksDropped: number; startedArrange: string[] }
/**
 * 여러 클립을 같이 delta 틱 · shift 트랙 줄만큼. 0 아래로·트랙 밖으로는 닿는 만큼만(묶음 모양은 그대로).
 * shift 0이면 moveClips 그대로(같은 트랙 — 연결 클립은 연결 그대로). moved = 옮긴 뒤의 (트랙, 클립) — 고른 것을 따라가게.
 */
export function moveClipsAcross(music: MusicSection, items: readonly ClipRef[], delta: number, shift: number, newId: NewId): MoveAcrossReport {
  const found = resolve(music, items)
  const none: MoveAcrossReport = { music, shift: 0, delta: 0, moved: found.map((f) => f.ref), locksDropped: 0, startedArrange: [] }
  if (!found.length) return none
  const s = clampShift(music, items, shift)
  const d = Math.max(Math.round(delta), -Math.min(...found.map((f) => f.c.start))) || 0 // -0 없이
  if (s === 0) return d === 0 ? none : { ...none, music: moveClips(music, found.map((f) => f.ref), d, newId), delta: d }
  // 연결 클립은 원래 트랙 기본 패턴의 사본을 갖고 감(소리 나는 음이 바뀌지 않게) — 옮기기 전 음악에서 내용을 떼어 둠
  let own = music
  for (const f of found) if (!f.c.steps && !f.c.midi) own = unlinkClip(own, f.ref.track, f.c.id, newId)
  let locksDropped = 0
  const moving = found.map((f) => {
    const c0 = own.tracks[f.ti]!.arr!.find((x) => x.id === f.c.id)!
    let c: ArrClip = { ...c0, start: c0.start + d }
    if (c.steps) { const r = dropLocks(c.steps); c = { ...c, steps: r.steps }; locksDropped += r.dropped }
    return { to: f.ti + s, c }
  })
  const ids = new Set(found.map((f) => f.c.id))
  const span = Math.max(arrangementEnd(music) ?? 0, ...moving.map((x) => clipEnd(x.c)))
  const startedArrange: string[] = []
  const tracks = music.tracks.map((t, i) => {
    let next = t.arr?.some((c) => ids.has(c.id)) ? { ...t, arr: t.arr.filter((c) => !ids.has(c.id)) } : t
    const coming = moving.filter((x) => x.to === i)
    if (!coming.length) return next
    if (next.arr === undefined) { next = { ...next, arr: [{ id: newId('c'), start: 0, length: span, loop: true }] }; startedArrange.push(t.id) } // 받는 트랙이 갑자기 조용해지지 않게
    for (const x of coming) next = place(next, x.c, newId)
    return next
  })
  return { music: { ...music, tracks }, shift: s, delta: d, moved: moving.map((x) => ({ track: music.tracks[x.to]!.id, clip: x.c.id })), locksDropped, startedArrange }
}

/** 고른 것 전부를 묶음 길이만큼 뒤에 복제 — 묶음 안 간격·트랙 그대로 · 복제가 놓인 자리의 다른 클립은 비켜남(나중 것이 이김). ids = 새 클립(고르기용 · 원래 순서) */
export function duplicateClips(music: MusicSection, items: readonly ClipRef[], newId: NewId): { music: MusicSection; ids: ClipRef[] } {
  const found = resolve(music, items)
  if (!found.length) return { music, ids: [] }
  const span = Math.max(...found.map((f) => clipEnd(f.c))) - Math.min(...found.map((f) => f.c.start))
  const ids: ClipRef[] = []
  const copies = found.map((f) => { const id = newId('c'); ids.push({ track: f.ref.track, clip: id }); return { ti: f.ti, c: { ...f.c, id, start: f.c.start + span, ...freshContent(f.c, newId) } } })
  const tracks = music.tracks.map((t, i) => { let next = t; for (const x of copies) if (x.ti === i) next = place(next, x.c, newId); return next })
  return { music: { ...music, tracks }, ids }
}

/** 클립 이름 — 앞뒤 빈칸을 빼고 80자까지 · 빈 글이면 이름을 뺌(내용 종류 이름이 다시 보임) */
export function renameClip(music: MusicSection, trackId: string, clipId: string, name: string): MusicSection {
  const t = music.tracks.find((x) => x.id === trackId)
  if (!t) throw new Error(`없는 트랙: ${trackId}`)
  if (!t.arr?.some((c) => c.id === clipId)) throw new Error(`없는 클립: ${clipId}`)
  const v = name.trim().slice(0, CLIP_NAME_MAX)
  return { ...music, tracks: music.tracks.map((x) => (x.id !== trackId ? x : { ...x, arr: x.arr!.map((c) => { if (c.id !== clipId) return c; const { name: _n, ...bare } = c; return v ? { ...bare, name: v } : bare }) })) }
}
