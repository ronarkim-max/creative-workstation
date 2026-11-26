/**
 * ARRANGE-01 편곡(사용자 2026-11-21 15:27 "시퀀서는 16비트 시퀀서가 아니라 진짜 에이블톤 같은 시퀀서로 무한히 길게 할 수 있는 그런 식으로 만들자").
 * 트랙이 **클립**을 끝없는 시간줄 위에 놓는다(시작 틱 · 길이 틱 · 클립 안 되풀이). 곡 길이는 정해 두지 않음 — 편곡의 끝 = 마지막 클립의 끝.
 *  - track.arr가 **없으면 옛 방식 그대로**: 트랙의 패턴(스텝 또는 MIDI 클립)이 0틱부터 끝없이 되풀이(= 0박에 놓인 끝없는 되풀이 클립 하나). 옛 작품은 한 글자도 안 바뀌고 소리도 같다.
 *  - track.arr가 있으면 그 트랙은 **클립 안에서만** 소리 난다. 클립 내용: steps(스텝 패턴 — 길이·분할·스텝) | midi(음표가 아무 틱·길이) | 없음(= 트랙의 기본 패턴을 같이 씀 '연결 클립').
 *    클립 안 시간(local) = 틱 − start + from. loop가 꺼져 있으면 내용 길이 뒤는 조용함. 회차(조건·확률)는 클립 안에서 0부터.
 *  - music.loop: 되풀이 구간(틱) — 재생기가 to에서 from으로 넘어감(loop/music-player.ts). 없으면 끝없이 앞으로.
 * 시간: 사분음표 3,840틱(MUSIC_PPQ) — 세계 시간(월드 타임라인)의 위치와 같은 수(박 × 3840).
 * 순수 데이터 + 검사 + 편집 함수(새 값을 돌려줌 — 한 번의 music.set = 실행 취소 한 칸).
 */
import { DIV_TICKS, ticksPerBar, newStep, type ArrClip, type ArrLoop, type ArrSteps, type MusicSection, type MusicTrack } from './music.ts'
import { ARR_MIN_LEN } from './music-arr-check.ts'
import { CLIP_MAX_LEN, CLIP_MIN_LEN, type MidiClip } from './music-seqtypes.ts'
export { ARR_MAX_CLIPS, ARR_MIN_LEN, ARR_MAX_TICK } from './music-arr-check.ts'

export type { ArrSteps, ArrClip, ArrLoop } from './music.ts'
type NewId = (prefix: string) => string

// ---------------------------------------------------------------- 읽기
/** 클립이 실제로 연주하는 트랙 모양(내용을 트랙 패턴 자리에 끼움 — 계획기·편집 화면이 같은 함수를 씀) */
export function clipTrack(t: MusicTrack, c: ArrClip): MusicTrack {
  if (c.steps) { const { clip: _c, ...rest } = t; return { ...rest, seq: 'step', length: c.steps.length, div: c.steps.div, steps: c.steps.steps } }
  if (c.midi) return { ...t, seq: 'clip', clip: c.midi }
  return t
}
/** 내용 한 바퀴의 틱 */
export function contentTicks(t: MusicTrack, c: ArrClip): number {
  const v = clipTrack(t, c)
  return v.seq === 'clip' && v.clip ? v.clip.length : v.length * DIV_TICKS[v.div]
}
export const clipEnd = (c: ArrClip): number => c.start + c.length
/** 편곡의 끝(틱) — 편곡한 트랙이 하나도 없으면 null(모든 트랙이 끝없이 되풀이) */
export function arrangementEnd(music: MusicSection): number | null {
  let end: number | null = null
  for (const t of music.tracks) for (const c of t.arr ?? []) end = Math.max(end ?? 0, clipEnd(c))
  return end
}
export const isArranged = (music: MusicSection): boolean => music.tracks.some((t) => t.arr !== undefined)
/** 그 틱의 클립(없으면 null) */
export const clipAt = (t: MusicTrack, tick: number): ArrClip | null => t.arr?.find((c) => c.start <= tick && tick < clipEnd(c)) ?? null
/**
 * 그 틱에서 이 트랙이 연주하는 패턴과 그 안의 위치 — 편곡 안 한 트랙은 기본 패턴·같은 틱. 클립 밖(또는 되풀이 끈 클립의 내용 뒤)이면 null.
 * 스텝을 틱으로 직접 읽는 곳(3D 잇기의 박 세기 등)이 계획기와 같은 규칙을 쓰게.
 */
