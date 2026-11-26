/**
 * 시퀀스 종류 편집(SEQ-TYPES-01 · SEQ-OUT-01). 모두 순수 함수: 음악 칸 → 새 음악 칸(화면이 api.apply로 한 칸 실행 취소로 넣음).
 * 범위 밖 값은 자르고, 없는 트랙·음은 RangeError(화면이 알림으로 보임).
 */
import { ticksPerBar, type MusicSection, type MusicTrack } from './music.ts'
import { CLIP_MAX_LEN, CLIP_MAX_NOTES, CLIP_MIN_LEN, LANE_ARR_MAX_LEN, LANE_MAX, LANE_MAX_POINTS, OUTS_MAX, quantizeNotes, type ClipNote, type CvLane, type LaneCurve, type LaneParam, type MidiClip, type SeqKind, type SeqOut } from './music-seqtypes.ts'

type NewId = (p: string) => string
const clampI = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)))

function mapTrack(m: MusicSection, id: string, f: (t: MusicTrack) => MusicTrack): MusicSection {
  if (!m.tracks.some((t) => t.id === id)) throw new RangeError(`없는 트랙 ${id}`)
  return { ...m, tracks: m.tracks.map((t) => (t.id === id ? f(t) : t)) }
}
const clipOf = (t: MusicTrack): MidiClip => { if (!t.clip) throw new RangeError(`${t.name}: 클립이 없음`); return t.clip }
const fitNote = (n: ClipNote, len: number): ClipNote => {
  const tick = clampI(n.tick, 0, len - 1)
  return { ...n, tick, dur: clampI(n.dur, 1, CLIP_MAX_LEN), pitch: clampI(n.pitch, 0, 127), vel: clampI(n.vel, 1, 127) }
}
const sortNotes = (ns: ClipNote[]) => ns.sort((a, b) => a.tick - b.tick || a.pitch - b.pitch || (a.id < b.id ? -1 : 1))

