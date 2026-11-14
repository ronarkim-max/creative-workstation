/**
 * MOCK 자연 신호(바람). React·DOM 비의존 순수 함수.
 *
 * 실제 센서가 아니라 seed로 결정되는 부드러운 변화와 가끔의 "멈칫"(급격한 감속)을 만든다.
 * 같은 seed·rate·t면 항상 같은 값을 돌려준다(결정적 → 기록 재생이 Exact).
 */

/** seed → [0,1) 난수열 (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface WindShape {
  freqs: [number, number, number]
  phases: [number, number, number]
}

export function windShape(seed: number): WindShape {
  const r = seededRandom(seed)
  return {
    freqs: [0.11 + r() * 0.05, 0.27 + r() * 0.1, 0.61 + r() * 0.2],
    phases: [r() * Math.PI * 2, r() * Math.PI * 2, r() * Math.PI * 2],
  }
}

/** 멈칫이 시작되는 기본 신호 경계 (base < HESITATION_EDGE 이면 급감속). */
export const HESITATION_EDGE = -0.5

/**
 * 시각 t(초)의 바람 세기. 대체로 0.65~1.35, 멈칫 구간에서는 0.05 가까이 떨어진다.
 * rate(0~1)가 클수록 변화가 빠르다.
 */
export function windAt(t: number, seed: number, rate: number, shape: WindShape = windShape(seed)): number {
  const k = 0.4 + Math.min(1, Math.max(0, rate)) * 1.2
  const [f1, f2, f3] = shape.freqs
  const [p1, p2, p3] = shape.phases
  const base =
    0.5 * Math.sin(2 * Math.PI * f1 * k * t + p1) +
    0.3 * Math.sin(2 * Math.PI * f2 * k * t + p2) +
    0.2 * Math.sin(2 * Math.PI * f3 * k * t + p3)
  const w = 1 + 0.35 * base
  if (base >= HESITATION_EDGE) return w
  const h = Math.max(0, (base + 1) / (1 + HESITATION_EDGE)) // 0(가장 깊은 멈칫) ~ 1(경계)
  return w * (0.05 + 0.95 * h * h)
}
