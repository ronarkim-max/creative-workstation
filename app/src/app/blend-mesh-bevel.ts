/**
 * D8-BEVEL(사용자 2026-12-03 21시 승인 '권장: 2·3·4(Bevel만)'): 편집 모드의 모서리 깎기(Ctrl+B — Blender와 같은 키) 계산(화면 없음 — 시험: blend-mesh-bevel.test.ts).
 *  - 고른 변(양 끝이 골라진 변)을 깎음 · V = 점 깎기로 바꾸기(Blender 깎기 중 V와 같음) · 고른 변이 없으면 점 깎기로 시작.
 *  - 폭 = 끈 거리(고른 것 중심에서 마우스가 멀어진 만큼 — 화면 픽셀을 그 깊이의 세계 길이로) 또는 숫자 입력 · 분할 수 = 마우스 휠·PageUp/Down 또는 S 뒤 숫자 입력.
 *  - 끄는 동안 = 이 계산과 앱 안 근사 그림만(사이드카 부름 0 — D8-T08) · 확정 = mesh-op kind bevel 한 칸(실제 깎기는 사이드카의 bmesh.ops.bevel).
 * ASSUMPTION D8-BEVEL-WIDTH: 폭은 그 메시의 로컬 단위(Blender 깎기 offset과 같은 자리). 끈 거리(세계)는 물체 크기의 평균(세 축 크기의 기하 평균)으로 나눠 로컬로.
 * ASSUMPTION D8-BEVEL-PREVIEW: 끄는 동안 그림은 근사(고른 변 양쪽 면 위로 폭만큼 들어간 선 · 점이면 이어진 변 위 폭 자리) — 확정 뒤 다시 읽은 실제 메시가 정본.
 */
import { MESH_LIMITS } from '../model/blend-mesh.ts'
import { MESH_OP_TABLE } from '../model/blend-mesh-ops.ts'
import { add, axes, mul, sub, toScreen, unit, type OrbitView, type V3 } from './blend-orbit.ts'
import { faceVerts, selEdges, tablePair, worldAt, type Cage, type Pair } from './blend-mesh-edit.ts'

export type BevelAffect = 'vert' | 'edge'
export interface BevelModal { start: { x: number; y: number }; now: { x: number; y: number }; affect: BevelAffect; segments: number; /** 숫자 입력(있으면 그 값) */ typed: string; /** 숫자 입력이 들어가는 칸 */ field: 'width' | 'segments'; /** 분할 수를 숫자로 넣는 중(S 뒤) */ typedSeg: string }

/** Ctrl+B: 고른 것으로 깎기를 시작할 수 있나(아니면 이유) */
export function bevelStart(c: Cage, sel: ReadonlySet<number>, at: { x: number; y: number }): BevelModal | { why: string } {
  if (!sel.size) return { why: '먼저 깎을 변(또는 점)을 골라요' }
  if (sel.size > MESH_LIMITS.pick) return { why: `점을 ${sel.size}개 골랐어요 — 한 번에 ${MESH_LIMITS.pick}개까지` }
  return { start: { ...at }, now: { ...at }, affect: selEdges(c, sel).length ? 'edge' : 'vert', segments: 1, typed: '', field: 'width', typedSeg: '' }
}
/** 세 축 크기의 기하 평균(세계 ↔ 로컬 길이) — 납작하면 null */
export function meanScale(m: number[]): number | null {
  const a = m[0]!, b = m[1]!, c = m[2]!, d = m[4]!, e = m[5]!, f = m[6]!, g = m[8]!, h = m[9]!, i = m[10]!
  const det = Math.abs(a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g))
  return Number.isFinite(det) && det > 1e-12 ? Math.cbrt(det) : null
}
/** 고른 것 중심 깊이에서 화면 1픽셀 = 세계 길이 */
export function worldPerPixel(v: OrbitView, pivot: V3, W: number, H: number): number | null {
  const a = toScreen(v, pivot, W, H), b = toScreen(v, add(pivot, axes(v).right), W, H)
  if (!a || !b) return null
  const px = Math.hypot(b.x - a.x, b.y - a.y)
  return px > 1e-9 ? 1 / px : null
}
/** 지금 폭(로컬 단위 · 0 이상). 숫자 입력이 있으면 그 값 그대로 */
export function bevelWidth(c: Cage, m: BevelModal, v: OrbitView, pivot: V3, W: number, H: number): number {
  if (m.typed && m.typed !== '-' && m.typed !== '.') { const t = Number(m.typed); return Number.isFinite(t) ? Math.max(0, t) : 0 }
  const p = toScreen(v, pivot, W, H), wpp = worldPerPixel(v, pivot, W, H), s = meanScale(c.matrix)
  if (!p || !wpp || !s) return 0
  const d = Math.hypot(m.now.x - p.x, m.now.y - p.y) - Math.hypot(m.start.x - p.x, m.start.y - p.y)
  return Math.max(0, d * wpp / s)
}
export const bevelSegments = (m: BevelModal) => { const t = Number(m.typedSeg); return m.typedSeg && Number.isInteger(t) ? clampSeg(t) : m.segments }
const SEG = MESH_OP_TABLE.bevel.params.segments
const clampSeg = (n: number) => Math.max(SEG.min, Math.min(SEG.max, n))
/** 마우스 휠 한 칸(위 = 늘림) */
export const bevelWheel = (m: BevelModal, deltaY: number): BevelModal => ({ ...m, segments: clampSeg(bevelSegments(m) + (deltaY < 0 ? 1 : -1)), typedSeg: '' })
/** 깎기 중 글쇠 → 새 상태 · 'confirm' · 'cancel' · null(이 글쇠는 안 씀) */
export function bevelKey(m: BevelModal, key: string): BevelModal | 'confirm' | 'cancel' | null {
  const k = key.length === 1 ? key.toLowerCase() : key
  if (k === 'Enter') return 'confirm'
  if (k === 'Escape') return 'cancel'
  if (k === 'v') return { ...m, affect: m.affect === 'edge' ? 'vert' : 'edge' }
  if (k === 's') return { ...m, field: m.field === 'segments' ? 'width' : 'segments' }
  if (k === 'PageUp' || k === 'PageDown') return bevelWheel(m, k === 'PageUp' ? -1 : 1)
  if (k === 'Backspace') return m.field === 'segments' ? { ...m, typedSeg: m.typedSeg.slice(0, -1) } : { ...m, typed: m.typed.slice(0, -1) }
  if (/^[0-9]$/.test(k)) return m.field === 'segments' ? { ...m, typedSeg: (m.typedSeg + k).slice(0, 3) } : { ...m, typed: (m.typed + k).slice(0, 16) }
  if (k === '.' && m.field === 'width' && !m.typed.includes('.')) return { ...m, typed: (m.typed || '0') + '.' }
  return null
}
export const bevelText = (m: BevelModal, width: number) =>
  `Ctrl+B 모서리 깎기(${m.affect === 'edge' ? '변' : '점'}) · 폭 ${width.toFixed(4)}${m.typed ? ` · 입력 ${m.typed}` : ''} · 분할 ${bevelSegments(m)}${m.field === 'segments' ? ` · 분할 입력${m.typedSeg ? ` ${m.typedSeg}` : ''}` : ''} · 휠/PageUp·Down 분할 · S 분할 숫자 · V 변/점 · Enter 확정 · Esc 취소`

