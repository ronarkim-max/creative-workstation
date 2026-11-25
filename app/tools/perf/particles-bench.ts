/**
 * RUST-PART-01 ③ 벤치: 입자 한 단계 — JS ParticleSim(V8) ↔ Rust 판(**네이티브 x86_64**, fdlibm 삼각 = 차등 시험과 같은 코드).
 *   cd app && node --expose-gc tools/perf/particles-bench.ts [--rounds 5] [--out <json>]
 * 같은 VM에서 다른 일이 돌 수 있으므로 JS·Rust를 **번갈아**(라운드마다 둘 다) 재고 라운드별 부하(loadavg)를 함께 적는다.
 * 주의: 제품 대상은 wasm(브라우저·Electron 화면)이다. wasm 빌드가 막힌 동안(BLOCKED: wasm32 표준 라이브러리 내려받기 거절) 이 표는 **네이티브 상한 추정**일 뿐 wasm 결과가 아니다.
 */
import { spawnSync } from 'node:child_process'
import { loadavg, cpus } from 'node:os'
import { writeFileSync } from 'node:fs'
import { ParticleSim } from '../../src/loop/particles.ts'
import { ParticleSimJsOpt } from './particles-js-opt.ts'
import { stat } from './stats.ts'

const CLI = new URL('../../../engine/rust-particles/target/release/particles-cli', import.meta.url).pathname
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
const ROUNDS = Number(arg('--rounds') ?? 5), WARM = 30, REPS = 200
const configs = [
  { name: 'n=300 기본', n: 300, attract: 0, lag: 0, radius: 1 },
  { name: 'n=2000 기본', n: 2000, attract: 0, lag: 0, radius: 1 },
  { name: 'n=1000 radius3·attract·lag4', n: 1000, attract: 0.3, lag: 4, radius: 3 },
  { name: 'n=2000 radius3·attract·lag4', n: 2000, attract: 0.3, lag: 4, radius: 3 },
]
function jsRun(c: (typeof configs)[number], Sim: typeof ParticleSim = ParticleSim): number[] {
  const s = new Sim(c.n, 11), st = { speed: 1, coupling: 0.3, noise: 0.4, attract: c.attract, lag: c.lag, radius: c.radius }
  for (let i = 0; i < WARM; i++) s.step(1 / 60, st, 0.5)
  ;(globalThis as { gc?: () => void }).gc?.()
  const ts: number[] = []
  for (let i = 0; i < REPS; i++) { const a = performance.now(); s.step(1 / 60, st, 0.5); ts.push(performance.now() - a) }
  return ts
}
function rsRun(c: (typeof configs)[number]): number[] {
  const r = spawnSync(CLI, ['bench', c.n, WARM, c.attract, c.lag, c.radius, REPS].map(String))
  if (r.status !== 0) throw new Error(String(r.stderr))
  return String(r.stdout).trim().split('\n').map(Number)
}
const out: { config: string; round: number; load1: number; js: ReturnType<typeof stat>; jsopt: ReturnType<typeof stat>; rs: ReturnType<typeof stat> }[] = []
for (let round = 0; round < ROUNDS; round++) for (const c of configs) {
  // 차례도 라운드마다 돌림(먼저 도는 쪽의 이득·손해를 없앰)
  const order = [['js', () => jsRun(c)], ['jsopt', () => jsRun(c, ParticleSimJsOpt)], ['rs', () => rsRun(c)]] as const
  const got: Record<string, ReturnType<typeof stat>> = {}
  for (let k = 0; k < 3; k++) { const [name, run] = order[(k + round) % 3]!; got[name] = stat(run()) }
  const { js, jsopt, rs } = got as { js: ReturnType<typeof stat>; jsopt: ReturnType<typeof stat>; rs: ReturnType<typeof stat> }
  out.push({ config: c.name, round, load1: Math.round(loadavg()[0]! * 100) / 100, js, jsopt, rs })
  console.log(`R${round} ${c.name.padEnd(30)} 부하 ${loadavg()[0]!.toFixed(2)} · JS ${js.mean.toFixed(3)}/${js.p95.toFixed(3)}/${js.p99.toFixed(3)} | JS대조군 ${jsopt.mean.toFixed(3)}/${jsopt.p95.toFixed(3)}/${jsopt.p99.toFixed(3)} | Rust ${rs.mean.toFixed(3)}/${rs.p95.toFixed(3)}/${rs.p99.toFixed(3)} ms(평균/p95/p99)`)
}
const summary = configs.map((c) => {
  const r = out.filter((x) => x.config === c.name), med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)]!
  const jm = med(r.map((x) => x.js.mean)), om = med(r.map((x) => x.jsopt.mean)), rm = med(r.map((x) => x.rs.mean)), j95 = med(r.map((x) => x.js.p95)), o95 = med(r.map((x) => x.jsopt.p95)), r95 = med(r.map((x) => x.rs.p95))
  const cut = (v: number, b: number) => Math.round((1 - v / b) * 1000) / 10
  return { config: c.name, jsMean: jm, jsOptMean: om, rsMean: rm, jsP95: j95, jsOptP95: o95, rsP95: r95, jsOptMeanCut: cut(om, jm), rsMeanCut: cut(rm, jm), rsVsJsOpt: cut(rm, om) }
})
console.table(summary)
const file = arg('--out')
if (file) writeFileSync(file, JSON.stringify({ id: 'RUST-PART-01-bench', at: new Date().toISOString(), cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, rounds: ROUNDS, reps: REPS, warm: WARM, target: 'native x86_64 (NOT wasm)', summary, rows: out }, null, 1))
