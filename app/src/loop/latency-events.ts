/**
 * I119-A(GitHub #119 A절, 사용자 요청 2026-11-21) — 지연을 **같은 사건**으로 이어서 잰다.
 * 이슈 원문: "사건 ID와 작품 세대, 목표 틱, 앱/경로를 기준으로 입력 또는 예약 → 호스트 송신 → 외부 앱 수신·적용 → 외부 계산 완료 → 결과 표시를
 * 가능한 구간까지 짝짓는다. 앱이 준 시각에는 원래 시계를 함께 담는다." · "`송신`, `수신`, `실제 적용`, `결과 관찰`의 증거를 구분한다." ·
 * "시계 변환 근거가 없으면 구간 지연을 모름으로 남긴다."
 *
 * 기존 latency.ts(CW-403: 시계 이름이 붙은 시각 · 같은 시계끼리만 빼기 · 근거 등급)를 그대로 따른다. 여기 더하는 것:
 *  - 사건 장부(EventLedger): 사건 하나에 단계 표시(Mark)를 모음 — 같은 단계가 두 번 오면 중복으로 세고, 모르는 사건의 표시는 고아로 셈,
 *    끝 단계가 제때 안 오면 누락으로 셈(이슈 "이벤트 누락·중복 수").
 *  - 두 시계의 어긋남: 요청·답 한 쌍의 네 시각(NTP 방식 t0·t1·t2·t3)으로 어긋남과 **오차 한계(±RTT/2)**를 냄. 오차가 가장 작은 쌍을 씀(NTP clock filter).
 *    이것은 **추정**이다 — 다른 시계 구간은 'estimated ±오차', 같은 시계 구간만 'measured'. 어긋남 근거가 없으면 'unknown'(빼지 않음).
 *  - 통계: p50/p95(가장 가까운 순위) · 지터(이웃 표본 차이의 평균 절댓값 — RFC 3550의 평활 전 값) · 최소·최대.
 * 이 파일은 시각을 **만들지 않는다**: 표시는 실제로 잰 곳(앱 performance.now · 사이드카 perf_counter · 소리 표본 번호)이 넣는다.
 */

export type Stage = 'input' | 'send' | 'recv' | 'applied' | 'done' | 'shown'
export const STAGES: readonly Stage[] = ['input', 'send', 'recv', 'applied', 'done', 'shown']
export const STAGE_LABEL: Record<Stage, string> = { input: '입력·예약', send: '호스트 송신', recv: '외부 수신', applied: '외부 적용', done: '외부 계산 완료', shown: '결과 표시·관찰' }
/**
 * 증거 등급(이슈 "송신·수신·실제 적용·결과 관찰을 구분"):
 *  sent = 우리가 보냈음(UDP 송신 성공 포함 — 받았다는 뜻 아님) · received = 받는 쪽이 받았다고 시각을 줌 ·
 *  applied = 받는 쪽이 적용했다고 말함 · readback = 적용 뒤 실제 대상 값을 되읽어 같음 · observed = 결과(표본·메시·마커)에서 변화를 봄
 */
export type Evidence = 'sent' | 'received' | 'applied' | 'readback' | 'observed'
/** 시각 하나: 어느 시계의 몇 ms인지(시계 이름을 늘 같이 — 다른 시계 숫자를 그대로 빼지 않음) */
export interface Mark { stage: Stage; clock: string; ms: number; evidence: Evidence; note?: string }
export interface EventKey { id: string; gen: string; route: string; tick?: number }
export interface LedgerEvent extends EventKey { marks: Mark[]; openedAt: number; closed: boolean }

/** 두 시계 사이 어긋남: to = from + offsetMs (± errMs) */
export interface Offset { from: string; to: string; offsetMs: number; errMs: number; samples: number }

/**
 * NTP 네 시각(ms): t0 = 호스트가 보냄(from 시계) · t1 = 바깥이 받음(to) · t2 = 바깥이 답 보냄(to) · t3 = 호스트가 답 받음(from).
 * 어긋남 = ((t1−t0)+(t2−t3))/2 · 오차 한계 = ((t3−t0)−(t2−t1))/2 = 오가는 길에 쓴 시간의 절반(가는 길·오는 길이 얼마나 다른지 모르므로).
 */
