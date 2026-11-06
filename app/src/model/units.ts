/**
 * CW-300 · TYPE-01 물리 단위 표. 같은 차원끼리는 자동 변환(배지), 다른 차원은 Mapping 없이 잇지 않는다.
 * 표는 **닫힌 것이 아니다** — 새 단위는 여기에 한 줄로 더한다(차원 + 기준 단위로의 배율). 모르는 이름은 "모름"(막지도, 고치지도 않음).
 * 여기 없는 것: 비선형 단위(dB↔배율, Hz↔음높이)는 배율 변환이 아니라 Mapping(곡선)으로 — 몰래 바꾸지 않는다(CW-307).
 */
export type Dimension = 'none' | 'time' | 'frequency' | 'length' | 'angle' | 'level-db' | 'pitch' | 'color' | 'count'
export const UNITS: Readonly<Record<string, { dim: Dimension; toBase: number }>> = {
  '1': { dim: 'none', toBase: 1 }, ratio: { dim: 'none', toBase: 1 }, '%': { dim: 'none', toBase: 0.01 },
  s: { dim: 'time', toBase: 1 }, ms: { dim: 'time', toBase: 0.001 },
  Hz: { dim: 'frequency', toBase: 1 }, kHz: { dim: 'frequency', toBase: 1000 },
  m: { dim: 'length', toBase: 1 }, cm: { dim: 'length', toBase: 0.01 }, mm: { dim: 'length', toBase: 0.001 },
  rad: { dim: 'angle', toBase: 1 }, deg: { dim: 'angle', toBase: Math.PI / 180 },
  dB: { dim: 'level-db', toBase: 1 },
  semitone: { dim: 'pitch', toBase: 1 },
  rgb: { dim: 'color', toBase: 1 },
  count: { dim: 'count', toBase: 1 },
}

export type UnitRelation = { kind: 'unknown' } | { kind: 'same' } | { kind: 'convert'; factor: number } | { kind: 'mismatch'; from: Dimension; to: Dimension }

/** 보내는 쪽 단위 → 받는 쪽 단위. 한쪽이라도 없거나 표에 없으면 'unknown'. */
export function unitRelation(from: string | undefined, to: string | undefined): UnitRelation {
  if (from === undefined || to === undefined) return { kind: 'unknown' }
  const a = Object.hasOwn(UNITS, from) ? UNITS[from] : undefined, b = Object.hasOwn(UNITS, to) ? UNITS[to] : undefined
  if (!a || !b) return { kind: 'unknown' }
  if (a.dim !== b.dim) return { kind: 'mismatch', from: a.dim, to: b.dim }
  return from === to ? { kind: 'same' } : { kind: 'convert', factor: a.toBase / b.toBase }
}