export function playingAt(t: MusicTrack, tick: number): { track: MusicTrack; local: number; clip: ArrClip | null } | null {
  if (t.arr === undefined) return { track: t, local: tick, clip: null }
  const c = clipAt(t, tick)
  if (!c) return null
  const local = tick - c.start + (c.from ?? 0)
  if (!c.loop && local >= contentTicks(t, c)) return null
  return { track: clipTrack(t, c), local, clip: c }
}

// ---------------------------------------------------------------- 편집
const mapTrack = (m: MusicSection, id: string, f: (t: MusicTrack) => MusicTrack): MusicSection => {
  if (!m.tracks.some((t) => t.id === id)) throw new Error(`없는 트랙: ${id}`)
  return { ...m, tracks: m.tracks.map((t) => (t.id === id ? f(t) : t)) }
}
export const sorted = (list: ArrClip[]): ArrClip[] => [...list].sort((a, b) => a.start - b.start)
const snapInt = (v: number): number => Math.max(0, Math.round(v))
const freshSteps = (s: ArrSteps, newId: NewId): ArrSteps => ({ ...s, steps: s.steps.map((x) => ({ ...structuredClone(x), id: newId('s') })) })
const freshMidi = (c: MidiClip, newId: NewId): MidiClip => ({ ...c, notes: c.notes.map((n) => ({ ...n, id: newId('n') })) })
/** 내용을 새 ID로 복사(복제·자르기 — 조각마다 따로 고칠 수 있게) */
export const freshContent = (c: ArrClip, newId: NewId): Pick<ArrClip, 'steps' | 'midi'> => (c.steps ? { steps: freshSteps(c.steps, newId) } : c.midi ? { midi: freshMidi(c.midi, newId) } : {})

/**
 * [from, to) 자리를 비움(에이블톤처럼 나중에 놓는 클립이 이김): 완전히 덮인 클립은 빠지고, 걸친 클립은 줄고, 가운데를 덮으면 둘로 갈림.
 * except = 건드리지 않을 클립 ID.
 */
export function carve(list: readonly ArrClip[], from: number, to: number, newId: NewId, except?: string): ArrClip[] {
  const out: ArrClip[] = []
  for (const c of list) {
    const end = clipEnd(c)
    if (c.id === except || end <= from || c.start >= to) { out.push(c); continue }
    if (c.start < from && from - c.start >= ARR_MIN_LEN) out.push({ ...c, length: from - c.start })
    if (end > to && end - to >= ARR_MIN_LEN) {
      const right: ArrClip = { ...c, start: to, length: end - to, from: (c.from ?? 0) + (to - c.start) }
      out.push(c.start < from ? { ...right, id: newId('c'), ...freshContent(c, newId) } : right) // 가운데가 잘려 둘이 되면 오른쪽은 새 클립(내용 사본)
    }
  }
  return out
}
export const place = (t: MusicTrack, c: ArrClip, newId: NewId): MusicTrack => ({ ...t, arr: sorted([...carve(t.arr ?? [], c.start, clipEnd(c), newId, c.id).filter((x) => x.id !== c.id), c]) })

