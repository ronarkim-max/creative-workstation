/**
 * VIEW3D-01(사용자 2026-11-21 15:26 "블렌더에서 보면은 공간 안에 물체들이 있고, 그 공간을 내가 자유자재로 이동하면서 볼 수 있잖아 … 진짜 그 공간에서
 * 내가 직접 수정하고 왔다 갔다 할 수 있게 블렌더 방식으로"): 내장 Blender 뷰포트의 **자유 시점**과 공간 안 편집의 계산(화면 없음 — 시험: blend-orbit.test.ts).
 *  - 시점: 과녁(target)·거리·옆 각(yaw)·위 각(pitch) — Blender turntable. z가 위. 기본 = 옆 35° · 위에서 25°(예전 고정 시점과 같은 방향).
 *  - 행렬: 열 우선(column-major, WebGL) 4×4. 카메라 세계 행렬은 사이드카용 행 우선 16(장면 카메라 matrix와 같은 모양).
 *  - 고르기: 화면 점 → 광선 → 삼각형(Möller–Trumbore) 가장 가까운 것.
 *  - 편집: 옮기기(G)·돌리기(R)·크기(S)의 미리보기 행렬과 확정 값(위치·오일러 XYZ·크기). 부모가 있으면 세계 변화 → 부모 공간(basis)으로.
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'

export type V3 = [number, number, number]
export type M4 = Float32Array | number[]
export interface OrbitView { target: V3; dist: number; yaw: number; pitch: number }
export interface ViewFit { c: number[]; r: number }

export const FOV = 40 * Math.PI / 180
const DEG = Math.PI / 180
const PITCH_MAX = 89.5 * DEG

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** 시점의 세 축: 오른쪽·위·앞(보는 방향) */
export function axes(v: OrbitView): { right: V3; up: V3; fwd: V3 } {
  const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch)
  return { right: [cy, -sy, 0], up: [sy * sp, cy * sp, cp], fwd: [sy * cp, cy * cp, -sp] }
}
export const eye = (v: OrbitView): V3 => sub(v.target, mul(axes(v).fwd, v.dist))

/** 전체가 보이는 기본 시점(옆 35° · 위에서 25°) — 맞춤이 없으면 원점 둘레 */
export function defaultView(fit: ViewFit | null, aspect = 1.5): OrbitView {
  const r = fit ? Math.max(1e-4, fit.r) : 2, c = fit ? fit.c : [0, 0, 0]
  const half = Math.min(FOV / 2, Math.atan(Math.tan(FOV / 2) * Math.max(0.2, aspect)))
  return { target: [c[0]!, c[1]!, c[2]!], dist: r * 1.5 / Math.sin(half), yaw: 35 * DEG, pitch: 25 * DEG }
}
/**
 * TIDE-RENDER-01(2026-11-22 사용자 PC: Tidewell '최종 렌더'가 거의 검정): 시점이 **닫힌 껍데기(동굴·방처럼 안쪽을 보는 면)의 바깥**인가.
 * 껍데기 = 맞춤 중심을 품는(경계 상자 안) 물체 중, 눈 → 과녁 둘레 다섯 광선(가운데 + 맞춤 반지름 0.35배 네 곳)에서 **그 물체를 처음 맞힌 면이 뒷면**인 것.
 * 다섯 중 셋 이상이면 바깥(빛·물체가 다 안에 있으면 바깥에서는 벽 뒷면만 보임). 보통 물체는 앞면으로 들어가므로 아님 · 껍데기 안의 다른 물체(안개 상자 등)가 먼저 맞아도 상관없음.
 */
export function outsideShell(meshes: readonly EvaluatedMesh[], v: OrbitView, fit: ViewFit): boolean {
  const c: V3 = [fit.c[0]!, fit.c[1]!, fit.c[2]!], { right, up } = axes(v), o = eye(v), k = fit.r * 0.35
  const shells = meshes.filter((m) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i + 2 < m.positions.length; i += 3) for (let a = 0; a < 3; a++) { const x = Number(m.positions[i + a]); lo[a] = Math.min(lo[a]!, x); hi[a] = Math.max(hi[a]!, x) }
    return [0, 1, 2].every((a) => lo[a]! < c[a]! && c[a]! < hi[a]!)
  })
  if (!shells.length) return false
  let back = 0
  for (const [x, y] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const d = unit(sub(add(c, add(mul(right, x * k), mul(up, y * k))), o))
    if (shells.some((m) => pickRay([m], o, d)?.back)) back++
  }
  return back >= 3
}
/**
 * 처음 자유 시점: 전체 맞춤(defaultView). 단 그 시점이 닫힌 껍데기 바깥이면(outsideShell) **장면 카메라 자리·방향**에서 시작 —
 * 과녁은 카메라 앞쪽, 장면 중심까지의 앞 방향 거리(껍데기 안에 머묾). 카메라가 없으면 맞춤 그대로(안쪽 자리를 지어내지 않음).
 */
