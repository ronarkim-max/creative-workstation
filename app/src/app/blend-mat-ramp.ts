/**
 * MAT-NODES-02(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고"): 색 램프·곡선 점 편집의 계산(화면 없음 — 단위 시험 blend-mat-ramp.test.ts).
 * 편집 하나 = 새 상태 통째(사이드카 ramp-set / curve-set) — 되돌리기는 사이드카가 그 전 상태 통째로 만든다.
 * 되살릴 수 없는 모양(같은 자리 점 둘 · 곡선 범위 밖 · 최소 점 수 아래)은 여기서 먼저 null(왜인지 글) — 사이드카도 다시 거절함.
 */
import { MAX_CURVE, MAX_RAMP, type CurvePoint, type RampPoint, type RampState } from '../model/blend-struct.ts'
import { linearToHex } from './blend-mat-fields.tsx'

export type Clip = [number, number, number, number] | null
export type Made<T> = { ok: true; value: T; index: number } | { ok: false; why: string }
const EPS = 1e-6
const r6 = (v: number) => Number(v.toFixed(6))
const sortRamp = (pts: RampPoint[]) => [...pts].sort((a, b) => a.pos - b.pos)
const sortCurve = (pts: CurvePoint[]) => [...pts].sort((a, b) => a.x - b.x)

/** 자리 pos에서 램프가 내는 색(선형 · 보간이 CONSTANT면 왼쪽 점 색, 그 밖에는 직선 어림 — 새 점의 처음 색으로만 씀) */
export function rampColorAt(r: RampState, pos: number): number[] {
  const p = sortRamp(r.points)
  if (pos <= p[0]!.pos) return [...p[0]!.color]
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!, b = p[i + 1]!
    if (pos <= b.pos) {
      if (r.interp === 'CONSTANT') return [...a.color]
      const t = b.pos - a.pos < EPS ? 0 : (pos - a.pos) / (b.pos - a.pos)
      return a.color.map((c, k) => r6(c + (b.color[k]! - c) * t))
    }
  }
  return [...p[p.length - 1]!.color]
}

/** 점 더하기: 자리를 안 주면 가장 넓은 빈 곳의 가운데 */
export function rampAdd(r: RampState, at?: number): Made<RampState> {
  if (r.points.length >= MAX_RAMP) return { ok: false, why: `색 램프 점은 ${MAX_RAMP}개까지(Blender 한계)` }
  const p = sortRamp(r.points)
  let pos = at
  if (pos === undefined) {
    let best = -1, gap = -1
    const edges = [0, ...p.map((q) => q.pos), 1]
    for (let i = 0; i < edges.length - 1; i++) if (edges[i + 1]! - edges[i]! > gap) { gap = edges[i + 1]! - edges[i]!; best = i }
    pos = (edges[best]! + edges[best + 1]!) / 2
  }
  pos = r6(Math.min(1, Math.max(0, pos)))
  if (p.some((q) => Math.abs(q.pos - pos!) < EPS)) return { ok: false, why: '그 자리에 이미 점이 있어요' }
  const next = sortRamp([...p, { pos, color: rampColorAt(r, pos) }])
  return { ok: true, value: { ...r, points: next }, index: next.findIndex((q) => q.pos === pos) }
}
export function rampRemove(r: RampState, i: number): Made<RampState> {
  if (r.points.length <= 1) return { ok: false, why: '색 램프에는 점이 하나는 있어야 해요' }
  const p = sortRamp(r.points); p.splice(i, 1)
  return { ok: true, value: { ...r, points: p }, index: Math.max(0, i - 1) }
}
/** 점 옮기기(0~1로 가둠 · 다른 점과 같은 자리면 거절) — 옮긴 뒤 차례가 바뀌면 그 점의 새 번호 */
export function rampMove(r: RampState, i: number, pos: number): Made<RampState> {
  const p = sortRamp(r.points), me = p[i]; if (!me) return { ok: false, why: '그 점이 없어요' }
  const to = r6(Math.min(1, Math.max(0, pos)))
  if (p.some((q, k) => k !== i && Math.abs(q.pos - to) < EPS)) return { ok: false, why: '같은 자리에 점 둘은 둘 수 없어요(차례를 정확히 되살릴 수 없음)' }
  const moved = { ...me, pos: to }, next = sortRamp(p.map((q, k) => (k === i ? moved : q)))
  return { ok: true, value: { ...r, points: next }, index: next.indexOf(moved) }
}
export function rampSetColor(r: RampState, i: number, color: number[]): RampState {
  return { ...r, points: sortRamp(r.points).map((q, k) => (k === i ? { ...q, color: [...color] } : q)) }
}
/** 화면 띠(sRGB CSS — 보기용 · CONSTANT는 계단) */
export function rampCss(r: RampState): string {
  const p = sortRamp(r.points)
  if (p.length === 1) return linearToHex(p[0]!.color)
  const stops = p.flatMap((q, k) => {
    const c = linearToHex(q.color), at = `${(q.pos * 100).toFixed(2)}%`
    if (r.interp !== 'CONSTANT') return [`${c} ${at}`]
    const end = k + 1 < p.length ? `${(p[k + 1]!.pos * 100).toFixed(2)}%` : '100%'
    return [`${c} ${at}`, `${c} ${end}`]
  })
  return `linear-gradient(to right, ${r.interp === 'CONSTANT' ? `${linearToHex(p[0]!.color)} 0%, ` : ''}${stops.join(', ')})`
}