/** 트랙의 시퀀스 종류 바꾸기. clip으로 처음 바꾸면 빈 클립(작품 길이 bars 마디). 스텝·클립은 서로 지우지 않음(되돌아가면 그대로) */
/** beatsPerBar: 작품 박자(FX-10 — 새 클립 길이 = bars × 작품 마디 · 안 주면 예전 4/4) */
export function setSeqKind(m: MusicSection, trackId: string, kind: SeqKind, beatsPerBar = 4): MusicSection {
  return mapTrack(m, trackId, (t) => {
    if (kind === 'step') { const { seq: _s, ...rest } = t; return rest }
    return { ...t, seq: 'clip', clip: t.clip ?? { length: Math.min(CLIP_MAX_LEN, Math.max(CLIP_MIN_LEN, m.bars * ticksPerBar(beatsPerBar))), notes: [] } }
  })
}
export function setClipLength(m: MusicSection, trackId: string, length: number): MusicSection {
  const L = clampI(length, CLIP_MIN_LEN, CLIP_MAX_LEN)
  return mapTrack(m, trackId, (t) => { const c = clipOf(t); return { ...t, clip: { length: L, notes: c.notes.filter((n) => n.tick < L) } } }) // 길이 밖 음은 지움(실행 취소로 복원)
}
export function addNotes(m: MusicSection, trackId: string, notes: Omit<ClipNote, 'id'>[], newId: NewId): { music: MusicSection; ids: string[] } {
  const ids: string[] = []
  const music = mapTrack(m, trackId, (t) => {
    const c = clipOf(t)
    if (c.notes.length + notes.length > CLIP_MAX_NOTES) throw new RangeError(`클립 음은 ${CLIP_MAX_NOTES}개까지`)
    const add = notes.map((n) => { const id = newId('n'); ids.push(id); return fitNote({ ...n, id }, c.length) })
    return { ...t, clip: { ...c, notes: sortNotes([...c.notes, ...add]) } }
  })
  return { music, ids }
}
export function removeNotes(m: MusicSection, trackId: string, ids: readonly string[]): MusicSection {
  const kill = new Set(ids)
  return mapTrack(m, trackId, (t) => { const c = clipOf(t); return { ...t, clip: { ...c, notes: c.notes.filter((n) => !kill.has(n.id)) } } })
}
/** 고른 음 바꾸기: 옮기기(dTick·dPitch) · 늘이기(dDur) · 세기(dVel) — 한 번에(한 칸 실행 취소) */
export function editNotes(m: MusicSection, trackId: string, ids: readonly string[], d: { dTick?: number; dPitch?: number; dDur?: number; dVel?: number; vel?: number }): MusicSection {
  const sel = new Set(ids)
  return mapTrack(m, trackId, (t) => {
    const c = clipOf(t)
    const notes = c.notes.map((n) => (sel.has(n.id) ? fitNote({ ...n, tick: n.tick + (d.dTick ?? 0), pitch: n.pitch + (d.dPitch ?? 0), dur: n.dur + (d.dDur ?? 0), vel: d.vel ?? n.vel + (d.dVel ?? 0) }, c.length) : n))
    return { ...t, clip: { ...c, notes: sortNotes(notes) } }
  })
}
/** 고른 음을 offset 틱 뒤로 복사(클립 길이 안만) */
export function duplicateNotes(m: MusicSection, trackId: string, ids: readonly string[], offset: number, newId: NewId): { music: MusicSection; ids: string[] } {
  const t = m.tracks.find((x) => x.id === trackId)
  if (!t) throw new RangeError(`없는 트랙 ${trackId}`)
  const c = clipOf(t), sel = new Set(ids)
  const copies = c.notes.filter((n) => sel.has(n.id) && n.tick + offset < c.length && n.tick + offset >= 0).map(({ id: _id, ...n }) => ({ ...n, tick: n.tick + offset }))
  return addNotes(m, trackId, copies, newId)
}
/** 퀀타이즈(고른 음만 · 없으면 모두) */
export function quantizeClip(m: MusicSection, trackId: string, grid: number, amount = 1, ends = false, ids?: readonly string[]): MusicSection {
  return mapTrack(m, trackId, (t) => {
    const c = clipOf(t), sel = ids ? new Set(ids) : null
    const q = new Map(quantizeNotes(c.notes.filter((n) => !sel || sel.has(n.id)), grid, amount, ends, c.length).map((n) => [n.id, n]))
    return { ...t, clip: { ...c, notes: sortNotes(c.notes.map((n) => q.get(n.id) ?? n)) } }
  })
}
/** .mid로 읽은 클립을 트랙에 넣음(트랙을 클립 종류로) */
export function putClip(m: MusicSection, trackId: string, clip: MidiClip): MusicSection {
  return mapTrack(m, trackId, (t) => ({ ...t, seq: 'clip', clip: { length: clampI(clip.length, CLIP_MIN_LEN, CLIP_MAX_LEN), notes: sortNotes(clip.notes.slice(0, CLIP_MAX_NOTES).map((n) => fitNote(n, clip.length))) } }))
}

// ---------------------------------------------------------------- 레인
export function addLane(m: MusicSection, trackId: string, newId: NewId, name = 'CV', param?: LaneParam, beatsPerBar = 4): { music: MusicSection; laneId: string } {
  const laneId = newId('lane')
  const music = mapTrack(m, trackId, (t) => {
    if ((t.lanes?.length ?? 0) >= LANE_MAX) throw new RangeError(`레인은 트랙마다 ${LANE_MAX}개까지`)
    const lane: CvLane = { id: laneId, name, length: Math.max(CLIP_MIN_LEN, m.bars * ticksPerBar(beatsPerBar)), points: [{ tick: 0, value: 0.5, curve: 'linear' }], ...(param ? { param } : {}) }
    return { ...t, lanes: [...(t.lanes ?? []), lane] }
  })
  return { music, laneId }
}
export function removeLane(m: MusicSection, trackId: string, laneId: string): MusicSection {
  const music = mapTrack(m, trackId, (t) => { const lanes = (t.lanes ?? []).filter((l) => l.id !== laneId); if (lanes.length) return { ...t, lanes }; const { lanes: _l, ...rest } = t; return rest })
  const outs = (music.outs ?? []).filter((o) => !(o.what === 'lane' && o.lane === laneId))
  return outs.length ? { ...music, outs } : (() => { const { outs: _o, ...rest } = music; return rest })()
}
export function updateLane(m: MusicSection, trackId: string, laneId: string, patch: Partial<Pick<CvLane, 'name' | 'length'>> & { param?: LaneParam | null }): MusicSection {
  return mapTrack(m, trackId, (t) => ({ ...t, lanes: (t.lanes ?? []).map((l) => {
    if (l.id !== laneId) return l
    const { param, ...rest } = patch
    let next: CvLane = { ...l, ...rest }
    if (patch.length !== undefined) { const L = clampI(patch.length, CLIP_MIN_LEN, next.span === 'arr' ? LANE_ARR_MAX_LEN : CLIP_MAX_LEN); next = { ...next, length: L, points: next.points.filter((p) => p.tick < L) } }
    if (param === null) { const { param: _p, ...np } = next; next = np } else if (param) next = { ...next, param }
    return next
  }) }))
}
/**
 * ARRANGE-2 레인을 편곡 길이로/되풀이로: 편곡 길이(span 'arr')면 점이 시간줄 틱에 놓이고 되풀이하지 않음 — length = 보이는 길이(편곡 끝 이상으로).
 * 되풀이로 되돌릴 때 64마디를 넘는 점은 빠짐(돌려준 dropped).
 */
