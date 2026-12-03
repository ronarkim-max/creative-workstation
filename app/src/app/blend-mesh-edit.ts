/**
 * D8-B·C(승인 명세 D8 · 사용자 2026-12-03 "명세상 막힌 것은 적용해") 앱 3D 뷰포트 편집 모드의 계산(화면 없음 — 시험: blend-mesh-edit.test.ts).
 *  - 케이지(cage) = 사이드카가 실제 Blender 메시에서 읽어 준 기본 메시(수정자 전) 그대로 — 점·변·면을 지어내지 않음.
 *  - 고르기는 점 번호 집합 하나(Blender처럼 변·면 고르기는 그 점들로 — 변 = 양 끝, 면 = 모든 모서리 점이 골라짐). 번호는 위상이 바뀌면 다시 고름.
 *  - G·R·S = 고른 점들의 중심(평균) 둘레로, 세계 축 기준(Blender 기본 Global). 끌기 중 미리 보기는 이 계산만(사이드카를 부르지 않음 — D8-T08).
 *  - 확정 = mesh-verts 한 칸(바뀐 점의 새 로컬 값 · 되돌리기 = 사이드카가 준 이전 값) · E/M/나누기 = mesh-op 한 칸(되돌리기 = mesh-restore).
 */
import type { MeshEdit, MeshMode, MeshOpKind, MeshRead } from '../model/blend-mesh.ts'
import { tableNeeds, tableProblem, tableRow, type MeshParams, type MeshTableKind } from '../model/blend-mesh-ops.ts'
import { MESH_LIMITS } from '../model/blend-mesh.ts'
import { add, cross, dot, mul, sub, toScreen, unit, type OrbitView, type TransformNow, type V3 } from './blend-orbit.ts'

export interface Cage {
  object: string; topo: string; mesh: string
  /** 세계 행렬(행 우선 16) */
  matrix: number[]
  co: number[]; edges: number[]; faces: number[]; sizes: number[]
  /** 면마다 faces 안 시작 자리 */
  starts: number[]
}
export type Pair = { edit: MeshEdit; inverse: MeshEdit }

/** 사이드카 답 → 케이지(못 고치는 메시면 이유 — 근사·일부만 보여 주지 않음, D8-T07) */
export function cageOf(r: MeshRead): Cage | { why: string } {
  if (r.unsupported.length) return { why: r.unsupported.join(' · ') }
  if (!r.topo || !r.mesh || !r.matrix || r.matrix.length !== 16 || !r.co || !r.edges || !r.faces || !r.sizes) return { why: '사이드카가 이 메시의 점·변·면을 주지 않았어요' }
  const starts: number[] = []; let at = 0
  for (const n of r.sizes) { starts.push(at); at += n }
  if (at !== r.faces.length || r.co.length % 3 || r.edges.length % 2) return { why: '메시 답의 모양이 맞지 않아요' }
  return { object: r.object, topo: r.topo, mesh: r.mesh, matrix: r.matrix, co: r.co, edges: r.edges, faces: r.faces, sizes: r.sizes, starts }
}
export const vertCount = (c: Cage) => c.co.length / 3
const xf = (m: number[], p: V3): V3 => [m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + m[3]!, m[4]! * p[0] + m[5]! * p[1] + m[6]! * p[2] + m[7]!, m[8]! * p[0] + m[9]! * p[1] + m[10]! * p[2] + m[11]!]
export const localAt = (c: Cage, i: number): V3 => [c.co[3 * i]!, c.co[3 * i + 1]!, c.co[3 * i + 2]!]
export const worldAt = (c: Cage, i: number): V3 => xf(c.matrix, localAt(c, i))
/** 세계 행렬의 3×3 역 · 세계 → 로컬 */
function inv3(m: number[]): number[] | null {
  const a = m[0]!, b = m[1]!, c = m[2]!, d = m[4]!, e = m[5]!, f = m[6]!, g = m[8]!, h = m[9]!, i = m[10]!
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null
  return [A / det, -(b * i - c * h) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, -(a * f - c * d) / det, C / det, -(a * h - b * g) / det, (a * e - b * d) / det]
}
const m3v = (m: number[], v: V3): V3 => [m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2], m[3]! * v[0] + m[4]! * v[1] + m[5]! * v[2], m[6]! * v[0] + m[7]! * v[1] + m[8]! * v[2]]
export function toLocal(c: Cage, w: V3): V3 | null { const k = inv3(c.matrix); return k ? m3v(k, sub(w, [c.matrix[3]!, c.matrix[7]!, c.matrix[11]!])) : null }
export function dirToLocal(c: Cage, w: V3): V3 | null { const k = inv3(c.matrix); return k ? m3v(k, w) : null }

