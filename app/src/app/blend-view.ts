/** BLEND-EMBED-01(#112) 내장 Blender 뷰포트의 계산(그리기·고르기·지문) — 화면 파일(blend-stage.tsx)과 나눔. */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'

export interface ScreenTri { object: string; pts: [number, number][]; depth: number; shade: number }

/** 메시들을 화면 삼각형으로(고정 시점: 옆 35° · 위 25°, 전체 상자에 맞춤). 반환은 뒤→앞 순서 */
export function projectMeshes(meshes: readonly EvaluatedMesh[], w: number, h: number): ScreenTri[] {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const m of meshes) for (let i = 0; i + 2 < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { const v = Number(m.positions[i + k]); lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v) }
  if (!Number.isFinite(lo[0]!)) return []
  const c = lo.map((l, k) => (l + hi[k]!) / 2), r = Math.max(1e-6, ...hi.map((x, k) => x - lo[k]!)) / 2
  const yaw = 35 * Math.PI / 180, pitch = 25 * Math.PI / 180
  const view = (x: number, y: number, z: number) => { // Blender: z가 위
    const dx = (x - c[0]!) / r, dy = (y - c[1]!) / r, dz = (z - c[2]!) / r
    const rx = dx * Math.cos(yaw) - dy * Math.sin(yaw), ry = dx * Math.sin(yaw) + dy * Math.cos(yaw)
    const up = dz * Math.cos(pitch) - ry * Math.sin(pitch), depth = dz * Math.sin(pitch) + ry * Math.cos(pitch)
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
      out.push({ object: m.object, pts: v.map((q) => [w / 2 + q[0]! * s, h / 2 - q[1]! * s] as [number, number]), depth: (a[2]! + b[2]! + d[2]!) / 3, shade })
    }
  }
  return out.sort((x, y) => y.depth - x.depth) // 먼 것(깊이 큰 것) 먼저
}

const inside = (px: number, py: number, [a, b, c]: [number, number][]) => {
  const s = (p: [number, number], q: [number, number]) => (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0])
  const d1 = s(a!, b!), d2 = s(b!, c!), d3 = s(c!, a!)
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
}
/** 화면 점 아래 가장 앞 면의 물체 이름(없으면 null) */
export function pickObject(tris: readonly ScreenTri[], x: number, y: number): string | null {
  for (let i = tris.length - 1; i >= 0; i--) if (inside(x, y, tris[i]!.pts)) return tris[i]!.object
  return null
}
/** 메시 지문(시험·화면: 값이 바뀌면 달라짐) */
export function meshHash(meshes: readonly EvaluatedMesh[]): string {
  let h = 2166136261
  for (const m of meshes) for (let i = 0; i < m.positions.length; i++) { h ^= Math.round(Number(m.positions[i]) * 1000) | 0; h = Math.imul(h, 16777619) >>> 0 }
  return h.toString(16)
}

