/** BLEND-EMBED-01(#112) 내장 Blender 뷰포트의 계산(그리기·고르기·지문) — 화면 파일(blend-stage.tsx)과 나눔. */
import type { BlendCamera, EvaluatedMesh } from '../loop/blend-sidecar.ts'

/** z = 꼭짓점마다 시점에서의 깊이(클수록 멂) — 고르기는 눌린 점에서의 실제 깊이로(TRACE-01) · source = 인스턴스 원본(평가가 알려 줄 때만) */
export interface ScreenTri { object: string; pts: [number, number][]; depth: number; shade: number; z?: [number, number, number]; source?: string }

/** 삼각형 t번이 어느 원본 물체의 인스턴스인가(없으면 undefined) */
const sourceOf = (m: EvaluatedMesh, tri: number) => m.sources?.find((s) => tri >= s.from && tri < s.to)?.source

/**
 * TRACE-01(PK-06 여러 카메라): 장면 카메라 시점으로 화면 삼각형. 카메라 공간 = 세계 행렬의 역, 그림 틀 = 사이드카가 준 네 귀(오른쪽 위·오른쪽 아래·왼쪽 아래·왼쪽 위).
 * 원근: 틀 평면(z = 틀 z)으로 나눔 · 직교: 그대로. 틀을 w×h에 비율 그대로 맞춤(남는 곳은 띠). 카메라 뒤·틀 평면 앞쪽에 걸친 삼각형은 버림(자르지 않음 — 한계).
 * 화면 좌표의 [0..1] 틀 좌표는 사이드카 trace pick의 x·y와 같은 뜻(왼쪽 위가 0,0).
 */
export function projectCamera(meshes: readonly EvaluatedMesh[], cam: BlendCamera, w: number, h: number): ScreenTri[] {
  const m = cam.matrix, f = cam.frame
  if (m.length !== 16 || f.length !== 4) return []
  // 강체(회전+이동) 역: R^T · (p − t). 카메라 크기 조절은 지원 안 함(행 정규화로 방향만)
  const ax = [m[0]!, m[4]!, m[8]!], ay = [m[1]!, m[5]!, m[9]!], az = [m[2]!, m[6]!, m[10]!], t = [m[3]!, m[7]!, m[11]!]
  const norm = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; return [v[0]! / l, v[1]! / l, v[2]! / l] }
  const X = norm(ax), Y = norm(ay), Z = norm(az)
  const toCam = (x: number, y: number, z: number) => { const d = [x - t[0]!, y - t[1]!, z - t[2]!]; return [d[0]! * X[0]! + d[1]! * X[1]! + d[2]! * X[2]!, d[0]! * Y[0]! + d[1]! * Y[1]! + d[2]! * Y[2]!, d[0]! * Z[0]! + d[1]! * Z[1]! + d[2]! * Z[2]!] as const }
  const left = f[3]![0]!, right = f[0]![0]!, top = f[0]![1]!, bottom = f[1]![1]!, fz = f[0]![2]!
  const fw = right - left, fh = top - bottom; if (!(fw > 0) || !(fh > 0)) return []
  const persp = cam.type !== 'ORTHO'
  const s = Math.min(w / fw, h / fh), ox = (w - fw * s) / 2, oy = (h - fh * s) / 2
  const out: ScreenTri[] = []
  for (const mesh of meshes) {
    const p = mesh.positions, idx = mesh.indices
    for (let k = 0; k + 2 < idx.length; k += 3) {
      const c = [0, 1, 2].map((j) => { const i = Number(idx[k + j]) * 3; return toCam(Number(p[i]), Number(p[i + 1]), Number(p[i + 2])) })
      if (persp && c.some((q) => q[2] > -1e-6)) continue // 카메라 뒤(또는 눈 위치)에 걸침
      const pts = c.map((q) => { const g = persp ? fz / q[2] : 1; return [ox + (q[0] * g - left) * s, oy + (top - q[1] * g) * s] as [number, number] })
      const z = c.map((q) => -q[2]) as [number, number, number]
      const a = c[0]!, b = c[1]!, d = c[2]!
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, nl = Math.hypot(nx, ny, nz) || 1
      const src = sourceOf(mesh, k / 3)
      out.push({ object: mesh.object, pts, depth: (z[0] + z[1] + z[2]) / 3, shade: 0.35 + 0.65 * Math.abs((nx * 0.3 + ny * 0.5 + nz * 0.8) / nl / Math.hypot(0.3, 0.5, 0.8)), z, ...(src ? { source: src } : {}) })
    }
  }
  return out.sort((x, y) => y.depth - x.depth)
}
/** 카메라 그림 틀이 w×h 안에서 차지하는 자리(틀 좌표 0..1 ↔ 화면) */
export function cameraFrameRect(cam: BlendCamera, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  const f = cam.frame; if (f.length !== 4) return null
  const fw = f[0]![0]! - f[3]![0]!, fh = f[0]![1]! - f[1]![1]!; if (!(fw > 0) || !(fh > 0)) return null
  const s = Math.min(w / fw, h / fh)
  return { x: (w - fw * s) / 2, y: (h - fh * s) / 2, w: fw * s, h: fh * s }
}