export function ntpSample(t0: number, t1: number, t2: number, t3: number): { offsetMs: number; errMs: number } | null {
  if (![t0, t1, t2, t3].every(Number.isFinite) || t3 < t0 || t2 < t1) return null
  const rtt = (t3 - t0) - (t2 - t1)
  if (rtt < 0) return null
  return { offsetMs: ((t1 - t0) + (t2 - t3)) / 2, errMs: rtt / 2 }
}

/** 표본 여럿 중 오차가 가장 작은 것(최근 max개) — 길이 붐빌 때의 큰 왕복이 어긋남을 흔들지 않게 */
export class OffsetFilter {
  private xs: { offsetMs: number; errMs: number }[] = []
  readonly from: string
  readonly to: string
  private readonly max: number
  constructor(from: string, to: string, max = 32) { this.from = from; this.to = to; this.max = max }
  add(t0: number, t1: number, t2: number, t3: number): boolean {
    const s = ntpSample(t0, t1, t2, t3); if (!s) return false
    this.xs.push(s); if (this.xs.length > this.max) this.xs.shift(); return true
  }
  /** 시계가 끊김(다시 시작) — 옛 표본은 버림 */
  reset() { this.xs = [] }
  best(): Offset | null {
    if (!this.xs.length) return null
    const b = this.xs.reduce((a, x) => (x.errMs < a.errMs ? x : a))
    return { from: this.from, to: this.to, offsetMs: b.offsetMs, errMs: b.errMs, samples: this.xs.length }
  }
}

export type Grade = 'measured' | 'estimated' | 'unknown'
export interface Span { from: Stage; to: Stage; ms: number | null; grade: Grade; errMs: number; evidence: Evidence; why?: string }

/** 시각을 to 시계로: 같은 시계면 그대로(오차 0), 어긋남이 있으면 옮기고 그 오차, 없으면 null */
function onClock(m: Mark, to: string, offsets: readonly Offset[]): { ms: number; errMs: number } | null {
  if (m.clock === to) return { ms: m.ms, errMs: 0 }
  for (const o of offsets) {
    if (o.from === m.clock && o.to === to) return { ms: m.ms + o.offsetMs, errMs: o.errMs }
    if (o.to === m.clock && o.from === to) return { ms: m.ms - o.offsetMs, errMs: o.errMs }
  }
  return null
}

/** 사건의 이웃한(있는) 단계 사이 구간. 단계 차례는 STAGES — 빠진 단계는 건너뛰고 다음 있는 단계와 잇는다(지어 넣지 않음) */
export function spans(marks: readonly Mark[], offsets: readonly Offset[] = []): Span[] {
  const first = new Map<Stage, Mark>()
  for (const m of marks) if (!first.has(m.stage)) first.set(m.stage, m)
  const present = STAGES.filter((s) => first.has(s))
  const out: Span[] = []
  for (let i = 1; i < present.length; i++) out.push(span(first.get(present[i - 1]!)!, first.get(present[i]!)!, offsets))
  return out
}
export function span(a: Mark, b: Mark, offsets: readonly Offset[] = []): Span {
  const base = { from: a.stage, to: b.stage, evidence: b.evidence }
  if (a.clock === b.clock) return { ...base, ms: b.ms - a.ms, grade: 'measured', errMs: 0 }
  const a2 = onClock(a, b.clock, offsets)
  if (!a2) return { ...base, ms: null, grade: 'unknown', errMs: 0, why: `${a.clock}와 ${b.clock}를 같이 잰 근거가 없어 모름` }
  return { ...base, ms: b.ms - a2.ms, grade: 'estimated', errMs: a2.errMs, why: `${a.clock}→${b.clock} 어긋남 추정(±${a2.errMs.toFixed(2)} ms)` }
}
/** 처음 단계 → 마지막 단계 전체(같은 시계면 실측) */
export function endToEnd(marks: readonly Mark[], offsets: readonly Offset[] = []): Span | null {
  const present = STAGES.filter((s) => marks.some((m) => m.stage === s))
  if (present.length < 2) return null
  const at = (s: Stage) => marks.find((m) => m.stage === s)!
  return span(at(present[0]!), at(present[present.length - 1]!), offsets)
}

