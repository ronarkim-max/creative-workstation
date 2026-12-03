/**
 * CW-302 S2 — 작품 시간축(사용자 결정 CW302-C-S1, 11-16 21:59 S2·S3 승인 · 설계안 `docs/working/CW302_COMMON_SCHEDULE_DESIGN_20261116.md` 6.2·11.4).
 *  - 템포 지도(박 → 초, 구간마다 고정 bpm) · 마디당 박 · 반복(시작 박·길이 박) · leader · 템포 주인(app | live).
 *  - **템포는 하나**: 작품에 시간축이 있으면 timing.bpm·beatsPerBar, music.bpm은 0박 템포를 따라간다(같은 거래 = Undo 한 칸).
 *    timing.set·music.set으로 템포를 바꿔도 시간축 0박 템포가 같이 바뀜(어느 길로 바꿔도 두 템포가 따로 놀지 않음).
 *  - 옛 작품(시간축 없음)은 지금처럼: timing·music 각자, 이 파일의 규칙이 끼어들지 않음.
 * 화면·장치에 기대지 않음(시험됨).
 */
import { current, isDraft } from 'immer'
import { emptyMusic, musicChangedKeys, musicProblems, type MusicSection } from './music.ts'
import type { CompTimeline, LeaderKind, Project, TempoPoint, Timing } from './types.ts'
import { worldLanesProblem } from './world-lanes.ts'
import { keepPdSource, musicPdProblems } from './pd-defs.ts'
import { refreshPdPlans } from './pd-island-plan.ts'
import { remapPolicies } from './pd-island-policy.ts'

export const LEADERS: readonly LeaderKind[] = ['app-result', 'app-audio', 'td', 'blender', 'live', 'max', 'free']
export const MAX_TEMPO_POINTS = 64
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 시간축 검사(저장 형식·명령이 같은 규칙) — 문제 글 하나 또는 null */
export function timelineProblem(v: unknown): string | null {
  if (!isRec(v)) return 'timeline must be an object'
  // WORLD-TIME-01: 값 레인(lanes)은 선택 칸 — 있으면 world-lanes.ts 규칙으로 검사
  if (Object.keys(v).filter((k) => k !== 'lanes').sort().join() !== 'beatsPerBar,leader,loop,tempo,tempoOwner') return 'timeline needs exactly tempo, beatsPerBar, loop, leader, tempoOwner (+ optional lanes)'
  if (v.lanes !== undefined) { const bad = worldLanesProblem(v.lanes); if (bad) return bad }
  if (!Array.isArray(v.tempo) || v.tempo.length < 1 || v.tempo.length > MAX_TEMPO_POINTS) return `tempo needs 1..${MAX_TEMPO_POINTS} points`
  let prev = -1
  for (const [i, p] of v.tempo.entries()) {
    if (!isRec(p) || Object.keys(p).sort().join() !== 'atBeat,bpm') return `tempo[${i}] needs exactly atBeat, bpm`
    if (!num(p.atBeat) || p.atBeat < 0 || p.atBeat > 1e6) return `tempo[${i}].atBeat must be 0..1000000`
    if (!num(p.bpm) || p.bpm < 20 || p.bpm > 400) return `tempo[${i}].bpm must be 20..400`
    if (i === 0 && p.atBeat !== 0) return 'tempo[0].atBeat must be 0'
    if (i > 0 && !(p.atBeat > prev)) return `tempo[${i}].atBeat must be after the previous point`
    prev = p.atBeat
  }
  if (!num(v.beatsPerBar) || !Number.isInteger(v.beatsPerBar) || v.beatsPerBar < 1 || v.beatsPerBar > 32) return 'beatsPerBar must be an integer 1..32'
  if (v.loop !== null) {
    if (!isRec(v.loop) || Object.keys(v.loop).sort().join() !== 'lengthBeats,startBeat') return 'loop must be null or { startBeat, lengthBeats }'
    if (!num(v.loop.startBeat) || v.loop.startBeat < 0 || v.loop.startBeat > 1e6) return 'loop.startBeat must be 0..1000000'
    if (!num(v.loop.lengthBeats) || v.loop.lengthBeats < 0.25 || v.loop.lengthBeats > 1e5) return 'loop.lengthBeats must be 0.25..100000'
  }
  if (typeof v.leader !== 'string' || !LEADERS.includes(v.leader as LeaderKind)) return `leader must be one of ${LEADERS.join('|')}`
  if (v.tempoOwner !== 'app' && v.tempoOwner !== 'live') return "tempoOwner must be 'app' or 'live'"
  return null
}

/** 그 박의 템포 */
export function bpmAt(tempo: readonly TempoPoint[], beat: number): number {
  let bpm = tempo[0]!.bpm
  for (const p of tempo) { if (p.atBeat <= beat) bpm = p.bpm; else break }
  return bpm
}