/** 화면 자리(보이지 않는 점 = null) */
export function project(c: Cage, v: OrbitView, W: number, H: number): ({ x: number; y: number; depth: number } | null)[] {
  const out: ({ x: number; y: number; depth: number } | null)[] = []
  for (let i = 0; i < vertCount(c); i++) out.push(toScreen(v, worldAt(c, i), W, H))
  return out
}
type Scr = ReturnType<typeof project>
const segDist = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
const inPoly = (p: { x: number; y: number }, pts: { x: number; y: number }[]) => {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i]!, b = pts[j]!; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside }
  return inside
}
export const faceVerts = (c: Cage, f: number) => c.faces.slice(c.starts[f]!, c.starts[f]! + c.sizes[f]!)

/** 누른 자리의 요소 → 그 점들(없으면 null). 점 = 12px 안 가장 가까운(같으면 앞) · 변 = 8px 안 · 면 = 화면에서 그 다각형 안 가장 앞 */
export function pickAt(c: Cage, mode: MeshMode, s: Scr, x: number, y: number): number[] | null {
  const q = { x, y }
  if (mode === 'vert') {
    let best = -1, bd = 12, bz = Infinity
    s.forEach((p, i) => { if (!p) return; const d = Math.hypot(p.x - x, p.y - y); if (d < bd - 0.5 || (Math.abs(d - bd) <= 0.5 && p.depth < bz)) { best = i; bd = d; bz = p.depth } })
    return best >= 0 ? [best] : null
  }
  if (mode === 'edge') {
    let best = -1, bd = 8
    for (let k = 0; k < c.edges.length; k += 2) { const a = s[c.edges[k]!], b = s[c.edges[k + 1]!]; if (!a || !b) continue; const d = segDist(q, a, b); if (d < bd) { bd = d; best = k } }
    return best >= 0 ? [c.edges[best]!, c.edges[best + 1]!] : null
  }
  let best = -1, bz = Infinity
  for (let f = 0; f < c.sizes.length; f++) {
    const vs = faceVerts(c, f), pts = vs.map((i) => s[i]); if (pts.some((p) => !p)) continue
    if (!inPoly(q, pts as { x: number; y: number }[])) continue
    const z = (pts as { depth: number }[]).reduce((t, p) => t + p.depth, 0) / pts.length
    if (z < bz) { bz = z; best = f }
  }
  return best >= 0 ? faceVerts(c, best) : null
}
/** 상자 안 요소의 점들: 점 = 그 점 · 변 = 양 끝 · 면 = 모든 모서리 점이 상자 안(가려진 것도 — ASSUMPTION D8-BC-XRAY) */
export function boxAt(c: Cage, mode: MeshMode, s: Scr, r: { x0: number; y0: number; x1: number; y1: number }): number[] {
  const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1)
  const inn = (i: number) => { const p = s[i]; return !!p && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 }
  const out = new Set<number>()
  if (mode === 'vert') { for (let i = 0; i < s.length; i++) if (inn(i)) out.add(i) }
  else if (mode === 'edge') { for (let k = 0; k < c.edges.length; k += 2) if (inn(c.edges[k]!) && inn(c.edges[k + 1]!)) { out.add(c.edges[k]!); out.add(c.edges[k + 1]!) } }
  else for (let f = 0; f < c.sizes.length; f++) { const vs = faceVerts(c, f); if (vs.every(inn)) vs.forEach((i) => out.add(i)) }
  return [...out].sort((a, b) => a - b)
}
/** 누르기 결과를 고르기에: Shift 없음 = 그것만 · Shift = 다 골라져 있으면 빼고 아니면 더함 */
export function toggle(sel: ReadonlySet<number>, hit: number[] | null, more: boolean): Set<number> {
  if (!more) return new Set(hit ?? [])
  const out = new Set(sel); if (!hit) return out
  if (hit.every((i) => out.has(i))) hit.forEach((i) => out.delete(i)); else hit.forEach((i) => out.add(i))
  return out
}
export const selEdges = (c: Cage, sel: ReadonlySet<number>) => { const out: number[] = []; for (let k = 0; k < c.edges.length; k += 2) if (sel.has(c.edges[k]!) && sel.has(c.edges[k + 1]!)) out.push(k / 2); return out }
export const selFaces = (c: Cage, sel: ReadonlySet<number>) => { const out: number[] = []; for (let f = 0; f < c.sizes.length; f++) if (faceVerts(c, f).every((i) => sel.has(i))) out.push(f); return out }
export function pivotOfSel(c: Cage, sel: ReadonlySet<number>): V3 | null {
  if (!sel.size) return null
  let p: V3 = [0, 0, 0]; for (const i of sel) p = add(p, worldAt(c, i))
  return mul(p, 1 / sel.size)
}
const rot = (axis: V3, angle: number, p: V3): V3 => { const k = unit(axis), cs = Math.cos(angle), sn = Math.sin(angle); return add(add(mul(p, cs), mul(cross(k, p), sn)), mul(k, dot(k, p) * (1 - cs))) }
/** 세계 점 하나에 지금 변환(중심 둘레 · 세계 축) */
export function applyT(p: V3, t: TransformNow, pivot: V3): V3 {
  if (t.kind === 'move') return add(p, t.delta)
  const d = sub(p, pivot)
  if (t.kind === 'rotate') return add(pivot, rot(t.rotAxis, t.angle, d))
  const f = t.factor, s: V3 = t.axis ? [t.axis === 'x' ? f : 1, t.axis === 'y' ? f : 1, t.axis === 'z' ? f : 1] : [f, f, f]
  return add(pivot, [d[0] * s[0], d[1] * s[1], d[2] * s[2]])
}
/** 미리 보기: 고른 점의 세계 자리(계산만 — 사이드카 부름 없음) */
export function previewPoints(c: Cage, sel: ReadonlySet<number>, t: TransformNow | null, pivot: V3 | null): Map<number, V3> {
  const out = new Map<number, V3>(); if (!t || !pivot) return out
  for (const i of sel) out.set(i, applyT(worldAt(c, i), t, pivot))
  return out
}
/** 확정: 바뀐 점만 mesh-verts 하나(+ 이전 값 되돌리기). 바뀐 것이 없으면 null */
export function commitVerts(c: Cage, sel: ReadonlySet<number>, t: TransformNow, pivot: V3): Pair | null | { why: string } {
  if (sel.size > MESH_LIMITS.pick) return { why: `점을 ${sel.size}개 골랐어요 — 한 번에 ${MESH_LIMITS.pick}개까지(나눠서 하거나 Blender 창에서)` }
  const verts: number[] = [], co: number[] = [], before: number[] = []
  for (const i of [...sel].sort((a, b) => a - b)) {
    const w = applyT(worldAt(c, i), t, pivot), l = toLocal(c, w)
    if (!l) return { why: '이 물체의 변환이 납작해서(크기 0) 점을 옮길 수 없어요' }
    const b = localAt(c, i)
    if (l.every((v, k) => Math.abs(v - b[k]!) <= 1e-9)) continue
    verts.push(i); co.push(...l); before.push(...b)
  }
  if (!verts.length) return null
  return { edit: { op: 'mesh-verts', object: c.object, topo: c.topo, verts, co }, inverse: { op: 'mesh-verts', object: c.object, topo: c.topo, verts, co: before } }
}
let ck = 0
export const newCkpt = () => `ck-${Date.now().toString(36)}-${(++ck).toString(36)}-${Math.random().toString(36).slice(2, 8)}`
/** E·M·나누기: 고른 것으로 할 수 있는가(아니면 이유) → mesh-op + mesh-restore. offsetWorld = 밀어낸 거리(세계) */
export function opPair(c: Cage, sel: ReadonlySet<number>, kind: MeshOpKind, mode: MeshMode, offsetWorld: V3 = [0, 0, 0], ckpt = newCkpt()): Pair | { why: string } {
  if (!sel.size) return { why: '먼저 점·변·면을 골라요' }
  if (sel.size > MESH_LIMITS.pick) return { why: `점을 ${sel.size}개 골랐어요 — 한 번에 ${MESH_LIMITS.pick}개까지` }
  if (kind === 'merge' && sel.size < 2) return { why: '합치기: 점을 둘 이상 골라요' }
  if (kind === 'subdivide' && !selEdges(c, sel).length) return { why: '나누기: 양 끝이 골라진 변이 없어요' }
  if (kind === 'extrude' && mode === 'face' && !selFaces(c, sel).length) return { why: '면 밀어내기: 고른 면이 없어요(면 모드에서 면을 골라요)' }
  if (kind === 'extrude' && mode === 'edge' && !selEdges(c, sel).length) return { why: '변 밀어내기: 고른 변이 없어요' }
  const off = dirToLocal(c, offsetWorld); if (!off) return { why: '이 물체의 변환이 납작해서(크기 0) 밀어낼 수 없어요' }
  const verts = [...sel].sort((a, b) => a - b)
  return { edit: { op: 'mesh-op', object: c.object, topo: c.topo, kind, mode, verts, ...(kind === 'extrude' ? { offset: off } : {}), ckpt }, inverse: { op: 'mesh-restore', object: c.object, ckpt } }
}
/**
 * D8-OPS: 연산 표의 연산 하나(깎기·안쪽 면·합치기…) → mesh-op(params) + mesh-restore. 고른 것이 그 모드의 요구(표 needs)에 맞는지 먼저 봄(아니면 이유).
 * verts = 고른 차례 그대로(처음·마지막 점으로 합치기가 읽음 — 고르기는 넣은 차례를 지키는 Set).
 */
