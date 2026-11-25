/**
 * SOAK-01(가이드 P0-04 "복잡한 작품을 장시간 구동하며 병목 측정 및 개선 · 메모리 누수·오디오 끊김·UI 멈춤"): 장시간 구동 기록의 판정(순수 계산 — 화면·브라우저 없음).
 * 표본(일정 간격) → 기울기(분당 MB · 분당 DOM 노드, 최소제곱 · 앞 몫 데우기는 뺌) · 오디오 놓침 늘어남 · 긴 일 · 프레임 시간 · 되풀이 수 → 기준 초과 판정.
 * 정직: 짧은 판(기울기를 볼 시간이 모자람)은 메모리 판정을 '모름'으로 둔다(통과라 하지 않음). 힙 값이 GC 뒤 값인지(gc)·정밀한지(precise)도 결과에 적는다.
 */

export interface SoakSample {
  /** 시작부터 초 */
  t: number
  /** JS 힙 사용(바이트) — 없으면 null(브라우저가 안 줌) */
  heap: number | null
  dom: number
  /** 이 표본 간격 안의 긴 일(≥ 50 ms) 수·최대·합(ms) — 강제 GC 시간은 뺌 */
  longN: number; longMax: number; longSum: number
  /** 이 간격 안의 프레임 수·p95·최대(ms) */
  frames: number; frameP95: number; frameMax: number
  /** 오디오 엔진 누적 수(처리기 보고) */
  audio: { missed: number; late: number; overflow: number; jumps: number }
  /** 오디오 처리기 시계가 이 간격에 나아간 몫 ÷ 벽시계(1 = 제때 · 0 = 멈춤) — 보고가 없으면 null */
  audioRate: number | null
  /** 월드 시계 */
  playing: boolean; beat: number
  /** 기록기가 월드 시계를 계속 지켜보며 센 되풀이 누적 수(표본 간격이 구간보다 길어도 맞게) — 없으면 표본 박으로 셈 */
  wraps?: number
  /** 창이 보였나(document.visibilityState) — 숨은 창은 브라우저가 프레임을 줄여 프레임 판정에서 뺌 */
  visible?: boolean
  /** 데스크톱이 더함: 앱 프로세스 전체 작업 메모리(바이트) */
  appMem?: number | null
}

export interface SoakLimits {
  /** JS 힙 기울기 상한(MB/분) */
  heapMbPerMin: number
  /** 앱 프로세스 전체 기울기 상한(MB/분) — 데스크톱에서만 */
  appMbPerMin: number
  /** DOM 노드 기울기 상한(개/분) */
  domPerMin: number
  /** 기울기를 판정할 최소 시간(분, 데우기 뺀 몫) */
  minSlopeMinutes: number
  /** 앞 몫 데우기(초) — 기울기에서 뺌 */
  warmupS: number
  /** 오디오 놓침+늦음+넘침+건너뜀 늘어남 상한(전체) */
  audioDrops: number
  /** 오디오 시계 비율 하한(간격마다) */
  audioRateMin: number
  /** 긴 일 하나 최대(ms) */
  longMaxMs: number
  /** 긴 일이 차지한 시간 몫 상한(0~1) */
  longShare: number
  /** 프레임 시간 p95 상한(ms · 간격들의 가운데 값) */
  frameP95Ms: number
}
/** 기록기 설정(시험 · 데스크톱 CW_SOAK 같은 모양) */
export interface SoakConfig { minutes: number; intervalS: number; play?: boolean; delayS?: number; label?: string; limits?: Partial<SoakLimits> }
export const SOAK_LIMITS: SoakLimits = { heapMbPerMin: 1, appMbPerMin: 4, domPerMin: 30, minSlopeMinutes: 1.5, warmupS: 30, audioDrops: 0, audioRateMin: 0.9, longMaxMs: 1000, longShare: 0.1, frameP95Ms: 50 }

export type Verdict = 'ok' | 'over' | 'unknown'
export interface SoakCheck { name: string; value: number | null; limit: number; verdict: Verdict; note?: string }
export interface SoakResult {
  minutes: number; samples: number
  heap: { startMb: number | null; endMb: number | null; peakMb: number | null; slopeMbPerMin: number | null; gc: boolean; precise: boolean }
  appMem: { startMb: number | null; endMb: number | null; slopeMbPerMin: number | null }
  dom: { start: number; end: number; peak: number; slopePerMin: number | null }
  long: { count: number; maxMs: number; sumMs: number; share: number }
  frames: { count: number; p95MedianMs: number | null; p95WorstMs: number | null; maxMs: number | null }
  audio: { missed: number; late: number; overflow: number; jumps: number; rateMin: number | null }
  world: { playingShare: number; wraps: number; stopped: number }
  checks: SoakCheck[]
  /** over가 하나라도 있으면 false · unknown만 있으면 null(모름) · 다 ok면 true */
  pass: boolean | null
}

const MB = 1024 * 1024
const r2 = (x: number) => Math.round(x * 100) / 100

