/**
 * WORLD-TIME-01(사용자 2026-11-21 15:27 "타임라인이 없거든. 그 시간축 기반의 편집도 가능하게 타임라인도 만들어주고 … 모든 워크스테이션에서 다 호환이 되는
 * 그 월드 타임라인이 있어야 되고 우리 프로그램 안에 있는 시퀀서랑 연동이 돼야 돼"): 월드 타임라인의 **값 레인** — 노드 값 하나를 시간(박)에 따라 움직임.
 *  - 작품에 저장: timeline.lanes(선택 칸 · `timeline.set` 명령 하나 = 실행 취소 한 칸). 점 = { beat, value 0..1, curve } — 곡선 뜻은 시퀀서의
 *    오토메이션 레인(music-seqtypes LanePoint: hold·linear·smooth)과 같다(같은 말 · 다른 점: 틱이 아니라 박, 되풀이하지 않음 — 월드 타임라인은 끝이 없음).
 *  - 값: 첫 점 앞 = 첫 점 값 · 마지막 점 뒤 = 마지막 점 값 · 점이 없으면 레인이 노드 값을 건드리지 않음.
 *  - 적용(applyWorldLanes): 그 박의 레인 값으로 노드 값(base)을 바꾼 작품 사본 — 원본 작품은 그대로(결과 계산만 그 값을 봄).
 * 화면·장치에 기대지 않음(시험됨).
 */
import type { LaneCurve } from './music-seqtypes.ts'
import type { CompTimeline, Param, Project } from './types.ts'
import { PD_RECEIVE_NAME } from './music-pd.ts'

export interface WorldLanePoint { beat: number; value: number; curve: LaneCurve }
/** off(WORLD-TIME-4): 쉬는 레인 — 점은 남고 값은 건드리지 않음(다시 켜면 그대로). 없으면 켜짐 */
export interface WorldLane { id: string; node: string; param: string; min: number; max: number; points: WorldLanePoint[]; off?: true }
export const WORLD_LANE_MAX = 32
export const WORLD_LANE_MAX_POINTS = 512

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const ID = /^[A-Za-z0-9_-]{1,64}$/

/** 저장 형식·명령이 같은 규칙 — 문제 글 하나 또는 null */
export function worldLanesProblem(v: unknown): string | null {
  if (!Array.isArray(v) || v.length > WORLD_LANE_MAX) return `lanes: up to ${WORLD_LANE_MAX}`
  const seen = new Set<string>(), targets = new Set<string>()
  for (const [i, l] of v.entries()) {
    const at = `lanes[${i}]`
    if (!isRec(l) || Object.keys(l).filter((k) => k !== 'off').sort().join() !== 'id,max,min,node,param,points') return `${at} needs exactly id, node, param, min, max, points (and optional off)`
    if (l.off !== undefined && l.off !== true) return `${at}.off must be true or absent`
    if (typeof l.id !== 'string' || !ID.test(l.id) || seen.has(l.id)) return `${at}.id must be a unique id`
    seen.add(l.id)
    if (typeof l.node !== 'string' || !l.node || l.node.length > 128 || typeof l.param !== 'string' || !l.param || l.param.length > 128) return `${at}.node/param must be names`
    const key = `${l.node}\u0000${l.param}`
    if (targets.has(key)) return `${at}: one lane per node value`
    targets.add(key)
    if (!num(l.min) || !num(l.max) || !(l.max > l.min)) return `${at}.min/max must be numbers with max > min`
    if (l.node.startsWith(PD_LANE_PREFIX) && !pdLaneTarget(l as { node: string; param: string })) return `${at}: a Pd lane needs node 'pd:<track id>' and param = a Pd receive name (not ${PD_CLOCK_NAMES.join('/')})`
    if (!Array.isArray(l.points) || l.points.length > WORLD_LANE_MAX_POINTS) return `${at}.points: up to ${WORLD_LANE_MAX_POINTS}`
    let prev = -1
    for (const [k, p] of l.points.entries()) {
      if (!isRec(p) || Object.keys(p).sort().join() !== 'beat,curve,value') return `${at}.points[${k}] needs exactly beat, value, curve`
      if (!num(p.beat) || p.beat < 0 || p.beat > 1e6 || !(p.beat > prev)) return `${at}.points[${k}].beat must be 0..1000000 and after the previous point`
      if (!num(p.value) || p.value < 0 || p.value > 1) return `${at}.points[${k}].value must be 0..1`
      if (p.curve !== 'hold' && p.curve !== 'linear' && p.curve !== 'smooth') return `${at}.points[${k}].curve must be hold|linear|smooth`
      prev = p.beat
    }
  }
  return null
}