/** 빈 내용(트랙 종류에 맞춰): 스텝 트랙 = 같은 길이·분할의 꺼진 스텝 · MIDI 트랙 = 빈 음표 클립(한 바퀴 = len 틱) */
export function emptyContent(t: MusicTrack, len: number, newId: NewId): Pick<ArrClip, 'steps' | 'midi'> {
  if (t.seq === 'clip') return { midi: { length: Math.max(CLIP_MIN_LEN, Math.min(CLIP_MAX_LEN, len)), notes: [] } }
  return { steps: { length: t.length, div: t.div, steps: Array.from({ length: t.length }, () => newStep(newId('s'))) } }
}

/**
 * 편곡 시작: 편곡 안 한 트랙(끝없는 되풀이)을 0틱에 놓인 **연결 클립 하나**(length 틱, 되풀이 켬)로 — 그 길이 안에서는 소리가 전과 같다.
 * 이미 편곡한 트랙은 그대로.
 */
export function startArrange(music: MusicSection, trackId: string, length: number, newId: NewId): MusicSection {
  return mapTrack(music, trackId, (t) => (t.arr !== undefined ? t : { ...t, arr: [{ id: newId('c'), start: 0, length: Math.max(ARR_MIN_LEN, snapInt(length)), loop: true }] }))
}
/** 편곡 끝내기: 트랙을 다시 끝없는 되풀이로(클립은 실행 취소로만 되돌아옴) */
export function stopArrange(music: MusicSection, trackId: string): MusicSection {
  return mapTrack(music, trackId, (t) => { const { arr: _a, ...rest } = t; return rest })
}

/** 새 클립(자기 내용 — 빈 것 · linked면 트랙 기본 패턴을 같이 쓰는 연결 클립). 놓는 자리의 다른 클립은 비켜남 */
export function addClip(music: MusicSection, trackId: string, start: number, length: number, newId: NewId, linked = false): { music: MusicSection; clipId: string } {
  const id = newId('c')
  const m = mapTrack(music, trackId, (t) => {
    const len = Math.max(ARR_MIN_LEN, snapInt(length))
    const c: ArrClip = { id, start: snapInt(start), length: len, loop: true, ...(linked ? {} : emptyContent(t, len, newId)) }
    return place(t, c, newId)
  })
  return { music: m, clipId: id }
}
const withClip = (music: MusicSection, trackId: string, clipId: string, f: (c: ArrClip, t: MusicTrack) => ArrClip | null, newId: NewId): MusicSection =>
  mapTrack(music, trackId, (t) => {
    const c = t.arr?.find((x) => x.id === clipId)
    if (!c) throw new Error(`없는 클립: ${clipId}`)
    const n = f(c, t)
    if (!n) return { ...t, arr: t.arr!.filter((x) => x.id !== clipId) }
    return place({ ...t, arr: t.arr!.filter((x) => x.id !== clipId) }, n, newId)
  })
/** 옮기기(같은 트랙 안) */
export const moveClip = (music: MusicSection, trackId: string, clipId: string, start: number, newId: NewId): MusicSection => withClip(music, trackId, clipId, (c) => ({ ...c, start: snapInt(start) }), newId)
/** 길이(오른쪽 끝) */
export const resizeClip = (music: MusicSection, trackId: string, clipId: string, length: number, newId: NewId): MusicSection => withClip(music, trackId, clipId, (c) => ({ ...c, length: Math.max(ARR_MIN_LEN, snapInt(length)) }), newId)
/**
 * ARRANGE-2 왼쪽 끝 자르기/늘이기: 끝은 그대로 두고 시작만 옮김 — 내용은 시간줄에 붙어 있음(from이 같이 움직여 남은 부분의 소리가 그대로).
 * 왼쪽으로 늘이면: 되풀이 클립은 내용을 거꾸로 감아 채우고(from을 내용 길이로 접음), 한 번짜리는 내용의 처음(from 0)까지만.
 */