export function startView(meshes: readonly EvaluatedMesh[], fit: ViewFit | null, aspect: number, cameras: readonly { active: boolean; type: string; matrix: readonly number[] }[]): { view: OrbitView; from: 'fit' | 'camera' } {
  const v = defaultView(fit, aspect)
  if (!fit || !meshes.length) return { view: v, from: 'fit' }
  const cam = cameras.find((c) => c.active && c.matrix.length === 16) ?? cameras.find((c) => c.matrix.length === 16)
  if (!cam || !outsideShell(meshes, v, fit)) return { view: v, from: 'fit' }
  const m = cam.matrix, f = unit([-m[2]!, -m[6]!, -m[10]!]), e: V3 = [m[3]!, m[7]!, m[11]!]
  const ahead = dot(sub([fit.c[0]!, fit.c[1]!, fit.c[2]!], e), f)
  const cv = viewFromCamera(m, Math.min(fit.r, Math.max(fit.r * 0.1, ahead)))
  return cv ? { view: cv, from: 'camera' } : { view: v, from: 'fit' }
}
/** 맞춤으로 다시 틀기(각도는 그대로) */
export function frameView(v: OrbitView, fit: ViewFit | null, aspect = 1.5): OrbitView {
  if (!fit) return v
  const d = defaultView(fit, aspect)
  return { ...v, target: d.target, dist: d.dist }
}
export function orbit(v: OrbitView, dx: number, dy: number): OrbitView {
  return { ...v, yaw: v.yaw + dx * 0.008, pitch: Math.max(-PITCH_MAX, Math.min(PITCH_MAX, v.pitch + dy * 0.008)) }
}
/** 화면 픽셀만큼 밀기(잡은 것이 마우스를 따라옴) — h = 칸 높이(CSS 픽셀) */
export function pan(v: OrbitView, dx: number, dy: number, h: number): OrbitView {
  const { right, up } = axes(v), k = 2 * v.dist * Math.tan(FOV / 2) / Math.max(1, h)
  return { ...v, target: add(v.target, add(mul(right, -dx * k), mul(up, dy * k))) }
}
export function zoom(v: OrbitView, delta: number): OrbitView {
  return { ...v, dist: Math.max(1e-4, Math.min(1e7, v.dist * Math.exp(delta * 0.0012))) }
}
/** Blender 숫자판: 1 앞(−Y에서 봄) · 3 오른쪽(+X에서) · 7 위 */
export function numpadView(v: OrbitView, key: '1' | '3' | '7'): OrbitView {
  return key === '1' ? { ...v, yaw: 0, pitch: 0 } : key === '3' ? { ...v, yaw: -90 * DEG, pitch: 0 } : { ...v, yaw: 0, pitch: PITCH_MAX }
}
export const viewKey = (v: OrbitView) => `${v.target.map((x) => x.toFixed(4)).join(',')}|${v.dist.toFixed(4)}|${v.yaw.toFixed(4)}|${v.pitch.toFixed(4)}`

