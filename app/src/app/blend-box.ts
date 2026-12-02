/**
 * VIEW3D-05 ③(FINAL 3절 — 사용자 승인): 상자로 여러 물체 고르기의 계산(화면 없음 — 시험: blend-box.test.ts).
 * Blender 물체 모드 상자 고르기처럼 화면에 그려진 면이 상자에 닿으면 그 물체(꼭짓점이 상자 안에 없어도 — 큰 바닥·가늘게 지나가는 변).
 * ASSUMPTION VIEW3D-BOX: 가려진 물체도 고름(Blender의 X-ray 상자 고르기와 같음 — 깊이 버퍼를 안 봄).
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { toScreen, type OrbitView } from './blend-orbit.ts'

type P = [number, number]
export interface Rect { x0: number; y0: number; x1: number; y1: number }
/** 자유 시점의 화면 삼각형(눈 뒤에 걸친 것은 뺌) */
export function freeTris(meshes: readonly EvaluatedMesh[], v: OrbitView, w: number, h: number): { object: string; pts: P[] }[] {
  const out: { object: string; pts: P[] }[] = []
  for (const m of meshes) {
    const p = m.positions, idx = m.indices, s: (P | null)[] = []
    for (let i = 0; i * 3 + 2 < p.length; i++) { const q = toScreen(v, [Number(p[i * 3]), Number(p[i * 3 + 1]), Number(p[i * 3 + 2])], w, h); s.push(q ? [q.x, q.y] : null) }
    for (let k = 0; k + 2 < idx.length; k += 3) { const a = s[Number(idx[k])], b = s[Number(idx[k + 1])], c = s[Number(idx[k + 2])]; if (a && b && c) out.push({ object: m.object, pts: [a, b, c] }) }
  }
  return out
}
const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
const inTri = (q: P, [a, b, c]: P[]) => { const d1 = cross(a!, b!, q), d2 = cross(b!, c!, q), d3 = cross(c!, a!, q); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)) }
const segHit = (p: P, q: P, a: P, b: P) => { const d1 = cross(a, b, p), d2 = cross(a, b, q), d3 = cross(p, q, a), d4 = cross(p, q, b); return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) }
/** 상자와 겹치는 삼각형의 물체 이름(처음 나온 차례 · 한 번씩) */
export function boxPick(tris: readonly { object: string; pts: readonly P[] }[], r: Rect): string[] {
  const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1)
  const corners: P[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], hit = new Set<string>()
  for (const t of tris) {
    if (hit.has(t.object) || t.pts.length < 3) continue
    const pts = t.pts as P[]
    if (pts.some(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1) || corners.some((c) => inTri(c, pts))
      || pts.some((a, i) => corners.some((c, j) => segHit(a, pts[(i + 1) % 3]!, c, corners[(j + 1) % 4]!)))) hit.add(t.object)
  }
  return [...hit]
}