export const trimClipLeft = (music: MusicSection, trackId: string, clipId: string, start: number, newId: NewId): MusicSection => withClip(music, trackId, clipId, (c, t) => {
  const end = clipEnd(c), from0 = c.from ?? 0, L = contentTicks(t, c)
  let s = Math.min(snapInt(start), end - ARR_MIN_LEN)
  if (!c.loop) s = Math.max(s, c.start - from0)
  s = Math.max(0, s)
  let from = from0 + (s - c.start)
  if (from < 0) from = L > 0 ? ((from % L) + L) % L : 0
  const { from: _f, ...bare } = c
  return { ...bare, start: s, length: end - s, ...(from > 0 ? { from } : {}) }
}, newId)
/** 스텝 락은 그 트랙의 모듈을 가리킴 — 다른 트랙으로 가면 뜻이 없어 뺌(뺀 수를 돌려줌) */
export const dropLocks = (s: ArrSteps): { steps: ArrSteps; dropped: number } => { let dropped = 0; return { steps: { ...s, steps: s.steps.map((x) => { if (!x.locks?.length && !x.lockOnly) return x; dropped += x.locks?.length ?? 0; const { locks: _l, lockOnly: _o, ...rest } = x; return rest }) }, dropped } }
/**
 * ARRANGE-2 트랙 사이 옮기기: 클립이 내용을 갖고 다른 트랙으로(연결 클립은 원래 트랙 기본 패턴의 사본을 갖고 감 — 소리 나는 음이 바뀌지 않게).
 * 받는 트랙이 편곡 전이면 그 트랙의 편곡을 시작(끝없는 되풀이 → 편곡 끝까지의 연결 클립)한 뒤 놓는다.
 */