// ── 행렬(열 우선)
export function mat4mul(a: M4, b: M4): Float32Array {
  const o = new Float32Array(16)
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r]! * b[c * 4]! + a[4 + r]! * b[c * 4 + 1]! + a[8 + r]! * b[c * 4 + 2]! + a[12 + r]! * b[c * 4 + 3]!
  return o
}
export const IDENTITY = () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
export function viewMatrix(v: OrbitView): Float32Array {
  const { right: r, up: u, fwd: f } = axes(v), e = eye(v)
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1])
}
export function clipRange(v: OrbitView, sceneR = 0): { near: number; far: number } {
  return { near: Math.max(1e-4, v.dist / 200), far: Math.max(v.dist * 200, v.dist + sceneR * 20) }
}
export function projMatrix(v: OrbitView, aspect: number, sceneR = 0): Float32Array {
  const { near: n, far: f } = clipRange(v, sceneR), t = 1 / Math.tan(FOV / 2)
  return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0])
}
/** 사이드카에 보낼 카메라 세계 행렬(행 우선 16 — 열: 오른쪽·위·뒤·위치) */
export function cameraWorld(v: OrbitView): number[] {
  const { right: r, up: u, fwd: f } = axes(v), e = eye(v)
  return [r[0], u[0], -f[0], e[0], r[1], u[1], -f[1], e[1], r[2], u[2], -f[2], e[2], 0, 0, 0, 1]
}
/** 장면 카메라(행 우선 세계 행렬) → 같은 자리·방향의 자유 시점(과녁 = 앞쪽 dist) */
export function viewFromCamera(m: readonly number[], dist: number): OrbitView | null {
  if (m.length !== 16) return null
  const f = unit([-m[2]!, -m[6]!, -m[10]!]), e: V3 = [m[3]!, m[7]!, m[11]!]
  const pitch = Math.asin(Math.max(-1, Math.min(1, -f[2]))), yaw = Math.atan2(f[0], f[1])
  return { target: add(e, mul(f, dist)), dist, yaw, pitch: Math.max(-PITCH_MAX, Math.min(PITCH_MAX, pitch)) }
}

/** 세계 점 → 화면(CSS 픽셀) · 카메라 뒤면 null */
export function toScreen(v: OrbitView, p: V3, w: number, h: number): { x: number; y: number; depth: number } | null {
  const { right, up, fwd } = axes(v), d = sub(p, eye(v)), z = dot(d, fwd)
  if (z <= 1e-9) return null
  const t = 1 / Math.tan(FOV / 2), a = w / Math.max(1, h)
  return { x: (dot(d, right) * t / a / z * 0.5 + 0.5) * w, y: (0.5 - dot(d, up) * t / z * 0.5) * h, depth: z }
}
/** 화면 점 → 세계 광선 */
export function rayAt(v: OrbitView, x: number, y: number, w: number, h: number): { o: V3; d: V3 } {
  const { right, up, fwd } = axes(v), t = Math.tan(FOV / 2), a = w / Math.max(1, h)
  const nx = (x / Math.max(1, w) * 2 - 1) * t * a, ny = (1 - y / Math.max(1, h) * 2) * t
  return { o: eye(v), d: unit(add(fwd, add(mul(right, nx), mul(up, ny)))) }
}
/** 광선이 맞힌 가장 가까운 물체(삼각형) — 없으면 null. source = 인스턴스 원본(평가가 알려 줄 때만) */
export function pickRay(meshes: readonly EvaluatedMesh[], o: V3, d: V3): { object: string; source?: string; t: number; point: V3; /** 맞힌 면의 뒷면(면의 법선이 눈 반대쪽 — 감는 순서로) */ back: boolean } | null {
  // TIDE-ANIM-01: 체적만 있는 물체(안개 상자)는 겉면이 아니므로 다른 것을 맞히지 못했을 때만 고름(그 안에서 누르면 늘 안개가 골라지던 것)
  const solid = meshes.filter((m) => !m.material?.volume)
  if (solid.length && solid.length < meshes.length) return pickRay(solid, o, d) ?? pickRay(meshes.filter((m) => m.material?.volume), o, d)
  let best: { object: string; source?: string; t: number; back: boolean } | null = null
  for (const m of meshes) {
    const p = m.positions, idx = m.indices
    for (let k = 0; k + 2 < idx.length; k += 3) {
      const i0 = Number(idx[k]) * 3, i1 = Number(idx[k + 1]) * 3, i2 = Number(idx[k + 2]) * 3
      const ax = Number(p[i0]), ay = Number(p[i0 + 1]), az = Number(p[i0 + 2])
      const e1x = Number(p[i1]) - ax, e1y = Number(p[i1 + 1]) - ay, e1z = Number(p[i1 + 2]) - az
      const e2x = Number(p[i2]) - ax, e2y = Number(p[i2 + 1]) - ay, e2z = Number(p[i2 + 2]) - az
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x
      const det = e1x * px + e1y * py + e1z * pz
      if (Math.abs(det) < 1e-12) continue
      const inv = 1 / det, tx = o[0] - ax, ty = o[1] - ay, tz = o[2] - az
      const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x
      const w = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (w < 0 || u + w > 1) continue
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv
      if (t > 1e-7 && (!best || t < best.t)) { const src = m.sources?.find((s) => k / 3 >= s.from && k / 3 < s.to)?.source; best = { object: m.object, t, back: det < 0, ...(src ? { source: src } : {}) } }
    }
  }
  return best ? { ...best, point: add(o, mul(d, best.t)) } : null
}