/** 최소제곱 기울기(y/초) — 점이 둘 미만이거나 t가 다 같으면 null */
export function slope(points: readonly { t: number; y: number }[]): number | null {
  const n = points.length
  if (n < 2) return null
  let st = 0, sy = 0
  for (const p of points) { st += p.t; sy += p.y }
  const mt = st / n, my = sy / n
  let num = 0, den = 0
  for (const p of points) { num += (p.t - mt) * (p.y - my); den += (p.t - mt) ** 2 }
  return den > 0 ? num / den : null
}

export function percentile(xs: readonly number[], q: number): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1))]!
}

/** 되풀이 수: 기록기 누적 수가 있으면 그것 · 없으면 재생 중인 표본끼리 박이 뒤로 가면 한 번(옮기기·되풀이 모두 — 이 시험에서는 사람이 안 옮김) */
export function countWraps(samples: readonly SoakSample[]): number {
  const a = samples[0]?.wraps, b = samples.at(-1)?.wraps
  if (typeof a === 'number' && typeof b === 'number') return b - a
  let n = 0
  for (let i = 1; i < samples.length; i++) if (samples[i]!.playing && samples[i - 1]!.playing && samples[i]!.beat < samples[i - 1]!.beat - 1e-6) n++
  return n
}

export function analyzeSoak(samples: readonly SoakSample[], opts: { limits?: Partial<SoakLimits>; gc?: boolean; precise?: boolean; intervalS?: number } = {}): SoakResult {
  const L = { ...SOAK_LIMITS, ...opts.limits }
  const first = samples[0], last = samples.at(-1)
  const minutes = first && last ? (last.t - first.t) / 60 : 0
  const body = samples.filter((s) => first && s.t - first.t >= L.warmupS)
  const bodyMin = body.length >= 2 ? (body.at(-1)!.t - body[0]!.t) / 60 : 0
  const enough = bodyMin >= L.minSlopeMinutes
  const heaps = samples.map((s) => s.heap).filter((h): h is number => h !== null)
  const heapSlope = slope(body.filter((s) => s.heap !== null).map((s) => ({ t: s.t, y: s.heap! / MB })))
  const apps = samples.map((s) => s.appMem).filter((h): h is number => typeof h === 'number')
  const appSlope = slope(body.filter((s) => typeof s.appMem === 'number').map((s) => ({ t: s.t, y: s.appMem! / MB })))
  const domSlope = slope(body.map((s) => ({ t: s.t, y: s.dom })))
  const longCount = samples.reduce((a, s) => a + s.longN, 0), longSum = samples.reduce((a, s) => a + s.longSum, 0)
  const longMax = Math.max(0, ...samples.map((s) => s.longMax))
  const wallMs = Math.max(1, minutes * 60000 + (opts.intervalS ?? 0) * 1000)
  const p95s = samples.filter((s) => s.frames > 0 && s.visible !== false).map((s) => s.frameP95)
  const a0 = first?.audio ?? { missed: 0, late: 0, overflow: 0, jumps: 0 }, a1 = last?.audio ?? a0
  const audio = { missed: a1.missed - a0.missed, late: a1.late - a0.late, overflow: a1.overflow - a0.overflow, jumps: a1.jumps - a0.jumps }
  const drops = audio.missed + audio.late + audio.overflow + audio.jumps
  // 오디오 시계 비율: 재생 중인 간격만(첫 표본은 앞 간격이 없음)
  const rates = samples.slice(1).filter((s) => s.playing && s.audioRate !== null).map((s) => s.audioRate!)
  const rateMin = rates.length ? Math.min(...rates) : null
  const playingN = samples.filter((s) => s.playing).length
  let stopped = 0
  for (let i = 1; i < samples.length; i++) if (samples[i - 1]!.playing && !samples[i]!.playing) stopped++

  const perMin = (x: number | null) => (x === null ? null : x * 60)
  const slopeCheck = (name: string, v: number | null, limit: number, unit: string): SoakCheck =>
    !enough ? { name, value: v === null ? null : r2(v), limit, verdict: 'unknown', note: `데우기 ${L.warmupS}초를 뺀 ${r2(bodyMin)}분 < ${L.minSlopeMinutes}분 — 기울기를 판정하기엔 짧음` }
      : v === null ? { name, value: null, limit, verdict: 'unknown', note: `${unit} 값이 없음` }
        : { name, value: r2(v), limit, verdict: v > limit ? 'over' : 'ok' }
  const checks: SoakCheck[] = [
    slopeCheck('JS 힙 기울기(MB/분)', perMin(heapSlope), L.heapMbPerMin, '힙'),
    ...(apps.length ? [slopeCheck('앱 프로세스 메모리 기울기(MB/분)', perMin(appSlope), L.appMbPerMin, '프로세스 메모리')] : []),
    slopeCheck('DOM 노드 기울기(개/분)', perMin(domSlope), L.domPerMin, 'DOM'),
    { name: '오디오 놓침·늦음·넘침·건너뜀 늘어남', value: drops, limit: L.audioDrops, verdict: drops > L.audioDrops ? 'over' : 'ok' },
    rateMin === null ? { name: '오디오 시계 비율 최저', value: null, limit: L.audioRateMin, verdict: 'unknown', note: '재생 중 오디오 보고가 없음' }
      : { name: '오디오 시계 비율 최저', value: r2(rateMin), limit: L.audioRateMin, verdict: rateMin < L.audioRateMin ? 'over' : 'ok' },
    { name: '긴 일 최대(ms)', value: Math.round(longMax), limit: L.longMaxMs, verdict: longMax > L.longMaxMs ? 'over' : 'ok' },
    { name: '긴 일 시간 몫', value: r2(longSum / wallMs), limit: L.longShare, verdict: longSum / wallMs > L.longShare ? 'over' : 'ok' },
    p95s.length ? { name: '프레임 시간 p95(ms, 간격 가운데)', value: r2(percentile(p95s, 0.5)!), limit: L.frameP95Ms, verdict: percentile(p95s, 0.5)! > L.frameP95Ms ? 'over' : 'ok' }
      : { name: '프레임 시간 p95(ms, 간격 가운데)', value: null, limit: L.frameP95Ms, verdict: 'unknown', note: '보이는 창의 프레임이 없음(창이 숨었거나 가려짐)' },
    { name: '재생이 저절로 멈춤(횟수)', value: stopped, limit: 0, verdict: stopped > 0 ? 'over' : 'ok' },
  ]
  const over = checks.some((c) => c.verdict === 'over'), unknown = checks.some((c) => c.verdict === 'unknown')
  return {
    minutes: r2(minutes), samples: samples.length,
    heap: { startMb: heaps.length ? r2(heaps[0]! / MB) : null, endMb: heaps.length ? r2(heaps.at(-1)! / MB) : null, peakMb: heaps.length ? r2(Math.max(...heaps) / MB) : null, slopeMbPerMin: heapSlope === null ? null : r2(heapSlope * 60), gc: !!opts.gc, precise: !!opts.precise },
    appMem: { startMb: apps.length ? r2(apps[0]! / MB) : null, endMb: apps.length ? r2(apps.at(-1)! / MB) : null, slopeMbPerMin: appSlope === null ? null : r2(appSlope * 60) },
    dom: { start: first?.dom ?? 0, end: last?.dom ?? 0, peak: Math.max(0, ...samples.map((s) => s.dom)), slopePerMin: domSlope === null ? null : r2(domSlope * 60) },
    long: { count: longCount, maxMs: Math.round(longMax), sumMs: Math.round(longSum), share: r2(longSum / wallMs) },
    frames: { count: samples.reduce((a, s) => a + s.frames, 0), p95MedianMs: p95s.length ? r2(percentile(p95s, 0.5)!) : null, p95WorstMs: p95s.length ? r2(Math.max(...p95s)) : null, maxMs: samples.some((s) => s.frames) ? r2(Math.max(...samples.map((s) => s.frameMax))) : null },
    audio: { ...audio, rateMin: rateMin === null ? null : r2(rateMin) },
    world: { playingShare: samples.length ? r2(playingN / samples.length) : 0, wraps: countWraps(samples), stopped },
    checks,
    pass: over ? false : unknown ? null : true,
  }
}