export function tablePair(c: Cage, sel: ReadonlySet<number>, kind: MeshTableKind, mode: MeshMode, params: MeshParams, ckpt = newCkpt()): Pair | { why: string } {
  const r = tableRow(kind), verts = [...sel]
  if (!verts.length) return { why: `${r.label}: 먼저 점·변·면을 골라요` }
  if (verts.length > MESH_LIMITS.pick) return { why: `점을 ${verts.length}개 골랐어요 — 한 번에 ${MESH_LIMITS.pick}개까지` }
  const needs = tableNeeds(kind, mode); if (!needs) return { why: `${r.label}: ${Object.keys(r.modes).map((m) => (m === 'vert' ? '점' : m === 'edge' ? '변' : '면')).join('·')} 모드에서 해요` }
  if (needs === 'edge' && !selEdges(c, sel).length) return { why: `${r.label}: 양 끝이 골라진 변이 없어요` }
  if (needs === 'face' && !selFaces(c, sel).length) return { why: `${r.label}: 고른 면이 없어요(면 모드에서 면을 골라요)` }
  if (needs === 'verts2' && verts.length < 2) return { why: `${r.label}: 점을 둘 이상 골라요` }
  const bad = tableProblem(kind, mode, params, verts); if (bad) return { why: bad }
  return { edit: { op: 'mesh-op', object: c.object, topo: c.topo, kind, mode, verts, params: { ...params }, ckpt }, inverse: { op: 'mesh-restore', object: c.object, ckpt } }
}
/** 위상이 바뀐 뒤 고르기: 밀어내기 = 새 점(밀어낸 쪽 — Blender처럼) · 나누기 = 예전 고른 것 + 새 점 · 합치기 = 없음 · 그 밖(실행 취소 등) = 없음(번호 뜻이 달라짐) */
export function selectionAfter(before: Cage, after: Cage, sel: ReadonlySet<number>, kind: MeshOpKind | null): Set<number> {
  const n0 = vertCount(before), n1 = vertCount(after), out = new Set<number>()
  if (kind === 'extrude' || kind === 'subdivide') { for (let i = n0; i < n1; i++) out.add(i) }
  if (kind === 'subdivide') for (const i of sel) if (i < n1) out.add(i)
  return out
}
