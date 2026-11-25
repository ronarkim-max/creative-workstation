/**
 * RUST-PART-01 ③ 벤치: 입자 한 단계 — 옛 JS(particles-js-old.ts, Q-RUST-2 전) ↔ 지금 JS ParticleSim(같은 구조) ↔ Rust 판(**네이티브 x86_64**, fdlibm 삼각 = 차등 시험과 같은 코드).
 *   cd app && node --expose-gc tools/perf/particles-bench.ts [--rounds 5] [--out <json>] [--wasm]
 * 같은 VM에서 다른 일이 돌 수 있으므로 JS·Rust를 **번갈아**(라운드마다 둘 다) 재고 라운드별 부하(loadavg)를 함께 적는다.
 * 주의: 제품 대상은 wasm(브라우저·Electron 화면)이다. wasm 빌드가 막힌 동안(BLOCKED: wasm32 표준 라이브러리 내려받기 거절) 이 표는 **네이티브 상한 추정**일 뿐 wasm 결과가 아니다.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadavg, cpus } from 'node:os'
import { readFileSync, writeFileSync } from 'node:fs'
import { ParticleSimRs } from '../../src/loop/particles-rs.ts'
import { ParticleSim } from '../../src/loop/particles.ts'
import { ParticleSimJsOld } from './particles-js-old.ts'
import { stat } from './stats.ts'

const CLI = fileURLToPath(new URL(`../../../engine/rust-particles/target/release/particles-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url)) // Windows(PC 실행)도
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
// --wasm: Rust 판을 네이티브 CLI 대신 wasm(제품과 같은 잇는 곳 ParticleSimRs, 같은 프로세스·같은 V8)으로. 2026-11-25 VM에선 wasm을 못 지어 **아직 돈 적 없음**.
const WASM = process.argv.includes('--wasm') ? fileURLToPath(new URL('../../src/loop/rust/cw_particles.wasm', import.meta.url)) : null
const WA = (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object; Instance: new (m: object, i: object) => { exports: unknown } } }).WebAssembly
const wasmMod = WASM ? new WA.Module(readFileSync(WASM)) : null
function rsRun(c: (typeof configs)[number]): number[] {
  if (wasmMod) {
    const s = new ParticleSimRs(c.n, 11, new WA.Instance(wasmMod, { m: { jcos: Math.cos, jsin: Math.sin, jatan2: Math.atan2 } }).exports as never), st = { speed: 1, coupling: 0.3, noise: 0.4, attract: c.attract, lag: c.lag, radius: c.radius }
    for (let i = 0; i < WARM; i++) s.step(1 / 60, st, 0.5)
    const ts: number[] = []
    for (let i = 0; i < REPS; i++) { const a = performance.now(); s.step(1 / 60, st, 0.5); ts.push(performance.now() - a) }
    return ts
  }
  const r = spawnSync(CLI, ['bench', c.n, WARM, c.attract, c.lag, c.radius, REPS].map(String))
  if (r.status !== 0) throw new Error(String(r.stderr))
  return String(r.stdout).trim().split('\n').map(Number)
}
const out: { config: string; round: number; load1: number; js: ReturnType<typeof stat>; jsold: ReturnType<typeof stat>; rs: ReturnType<typeof stat> }[] = []
for (let round = 0; round < ROUNDS; round++) for (const c of configs) {
  // 차례도 라운드마다 돌림(먼저 도는 쪽의 이득·손해를 없앰)
  const order = [['js', () => jsRun(c)], ['jsold', () => jsRun(c, ParticleSimJsOld)], ['rs', () => rsRun(c)]] as const
  const got: Record<string, ReturnType<typeof stat>> = {}
  for (let k = 0; k < 3; k++) { const [name, run] = order[(k + round) % 3]!; got[name] = stat(run()) }
  const { js, jsold, rs } = got as { js: ReturnType<typeof stat>; jsold: ReturnType<typeof stat>; rs: ReturnType<typeof stat> }
  out.push({ config: c.name, round, load1: Math.round(loadavg()[0]! * 100) / 100, js, jsold, rs })
  console.log(`R${round} ${c.name.padEnd(30)} 부하 ${loadavg()[0]!.toFixed(2)} · JS(지금) ${js.mean.toFixed(3)}/${js.p95.toFixed(3)}/${js.p99.toFixed(3)} | JS옛판 ${jsold.mean.toFixed(3)}/${jsold.p95.toFixed(3)}/${jsold.p99.toFixed(3)} | Rust ${rs.mean.toFixed(3)}/${rs.p95.toFixed(3)}/${rs.p99.toFixed(3)} ms(평균/p95/p99)`)
}
const summary = configs.map((c) => {
  const r = out.filter((x) => x.config === c.name), med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)]!
  const om = med(r.map((x) => x.jsold.mean)), jm = med(r.map((x) => x.js.mean)), rm = med(r.map((x) => x.rs.mean)), o95 = med(r.map((x) => x.jsold.p95)), j95 = med(r.map((x) => x.js.p95)), r95 = med(r.map((x) => x.rs.p95))
  const cut = (v: number, b: number) => Math.round((1 - v / b) * 1000) / 10
  // 기준 = 옛 JS 판(Q-RUST-2 전). js = 지금 제품 JS(같은 구조), rs = Rust 네이티브
  return { config: c.name, oldJsMean: om, jsMean: jm, rsMean: rm, oldJsP95: o95, jsP95: j95, rsP95: r95, jsCut: cut(jm, om), rsCut: cut(rm, om), rsVsJs: cut(rm, jm) }
})
console.table(summary)
const file = arg('--out')
if (file) writeFileSync(file, JSON.stringify({ id: 'RUST-PART-01-bench', at: new Date().toISOString(), cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, rounds: ROUNDS, reps: REPS, warm: WARM, target: wasmMod ? 'wasm (ParticleSimRs, same process)' : 'native x86_64 (NOT wasm)', summary, rows: out }, null, 1))
