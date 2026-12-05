/** PERF-MAP-01 통계 — 표본(ms)에서 평균·중앙·p95·p99·최대. 측정 원자료는 그대로 JSON에 남긴다(요약만 믿지 않게). */
export interface Stat { n: number; mean: number; p50: number; p95: number; p99: number; max: number; min: number }
const q = (s: number[], p: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]!
export function stat(xs: number[]): Stat {
  const s = [...xs].sort((a, b) => a - b), r = (v: number) => Math.round(v * 1e4) / 1e4
  return { n: s.length, mean: r(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)), p50: r(q(s, 0.5)), p95: r(q(s, 0.95)), p99: r(q(s, 0.99)), max: r(s[s.length - 1] ?? 0), min: r(s[0] ?? 0) }
}
export const gc = () => (globalThis as { gc?: () => void }).gc?.()
export interface Sampled { times: number[]; heapDeltaMB: number; rssMB: number }
/** warm번 데운 뒤 reps번: 한 번마다 걸린 ms. 앞뒤 heap 차이(gc 뒤) */
export function sample(fn: (i: number) => void, reps: number, warm = 3): Sampled {
  for (let i = 0; i < warm; i++) fn(-1 - i)
  gc(); const h0 = process.memoryUsage().heapUsed
  const times = new Array<number>(reps)
  for (let i = 0; i < reps; i++) { const a = performance.now(); fn(i); times[i] = performance.now() - a }
  gc(); const m = process.memoryUsage()
  return { times, heapDeltaMB: Math.round((m.heapUsed - h0) / 1e4) / 100, rssMB: Math.round(m.rss / 1e4) / 100 }
}