export function moveClipToTrackReport(music: MusicSection, fromTrack: string, clipId: string, toTrack: string, start: number, newId: NewId): { music: MusicSection; locksDropped: number; startedArrange: boolean } {
  if (fromTrack === toTrack) return { music: moveClip(music, fromTrack, clipId, start, newId), locksDropped: 0, startedArrange: false }
  const src = music.tracks.find((t) => t.id === fromTrack), dst = music.tracks.find((t) => t.id === toTrack)
  if (!src) throw new Error(`없는 트랙: ${fromTrack}`)
  if (!dst) throw new Error(`없는 트랙: ${toTrack}`)
  const c0 = src.arr?.find((x) => x.id === clipId)
  if (!c0) throw new Error(`없는 클립: ${clipId}`)
  const own = unlinkClip(music, fromTrack, clipId, newId).tracks.find((t) => t.id === fromTrack)!.arr!.find((x) => x.id === clipId)!
  let locksDropped = 0
  let c: ArrClip = { ...own, start: snapInt(start) }
  if (c.steps) { const r = dropLocks(c.steps); c = { ...c, steps: r.steps }; locksDropped = r.dropped }
  const startedArrange = dst.arr === undefined
  // 받는 트랙이 편곡 전이면: 그 트랙의 끝없는 되풀이를 편곡 끝까지의 연결 클립으로 남긴 뒤 놓음(받는 트랙이 갑자기 조용해지지 않게)
  const span = Math.max(arrangementEnd(music) ?? 0, clipEnd(c))
  const m = { ...music, tracks: music.tracks.map((t) => (t.id === fromTrack ? { ...t, arr: t.arr!.filter((x) => x.id !== clipId) } : t.id === toTrack ? place(t.arr === undefined ? { ...t, arr: [{ id: newId('c'), start: 0, length: span, loop: true }] } : t, c, newId) : t)) }
  return { music: m, locksDropped, startedArrange }
}
export const moveClipToTrack = (music: MusicSection, fromTrack: string, clipId: string, toTrack: string, start: number, newId: NewId): MusicSection => moveClipToTrackReport(music, fromTrack, clipId, toTrack, start, newId).music
/** ARRANGE-2 여러 클립을 같은 만큼 옮김(0 아래로는 안 감 — 가장 앞 클립이 0에 닿는 만큼만) · 자기들끼리는 자리를 지킴 */
export function moveClips(music: MusicSection, items: readonly ClipRef[], delta: number, newId: NewId): MusicSection {
  const found = items.map((i) => music.tracks.find((t) => t.id === i.track)?.arr?.find((c) => c.id === i.clip)).filter((c): c is ArrClip => !!c)
  if (!found.length) return music
  const d = Math.max(Math.round(delta), -Math.min(...found.map((c) => c.start)))
  if (d === 0) return music
  const ids = new Set(found.map((c) => c.id))
  return { ...music, tracks: music.tracks.map((t) => {
    if (!t.arr?.some((c) => ids.has(c.id))) return t
    const moving = t.arr.filter((c) => ids.has(c.id)).map((c) => ({ ...c, start: c.start + d }))
    let rest = t.arr.filter((c) => !ids.has(c.id))
    for (const c of moving) rest = carve(rest, c.start, clipEnd(c), newId)
    return { ...t, arr: sorted([...rest, ...moving]) }
  }) }
}
export function removeClips(music: MusicSection, items: readonly ClipRef[]): MusicSection {
  const ids = new Set(items.map((i) => i.clip))
  return { ...music, tracks: music.tracks.map((t) => (t.arr?.some((c) => ids.has(c.id)) ? { ...t, arr: t.arr.filter((c) => !ids.has(c.id)) } : t)) }
}
export interface ClipRef { track: string; clip: string }
export const setClipLoop = (music: MusicSection, trackId: string, clipId: string, loop: boolean, newId: NewId): MusicSection => withClip(music, trackId, clipId, (c) => ({ ...c, loop }), newId)
export const removeClip = (music: MusicSection, trackId: string, clipId: string, newId: NewId): MusicSection => withClip(music, trackId, clipId, () => null, newId)
/** 복제: at(없으면 바로 뒤)에 내용 사본(새 ID — 따로 고칠 수 있음. 연결 클립의 복제는 연결 클립) */
export function duplicateClip(music: MusicSection, trackId: string, clipId: string, newId: NewId, at?: number): { music: MusicSection; clipId: string } {
  const id = newId('c')
  const m = mapTrack(music, trackId, (t) => {
    const c = t.arr?.find((x) => x.id === clipId)
    if (!c) throw new Error(`없는 클립: ${clipId}`)
    return place(t, { ...c, id, start: snapInt(at ?? clipEnd(c)), ...freshContent(c, newId) }, newId)
  })
  return { music: m, clipId: id }
}
/** 자르기: 클립 안 tick에서 둘로(뒤 조각은 내용 사본 + from) — 자른 자리 앞뒤 소리는 그대로 */
export function splitClip(music: MusicSection, trackId: string, clipId: string, tick: number, newId: NewId): { music: MusicSection; rightId: string | null } {
  let rightId: string | null = null
  const m = mapTrack(music, trackId, (t) => {
    const c = t.arr?.find((x) => x.id === clipId)
    if (!c) throw new Error(`없는 클립: ${clipId}`)
    const at = snapInt(tick)
    if (at - c.start < ARR_MIN_LEN || clipEnd(c) - at < ARR_MIN_LEN) return t
    rightId = newId('c')
    const left: ArrClip = { ...c, length: at - c.start }
    const right: ArrClip = { ...c, id: rightId, start: at, length: clipEnd(c) - at, from: (c.from ?? 0) + (at - c.start), ...freshContent(c, newId) }
    return { ...t, arr: sorted([...t.arr!.filter((x) => x.id !== clipId), left, right]) }
  })
  return { music: m, rightId }
}
/** 연결 클립을 자기 내용으로(트랙 기본 패턴의 사본 — 그 뒤로는 따로) */
export function unlinkClip(music: MusicSection, trackId: string, clipId: string, newId: NewId): MusicSection {
  return withClip(music, trackId, clipId, (c, t) => (c.steps || c.midi ? c : { ...c, ...(t.seq === 'clip' && t.clip ? { midi: freshMidi(t.clip, newId) } : { steps: freshSteps({ length: t.length, div: t.div, steps: t.steps.slice(0, Math.max(t.length, 1)) }, newId) }) }), newId)
}
export function setLoopRegion(music: MusicSection, loop: ArrLoop | null): MusicSection {
  if (!loop) { const { loop: _l, ...rest } = music; return rest }
  const from = snapInt(Math.min(loop.from, loop.to)), to = snapInt(Math.max(loop.from, loop.to))
  return { ...music, loop: { from, to: Math.max(to, from + ARR_MIN_LEN) } }
}

