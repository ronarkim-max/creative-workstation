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

/**
 * CW-307(연결이 값을 보존/변환하는 범위를 정확히 · 침묵 속에서 정상화하지 않음): 연결 한 줄의 단위 사정을 사람 말로.
 * 이 앱의 결과 바퀴는 연결에서 값을 **그대로 넘긴다**(단위 배율을 몰래 곱하지 않음). 그래서 같은 차원의 다른 단위(ms → s)는
 * "값은 그대로 넘어감 · 맞추려면 ×배율"이라고 말해야 한다(조용히 맞는 척하지 않음). 같은 단위·모르는 단위는 할 말 없음(null),
 * 차원이 다른 것은 실행 판정이 막는다(unit-mismatch — 여기서는 이유만).
 */
export function edgeUnitNote(from: string | undefined, to: string | undefined): { kind: 'convert' | 'mismatch'; text: string; factor?: number } | null {
  const r = unitRelation(from, to)
  if (r.kind === 'convert') { const f = Number(r.factor.toPrecision(6)); return { kind: 'convert', factor: r.factor, text: `단위가 달라요(${from} → ${to}): 값은 그대로 넘어가요(자동으로 바꾸지 않음) — 맞추려면 사이에 식 노드 x * ${f}` } }
  if (r.kind === 'mismatch') return { kind: 'mismatch', text: `단위의 차원이 달라요(${from} → ${to}) — 이 연결은 실행되지 않아요(사이에 Mapping으로 뜻을 정해 주세요)` }
  return null
}