const smooth = (x: number) => x * x * (3 - 2 * x)
/** 레인 값(0..1) — 점이 없으면 null(레인이 값을 건드리지 않음) */
export function worldLaneValueAt(l: Pick<WorldLane, 'points'>, beat: number): number | null {
  const pts = l.points
  if (!pts.length) return null
  if (beat <= pts[0]!.beat) return pts[0]!.value
  let i = 0
  for (let k = 0; k < pts.length; k++) if (pts[k]!.beat <= beat) i = k; else break
  const a = pts[i]!, b = pts[i + 1]
  if (!b || a.curve === 'hold') return a.value
  const x = Math.min(1, Math.max(0, (beat - a.beat) / (b.beat - a.beat)))
  return a.value + (b.value - a.value) * (a.curve === 'smooth' ? smooth(x) : x)
}
/** 레인 값 → 노드 값(min..max) */
export const worldLaneParamAt = (l: Pick<WorldLane, 'min' | 'max' | 'points'>, beat: number): number | null => { const v = worldLaneValueAt(l, beat); return v === null ? null : l.min + (l.max - l.min) * v }

/*
 * ART-TIDEWELL-01 고리 5(작품 제작 중 찾은 구조적 한계 → 코드로 고침 · FIX-OR-FEATURE-01 '코드로' — 사용자 11-22 00:55 사전 구두 승인):
 * 예전 레인은 그래프 노드 값만 겨눠 앱 안 Pd 트랙의 [r 이름]을 시간에 따라 움직일 수 없었다(Pd 패치가 [r cw_beat]로 스스로 곡선을 읽어야 했음).
 * 같은 레인 모델 안에서 겨누는 곳 하나를 더함: node = 'pd:<음악 트랙 id>' · param = 그 Pd 패치의 받는 이름. 점·곡선·쉬기·편집 함수는 그대로.
 * 값은 소리 엔진의 재생기(loop/music-player.ts pdClock)가 **블록마다** 그 박의 레인 값으로 보낸다 — 실시간과 WAV 내보내기가 같은 길(월드 시계와 같음).
 * 작품 검사: 받는 이름 규칙 · 재생기가 쓰는 시계 이름(cw_time·cw_beat·cw_bpm·cw_play)은 겨눌 수 없음(늘 덮임). 그 트랙이 없거나 Pd가 없으면 쉬는 레인(그래프 노드와 같음).
 */
export const PD_LANE_PREFIX = 'pd:'
export const PD_CLOCK_NAMES = ['cw_time', 'cw_beat', 'cw_bpm', 'cw_play'] as const
export const pdLaneNode = (trackId: string) => `${PD_LANE_PREFIX}${trackId}`
/** 레인이 Pd 받는 이름을 겨누면 { 트랙, 이름 } · 아니면 null */
export function pdLaneTarget(l: { node: string; param: string }): { trackId: string; name: string } | null {
  if (!l.node.startsWith(PD_LANE_PREFIX)) return null
  const trackId = l.node.slice(PD_LANE_PREFIX.length)
  if (!trackId || !PD_RECEIVE_NAME.test(l.param) || (PD_CLOCK_NAMES as readonly string[]).includes(l.param)) return null
  return { trackId, name: l.param }
}
/** 재생기에 실어 보내는 Pd 레인(작품 저장 형식이 아님 — 재생 때 만듦) */
export interface PdLane { track: string; name: string; min: number; max: number; points: WorldLanePoint[] }
/** 켜져 있고 점이 있는 Pd 레인만 */
export function pdLanesOf(tl: CompTimeline | undefined): PdLane[] {
  const out: PdLane[] = []
  for (const l of lanesOf(tl)) { const t = pdLaneTarget(l); if (t && !l.off && l.points.length) out.push({ track: t.trackId, name: t.name, min: l.min, max: l.max, points: l.points }) }
  return out
}
/** Pd 패치 글에서 레인이 겨눌 수 있는 받는 이름([r 이름] · [receive 이름] — 시계 이름 빼고, 나온 차례) */
export function pdLaneNames(patch: string): string[] {
  const out: string[] = []
  for (const m of patch.matchAll(/(?:^|[;\n]|\s)obj\s+-?\d+\s+-?\d+\s+(?:r|receive)\s+([A-Za-z_][A-Za-z0-9_-]{0,31})\s*;/g)) {
    const n = m[1]!; if (!(PD_CLOCK_NAMES as readonly string[]).includes(n) && !out.includes(n)) out.push(n)
  }
  return out
}