const inClip = (clip: Clip, x: number, y: number) => !clip || (x >= clip[0] - EPS && x <= clip[2] + EPS && y >= clip[1] - EPS && y <= clip[3] + EPS)
const clampTo = (clip: Clip, x: number, y: number): [number, number] => clip ? [Math.min(clip[2], Math.max(clip[0], x)), Math.min(clip[3], Math.max(clip[1], y))] : [x, y]

/** 곡선 점 더하기: x를 안 주면 가장 넓은 빈 곳 가운데 · y는 이웃 두 점의 직선 위(모양을 바로 바꾸지 않음) */
export function curveAdd(c: CurvePoint[], clip: Clip, at?: [number, number]): Made<CurvePoint[]> {
  if (c.length >= MAX_CURVE) return { ok: false, why: `곡선 점은 ${MAX_CURVE}개까지` }
  const p = sortCurve(c)
  let x: number, y: number
  if (at) { [x, y] = clampTo(clip, at[0], at[1]) } else {
    let best = 0; for (let i = 0; i < p.length - 1; i++) if (p[i + 1]!.x - p[i]!.x > p[best + 1]!.x - p[best]!.x) best = i
    const a = p[best]!, b = p[best + 1]!; x = (a.x + b.x) / 2; y = (a.y + b.y) / 2
  }
  x = r6(x); y = r6(y)
  if (p.some((q) => Math.abs(q.x - x) < EPS)) return { ok: false, why: '같은 x에 이미 점이 있어요' }
  const me = { x, y, h: 'AUTO' }, next = sortCurve([...p, me])
  return { ok: true, value: next, index: next.indexOf(me) }
}
export function curveRemove(c: CurvePoint[], i: number): Made<CurvePoint[]> {
  if (c.length <= 2) return { ok: false, why: '곡선에는 점이 둘은 있어야 해요' }
  const p = sortCurve(c); p.splice(i, 1)
  return { ok: true, value: p, index: Math.max(0, i - 1) }
}
/** 점 옮기기: 범위(clip) 밖이면 거절(Blender가 잘라 버려 그대로 들어가지 않음) · 다른 점과 같은 x면 거절 */
export function curveMove(c: CurvePoint[], clip: Clip, i: number, x: number, y: number): Made<CurvePoint[]> {
  const p = sortCurve(c), me = p[i]; if (!me) return { ok: false, why: '그 점이 없어요' }
  if (!Number.isFinite(x) || !Number.isFinite(y)) return { ok: false, why: '숫자여야 해요' }
  if (!inClip(clip, x, y)) return { ok: false, why: `곡선 범위(${clip![0]}~${clip![2]}, ${clip![1]}~${clip![3]}) 밖이에요` }
  const nx = r6(x), ny = r6(y)
  if (p.some((q, k) => k !== i && Math.abs(q.x - nx) < EPS)) return { ok: false, why: '같은 x에 점 둘은 둘 수 없어요' }
  const moved = { ...me, x: nx, y: ny }, next = sortCurve(p.map((q, k) => (k === i ? moved : q)))
  return { ok: true, value: next, index: next.indexOf(moved) }
}
export const curveHandle = (c: CurvePoint[], i: number, h: string): CurvePoint[] => sortCurve(c).map((q, k) => (k === i ? { ...q, h } : q))
/** 곡선 이름(Blender 순서): RGB Curves = R·G·B·합친 것 · Vector Curves = X·Y·Z · Float Curve = 하나 */
export const curveNames = (type: string, n: number): string[] => type === 'ShaderNodeRGBCurve' && n === 4 ? ['R', 'G', 'B', 'C(합친 것)'] : type === 'ShaderNodeVectorCurve' && n === 3 ? ['X', 'Y', 'Z'] : Array.from({ length: n }, (_, i) => (n === 1 ? '곡선' : `곡선 ${i + 1}`))
/** 그림 상자(클립이 없으면 점들을 다 담는 상자) */
export function curveBox(curves: CurvePoint[][], clip: Clip): [number, number, number, number] {
  if (clip) return clip
  const xs = curves.flat().map((p) => p.x), ys = curves.flat().map((p) => p.y)
  const b: [number, number, number, number] = [Math.min(0, ...xs), Math.min(0, ...ys), Math.max(1, ...xs), Math.max(1, ...ys)]
  return b
}
