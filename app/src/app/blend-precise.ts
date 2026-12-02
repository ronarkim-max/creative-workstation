/**
 * VIEW3D-05(FINAL 3절 '직접 3D 편집 기본기' — 사용자 승인): G/R/S 중 Blender식 정밀 조작의 계산(화면 없음 — 시험: blend-viewport-keys.test.tsx).
 *  - 숫자 입력(Blender NumInput): 숫자·'.'·'-'(부호 바꿈)·Backspace. 입력이 있으면 마우스 값 대신 그 값 —
 *    옮기기 = 묶은 축으로 그 거리(축이 없으면 X — Blender처럼) · 돌리기 = 그 각(도) · 크기 = 그 배율. 다 지우면 다시 마우스.
 *  - 눈금 맞춤(Ctrl을 누른 동안 · Blender Increment): 옮기기 1(세계 단위) · 돌리기 5° · 크기 0.1.
 *    ASSUMPTION VIEW3D-SNAP: 옮기기 눈금은 1로 고정(Blender는 확대에 따라 격자 세분이 바뀜) · 마우스 값에만(숫자 입력이 있으면 입력이 이김 — Blender와 같음).
 */
import { AXIS, mul, type TransformNow } from './blend-orbit.ts'

const DEG = Math.PI / 180
export const SNAP = { move: 1, rotate: 5 * DEG, scale: 0.1 } as const

/** 글쇠 하나 → 새 입력 글(입력 글쇠가 아니면 null) */
export function typedKey(typed: string, key: string): string | null {
  if (key === 'Backspace') return typed.slice(0, -1) === '-' ? '' : typed.slice(0, -1)
  if (key === '-') return typed.startsWith('-') ? typed.slice(1) : `-${typed}`
  if (/^[0-9]$/.test(key)) return typed + key
  if (key === '.' || key === ',') return typed.includes('.') ? typed : `${typed}.`
  return null
}
export const typedValue = (typed: string): number => { const v = parseFloat(typed); return Number.isFinite(v) ? v : 0 }

/** 마우스로 잰 변환에 숫자 입력을 덮음(축·돌리기 축은 그대로) */
export function withTyped(t: TransformNow, typed: string): TransformNow {
  const v = typedValue(typed)
  if (t.kind === 'move') return { ...t, delta: mul(AXIS[t.axis ?? 'x'], v) }
  if (t.kind === 'rotate') return { ...t, angle: v * DEG }
  return { ...t, factor: v }
}
const step = (v: number, s: number) => { const r = Math.round(v / s) * s; return Math.abs(r) < 1e-12 ? 0 : r }
/** Ctrl 눈금 맞춤 */
export function snapped(t: TransformNow): TransformNow {
  if (t.kind === 'move') return { ...t, delta: [step(t.delta[0], SNAP.move), step(t.delta[1], SNAP.move), step(t.delta[2], SNAP.move)] }
  if (t.kind === 'rotate') return { ...t, angle: step(t.angle, SNAP.rotate) }
  return { ...t, factor: Math.round(t.factor / SNAP.scale) * SNAP.scale }
}
/** 숫자 입력 > 눈금 > 마우스 */
export const precise = (t: TransformNow, typed: string | undefined, snap: boolean | undefined): TransformNow => (typed ? withTyped(t, typed) : snap ? snapped(t) : t)
