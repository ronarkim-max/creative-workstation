/**
 * VIEW3D-04(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고" — 돌리기·크기 마우스 손잡이 · 여러 물체 함께 고치기)의 계산(화면 없음 — 시험: blend-multi.test.ts).
 *  - 중심(pivot): 고른 물체들 원점의 평균(Blender 'Median Point'). 하나면 그 물체 원점 → 예전과 같은 결과.
 *  - 돌리기: 중심 둘레로 — 물체마다 회전 값 + (중심이 원점과 다르면) 위치도 같이.
 *  - 크기: 물체 크기 값에 배율 + 중심에서 원점까지 거리도 같은 배율로(축을 묶으면 그 세계 축 방향만).
 *    ASSUMPTION: 여러 물체에 축 묶은 크기는 '원점은 세계 축으로, 물체 크기 값은 그 물체의 같은 이름 축으로'(물체가 돌아가 있으면 Blender의 전역 축 크기와 모양이 다를 수 있음 — 기울기(shear)는 크기 값으로 못 담음).
 *  - 손잡이 끌기: 고리 = 잡은 점의 접선 방향으로 끈 길이 / 고리 반지름(고리가 옆으로 누워 보여도 됨) · 크기 상자 = 축의 화면 방향으로 끈 길이 / 축 길이.
 *  - 확정 = 물체마다 set-transform 한두 개 → 모두 한 작품 명령(실행 취소 한 번).
 *  - 부모·자식을 함께 고르면(Blender transform_convert_object 'If parent selected, deselect'): 고른 조상이 있는 물체는 변형에서 건너뜀 —
 *    부모를 따라 한 번만 움직임(예전에는 자기 값도 바뀌어 두 번). 중심도 남은 것들로(Blender도 건너뛴 것은 TransData에서 빠짐). 조상 = 사이드카 xform.parents.
 */
import { AXIS, FOV, add, axes, commitValue, cross, dot, eye, mul, originOf, previewMatrix, sub, toScreen, transformFromMouse, unit,
  type Axis, type ObjXform, type OrbitView, type TransformKind, type TransformNow, type V3 } from './blend-orbit.ts'

export interface Sel { object: string; x: ObjXform }
export type GizmoTool = 'move' | 'rotate' | 'scale' | 'all'
/** 손잡이로 잡았을 때의 끌기 기준(화면 픽셀): 고리 = 접선 단위 벡터·반지름 / 축 상자 = 축 단위 벡터·길이 */
export type Via = { type: 'ring'; tx: number; ty: number; r: number } | { type: 'axis'; ux: number; uy: number; len: number }
type Pt = { x: number; y: number }

/** 실제로 고칠 것: 고른 것 중 조상이(몇 단계 위든) 함께 골라진 물체는 뺌 — 순서는 그대로 */
export function transformRoots(sel: readonly Sel[]): Sel[] {
  const names = new Set(sel.map((s) => s.object))
  return sel.filter((s) => !(s.x.parents ?? []).some((a) => a !== s.object && names.has(a)))
}
/** 고른 것 중 가장 먼 고른 조상 = 실제로 고쳐지는 물체(없으면 자기 자신) */
const rootOf = (s: Sel, byName: ReadonlyMap<string, Sel>): Sel => { let r = s; for (const a of s.x.parents ?? []) r = byName.get(a) ?? r; return r }
export function pivotOf(sel: readonly Sel[]): V3 | null {
  const roots = transformRoots(sel)
  if (!roots.length) return null
  let p: V3 = [0, 0, 0]
  for (const s of roots) p = add(p, originOf(s.x))
  return mul(p, 1 / roots.length)
}
const at = (p: V3): ObjXform => ({ location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], mode: 'XYZ', matrix: [1, 0, 0, p[0], 0, 1, 0, p[1], 0, 0, 1, p[2], 0, 0, 0, 1], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1] })