// ---------------------------------------------------------------- 클립 내용 편집(렌즈)
/**
 * 클립 내용을 기존 편집 화면·편집 함수(스텝 그리드·피아노롤 — 트랙의 패턴을 고침)로 고치기 위한 렌즈:
 * lensIn = 그 클립의 내용을 트랙 패턴 자리에 끼운 '보는 음악' · lensOut = 편집 뒤 패턴을 클립 내용으로 되돌려 넣고 트랙의 기본 패턴은 원래대로.
 * 패턴 밖의 변화(체인·믹서·이름 …)는 그대로 트랙에 남는다. 연결 클립(내용 없음)·없는 클립이면 아무것도 바꾸지 않음(트랙 기본 패턴을 직접 고침).
 */
export interface ClipLens { track: string; clip: string }
const lensClip = (m: MusicSection, l: ClipLens | null): { t: MusicTrack; c: ArrClip } | null => {
  if (!l) return null
  const t = m.tracks.find((x) => x.id === l.track), c = t?.arr?.find((x) => x.id === l.clip)
  return t && c && (c.steps || c.midi) ? { t, c } : null
}
export function lensIn(music: MusicSection, lens: ClipLens | null): MusicSection {
  const hit = lensClip(music, lens)
  return hit ? { ...music, tracks: music.tracks.map((t) => (t.id === hit.t.id ? clipTrack(t, hit.c) : t)) } : music
}
export function lensOut(edited: MusicSection, raw: MusicSection, lens: ClipLens | null): MusicSection {
  const hit = lensClip(raw, lens)
  if (!hit) return edited
  return { ...edited, tracks: edited.tracks.map((v) => {
    if (v.id !== hit.t.id) return v
    const content: Pick<ArrClip, 'steps' | 'midi'> = v.seq === 'clip' && v.clip ? { midi: v.clip } : { steps: { length: v.length, div: v.div, steps: v.steps } }
    const { steps: _s, midi: _m, ...bare } = hit.c
    const arr = (v.arr ?? []).map((c) => (c.id === hit.c.id ? { ...bare, ...c, steps: undefined, midi: undefined, ...content } : c)).map((c) => { const o = { ...c }; if (o.steps === undefined) delete o.steps; if (o.midi === undefined) delete o.midi; return o })
    // 트랙의 기본 패턴은 원래대로(보는 음악에서 잠깐 가려졌을 뿐)
    const { clip: _c, seq: _q, ...rest } = v
    return { ...rest, length: hit.t.length, div: hit.t.div, steps: hit.t.steps, ...(hit.t.seq !== undefined ? { seq: hit.t.seq } : {}), ...(hit.t.clip !== undefined ? { clip: hit.t.clip } : {}), arr }
  }) }
}

/** 마디:박 글(1부터) — 4/4 */
/** 마디.박(1부터). FX-10: beatsPerBar = 작품 박자(월드 타임라인과 같은 번호 — barBeatText) · 안 주면 4/4 */
export function barBeat(tick: number, beatsPerBar = 4): string { const tpb = ticksPerBar(beatsPerBar), bar = Math.floor(tick / tpb), beat = Math.floor((tick - bar * tpb) / 3840); return `${bar + 1}.${beat + 1}` }