export function setLaneSpan(m: MusicSection, trackId: string, laneId: string, arr: boolean, length: number): { music: MusicSection; dropped: number } {
  let dropped = 0
  const music = mapTrack(m, trackId, (t) => ({ ...t, lanes: (t.lanes ?? []).map((l) => {
    if (l.id !== laneId) return l
    const { span: _s, ...bare } = l
    if (arr) return { ...bare, span: 'arr' as const, length: clampI(Math.max(length, l.length), CLIP_MIN_LEN, LANE_ARR_MAX_LEN) }
    const L = clampI(Math.min(l.length, CLIP_MAX_LEN), CLIP_MIN_LEN, CLIP_MAX_LEN), points = l.points.filter((p) => p.tick < L)
    dropped = l.points.length - points.length
    return { ...bare, length: L, points }
  }) }))
  return { music, dropped }
}
/** 점 넣기(같은 틱이면 바꿈) */
export function setLanePoint(m: MusicSection, trackId: string, laneId: string, tick: number, value: number, curve: LaneCurve = 'linear'): MusicSection {
  return mapTrack(m, trackId, (t) => ({ ...t, lanes: (t.lanes ?? []).map((l) => {
    if (l.id !== laneId) return l
    const tk = clampI(tick, 0, l.length - 1), v = Math.max(0, Math.min(1, value))
    const rest = l.points.filter((p) => p.tick !== tk)
    if (rest.length >= LANE_MAX_POINTS) throw new RangeError(`레인 점은 ${LANE_MAX_POINTS}개까지`)
    return { ...l, points: [...rest, { tick: tk, value: v, curve }].sort((a, b) => a.tick - b.tick) }
  }) }))
}
export function removeLanePoint(m: MusicSection, trackId: string, laneId: string, tick: number): MusicSection {
  return mapTrack(m, trackId, (t) => ({ ...t, lanes: (t.lanes ?? []).map((l) => (l.id === laneId ? { ...l, points: l.points.filter((p) => p.tick !== tick) } : l)) }))
}

// ---------------------------------------------------------------- 출력
export function addOut(m: MusicSection, o: Omit<SeqOut, 'id'>, newId: NewId): { music: MusicSection; outId: string } {
  if ((m.outs?.length ?? 0) >= OUTS_MAX) throw new RangeError(`출력은 ${OUTS_MAX}개까지`)
  if (!m.tracks.some((t) => t.id === o.track)) throw new RangeError(`없는 트랙 ${o.track}`)
  const outId = newId('out')
  return { music: { ...m, outs: [...(m.outs ?? []), { ...o, id: outId }] }, outId }
}
export function updateOut(m: MusicSection, id: string, patch: Partial<Omit<SeqOut, 'id'>>): MusicSection {
  if (!m.outs?.some((o) => o.id === id)) throw new RangeError(`없는 출력 ${id}`)
  return { ...m, outs: m.outs.map((o) => (o.id === id ? { ...o, ...patch } : o)) }
}
export function removeOut(m: MusicSection, id: string): MusicSection {
  const outs = (m.outs ?? []).filter((o) => o.id !== id)
  if (outs.length) return { ...m, outs }
  const { outs: _o, ...rest } = m
  return rest
}