/** 짧은 표(사람·인계용) */
export function soakTable(r: SoakResult): string {
  const mark = (v: Verdict) => (v === 'ok' ? '통과' : v === 'over' ? '**넘음**' : '모름')
  const rows = r.checks.map((c) => `| ${c.name} | ${c.value ?? '—'} | ${c.limit} | ${mark(c.verdict)}${c.note ? ` (${c.note})` : ''} |`)
  return [
    `SOAK ${r.minutes}분 · 표본 ${r.samples} · 판정 ${r.pass === true ? '통과' : r.pass === false ? '넘음 있음' : '모름 있음'} · 힙 ${r.heap.startMb}→${r.heap.endMb} MB(최대 ${r.heap.peakMb}${r.heap.gc ? ' · GC 뒤' : ''}${r.heap.precise ? '' : ' · 정밀 아님'}) · DOM ${r.dom.start}→${r.dom.end} · 되풀이 ${r.world.wraps}번`,
    '| 항목 | 값 | 기준 | 판정 |', '|---|---|---|---|', ...rows,
  ].join('\n')
}

/** 순수: 프레임 사이 시간 목록 → p95·최대 */
export function frameStats(deltas: readonly number[]): { frames: number; frameP95: number; frameMax: number } {
  if (!deltas.length) return { frames: 0, frameP95: 0, frameMax: 0 }
  const s = [...deltas].sort((a, b) => a - b)
  return { frames: s.length, frameP95: Math.round(s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]! * 10) / 10, frameMax: Math.round(s.at(-1)! * 10) / 10 }
}
/** 순수: 긴 일 목록에서 GC 창과 겹친 것을 뺌 */
export function longOutside(tasks: readonly { s: number; d: number }[], gcWindows: readonly [number, number][]): { longN: number; longMax: number; longSum: number } {
  const xs = tasks.filter((t) => !gcWindows.some(([a, b]) => t.s < b && t.s + t.d > a)).map((t) => t.d)
  return { longN: xs.length, longMax: Math.round(Math.max(0, ...xs)), longSum: Math.round(xs.reduce((a, b) => a + b, 0)) }
}