/** 박 → 작품 초(0박 = 0초, 구간마다 고정 bpm) */
export function beatToSeconds(tempo: readonly TempoPoint[], beat: number): number {
  let s = 0
  for (let i = 0; i < tempo.length; i++) {
    const p = tempo[i]!, end = tempo[i + 1]?.atBeat ?? Infinity
    if (beat <= end) return s + ((beat - p.atBeat) * 60) / p.bpm
    s += ((end - p.atBeat) * 60) / p.bpm
  }
  return s
}

/** 작품 초 → 박(beatToSeconds의 거꾸로) */
export function secondsToBeat(tempo: readonly TempoPoint[], seconds: number): number {
  let s = 0
  for (let i = 0; i < tempo.length; i++) {
    const p = tempo[i]!, end = tempo[i + 1]?.atBeat ?? Infinity
    const len = end === Infinity ? Infinity : ((end - p.atBeat) * 60) / p.bpm
    if (seconds <= s + len) return p.atBeat + ((seconds - s) * p.bpm) / 60
    s += len
  }
  return tempo[tempo.length - 1]!.atBeat
}

/**
 * 다음 박·마디 격자(장면 막대·박자 예약 옛 길이 같이 씀): now(초)가 있는 구간의 박 길이(every)와 격자 기준(offset).
 * 시간축이 없으면 timing 하나(지금처럼, offset 0). 마디는 0박부터 beatsPerBar씩.
 */
export function beatGrid(timing: Timing, when: 'beat' | 'bar', now: number, tempo?: readonly TempoPoint[]): { every: number; offset: number } {
  const bpb = Math.max(1, timing.beatsPerBar)
  if (!tempo || !tempo.length) { const beat = 60 / timing.bpm; return { every: when === 'bar' ? beat * bpb : beat, offset: 0 } }
  const b = secondsToBeat(tempo, Math.max(0, now)), bpm = bpmAt(tempo, b), beat = 60 / bpm
  const seg = [...tempo].reverse().find((p) => p.atBeat <= b) ?? tempo[0]!
  const anchorBeat = when === 'bar' ? Math.ceil(seg.atBeat / bpb) * bpb : seg.atBeat
  return { every: when === 'bar' ? beat * bpb : beat, offset: beatToSeconds(tempo, seg.atBeat) + ((anchorBeat - seg.atBeat) * 60) / bpm }
}

/** FX-10: 음악이 따를 작품 박자(마디당 박) — 시간축 → timing → 4(예전 4/4) */
export function musicBeatsPerBar(p: Pick<Project, 'timeline' | 'timing'>): number { return p.timeline?.beatsPerBar ?? p.timing?.beatsPerBar ?? 4 }

/** 지금 작품에서 시간축 새로 만들기(템포·마디당 박은 timing → music → 120/4 순) */
export function defaultTimeline(p: Project): CompTimeline {
  const bpm = p.timing?.bpm ?? p.music?.bpm ?? 120
  return { tempo: [{ atBeat: 0, bpm }], beatsPerBar: p.timing?.beatsPerBar ?? 4, loop: null, leader: 'app-result', tempoOwner: 'app' }
}

/** 음악 재생기에 줄 템포 지도(틱 = 박 × 3840) — 시간축이 없으면 없음(music.bpm 하나, 지금처럼) */
export function musicTempoMap(p: Pick<Project, 'timeline'>): { tick: number; bpm: number }[] | undefined {
  return p.timeline ? p.timeline.tempo.map((t) => ({ tick: Math.round(t.atBeat * 3840), bpm: t.bpm })) : undefined
}

/** 작품 음악 — 없으면 빈 음악(작품 시간축이 있으면 그 0박 템포로 — 트랙을 처음 더해도 작품 템포가 바뀌지 않게) */
export function musicOrEmpty(p: Pick<Project, 'music' | 'timeline'>): MusicSection {
  return p.music ?? (p.timeline ? { ...emptyMusic(), bpm: p.timeline.tempo[0]!.bpm } : emptyMusic())
}

// ------------------------------------------------------------ 템포 명령(commands.ts가 부름 — 템포 하나 규칙을 한곳에)

export type TempoOp =
  | { type: 'timing.set'; args: { timing: Timing } }
  | { type: 'music.set'; args: { music: MusicSection | null } }
  | { type: 'timeline.set'; args: { timeline: CompTimeline | null } }
type Key = readonly ['timing', 'timing'] | readonly ['music', string] | readonly ['timeline', 'timeline']
export type TempoApplied = { problem: string } | { reads: Key[]; writes: Key[] }

