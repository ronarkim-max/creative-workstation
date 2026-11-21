/**
 * WORLD-TIME-4(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — WORLD-TIME-01의 남은 것 "값 레인을 노드 위에 '타임라인이 움직임'으로 표시"):
 * 타임라인이 잡고 있는 노드 값을 화면(속성의 노브 · 구조의 노드 카드)이 알게 하는 곳.
 *  1) laneHoldNow: 그 노드 값의 레인과 지금 값(월드 박) — 노브가 '작품 값'이 아니라 '지금 타임라인 값'을 보이게.
 *  2) paramSetOps: 손으로 고칠 때의 명령 묶음.
 *     ASSUMPTION WORLD-LANE-TOUCH(권장안 · 사용자 확인 전): 타임라인이 잡은 값을 손으로 고치면 **재생 막대 자리에 점을 넣는다**(값 고침 + 점 = 실행 취소 한 칸).
 *       - 멈춰 있을 때: 그 자리(1/16박 격자)에 점 하나. · 재생 중에 끌 때: 끄는 동안 지나간 자리마다 점이 적힘(그 사이의 옛 점은 덮어씀 — Ableton의 오토메이션 적기처럼).
 *       - 레인을 건드리지 않고 손 값으로만 가려면: 레인을 '쉬기'(레인 머리의 단추 · 노브 옆 표시의 메뉴) — 점은 남고 값은 손 값 그대로.
 *       고른 이유: 레인이 켜져 있으면 결과 계산은 늘 레인 값을 쓰므로(model/world-lanes.ts applyWorldLanes), 점을 넣지 않은 손 고침은 화면에서 아무 일도 안 일어난 것처럼 보임.
 *  3) laneFocus: "그 레인으로 가기" — 타임라인 칸을 열고 그 레인을 보이게(world-timeline.tsx가 들음).
 */
import { useSyncExternalStore } from 'react'
import type { Op } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import type { CompTimeline, Project } from '../model/types.ts'
import { holdingLane, laneFor, snapWorldBeat, touchHeldLanes, worldLaneParamAt, type WorldLane, type WorldLanePoint } from '../model/world-lanes.ts'
import { paramSets } from '../loop/lane-touch.ts'
import { worldClock } from '../loop/world-clock.ts'

export interface LaneHold { lane: WorldLane; /** 지금 레인 값(노드 값 단위) — 쉬는 레인·점 없는 레인은 null */ value: number | null; holding: boolean }
export function laneHoldNow(p: Project, node: string, param: string, beat = worldClock.get().positionBeats): LaneHold | null {
  const lane = laneFor(p.timeline, node, param); if (!lane) return null
  const holding = !lane.off && lane.points.length > 0
  return { lane, value: holding ? worldLaneParamAt(lane, beat) : null, holding }
}
/** 노드의 값 중 타임라인이 잡고 있는 것 수(구조의 노드 카드 표시) */
export const heldCount = (p: Project, node: string): number => (p.timeline?.lanes ?? []).filter((l) => l.node === node && !l.off && l.points.length > 0).length

/** 화면이 월드 박을 따라 다시 그리게(레인이 없는 값은 박이 바뀌어도 같은 값 → 다시 그리지 않음) */
export function useLaneHold(p: Project, node: string, param: string): LaneHold | null {
  const has = !!holdingLane(p.timeline, node, param)
  const beat = useSyncExternalStore(worldClock.subscribe, () => (has ? worldClock.get().positionBeats : 0))
  return laneHoldNow(p, node, param, beat)
}

// 끌기 한 번(제스처) 동안: 처음 본 시간축(끌기 전)과 재생 중에 레인마다 적힌 점들. 제스처 미리보기 문서에는 앞 갱신의 점이 들어 있어 그것을 바탕으로 쓰면 안 됨
let rec: { key: string; base: CompTimeline; points: Map<string, Map<number, number>> } | null = null

/**
 * 값 고치기 명령 묶음(값 여럿도 — XY 끌기는 가로·세로 둘): 타임라인이 잡은 값이면 재생 막대 자리의 점도 같이(위 ASSUMPTION WORLD-LANE-TOUCH).
 * 제스처 중이면 끌기 한 번 동안 같은 바탕 위에 적음(멈춤 = 점 하나 · 재생 중 = 지나간 자리마다). 계산 = model/world-lanes.ts touchHeldLanes(장면 막대·AI 값도 같은 함수 — loop/lane-touch.ts).
 */
export function laneTouchOps(store: DocumentStore, ops: readonly Op[]): Op[] {
  const snap = store.getSnapshot(), doc = snap.document, sets = paramSets(ops)
  const held = doc.timeline ? sets.flatMap((s) => { const l = holdingLane(doc.timeline, s.nodeId, s.paramId); return l && l.max > l.min && Number.isFinite(s.base) ? [{ s, l }] : [] }) : []
  if (!held.length || !doc.timeline) { rec = null; return [...ops] }
  const w = worldClock.get(), beat = snapWorldBeat(w.positionBeats)
  const key = snap.gesture ? `${snap.gesture.key}@${snap.gesture.baseRevision}` : ''
  if (!key) { rec = null; const tl = touchHeldLanes(doc.timeline, sets, beat); return tl ? [...ops, { type: 'timeline.set', args: { timeline: tl } }] : [...ops] }
  if (rec?.key !== key) rec = { key, base: doc.timeline, points: new Map() }
  const r = rec
  for (const { s, l } of held) {
    const m = r.points.get(l.id) ?? new Map<number, number>(), v = Math.min(1, Math.max(0, (s.base - l.min) / (l.max - l.min)))
    if (!w.playing) m.clear()
    m.set(beat, v); r.points.set(l.id, m)
  }
  const tl = touchHeldLanes(r.base, sets, beat, (id) => r.points.get(id))
  return tl ? [...ops, { type: 'timeline.set', args: { timeline: tl } }] : [...ops]
}
/** 값 하나 고치기(속성 노브·숫자·키보드 · 꽂힌 움직임 칸) */
export const paramSetOps = (store: DocumentStore, nodeId: string, paramId: string, base: number): Op[] => laneTouchOps(store, [{ type: 'param.set', args: { nodeId, paramId, base } }])

type Focus = { node: string; param?: string; n: number }
let focus: Focus | null = null
const subs = new Set<() => void>()
/** "그 레인으로 가기": 타임라인 칸이 열리고 그 레인이 보임 */
export const laneFocus = {
  go(node: string, param?: string) { focus = { node, ...(param ? { param } : {}), n: (focus?.n ?? 0) + 1 }; subs.forEach((f) => f()) },
  get: () => focus,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}

/** 복사한 점들(앱 안 · 다른 레인에도 붙일 수 있음 · 보기 상태 — 작품에 저장 안 함) */
let clip: WorldLanePoint[] = []
export const laneClip = { get: (): readonly WorldLanePoint[] => clip, set(points: readonly WorldLanePoint[]): number { clip = points.map((p) => ({ ...p })); return clip.length } }