/** 메시들을 화면 삼각형으로(고정 시점: 옆 35° · 위 25°, 전체 상자에 맞춤). 반환은 뒤→앞 순서 */
export interface ViewFit { c: number[]; r: number }
/** 전체 상자에 맞춤(가운데·반지름). 메시가 없으면 null */
export function fitOf(...sets: (readonly EvaluatedMesh[])[]): ViewFit | null {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const meshes of sets) for (const m of meshes) for (let i = 0; i + 2 < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { const v = Number(m.positions[i + k]); lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v) }
  if (!Number.isFinite(lo[0]!)) return null
  return { c: lo.map((l, k) => (l + hi[k]!) / 2), r: Math.max(1e-6, ...hi.map((x, k) => x - lo[k]!)) / 2 }
}
export function projectMeshes(meshes: readonly EvaluatedMesh[], w: number, h: number, fit: ViewFit | null = fitOf(meshes)): ScreenTri[] {
  if (!fit) return []
  const { c, r } = fit
  const yaw = 35 * Math.PI / 180, pitch = 25 * Math.PI / 180
  const view = (x: number, y: number, z: number) => { // Blender: z가 위
    const dx = (x - c[0]!) / r, dy = (y - c[1]!) / r, dz = (z - c[2]!) / r
    const rx = dx * Math.cos(yaw) - dy * Math.sin(yaw), ry = dx * Math.sin(yaw) + dy * Math.cos(yaw)
    const up = dz * Math.cos(pitch) + ry * Math.sin(pitch), depth = -dz * Math.sin(pitch) + ry * Math.cos(pitch) // BLEND-QUALITY-01: 위에서 25° 내려다봄(예전엔 아래에서 올려다봐 밑면이 보였음 — 일반 Blender 보기처럼)
    return [rx, up, depth] as const
  }
  const s = Math.min(w, h) * 0.36, out: ScreenTri[] = []
  for (const m of meshes) {
    const p = m.positions, idx = m.indices
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const v = [0, 1, 2].map((j) => { const i = Number(idx[t + j]) * 3; return view(Number(p[i]), Number(p[i + 1]), Number(p[i + 2])) })
      const a = v[0]!, b = v[1]!, d = v[2]!
      const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, wx = d[0]! - a[0]!, wy = d[1]! - a[1]!, wz = d[2]! - a[2]!
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, nl = Math.hypot(nx, ny, nz) || 1
      const shade = 0.35 + 0.65 * Math.abs((nx * 0.3 + ny * 0.8 - nz * 0.5) / nl / Math.hypot(0.3, 0.8, 0.5))
      const src = sourceOf(m, t / 3)
      out.push({ object: m.object, pts: v.map((q) => [w / 2 + q[0]! * s, h / 2 - q[1]! * s] as [number, number]), depth: (a[2]! + b[2]! + d[2]!) / 3, shade, z: [a[2]!, b[2]!, d[2]!], ...(src ? { source: src } : {}) })
    }
  }
  return out.sort((x, y) => y.depth - x.depth) // 먼 것(깊이 큰 것) 먼저
}

const inside = (px: number, py: number, [a, b, c]: [number, number][]) => {
  const s = (p: [number, number], q: [number, number]) => (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0])
  const d1 = s(a!, b!), d2 = s(b!, c!), d3 = s(c!, a!)
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
}
/**
 * 화면 점 아래 **그 점에서 가장 가까운** 면(없으면 null). 예전에는 면 가운데 깊이로 줄 세운 순서(화가 순서)의 맨 앞을 골라, 큰 면과 작은 면이
 * 겹치면 뒤의 것이 골라질 수 있었다(TRACE-01 실측: 벽 뒤 공). 이제 눌린 점에서의 깊이를 무게중심 보간으로 구해 비교한다(직교 시점은 정확 ·
 * 원근 시점은 화면 보간이라 근사 — 깊이 차가 큰 가림에서는 같음). z가 없는 삼각형(옛 호출)은 가운데 깊이.
 */