/** 사건 장부 — 짝짓기·중복·고아·누락 */
export class EventLedger {
  private events = new Map<string, LedgerEvent>()
  duplicates = 0
  orphans = 0
  missing = 0
  private readonly finalStage: Stage
  private readonly cap: number
  constructor(finalStage: Stage = 'done', cap = 4096) { this.finalStage = finalStage; this.cap = cap }
  private k(gen: string, id: string) { return `${gen}\u0000${id}` }
  begin(key: EventKey, first: Mark): LedgerEvent | null {
    const k = this.k(key.gen, key.id)
    if (this.events.has(k)) { this.duplicates++; return null }
    const e: LedgerEvent = { ...key, marks: [first], openedAt: first.ms, closed: first.stage === this.finalStage }
    this.events.set(k, e)
    if (this.events.size > this.cap) { const oldest = this.events.keys().next().value; if (oldest !== undefined) this.events.delete(oldest) }
    return e
  }
  /** 다른 세대(작품이 바뀐 뒤)의 표시는 고아 — 옛 사건에 붙이지 않음 */
  mark(gen: string, id: string, m: Mark): boolean {
    const e = this.events.get(this.k(gen, id))
    if (!e) { this.orphans++; return false }
    if (e.marks.some((x) => x.stage === m.stage)) { this.duplicates++; return false }
    e.marks.push(m)
    if (m.stage === this.finalStage) e.closed = true
    return true
  }
  /** 열린 지 timeoutMs 넘도록 끝 단계가 안 온 사건 = 누락(한 번만 셈 · 닫힌 것으로 표시) */
  expire(nowMs: number, timeoutMs: number): number {
    let n = 0
    for (const e of this.events.values()) if (!e.closed && nowMs - e.openedAt > timeoutMs) { e.closed = true; n++ }
    this.missing += n
    return n
  }
  get(gen: string, id: string) { return this.events.get(this.k(gen, id)) }
  list(): LedgerEvent[] { return [...this.events.values()] }
}

export interface Stats { n: number; p50: number | null; p95: number | null; jitter: number | null; min: number | null; max: number | null }
/** 가장 가까운 순위 백분위(표본에 있는 값만 냄 — 사이를 지어내지 않음) */
export function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null
  const r = Math.max(1, Math.ceil((p / 100) * sorted.length))
  return sorted[Math.min(sorted.length, r) - 1]!
}
export function stats(values: readonly number[]): Stats {
  const xs = values.filter(Number.isFinite)
  if (!xs.length) return { n: 0, p50: null, p95: null, jitter: null, min: null, max: null }
  const s = [...xs].sort((a, b) => a - b)
  let j = 0
  for (let i = 1; i < xs.length; i++) j += Math.abs(xs[i]! - xs[i - 1]!)
  return { n: xs.length, p50: percentile(s, 50), p95: percentile(s, 95), jitter: xs.length > 1 ? j / (xs.length - 1) : null, min: s[0]!, max: s[s.length - 1]! }
}

/** 사람이 읽는 한 줄: 실측·추정(±)·모름을 섞지 않고 말함 */
export function spanText(s: Span): string {
  const name = `${STAGE_LABEL[s.from]} → ${STAGE_LABEL[s.to]}`
  if (s.grade === 'unknown' || s.ms === null) return `${name}: 모름(${s.why ?? '시계 근거 없음'})`
  return `${name}: ${s.ms.toFixed(2)} ms ${s.grade === 'measured' ? '실측' : `추정 ±${s.errMs.toFixed(2)} ms`} · 증거 ${s.evidence}`
}