// ── 공간 안 편집(G·R·S)
/** 사이드카 평가가 물체마다 실어 주는 변환(더하기만 — 옛 답에는 없음): 부모 공간 값 + 세계 행렬(행 우선 16) + 세계 변화 → 부모 공간(행 우선 9) */
export interface ObjXform { location: number[]; rotation: number[]; scale: number[]; mode: string; matrix: number[]; basis: number[]; /** 키프레임이 있음(재생 때 값이 덮일 수 있음) */ animated?: boolean; /** VIEW3D-04: 조상 이름(가까운 것부터 — 사이드카 _xform) */ parents?: string[] }
export type Axis = 'x' | 'y' | 'z'
export type TransformKind = 'move' | 'rotate' | 'scale'
export const AXIS: Record<Axis, V3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
type M3 = number[] // 행 우선 9

const m3mul = (a: M3, b: M3): M3 => { const o: number[] = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!); return o }
const m3vec = (a: M3, v: V3): V3 => [a[0]! * v[0] + a[1]! * v[1] + a[2]! * v[2], a[3]! * v[0] + a[4]! * v[1] + a[5]! * v[2], a[6]! * v[0] + a[7]! * v[1] + a[8]! * v[2]]
const m3t = (a: M3): M3 => [a[0]!, a[3]!, a[6]!, a[1]!, a[4]!, a[7]!, a[2]!, a[5]!, a[8]!]
/** 행들을 직교 단위로(크기·기울기 빼고 방향만) */
function ortho(a: M3): M3 {
  const x = unit([a[0]!, a[1]!, a[2]!]); let y: V3 = [a[3]!, a[4]!, a[5]!]
  y = unit(sub(y, mul(x, dot(x, y)))); const z = cross(x, y)
  return [...x, ...y, ...z]
}
export function axisAngle(axis: V3, angle: number): M3 {
  const [x, y, z] = unit(axis), c = Math.cos(angle), s = Math.sin(angle), t = 1 - c
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]
}
/** Blender 오일러 XYZ(라디안) ↔ 회전 행렬(행 우선): R = Rz·Ry·Rx */
export function eulerToMat([x, y, z]: number[]): M3 {
  const cx = Math.cos(x!), sx = Math.sin(x!), cy = Math.cos(y!), sy = Math.sin(y!), cz = Math.cos(z!), sz = Math.sin(z!)
  return [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz, cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz, -sy, sx * cy, cx * cy]
}
export function matToEuler(m: M3): V3 {
  const sy = -m[6]!
  if (Math.abs(sy) > 0.999999) return [Math.atan2(-m[5]!, m[4]!), Math.asin(Math.max(-1, Math.min(1, sy))), 0]
  return [Math.atan2(m[7]!, m[8]!), Math.asin(sy), Math.atan2(m[3]!, m[0]!)]
}
export const originOf = (x: ObjXform): V3 => [x.matrix[3]!, x.matrix[7]!, x.matrix[11]!]
/** 물체의 세계 회전(크기 뺀 방향, 행 우선 9 — 열이 물체 축) */
function worldRot(x: ObjXform): M3 { const m = x.matrix; return m3t(ortho([m[0]!, m[4]!, m[8]!, m[1]!, m[5]!, m[9]!, m[2]!, m[6]!, m[10]!])) }