/** 마우스 → 지금 변환(중심 기준). via가 있으면 손잡이 끌기 방식으로 각·배율을 잼 */
export function transformAbout(kind: TransformKind, axis: Axis | null, v: OrbitView, pivot: V3, start: Pt, now: Pt, w: number, h: number, via?: Via | null): TransformNow {
  const t = transformFromMouse(kind, axis, v, at(pivot), start, now, w, h), dx = now.x - start.x, dy = now.y - start.y
  if (via?.type === 'ring' && kind === 'rotate') t.angle = (dx * via.tx + dy * via.ty) / Math.max(1, via.r)
  if (via?.type === 'axis' && kind === 'scale') t.factor = Math.max(0.001, 1 + (dx * via.ux + dy * via.uy) / Math.max(1, via.len))
  return t
}
const rot = (axis: V3, angle: number, p: V3): V3 => { const k = unit(axis), c = Math.cos(angle), s = Math.sin(angle); return add(add(mul(p, c), mul(cross(k, p), s)), mul(k, dot(k, p) * (1 - c))) }
/** 중심 때문에 원점이 옮겨지는 만큼(세계) — 옮기기는 0(이동은 변환 자체에 있음) */
export function shiftOf(x: ObjXform, t: TransformNow, pivot: V3): V3 {
  if (t.kind === 'move') return [0, 0, 0]
  const o = originOf(x), d = sub(o, pivot)
  if (t.kind === 'rotate') return sub(add(pivot, rot(t.rotAxis, t.angle, d)), o)
  const f = t.factor, s: V3 = t.axis ? [t.axis === 'x' ? f : 1, t.axis === 'y' ? f : 1, t.axis === 'z' ? f : 1] : [f, f, f]
  return sub(add(pivot, [d[0] * s[0], d[1] * s[1], d[2] * s[2]]), o)
}
/** 미리보기: 그 물체의 세계 메시에 곱할 행렬(열 우선) — 중심 둘레 */
export function previewAbout(x: ObjXform, t: TransformNow, pivot: V3): Float32Array {
  const m = previewMatrix(x, t), s = shiftOf(x, t, pivot)
  m[12]! += s[0]; m[13]! += s[1]; m[14]! += s[2]
  return m
}
/** 고른 것 모두의 미리보기 — 건너뛴 자식은 고른 조상의 세계 움직임을 그대로(부모를 따라 한 번만) */
export function previewsAbout(sel: readonly Sel[], t: TransformNow): Map<string, Float32Array> {
  const pivot = pivotOf(sel), out = new Map<string, Float32Array>(); if (!pivot) return out
  const byName = new Map(sel.map((s) => [s.object, s]))
  for (const s of sel) { const r = rootOf(s, byName); let m = out.get(r.object); if (!m) { m = previewAbout(r.x, t, pivot); out.set(r.object, m) } out.set(s.object, m) }
  return out
}
export interface XformEdit { object: string; what: 'location' | 'rotation' | 'scale'; value: V3; before: V3 }
/** 확정: 고른 물체 모두의 set-transform 목록(값이 안 바뀌는 것은 뺌). 하나라도 못 하면 이유(아무것도 안 보냄 — 일부만 바뀌지 않게) */
export function commitAbout(sel: readonly Sel[], t: TransformNow): { edits: XformEdit[] } | { why: string } {
  const pivot = pivotOf(sel); if (!pivot) return { why: '먼저 물체를 눌러 고르세요' }
  const out: XformEdit[] = [], changed = (c: { value: V3; before: V3 }) => c.value.some((v, i) => Math.abs(v - c.before[i]!) > 1e-9)
  for (const s of transformRoots(sel)) {
    const c = commitValue(s.x, t)
    if ('why' in c) return { why: sel.length > 1 ? `${s.object}: ${c.why}` : c.why }
    if (changed(c)) out.push({ object: s.object, ...c })
    const sh = shiftOf(s.x, t, pivot)
    if (Math.hypot(sh[0], sh[1], sh[2]) > 1e-9) { const l = commitValue(s.x, { ...t, kind: 'move', delta: sh }); if (!('why' in l) && changed(l)) out.push({ object: s.object, ...l }) }
  }
  return { edits: out }
}