/** 그 박의 레인 값을 넣은 작품 사본(결과 계산용). 레인이 없거나 바꿀 것이 없으면 같은 작품(같은 객체) */
export function applyWorldLanes(p: Project, beat: number): Project {
  const lanes = p.timeline?.lanes
  if (!lanes?.length) return p
  let nodes: Project['composition']['nodes'] | null = null
  for (const l of lanes) {
    if (l.off) continue
    const v = worldLaneParamAt(l, beat), n = (nodes ?? p.composition.nodes)[l.node]
    if (v === null || !n) continue
    const k = n.params.findIndex((q) => q.id === l.param)
    if (k < 0 || n.params[k]!.base === v) continue
    nodes ??= { ...p.composition.nodes }
    const q = n.params[k]!, value = Math.min(q.max, Math.max(q.min, v))
    nodes[l.node] = Object.freeze({ ...n, params: Object.freeze(n.params.map((x, j) => (j === k ? Object.freeze({ ...x, base: value }) : x))) as Param[] })
  }
  // PERF-GRAPH-01: 새로 만든 껍데기만 얼림(나머지는 작품 기록 그대로 — 이미 얼어 있음) → 결과 바퀴의 구성 색인·판정 기억(model/graph-index.ts)이 이 판에도 듦
  return nodes ? Object.freeze({ ...p, composition: Object.freeze({ ...p.composition, nodes: Object.freeze(nodes) }) }) as Project : p
}

// ------------------------------------------------------------ 편집(순수 — 새 시간축을 돌려줌 · 화면이 timeline.set으로 넣음)
type TL = CompTimeline
const withLanes = (tl: CompTimeline, lanes: WorldLane[]): CompTimeline => { const { lanes: _old, ...rest } = tl as TL; return (lanes.length ? { ...rest, lanes } : rest) as CompTimeline }
export const lanesOf = (tl: CompTimeline | undefined): readonly WorldLane[] => (tl as TL | undefined)?.lanes ?? []
export function addWorldLane(tl: CompTimeline, lane: WorldLane): CompTimeline { return withLanes(tl, [...lanesOf(tl).filter((l) => !(l.node === lane.node && l.param === lane.param)), lane]) }
export function removeWorldLane(tl: CompTimeline, id: string): CompTimeline { return withLanes(tl, lanesOf(tl).filter((l) => l.id !== id)) }
/** 점 넣기·바꾸기(같은 박의 점은 바뀜 — 박은 1/16박 격자에 붙임) */
export function setWorldLanePoint(tl: CompTimeline, id: string, beat: number, value: number, curve: LaneCurve): CompTimeline {
  const b = Math.max(0, Math.round(beat * 16) / 16), v = Math.min(1, Math.max(0, Math.round(value * 1000) / 1000))
  return withLanes(tl, lanesOf(tl).map((l) => (l.id !== id ? l : { ...l, points: [...l.points.filter((p) => p.beat !== b), { beat: b, value: v, curve }].sort((x, y) => x.beat - y.beat).slice(0, WORLD_LANE_MAX_POINTS) })))
}
export function removeWorldLanePoint(tl: CompTimeline, id: string, beat: number): CompTimeline {
  return withLanes(tl, lanesOf(tl).map((l) => (l.id !== id ? l : { ...l, points: l.points.filter((p) => p.beat !== beat) })))
}
/** 점 옮기기(끌기): 옛 박의 점을 새 박·새 값으로 */
export function moveWorldLanePoint(tl: CompTimeline, id: string, fromBeat: number, beat: number, value: number): CompTimeline {
  const l = lanesOf(tl).find((x) => x.id === id), p = l?.points.find((x) => x.beat === fromBeat)
  if (!l || !p) return tl
  return setWorldLanePoint(removeWorldLanePoint(tl, id, fromBeat), id, beat, value, p.curve)
}

