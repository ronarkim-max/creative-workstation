/** RT-TDR-01: blend-rt-renderer.ts에서 옮긴 행렬·빛 시점·Look 대비(렌더러 상한 — 내용은 그대로) */
import { lightFrame, type RtLight } from './blend-rt-scene.ts'
type M = Float32Array
export const mmul = (a: M, b: M): M => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!; o[c * 4 + r] = s } return o }
export function minv(m: ArrayLike<number>): M {
  const a = Array.from(m), inv = new Array<number>(16)
  inv[0] = a[5]! * a[10]! * a[15]! - a[5]! * a[11]! * a[14]! - a[9]! * a[6]! * a[15]! + a[9]! * a[7]! * a[14]! + a[13]! * a[6]! * a[11]! - a[13]! * a[7]! * a[10]!
  inv[4] = -a[4]! * a[10]! * a[15]! + a[4]! * a[11]! * a[14]! + a[8]! * a[6]! * a[15]! - a[8]! * a[7]! * a[14]! - a[12]! * a[6]! * a[11]! + a[12]! * a[7]! * a[10]!
  inv[8] = a[4]! * a[9]! * a[15]! - a[4]! * a[11]! * a[13]! - a[8]! * a[5]! * a[15]! + a[8]! * a[7]! * a[13]! + a[12]! * a[5]! * a[11]! - a[12]! * a[7]! * a[9]!
  inv[12] = -a[4]! * a[9]! * a[14]! + a[4]! * a[10]! * a[13]! + a[8]! * a[5]! * a[14]! - a[8]! * a[6]! * a[13]! - a[12]! * a[5]! * a[10]! + a[12]! * a[6]! * a[9]!
  inv[1] = -a[1]! * a[10]! * a[15]! + a[1]! * a[11]! * a[14]! + a[9]! * a[2]! * a[15]! - a[9]! * a[3]! * a[14]! - a[13]! * a[2]! * a[11]! + a[13]! * a[3]! * a[10]!
  inv[5] = a[0]! * a[10]! * a[15]! - a[0]! * a[11]! * a[14]! - a[8]! * a[2]! * a[15]! + a[8]! * a[3]! * a[14]! + a[12]! * a[2]! * a[11]! - a[12]! * a[3]! * a[10]!
  inv[9] = -a[0]! * a[9]! * a[15]! + a[0]! * a[11]! * a[13]! + a[8]! * a[1]! * a[15]! - a[8]! * a[3]! * a[13]! - a[12]! * a[1]! * a[11]! + a[12]! * a[3]! * a[9]!
  inv[13] = a[0]! * a[9]! * a[14]! - a[0]! * a[10]! * a[13]! - a[8]! * a[1]! * a[14]! + a[8]! * a[2]! * a[13]! + a[12]! * a[1]! * a[10]! - a[12]! * a[2]! * a[9]!
  inv[2] = a[1]! * a[6]! * a[15]! - a[1]! * a[7]! * a[14]! - a[5]! * a[2]! * a[15]! + a[5]! * a[3]! * a[14]! + a[13]! * a[2]! * a[7]! - a[13]! * a[3]! * a[6]!
  inv[6] = -a[0]! * a[6]! * a[15]! + a[0]! * a[7]! * a[14]! + a[4]! * a[2]! * a[15]! - a[4]! * a[3]! * a[14]! - a[12]! * a[2]! * a[7]! + a[12]! * a[3]! * a[6]!
  inv[10] = a[0]! * a[5]! * a[15]! - a[0]! * a[7]! * a[13]! - a[4]! * a[1]! * a[15]! + a[4]! * a[3]! * a[13]! + a[12]! * a[1]! * a[7]! - a[12]! * a[3]! * a[5]!
  inv[14] = -a[0]! * a[5]! * a[14]! + a[0]! * a[6]! * a[13]! + a[4]! * a[1]! * a[14]! - a[4]! * a[2]! * a[13]! - a[12]! * a[1]! * a[6]! + a[12]! * a[2]! * a[5]!
  inv[3] = -a[1]! * a[6]! * a[11]! + a[1]! * a[7]! * a[10]! + a[5]! * a[2]! * a[11]! - a[5]! * a[3]! * a[10]! - a[9]! * a[2]! * a[7]! + a[9]! * a[3]! * a[6]!
  inv[7] = a[0]! * a[6]! * a[11]! - a[0]! * a[7]! * a[10]! - a[4]! * a[2]! * a[11]! + a[4]! * a[3]! * a[10]! + a[8]! * a[2]! * a[7]! - a[8]! * a[3]! * a[6]!
  inv[11] = -a[0]! * a[5]! * a[11]! + a[0]! * a[7]! * a[9]! + a[4]! * a[1]! * a[11]! - a[4]! * a[3]! * a[9]! - a[8]! * a[1]! * a[7]! + a[8]! * a[3]! * a[5]!
  inv[15] = a[0]! * a[5]! * a[10]! - a[0]! * a[6]! * a[9]! - a[4]! * a[1]! * a[10]! + a[4]! * a[2]! * a[9]! + a[8]! * a[1]! * a[6]! - a[8]! * a[2]! * a[5]!
  const det = a[0]! * inv[0]! + a[1]! * inv[4]! + a[2]! * inv[8]! + a[3]! * inv[12]!
  const k = Math.abs(det) > 1e-20 ? 1 / det : 0
  return new Float32Array(inv.map((x) => x * k))
}
/** 빛 자리에서 본 행렬(그림자) — 열 우선. 스폿: 원뿔 + 여유 · 면: 126° · 해: 장면을 덮는 직교 */
export function lightViewProj(l: RtLight, fit: { c: number[]; r: number }): M {
  const f0 = lightFrame(l), r = Math.max(0.1, fit.r)
  // 점 빛: 큐브 지도 대신 장면 가운데 쪽 한 방향(126°)만 — 가운데에 있으면 아래(−Z) (근사 표)
  const f = l.type !== 'POINT' ? f0 : (() => { const d = [fit.c[0]! - f0.pos[0], fit.c[1]! - f0.pos[1], fit.c[2]! - f0.pos[2]], k = Math.hypot(...d); const dir = (k > r * 0.15 ? d.map((x) => x / k) : [0, 0, -1]) as [number, number, number]
    const up = Math.abs(dir[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], rx = [up[1]! * -dir[2] - up[2]! * -dir[1], up[2]! * -dir[0] - up[0]! * -dir[2], up[0]! * -dir[1] - up[1]! * -dir[0]], rk = Math.hypot(...rx)
    return { ...f0, dir, right: rx.map((x) => x / rk) as [number, number, number] } })()
  const eye = l.type === 'SUN' ? [fit.c[0]! - f.dir[0] * r * 2, fit.c[1]! - f.dir[1] * r * 2, fit.c[2]! - f.dir[2] * r * 2] : f.pos
  const z = f.dir.map((x) => -x), x = f.right, y = [z[1]! * x[2]! - z[2]! * x[1]!, z[2]! * x[0]! - z[0]! * x[2]!, z[0]! * x[1]! - z[1]! * x[0]!]
  const view = new Float32Array([x[0]!, y[0]!, z[0]!, 0, x[1]!, y[1]!, z[1]!, 0, x[2]!, y[2]!, z[2]!, 0,
    -(x[0]! * eye[0]! + x[1]! * eye[1]! + x[2]! * eye[2]!), -(y[0]! * eye[0]! + y[1]! * eye[1]! + y[2]! * eye[2]!), -(z[0]! * eye[0]! + z[1]! * eye[1]! + z[2]! * eye[2]!), 1])
  const dc = Math.hypot(eye[0]! - fit.c[0]!, eye[1]! - fit.c[1]!, eye[2]! - fit.c[2]!), far = dc + r * 1.5, near = l.type === 'SUN' ? 0.01 : Math.max(0.02, Math.min(0.2, l.radius + 0.02))
  let proj: M
  if (l.type === 'SUN') { const s = 1 / (r * 1.2); proj = new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]) }
  else { const fov = l.type === 'SPOT' ? Math.min(2.6, (l.spotSize ?? 1) + 0.15) : 2.2, t = 1 / Math.tan(fov / 2); proj = new Float32Array([t, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]) }
  return mmul(proj, view)
}
const LOOK: Record<string, number> = { none: 1, base: 1, 'very low contrast': 0.8, 'low contrast': 0.9, 'medium low contrast': 0.95, 'medium contrast': 1, 'medium high contrast': 1.1, 'high contrast': 1.25, 'very high contrast': 1.4, punchy: 1.2 }
export const lookContrast = (look?: string) => LOOK[String(look ?? '').toLowerCase().replace(/^agx\s*-\s*/, '')] ?? 1