export interface TransformNow { kind: TransformKind; axis: Axis | null; /** 옮기기: 세계 이동 · 돌리기: 각(라디안) · 크기: 배율 */ delta: V3; angle: number; factor: number; rotAxis: V3 }
/** 미리보기: 그 물체의 세계 메시에 곱할 행렬(열 우선 4×4) */
export function previewMatrix(x: ObjXform, t: TransformNow): Float32Array {
  const o = originOf(x)
  let r: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], tr: V3 = [0, 0, 0]
  if (t.kind === 'move') tr = t.delta
  else if (t.kind === 'rotate') r = axisAngle(t.rotAxis, t.angle)
  else { const R = worldRot(x), f = t.factor, s: M3 = t.axis ? [t.axis === 'x' ? f : 1, 0, 0, 0, t.axis === 'y' ? f : 1, 0, 0, 0, t.axis === 'z' ? f : 1] : [f, 0, 0, 0, f, 0, 0, 0, f]; r = m3mul(m3mul(R, s), m3t(R)) }
  const ro = m3vec(r, o), p = add(sub(o, ro), tr)
  return new Float32Array([r[0]!, r[3]!, r[6]!, 0, r[1]!, r[4]!, r[7]!, 0, r[2]!, r[5]!, r[8]!, 0, p[0], p[1], p[2], 1])
}
/** 여섯 자리로 · -0은 0으로(작품 명령은 JSON이라 -0을 못 담음 — 실측: 돌리기 확정이 거절됐음) */
const round6 = (v: number): number => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r }
/** 확정: 사이드카에 보낼 값(set-transform)과 되돌릴 값. 못 하면 이유 */
export function commitValue(x: ObjXform, t: TransformNow): { what: 'location' | 'rotation' | 'scale'; value: V3; before: V3 } | { why: string } {
  const three = (a: number[]) => [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0] as V3
  if (t.kind === 'move') { const d = m3vec(x.basis.length === 9 ? x.basis : [1, 0, 0, 0, 1, 0, 0, 0, 1], t.delta), b = three(x.location); return { what: 'location', value: [round6(b[0] + d[0]), round6(b[1] + d[1]), round6(b[2] + d[2])], before: b } }
  if (t.kind === 'rotate') {
    if (x.mode !== 'XYZ') return { why: `이 물체의 회전 방식(${x.mode})은 여기서 못 돌려요 — XYZ 오일러만` }
    const B = ortho(x.basis.length === 9 ? x.basis : [1, 0, 0, 0, 1, 0, 0, 0, 1]), b = three(x.rotation)
    const e = matToEuler(m3mul(m3mul(m3mul(B, axisAngle(t.rotAxis, t.angle)), m3t(B)), eulerToMat(b)))
    return { what: 'rotation', value: [round6(e[0]), round6(e[1]), round6(e[2])], before: b }
  }
  const b = three(x.scale), f = t.factor
  return { what: 'scale', value: [round6(b[0] * (!t.axis || t.axis === 'x' ? f : 1)), round6(b[1] * (!t.axis || t.axis === 'y' ? f : 1)), round6(b[2] * (!t.axis || t.axis === 'z' ? f : 1))], before: b }
}
/**
 * 마우스 → 지금 변환. start·now = 화면 점(CSS 픽셀) · pivot = 물체 원점.
 *  옮기기: 축이 없으면 원점 깊이의 화면 평면에서 · 축이 있으면 그 축의 화면 방향으로 잰 만큼.
 *  돌리기: 원점 둘레로 돈 각 — 축이 없으면 보는 방향 축 · 크기: 원점까지 거리의 비.
 */