export function pickTri(tris: readonly ScreenTri[], x: number, y: number): ScreenTri | null {
  let best: ScreenTri | null = null, bestZ = Infinity
  for (const t of tris) {
    if (!inside(x, y, t.pts)) continue
    let z = t.depth
    if (t.z) {
      const [a, b, c] = t.pts as [[number, number], [number, number], [number, number]]
      const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
      if (Math.abs(den) > 1e-12) { const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den; z = u * t.z[0] + v * t.z[1] + (1 - u - v) * t.z[2] }
    }
    if (z < bestZ) { bestZ = z; best = t }
  }
  return best
}
export function pickObject(tris: readonly ScreenTri[], x: number, y: number): string | null {
  return pickTri(tris, x, y)?.object ?? null
}
/** 메시 지문(시험·화면: 값이 바뀌면 달라짐) */
export function meshHash(meshes: readonly EvaluatedMesh[]): string {
  let h = 2166136261
  for (const m of meshes) for (let i = 0; i < m.positions.length; i++) { h ^= Math.round(Number(m.positions[i]) * 1000) | 0; h = Math.imul(h, 16777619) >>> 0 }
  return h.toString(16)
}

/**
 * MAT-NODES-01: 재질의 지문 — 3D 화면이 쓰는 재질 값(메시마다) + 읽은 셰이더 노드 트리 전체(값·연결·설정·꺼짐).
 * 메시 지문(meshHash)은 점 자리만 보므로, 재질만 바뀌었을 때 옛 Blender 그림을 계속 덮어 두지 않으려면 이것도 봐야 한다.
 */
export function materialKey(meshes: readonly EvaluatedMesh[], matTrees?: readonly unknown[]): string {
  let h = 2166136261
  const eat = (s: string) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 } }
  for (const m of meshes) eat(JSON.stringify((m as { material?: unknown }).material ?? null))
  if (matTrees?.length) eat(JSON.stringify(matTrees))
  return h.toString(16)
}


/**
 * TRACE-01 그림 차이: 두 평가 메시를 **같은 시점·같은 맞춤**으로 그렸을 때 화면 격자 칸 중 달라진 칸(맨 앞 물체가 다르거나 깊이가 다름)의 비율.
 * 원인 하나를 끄기 전·후 뷰포트 그림이 얼마나 달라지는지의 측정값(색·재질은 보지 않음 — 뷰포트가 그리는 것은 모양뿐).
 */
export function pictureDiff(a: readonly EvaluatedMesh[], b: readonly EvaluatedMesh[], cols = 72, rows = 48): { changedShare: number; cells: number; covered: number } {
  const fit = fitOf(a, b); if (!fit) return { changedShare: 0, cells: cols * rows, covered: 0 }
  const W = cols * 4, H = rows * 4, ta = projectMeshes(a, W, H, fit), tb = projectMeshes(b, W, H, fit)
  const depthAt = (t: ScreenTri, x: number, y: number) => {
    if (!t.z) return t.depth
    const [p, q, r] = t.pts as [[number, number], [number, number], [number, number]]
    const den = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]); if (Math.abs(den) < 1e-12) return t.depth
    const u = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / den, v = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / den
    return u * t.z[0] + v * t.z[1] + (1 - u - v) * t.z[2]
  }
  let changed = 0, covered = 0
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = i * 4 + 2, y = j * 4 + 2, pa = pickTri(ta, x, y), pb = pickTri(tb, x, y)
    if (pa || pb) covered++
    if (!pa && !pb) continue
    if (!pa || !pb || pa.object !== pb.object || Math.abs(depthAt(pa, x, y) - depthAt(pb, x, y)) > 1e-3) changed++
  }
  return { changedShare: changed / (cols * rows), cells: cols * rows, covered }
}

/**
 * CHAIN-01: 카메라 화면의 한 점(틀 안 비율 x·y, 왼쪽 위 0,0)에 보이는 물체와 그 점의 깊이 — 경계를 넘는 원인 사슬의 '그림 점' 결과.
 * 고르기(pickTri)와 같은 계산(눌린 점에서 보간한 깊이). 카메라가 없거나 아무것도 없으면 null.
 */
export function pixelAt(meshes: readonly EvaluatedMesh[], cam: BlendCamera | undefined, x: number, y: number, w = 360, h = 240): { object: string | null; depth: number | null } {
  const f = cam ? cameraFrameRect(cam, w, h) : null
  if (!cam || !f) return { object: null, depth: null }
  const px = f.x + x * f.w, py = f.y + y * f.h, t = pickTri(projectCamera(meshes, cam, w, h), px, py)
  if (!t) return { object: null, depth: null }
  let z = t.depth
  if (t.z) {
    const [a, b, c] = t.pts as [[number, number], [number, number], [number, number]]
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if (Math.abs(den) > 1e-12) { const u = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den, v = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den; z = u * t.z[0] + v * t.z[1] + (1 - u - v) * t.z[2] }
  }
  return { object: t.object, depth: z }
}

/** RT-Q4: 뷰포트 시점 목록의 카메라 항목 글 = 접근성 이름(한 덩어리 글 — agent-desktop select가 이 이름 그대로 찾음) */
export function cameraLabel(c: Pick<BlendCamera, 'name' | 'active' | 'type'>): string {
  return `${c.name}${c.active ? ' · 장면 카메라' : ''}${c.type === 'ORTHO' ? ' · 직교' : ''}`
}
