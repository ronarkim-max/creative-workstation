/**
 * RESULT-TIMELINE-01(사용자 2026-11-08 "결과 창에 타임라인" · 답 "평소엔 숨김, 필요할 때 나타남"): 결과 창에서 작품 시간을 고르기.
 * 작품 시간은 그 프로그램이 센다(세계수 시험 = TD tree_clock, tree_ctrl의 playing·rate·seek·seekid). 앱은 그 값만 바꾼다 — 같은 시계를 앱이 따로 세지 않음(DEDUP).
 * 이 파일은 받은 실제 구조에서 시계 자리를 찾고, 보낼 값을 만든다(화면 없이 시험됨).
 */
import type { TdOp, TdStructure } from './td-structure.ts'

export interface WorkClock {
  ctrlPath: string
  clockPath: string
  /** tree_ctrl의 값 자리(Constant CHOP: const{i}value) */
  par: { playing: string; rate: string; seek: string; seekid: string; cycle: string }
  cycle: number
  /** 구조에 보인 값(기본값이면 TD 다리가 안 실어 줌 → 기본값으로) */
  playing: boolean
  seekid: number
}

const constIndex = (o: TdOp, name: string) => {
  const p = o.pars.find((q) => /^const\d+name$/.test(q.name) && q.value === name)
  return p ? Number(/^const(\d+)name$/.exec(p.name)![1]) : null
}
const constValue = (o: TdOp, i: number, fallback: number) => {
  const v = o.pars.find((q) => q.name === `const${i}value`)?.value
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

/** 받은 TD 구조에서 작품 시계(tree_ctrl + tree_clock)를 찾는다. 없으면 null(타임라인을 띄우지 않음 — 가짜 시계 없음). */
export function findWorkClock(s: TdStructure | null): WorkClock | null {
  if (!s) return null
  const ctrl = s.ops.find((o) => o.name === 'tree_ctrl' && o.family === 'CHOP'), clock = s.ops.find((o) => o.name === 'tree_clock' && o.family === 'CHOP')
  if (!ctrl || !clock) return null
  const idx = { playing: constIndex(ctrl, 'playing'), rate: constIndex(ctrl, 'rate'), seek: constIndex(ctrl, 'seek'), seekid: constIndex(ctrl, 'seekid'), cycle: constIndex(ctrl, 'cycle') }
  if (Object.values(idx).some((i) => i === null)) return null
  const par = Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, `const${i}value`])) as WorkClock['par']
  // 식으로 바뀐 값은 덮지 않는다(TD 쪽도 거절)
  if (Object.values(par).some((name) => ctrl.pars.find((q) => q.name === name)?.mode === 'expression')) return null
  return { ctrlPath: ctrl.path, clockPath: clock.path, par, cycle: Math.max(1, constValue(ctrl, idx.cycle!, 120)), playing: constValue(ctrl, idx.playing!, 0) >= 0.5, seekid: constValue(ctrl, idx.seekid!, 0) }
}

/** 세계수 시험의 자람 곡선(tree_td.py tree_base growth와 같은 식) — 단계 이름 표시용 */
export function growthAt(t: number, cycle: number): number {
  const p = ((t % cycle) + cycle) % cycle / cycle
  if (p >= 0.92) return Math.max(0, 1 - (p - 0.92) / 0.08) ** 2
  const u = Math.min(1, p / 0.8)
  return (u * u * (3 - 2 * u)) ** 1.6
}
export const STAGES = [
  { label: '씨앗', from: 0 }, { label: '새싹', from: 0.12 }, { label: '나무', from: 0.45 }, { label: '세계수', from: 0.8 }, { label: '시듦', from: 0.92 },
] as const
export function stageAt(t: number, cycle: number): string {
  const p = ((t % cycle) + cycle) % cycle / cycle
  return [...STAGES].reverse().find((s) => p >= s.from)!.label
}

/** 옮기기: seek를 먼저, 그다음 seekid를 하나 올림(tree_clock은 seekid가 바뀔 때 seek로 옮김) */
export function seekEdits(c: WorkClock, t: number): { path: string; par: string; value: number }[] {
  const at = Math.min(c.cycle, Math.max(0, t))
  return [{ path: c.ctrlPath, par: c.par.seek, value: Math.round(at * 1000) / 1000 }, { path: c.ctrlPath, par: c.par.seekid, value: c.seekid + 1 }]
}
export const playEdit = (c: WorkClock, on: boolean) => ({ path: c.ctrlPath, par: c.par.playing, value: on ? 1 : 0 })