/** 물체의 세계 축 방향(크기 뺀 단위 벡터 셋) — 하나만 골랐을 때 크기 손잡이가 물체 축을 따라가게 */
export function localAxes(x: ObjXform): Record<Axis, V3> {
  const m = x.matrix
  return { x: unit([m[0]!, m[4]!, m[8]!]), y: unit([m[1]!, m[5]!, m[9]!]), z: unit([m[2]!, m[6]!, m[10]!]) }
}
export interface GizmoShape {
  o: Pt; /** 손잡이 세계 길이 */ L: number; px: number
  arrows: { a: Axis; tip: Pt }[]
  rings: { a: Axis; pts: Pt[]; world: V3[] }[]
  boxes: { a: Axis; tip: Pt; via: Via }[]
  /** 균일 크기 고리(화면 원)의 반지름 */ uniform: number
}
/** 손잡이 모양(화면 좌표). sizePx = 화살 길이(화면 픽셀) · scaleAxes = 크기 상자가 따를 축(없으면 세계 축) */
export function gizmoShape(v: OrbitView, pivot: V3, w: number, h: number, sizePx: number, tool: GizmoTool, scaleAxes?: Record<Axis, V3> | null): GizmoShape | null {
  const o = toScreen(v, pivot, w, h); if (!o) return null
  const perPx = 2 * o.depth * Math.tan(FOV / 2) / Math.max(1, h), L = perPx * sizePx, all = tool === 'all'
  const out: GizmoShape = { o, L, px: sizePx, arrows: [], rings: [], boxes: [], uniform: sizePx * 1.2 }
  for (const a of ['x', 'y', 'z'] as const) {
    if (tool === 'move' || all) { const tip = toScreen(v, add(pivot, mul(AXIS[a], L)), w, h); if (tip) out.arrows.push({ a, tip }) }
    if (tool === 'rotate' || all) {
      const k = AXIS[a], e1 = AXIS[a === 'x' ? 'y' : a === 'y' ? 'z' : 'x'], e2 = cross(k, e1), R = L * (all ? 0.78 : 1), pts: Pt[] = [], world: V3[] = []
      for (let i = 0; i < 64; i++) { const th = i / 64 * Math.PI * 2, p = add(pivot, add(mul(e1, Math.cos(th) * R), mul(e2, Math.sin(th) * R))), s = toScreen(v, p, w, h); if (s) { pts.push(s); world.push(p) } }
      if (pts.length > 8) out.rings.push({ a, pts, world })
    }
    if (tool === 'scale' || all) {
      const d = (scaleAxes ?? AXIS)[a], tip = toScreen(v, add(pivot, mul(d, L * (all ? 0.5 : 1))), w, h)
      if (tip) { const len = Math.hypot(tip.x - o.x, tip.y - o.y); if (len > 6) out.boxes.push({ a, tip, via: { type: 'axis', ux: (tip.x - o.x) / len, uy: (tip.y - o.y) / len, len } }) }
    }
  }
  return out
}
/** 고리를 잡은 화면 점 → 끌기 기준(양의 회전이 화면에서 가는 방향 · 반지름). 접선이 보는 방향과 겹쳐 화면에서 점이 되면 null(그때는 화면 각으로) */
export function ringVia(v: OrbitView, pivot: V3, a: Axis, ring: { pts: Pt[]; world: V3[] }, q: Pt, w: number, h: number): Via | null {
  let best = 0, bd = Infinity
  ring.pts.forEach((p, i) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; best = i } })
  const g = ring.world[best]!, r3 = sub(g, pivot), R = Math.hypot(r3[0], r3[1], r3[2]), tw = unit(cross(AXIS[a], r3))
  const s0 = toScreen(v, g, w, h), s1 = toScreen(v, add(g, mul(tw, R * 0.05)), w, h); if (!s0 || !s1) return null
  const dx = s1.x - s0.x, dy = s1.y - s0.y, l = Math.hypot(dx, dy)
  const depth = Math.max(1e-6, dot(sub(pivot, eye(v)), axes(v).fwd)), rPx = R / (2 * depth * Math.tan(FOV / 2) / Math.max(1, h))
  if (l < rPx * 0.05 * 0.15) return null
  return { type: 'ring', tx: dx / l, ty: dy / l, r: rPx }
}