// ------------------------------------------------------------ WORLD-TIME-4(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고"): 쉬기 · 여러 점 편집 · 눈금
/** 이 노드 값을 지금 타임라인이 잡고 있는 레인(점이 있고 쉬지 않음) — 없으면 undefined */
export const holdingLane = (tl: CompTimeline | undefined, node: string, param: string): WorldLane | undefined => lanesOf(tl).find((l) => l.node === node && l.param === param && !l.off && l.points.length > 0)
export const laneFor = (tl: CompTimeline | undefined, node: string, param: string): WorldLane | undefined => lanesOf(tl).find((l) => l.node === node && l.param === param)
/** 레인 쉬기/다시 켜기(점은 그대로) */
export function setWorldLaneOff(tl: CompTimeline, id: string, off: boolean): CompTimeline {
  return withLanes(tl, lanesOf(tl).map((l) => { if (l.id !== id) return l; const { off: _o, ...rest } = l; return off ? { ...rest, off: true as const } : rest }))
}
const GRID = 16
const snapBeat = (b: number, grid = 1 / GRID) => { const g = grid > 0 ? grid : 1 / GRID; return Math.max(0, Math.round(Math.round(b / g) * g * GRID) / GRID) }
export const snapWorldBeat = snapBeat
const edit = (tl: CompTimeline, id: string, f: (pts: WorldLanePoint[]) => WorldLanePoint[]): CompTimeline =>
  withLanes(tl, lanesOf(tl).map((l) => (l.id !== id ? l : { ...l, points: f(l.points).sort((a, b) => a.beat - b.beat).slice(0, WORLD_LANE_MAX_POINTS) })))
/** 여러 점을 같이 옮김(박·값 차이만큼 · 박은 0 아래로 못 감 — 묶음이 같이 멈춤 · 값은 점마다 0..1에 잘림). 옮긴 점이 놓인 박의 다른 점은 옮긴 점으로 바뀜 */
export function moveWorldLanePoints(tl: CompTimeline, id: string, beats: readonly number[], dBeat: number, dValue: number): CompTimeline {
  const l = lanesOf(tl).find((x) => x.id === id); if (!l) return tl
  const pick = new Set(beats), moving = l.points.filter((p) => pick.has(p.beat)); if (!moving.length) return tl
  const d = Math.max(snapBeat(dBeat < 0 ? -dBeat : dBeat) * (dBeat < 0 ? -1 : 1), -moving[0]!.beat)
  const moved = moving.map((p) => ({ ...p, beat: snapBeat(p.beat + d), value: Math.min(1, Math.max(0, Math.round((p.value + dValue) * 1000) / 1000)) }))
  const taken = new Set(moved.map((p) => p.beat))
  return edit(tl, id, (pts) => [...pts.filter((p) => !pick.has(p.beat) && !taken.has(p.beat)), ...moved])
}
/** 옮긴 뒤 그 점들이 놓일 박(고른 것을 따라가게) */
export function movedBeats(l: Pick<WorldLane, 'points'>, beats: readonly number[], dBeat: number): number[] {
  const pick = new Set(beats), moving = l.points.filter((p) => pick.has(p.beat)); if (!moving.length) return []
  const d = Math.max(snapBeat(dBeat < 0 ? -dBeat : dBeat) * (dBeat < 0 ? -1 : 1), -moving[0]!.beat)
  return moving.map((p) => snapBeat(p.beat + d))
}
export function removeWorldLanePoints(tl: CompTimeline, id: string, beats: readonly number[]): CompTimeline { const pick = new Set(beats); return edit(tl, id, (pts) => pts.filter((p) => !pick.has(p.beat))) }
/** 고른 점들의 곡선(그 점에서 다음 점까지의 모양) 바꾸기 */
export function setWorldLaneCurve(tl: CompTimeline, id: string, beats: readonly number[], curve: LaneCurve): CompTimeline { const pick = new Set(beats); return edit(tl, id, (pts) => pts.map((p) => (pick.has(p.beat) ? { ...p, curve } : p))) }
/** 복사한 점들(첫 점 기준 간격 그대로)을 atBeat부터 붙임 — 같은 박의 점은 붙인 점으로 바뀜. 다른 레인에도 붙일 수 있음(값은 0..1 그대로) */
export function pasteWorldLanePoints(tl: CompTimeline, id: string, copied: readonly WorldLanePoint[], atBeat: number): CompTimeline {
  if (!copied.length) return tl
  const first = Math.min(...copied.map((p) => p.beat)), at = snapBeat(atBeat)
  const add = copied.map((p) => ({ beat: snapBeat(at + (p.beat - first)), value: Math.min(1, Math.max(0, p.value)), curve: p.curve })), taken = new Set(add.map((p) => p.beat))
  return edit(tl, id, (pts) => [...pts.filter((p) => !taken.has(p.beat)), ...add])
}
/**
 * 손으로 고친 값을 레인에 적음(ASSUMPTION WORLD-LANE-TOUCH): 그 박에 점 하나(곡선 = 바로 앞 점의 곡선, 없으면 직선).
 * recorded가 있으면(재생 중 끌기) 그 박들 사이의 옛 점을 지우고 적힌 점들로 바꿈 — 덮어쓰기.
 */
