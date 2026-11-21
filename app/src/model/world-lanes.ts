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
import type { CompTimeline, Project } from './types.ts'

export interface WorldLanePoint { beat: number; value: number; curve: LaneCurve }
export interface WorldLane { id: string; node: string; param: string; min: number; max: number; points: WorldLanePoint[] }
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
    if (!isRec(l) || Object.keys(l).sort().join() !== 'id,max,min,node,param,points') return `${at} needs exactly id, node, param, min, max, points`
    if (typeof l.id !== 'string' || !ID.test(l.id) || seen.has(l.id)) return `${at}.id must be a unique id`
    seen.add(l.id)
    if (typeof l.node !== 'string' || !l.node || l.node.length > 128 || typeof l.param !== 'string' || !l.param || l.param.length > 128) return `${at}.node/param must be names`
    const key = `${l.node}\u0000${l.param}`
    if (targets.has(key)) return `${at}: one lane per node value`
    targets.add(key)
    if (!num(l.min) || !num(l.max) || !(l.max > l.min)) return `${at}.min/max must be numbers with max > min`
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
export const worldLaneParamAt = (l: WorldLane, beat: number): number | null => { const v = worldLaneValueAt(l, beat); return v === null ? null : l.min + (l.max - l.min) * v }

/** 그 박의 레인 값을 넣은 작품 사본(결과 계산용). 레인이 없거나 바꿀 것이 없으면 같은 작품(같은 객체) */
export function applyWorldLanes(p: Project, beat: number): Project {
  const lanes = p.timeline?.lanes
  if (!lanes?.length) return p
  let nodes: Project['composition']['nodes'] | null = null
  for (const l of lanes) {
    const v = worldLaneParamAt(l, beat), n = (nodes ?? p.composition.nodes)[l.node]
    if (v === null || !n) continue
    const k = n.params.findIndex((q) => q.id === l.param)
    if (k < 0 || n.params[k]!.base === v) continue
    nodes ??= { ...p.composition.nodes }
    const q = n.params[k]!, value = Math.min(q.max, Math.max(q.min, v))
    nodes[l.node] = { ...n, params: n.params.map((x, j) => (j === k ? { ...x, base: value } : x)) }
  }
  return nodes ? { ...p, composition: { ...p.composition, nodes } } : p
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
