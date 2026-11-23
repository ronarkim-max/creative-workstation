/**
 * AUDIO-KIT-01(2026-11-17, 사용자 11-17 07:59 "나머지 r4 작업 병렬로 … r4를 끝내는걸 목표로") — 실제 오디오 장치 실측의 **계산**(순수 함수).
 * 앱 안 '오디오 장치 측정'(app/audio-probe-run.ts)이 실제 AudioContext·처리기에서 모은 숫자를 여기서 요약하고,
 * 판정기(tools/audio-verdict.ts)가 그 요약을 R4 원문 조건(CW-108·401·402·403·404·406·407·PD-12)과 대조한다.
 * 정직: 이 파일은 받은 숫자만 요약한다. 귀로 들은 것·장치를 뽑고 꽂은 것은 사람 칸(NEEDS-MANUAL)이다.
 */

/** getOutputTimestamp 짝(초): 같은 순간의 소리 시계(contextTime)와 앱 시계(performanceTime/1000) */
export interface TsPair { ctx: number; perf: number }

const median = (xs: readonly number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]! }
const pct = (xs: readonly number[], q: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1)))]! }
const r3 = (x: number) => Math.round(x * 1000) / 1000

/**
 * 두 시계의 표류(CW-403): perf = a + b·ctx 직선 맞춤 → (b − 1)·1e6 = ppm, 남은 오차의 최댓값 = 흔들림(ms).
 * 짝이 2개 미만이거나 소리 시계가 안 움직이면 null(모름 — 0이라 하지 않음).
 */
export function clockDrift(pairs: readonly TsPair[]): { n: number; ppm: number | null; jitterMs: number | null; spanS: number } {
  const p = pairs.filter((x) => Number.isFinite(x.ctx) && Number.isFinite(x.perf) && x.ctx > 0)
  const n = p.length
  if (n < 2) return { n, ppm: null, jitterMs: null, spanS: 0 }
  const mx = p.reduce((s, x) => s + x.ctx, 0) / n, my = p.reduce((s, x) => s + x.perf, 0) / n
  let sxx = 0, sxy = 0
  for (const x of p) { sxx += (x.ctx - mx) ** 2; sxy += (x.ctx - mx) * (x.perf - my) }
  const spanS = p[n - 1]!.ctx - p[0]!.ctx
  if (sxx <= 0 || spanS <= 0) return { n, ppm: null, jitterMs: null, spanS }
  const b = sxy / sxx, a = my - b * mx
  let worst = 0
  for (const x of p) worst = Math.max(worst, Math.abs(x.perf - (a + b * x.ctx)))
  return { n, ppm: r3((b - 1) * 1e6), jitterMs: r3(worst * 1000), spanS: r3(spanS) }
}

/** 상태 줄 한 번 읽은 것(초 단위 시각 t) */
export interface HealthSample { t: number; missed: number; late: number; overflow: number; jumps: number; policy: string; heapMB: number | null; sampleMB: number }

/** 재생 동안의 부하·메모리(CW-108): 놓침 등은 처음 대비 늘어난 수, 메모리는 기울기(MB/분 — 최소제곱) */
export function loadSummary(s: readonly HealthSample[]) {
  if (!s.length) return { n: 0, seconds: 0, missed: 0, late: 0, overflow: 0, jumps: 0, policies: [] as string[], heapStartMB: null as number | null, heapEndMB: null as number | null, heapPeakMB: null as number | null, heapSlopeMBperMin: null as number | null, sampleMB: 0 }
  const a = s[0]!, z = s[s.length - 1]!
  const policies = [...new Set(s.map((x) => x.policy))]
  const h = s.filter((x) => x.heapMB !== null) as (HealthSample & { heapMB: number })[]
  let slope: number | null = null
  if (h.length >= 3 && h[h.length - 1]!.t > h[0]!.t) {
    const mx = h.reduce((q, x) => q + x.t, 0) / h.length, my = h.reduce((q, x) => q + x.heapMB, 0) / h.length
    let sxx = 0, sxy = 0
    for (const x of h) { sxx += (x.t - mx) ** 2; sxy += (x.t - mx) * (x.heapMB - my) }
    slope = sxx > 0 ? r3((sxy / sxx) * 60) : null
  }
  return {
    n: s.length, seconds: r3(z.t - a.t),
    missed: z.missed - a.missed, late: z.late - a.late, overflow: z.overflow - a.overflow, jumps: z.jumps - a.jumps,
    policies,
    heapStartMB: h.length ? r3(h[0]!.heapMB) : null, heapEndMB: h.length ? r3(h[h.length - 1]!.heapMB) : null,
    heapPeakMB: h.length ? r3(Math.max(...h.map((x) => x.heapMB))) : null, heapSlopeMBperMin: slope, sampleMB: r3(z.sampleMB),
  }
}

/**
 * 화면 바퀴 간격(ms) — 결과 기록(소리 포착 CW-407)은 바퀴마다 한 칸이라, 바퀴가 빠진 자리가 곧 포착 빠짐이다.
 * 0.25초 이하 빠짐도 센다(over50 · over100) — 기록 계산이 못 보던 짧은 빠짐(R4_TALLY CW-407 남은 것).
 */
export function frameGaps(times: readonly number[]) {
  const d: number[] = []
  for (let i = 1; i < times.length; i++) d.push(times[i]! - times[i - 1]!)
  return { n: d.length, p50: r3(median(d)), p95: r3(pct(d, 0.95)), max: r3(d.length ? Math.max(...d) : 0), over50: d.filter((x) => x > 50).length, over100: d.filter((x) => x > 100).length, over250: d.filter((x) => x > 250).length }
}

/** 처리기가 알려 준 적용(목표 프레임 ↔ 실제 프레임) — 샘플 정확이면 차이 0(CW-402·PD-12) */
export function appliedExactness(applied: readonly { target: number; actual: number }[]) {
  let exact = 0, maxDiff = 0
  for (const a of applied) { const d = Math.abs(a.actual - a.target); if (d === 0) exact++; maxDiff = Math.max(maxDiff, d) }
  return { n: applied.length, exact, maxDiff }
}

/** 폭주(CW-401): 보낸 갱신 수·걸린 시간·마지막 값이 닿았나·그동안 화면 최대 멈춤·소리 놓침 증가 */
export function floodSummary(o: { sent: number; ms: number; finalExpected: number; finalSeen: number | null; uiGaps: readonly number[]; missedDelta: number; lateDelta: number }) {
  const g = frameGaps(o.uiGaps)
  return { sent: o.sent, ms: r3(o.ms), perSecond: o.ms > 0 ? Math.round((o.sent / o.ms) * 1000) : 0, lastReached: o.finalSeen === o.finalExpected, uiMaxGapMs: g.max, missedDelta: o.missedDelta, lateDelta: o.lateDelta }
}

/** 장치 목록을 개수로만(이름·ID는 개인 정보일 수 있어 남기지 않음) */
export function deviceCounts(list: readonly { kind: string }[]): Record<string, number> {
  const c: Record<string, number> = {}
  for (const d of list) c[d.kind] = (c[d.kind] ?? 0) + 1
  return c
}