export function touchWorldLane(tl: CompTimeline, id: string, beat: number, value01: number, recorded?: ReadonlyMap<number, number>): CompTimeline {
  const l = lanesOf(tl).find((x) => x.id === id); if (!l) return tl
  const clamp = (v: number) => Math.min(1, Math.max(0, Math.round(v * 1000) / 1000))
  if (!recorded || recorded.size < 2) { const b = snapBeat(beat), prev = [...l.points].reverse().find((p) => p.beat <= b); return setWorldLanePoint(tl, id, b, value01, prev?.curve ?? 'linear') }
  const beatsRec = [...recorded.keys()], lo = Math.min(...beatsRec), hi = Math.max(...beatsRec)
  return edit(tl, id, (pts) => [...pts.filter((p) => p.beat < lo || p.beat > hi), ...beatsRec.map((b) => ({ beat: b, value: clamp(recorded.get(b)!), curve: 'linear' as const }))])
}
/** 값 고침 하나(노드 · 값 · 노드 단위 값) — 어디서 왔든(속성 노브 · 꽂힌 움직임 · 장면 막대 남기기 · XY 끌기 · AI 값 바꾸기) */
export interface LaneTouchSet { nodeId: string; paramId: string; base: number }
/**
 * WORLD-LANE-TOUCH(ASSUMPTION · 사용자 확인 전 권장안): 고친 값 중 **켜진 레인이 잡은 값**마다 그 박(1/16박 격자)에 점을 넣은 시간축.
 * 잡힌 값이 하나도 없으면 null(값만 고치면 됨). recorded(레인 id → 박→값)가 있으면 재생 중 끌기처럼 그 구간을 덮어씀(touchWorldLane).
 * 화면·시계에 기대지 않음 — 박은 부르는 쪽이 줌(app/world-lane-touch.ts · loop/lane-touch.ts).
 */
export function touchHeldLanes(tl: CompTimeline | undefined, sets: readonly LaneTouchSet[], beat: number, recorded?: (laneId: string) => ReadonlyMap<number, number> | undefined): CompTimeline | null {
  if (!tl) return null
  let out: CompTimeline | null = null
  for (const s of sets) {
    const lane = holdingLane(tl, s.nodeId, s.paramId)
    if (!lane || !(lane.max > lane.min) || !Number.isFinite(s.base)) continue
    out = touchWorldLane(out ?? tl, lane.id, snapBeat(beat), Math.min(1, Math.max(0, (s.base - lane.min) / (lane.max - lane.min))), recorded?.(lane.id))
  }
  return out
}