/** 박자 값 검사(저장 형식 format.ts와 같은 범위) */
export function timingProblem(t: Timing): string | null {
  if (typeof t.on !== 'boolean') return 'on must be true or false'
  if (typeof t.bpm !== 'number' || !Number.isFinite(t.bpm) || t.bpm < 20 || t.bpm > 400) return 'bpm must be 20..400'
  if (typeof t.beatsPerBar !== 'number' || !Number.isInteger(t.beatsPerBar) || t.beatsPerBar < 1 || t.beatsPerBar > 32) return 'beatsPerBar must be an integer 1..32'
  return null
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** 템포 명령 하나를 초안에 — 시간축이 있으면 timing·music·시간축 0박 템포를 같이 맞춤 */
export function applyTempoOp(draft: Project, op: TempoOp): TempoApplied {
  const reads: Key[] = [], writes: Key[] = []
  const setMusicBpm = (bpm: number) => {
    if (!draft.music || draft.music.bpm === bpm) return
    reads.push(['music', 'section']); writes.push(['music', 'bpm'], ['music', 'section']); draft.music.bpm = bpm
  }
  const setTimingFrom = (tl: CompTimeline) => {
    if (!draft.timing) return
    if (draft.timing.bpm === tl.tempo[0]!.bpm && draft.timing.beatsPerBar === tl.beatsPerBar) return
    reads.push(['timing', 'timing']); writes.push(['timing', 'timing'])
    draft.timing = { on: draft.timing.on, bpm: tl.tempo[0]!.bpm, beatsPerBar: tl.beatsPerBar }
  }
  const touchTimeline = () => { reads.push(['timeline', 'timeline']); writes.push(['timeline', 'timeline']) }
  if (op.type === 'timing.set') {
    const t = op.args.timing, bad = timingProblem(t)
    if (bad) return { problem: `timing: ${bad}` }
    reads.push(['timing', 'timing']); writes.push(['timing', 'timing'])
    draft.timing = { on: t.on, bpm: t.bpm, beatsPerBar: t.beatsPerBar }
    if (draft.timeline) { touchTimeline(); draft.timeline.tempo[0]!.bpm = t.bpm; draft.timeline.beatsPerBar = t.beatsPerBar; setMusicBpm(t.bpm) }
  } else if (op.type === 'music.set') {
    let m = op.args.music
    const before = draft.music
    if (m !== null && before) { // D1: .pd 정본이 있는 트랙을 평평한 글만으로 덮지 않음(pd-defs keepPdSource)
      const k = keepPdSource((isDraft(before) ? current(before) : before).tracks, m.tracks)
      if ('problem' in k) return { problem: k.problem }
      if (k.tracks.some((t, i) => t !== m!.tracks[i])) m = { ...m, tracks: k.tracks }
    }
    if (m !== null && before) { const pb = (isDraft(before) ? current(before) : before).tracks, r = remapPolicies(pb, m.tracks); if (r !== m.tracks) m = { ...m, tracks: r } } // 검토 3차 3: 상자를 지우면 섬 정책 번호도 같은 칸 안에서 당김
    if (m !== null) { const r = refreshPdPlans(m.tracks); if (r !== m.tracks) m = { ...m, tracks: r } } // RUE P3 D2: 편집 뒤 섬 계획을 같은 명령 안에서 다시 검증(못 하면 stale → 원래 track)
    if (m !== null) { const problems = [...musicProblems(m), ...musicPdProblems(m)]; if (problems.length) return { problem: `music: ${problems.slice(0, 3).join(' · ')}` } }
    reads.push(['music', 'section'])
    for (const k of musicChangedKeys(before ? (isDraft(before) ? current(before) : before) : undefined, m ?? undefined)) writes.push(['music', k])
    writes.push(['music', 'section'])
    if (m === null) delete draft.music
    else draft.music = clone(m)
    if (draft.timeline && m && m.bpm !== draft.timeline.tempo[0]!.bpm) { touchTimeline(); draft.timeline.tempo[0]!.bpm = m.bpm; setTimingFrom(draft.timeline) }
  } else {
    const tl = op.args.timeline
    if (tl !== null) { const bad = timelineProblem(tl); if (bad) return { problem: `timeline: ${bad}` } }
    touchTimeline()
    if (tl === null) delete draft.timeline
    else { draft.timeline = clone(tl); setTimingFrom(tl); setMusicBpm(tl.tempo[0]!.bpm) }
  }
  return { reads, writes }
}

/** 받은 글(JSON)의 템포 명령 모양 검사 → 명령 또는 문제 */
export function parseTempoOp(type: TempoOp['type'], arg: (k: string) => unknown, at: string): { op: TempoOp } | { problem: string } {
  if (type === 'timing.set') {
    const timing = arg('timing')
    if (!isRec(timing) || Object.keys(timing).sort().join() !== 'beatsPerBar,bpm,on') return { problem: `${at}.args.timing has missing or unknown fields` }
    const problem = timingProblem(timing as unknown as Timing)
    return problem ? { problem: `${at}.args.timing: ${problem}` } : { op: { type, args: { timing: timing as unknown as Timing } } }
  }
  if (type === 'music.set') {
    const music = arg('music')
    if (music !== null) { const problems = [...musicProblems(music), ...musicPdProblems(music)]; if (problems.length) return { problem: `${at}.args.music: ${problems.slice(0, 3).join(' · ')}` } }
    return { op: { type, args: { music: music as MusicSection | null } } }
  }
  const tl = arg('timeline')
  if (tl !== null) { const problem = timelineProblem(tl); if (problem) return { problem: `${at}.args.timeline: ${problem}` } }
  return { op: { type, args: { timeline: tl as CompTimeline | null } } }
}