export function transformFromMouse(kind: TransformKind, axis: Axis | null, v: OrbitView, x: ObjXform, start: { x: number; y: number }, now: { x: number; y: number }, w: number, h: number): TransformNow {
  const o = originOf(x), { right, up, fwd } = axes(v), depth = Math.max(1e-6, dot(sub(o, eye(v)), fwd)), perPx = 2 * depth * Math.tan(FOV / 2) / Math.max(1, h)
  const out: TransformNow = { kind, axis, delta: [0, 0, 0], angle: 0, factor: 1, rotAxis: axis ? (kind === 'scale' ? AXIS[axis] : AXIS[axis]) : mul(fwd, -1) }
  const dx = now.x - start.x, dy = now.y - start.y
  if (kind === 'move') {
    if (!axis) out.delta = add(mul(right, dx * perPx), mul(up, -dy * perPx))
    else { const a = AXIS[axis], sx = dot(a, right) / perPx, sy = -dot(a, up) / perPx, l2 = sx * sx + sy * sy; out.delta = l2 < 1e-9 ? [0, 0, 0] : mul(a, (dx * sx + dy * sy) / l2) }
    return out
  }
  const c = toScreen(v, o, w, h) ?? { x: w / 2, y: h / 2 }
  if (kind === 'rotate') {
    const a0 = Math.atan2(-(start.y - c.y), start.x - c.x), a1 = Math.atan2(-(now.y - c.y), now.x - c.x)
    let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI
    out.angle = dot(out.rotAxis, mul(fwd, -1)) >= 0 ? d : -d // 축이 보는 쪽을 향하면 화면에서 반시계 = 양의 각
    return out
  }
  const d0 = Math.hypot(start.x - c.x, start.y - c.y), d1 = Math.hypot(now.x - c.x, now.y - c.y)
  out.factor = d0 < 4 ? 1 : Math.max(0.001, d1 / d0)
  return out
}
/** 띠에 보일 숫자 한 줄(Blender 낱말) */
export function transformText(t: TransformNow): string {
  const ax = t.axis ? ` ${t.axis.toUpperCase()}` : ''
  if (t.kind === 'move') return `G${ax} · ${t.delta.map((n) => n.toFixed(3)).join(', ')}`
  if (t.kind === 'rotate') return `R${ax} · ${(t.angle / DEG).toFixed(1)}°`
  return `S${ax} · ×${t.factor.toFixed(3)}`
}

/**
 * 장면 카메라 시점의 그리기 행렬(열 우선) — blend-view.ts projectCamera와 **같은 화면 좌표**가 되게(틀을 w×h에 비율 그대로 맞춤 → 고르기·틀 표시가 그림과 맞음).
 * cam.matrix = 세계 행렬(행 우선 16) · cam.frame = 카메라 공간 그림 틀 네 귀(오른쪽 위·오른쪽 아래·왼쪽 아래·왼쪽 위).
 */
export function cameraMatrices(cam: { type: string; matrix: readonly number[]; frame: readonly (readonly number[])[] }, w: number, h: number, fit: ViewFit | null): { view: Float32Array; proj: Float32Array } | null {
  const m = cam.matrix, f = cam.frame
  if (m.length !== 16 || f.length !== 4) return null
  const X = unit([m[0]!, m[4]!, m[8]!]), Y = unit([m[1]!, m[5]!, m[9]!]), Z = unit([m[2]!, m[6]!, m[10]!]), t: V3 = [m[3]!, m[7]!, m[11]!]
  const view = new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X, t), -dot(Y, t), -dot(Z, t), 1])
  const left = f[3]![0]!, right = f[0]![0]!, top = f[0]![1]!, bottom = f[1]![1]!, fz = f[0]![2]!
  const fw = right - left, fh = top - bottom; if (!(fw > 0) || !(fh > 0)) return null
  const s = Math.min(w / fw, h / fh), ox = (w - fw * s) / 2, oy = (h - fh * s) / 2
  const reach = fit ? len(sub([fit.c[0]!, fit.c[1]!, fit.c[2]!], t)) + fit.r * 4 : 1000, far = Math.max(1, reach), near = Math.max(1e-4, far / 5000)
  const ex = (2 / w) * (ox - left * s) - 1, ey = 1 - (2 / h) * (oy + top * s)
  if (cam.type === 'ORTHO') return { view, proj: new Float32Array([2 * s / w, 0, 0, 0, 0, 2 * s / h, 0, 0, 0, 0, -2 / (far - near), 0, ex, ey, -(far + near) / (far - near), 1]) }
  return { view, proj: new Float32Array([-2 * s * fz / w, 0, 0, 0, 0, -2 * s * fz / h, 0, 0, -ex, -ey, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]) }
}
/** 고른 물체(없으면 전체)의 맞춤 */
export function fitOfObjects(meshes: readonly EvaluatedMesh[], object?: string | null): ViewFit | null {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const m of meshes) { if (object && m.object !== object) continue; for (let i = 0; i + 2 < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { const v = Number(m.positions[i + k]); lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v) } }
  if (!Number.isFinite(lo[0]!)) return null
  return { c: lo.map((l, k) => (l + hi[k]!) / 2), r: Math.max(1e-6, ...hi.map((x, k) => x - lo[k]!)) / 2 }
}
