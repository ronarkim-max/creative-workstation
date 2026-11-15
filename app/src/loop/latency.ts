/**
 * CW-403 지연 계측 체계 — 시계가 다른 시각을 잘못 빼지 않고, 부품별 지연과 최종 지각 지연(perceptual latency)을 나눈다.
 *
 * 원문(마스터 플랜 CW-403): "같은 시계/다른 시계의 시간차를 잘못 빼지 않고 부품별 delay와 최종 perceptual latency를 분리한다."
 * - 시각(Stamp)은 늘 자기 시계 이름을 가진다: 'audio'(AudioContext.currentTime) · 'app'(performance.now, 초) · 'ext:<이름>'(TD·Blender·Max 같은 바깥 앱이 보낸 시각).
 * - 같은 시계끼리만 뺀다(elapsed). 다른 시계는 두 시계를 같은 순간에 읽은 짝(ClockMap — 예: AudioContext.getOutputTimestamp)이 있을 때만 옮겨서 뺀다.
 * - 부품마다 근거를 붙인다: 'design'(코드가 정한 값 — 정확) · 'reported'(브라우저·장치가 알려 준 값 — 실측 아님) · 'measured'(실제로 잰 값) · 'unknown'(아직 모름).
 * - 지각 지연 = 아는 부품의 합 + 모르는 부품 목록. 모든 부품이 measured일 때만 "실측"이라 하고, 아니면 "추정"이라 말한다(지어내지 않음).
 */

export type Clock = 'audio' | 'app' | `ext:${string}`
export interface Stamp { clock: Clock; t: number }
/** 두 시계를 같은 순간에 읽은 짝(초) — 예: getOutputTimestamp의 contextTime ↔ performanceTime/1000 */
export interface ClockMap { a: Clock; b: Clock; at: [number, number] }

/** b − a(초). 시계가 다르면 null — 다른 시계 시각을 그냥 빼면 시계 원점 차이가 지연처럼 보인다 */
export function elapsed(a: Stamp, b: Stamp): number | null {
  return a.clock === b.clock ? b.t - a.t : null
}

/** 다른 시계로 옮김: 그 두 시계의 짝이 있을 때만(속도는 같다고 봄 — 짝이 오래되면 표류가 생기니 짝은 자주 다시 읽음) */
export function toClock(s: Stamp, to: Clock, maps: readonly ClockMap[] = []): Stamp | null {
  if (s.clock === to) return s
  for (const m of maps) {
    if (m.a === s.clock && m.b === to) return { clock: to, t: s.t - m.at[0] + m.at[1] }
    if (m.b === s.clock && m.a === to) return { clock: to, t: s.t - m.at[1] + m.at[0] }
  }
  return null
}

/** 시계가 달라도 짝이 있으면 옮겨서 뺌, 없으면 null(“모름”) */
export function elapsedAcross(a: Stamp, b: Stamp, maps: readonly ClockMap[] = []): number | null {
  const a2 = toClock(a, b.clock, maps)
  return a2 ? b.t - a2.t : null
}

export type Basis = 'design' | 'reported' | 'measured' | 'unknown'
export interface LatencyPart { id: string; label: string; seconds: number | null; basis: Basis; note?: string }
export interface LatencyBudget {
  parts: LatencyPart[]
  /** 아는 부품의 합(초) */
  known: number
  /** 값을 모르는 부품(지각 지연에 더 붙을 수 있음) */
  missing: string[]
  /** 지각 지연: 모든 부품이 measured면 'measured', 하나라도 모르거나 보고·설계값이면 'estimate' */
  perceptual: { seconds: number; basis: 'measured' | 'estimate'; lowerBound: boolean }
}

export function budget(parts: readonly LatencyPart[]): LatencyBudget {
  let known = 0
  const missing: string[] = []
  for (const p of parts) {
    if (p.seconds === null || p.basis === 'unknown') missing.push(p.label)
    else known += p.seconds
  }
  const allMeasured = parts.length > 0 && parts.every((p) => p.basis === 'measured' && p.seconds !== null)
  return { parts: [...parts], known, missing, perceptual: { seconds: known, basis: allMeasured ? 'measured' : 'estimate', lowerBound: missing.length > 0 } }
}

/**
 * 음악 소리 길의 부품(MUSIC-PRO 뒤):
 * 계획(소리 스레드 안 — 메인 왕복 없음) → 처리(마스터 리미터 미리 보기) → 처리기 블록 한 개 → 브라우저 출력 버퍼(baseLatency) → 장치 출력(outputLatency) → 실제 귀까지(스피커·공기 — 모름).
 */
export function musicLatencyParts(o: { sampleRate: number; quantum: number; limiterFrames: number; baseLatency?: number; outputLatency?: number; measuredRoundTrip?: number }): LatencyPart[] {
  const sr = o.sampleRate > 0 ? o.sampleRate : 48000
  const rep = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : null)
  const base = rep(o.baseLatency), out = rep(o.outputLatency)
  return [
    { id: 'plan', label: '계획', seconds: 0, basis: 'design', note: '시퀀서 시계가 소리 스레드 안(메인 왕복 없음)' },
    { id: 'master', label: '마스터 리미터', seconds: o.limiterFrames / sr, basis: 'design', note: o.limiterFrames ? '미리 보기만큼 늦게 들림(WAV는 그만큼 앞을 잘라 맞춤)' : '리미터 끔 — 지연 없음' },
    { id: 'block', label: '처리기 블록', seconds: o.quantum / sr, basis: 'design', note: `${o.quantum}프레임 한 블록` },
    { id: 'base', label: '브라우저 버퍼', seconds: base, basis: base === null ? 'unknown' : 'reported', note: 'AudioContext.baseLatency(브라우저가 알려 준 값 — 실측 아님)' },
    { id: 'output', label: '장치 출력', seconds: out, basis: out === null ? 'unknown' : 'reported', note: 'AudioContext.outputLatency(브라우저가 알려 준 값 — 실측 아님)' },
    { id: 'acoustic', label: '실제 귀까지(장치 왕복 실측)', seconds: rep(o.measuredRoundTrip), basis: rep(o.measuredRoundTrip) === null ? 'unknown' : 'measured', note: '마이크로 되받아 잰 왕복 — 실기기에서만' },
  ]
}

export function fmtMs(s: number | null): string { return s === null ? '모름' : `${(s * 1000).toFixed(s < 0.01 ? 2 : 1)} ms` }

export function budgetText(b: LatencyBudget): string {
  const parts = b.parts.filter((p) => p.seconds !== null && (p.seconds !== 0 || p.basis !== 'design')).map((p) => `${p.label} ${fmtMs(p.seconds)}${p.basis === 'reported' ? '(보고)' : p.basis === 'measured' ? '(실측)' : ''}`).join(' + ')
  return `지연 ${b.perceptual.basis === 'measured' ? '실측' : '추정'} ${b.perceptual.lowerBound ? '≥ ' : ''}${fmtMs(b.perceptual.seconds)} = ${parts}${b.missing.length ? ` · 모름: ${b.missing.join('·')}` : ''}`
}