/** 확정: 연산 표의 bevel 한 줄(tablePair) — 폭·분할은 표 범위대로(밖이면 이유) */
export function bevelPair(c: Cage, sel: ReadonlySet<number>, affect: BevelAffect, width: number, segments: number, ckpt?: string): Pair | { why: string } {
  if (!(Number.isFinite(width) && width > 0)) return { why: '모서리 깎기: 폭이 0이에요 — 끌거나 숫자로 폭을 정해요' }
  return tablePair(c, sel, 'bevel', affect, { width, segments }, ckpt)
}

/** 근사 미리 보기(세계 선분들): 변 = 그 변을 낀 면마다 양 끝에서 그 면 안쪽 이웃 쪽으로 폭만큼 들어간 선 · 점 = 이어진 변 위 폭 자리를 잇는 고리 */
export function bevelPreview(c: Cage, sel: ReadonlySet<number>, affect: BevelAffect, widthLocal: number): [V3, V3][] {
  const s = meanScale(c.matrix) ?? 1, w = widthLocal * s, out: [V3, V3][] = []
  if (!(w > 0)) return out
  const toward = (a: number, b: number): V3 => { const pa = worldAt(c, a), d = sub(worldAt(c, b), pa); return add(pa, mul(unit(d), Math.min(w, Math.hypot(d[0], d[1], d[2])))) }
  if (affect === 'edge') {
    for (const k of selEdges(c, sel)) {
      const a = c.edges[2 * k]!, b = c.edges[2 * k + 1]!
      for (let f = 0; f < c.sizes.length; f++) {
        const vs = faceVerts(c, f), ia = vs.indexOf(a), ib = vs.indexOf(b); if (ia < 0 || ib < 0) continue
        const n = vs.length, nextA = (ia + 1) % n === ib ? vs[(ia - 1 + n) % n]! : vs[(ia + 1) % n]!, nextB = (ib + 1) % n === ia ? vs[(ib - 1 + n) % n]! : vs[(ib + 1) % n]!
        out.push([toward(a, nextA), toward(b, nextB)])
      }
    }
    return out
  }
  for (const i of sel) {
    const nb: number[] = []; for (let k = 0; k < c.edges.length; k += 2) { if (c.edges[k] === i) nb.push(c.edges[k + 1]!); else if (c.edges[k + 1] === i) nb.push(c.edges[k]!) }
    const pts = nb.map((j) => toward(i, j))
    for (let k = 0; k < pts.length; k++) for (let j = k + 1; j < pts.length; j++) out.push([pts[k]!, pts[j]!])
  }
  return out
}
