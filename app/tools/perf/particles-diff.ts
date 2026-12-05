/**
 * RUST-PART-01 ② 차등 시험(differential) + 성질 기반(fast-check) — JS ParticleSim(뜻의 기준) ↔ Rust 판(engine/rust-particles, 네이티브 + fdlibm 삼각).
 *   (먼저) cd engine/rust-particles && cargo build --release
 *   cd app && node tools/perf/particles-diff.ts [--runs 300] [--seed 42] [--wasm]
 * (같이) tools/perf/particles-js-old.ts(Q-RUST-2 전 JS 판)도 같은 비트인지 — 옛 JS = 새 JS = Rust.
 * 보는 것: 같은 (입자 수·seed·단계 수·dt·설정·바람)에서 a·x·y(f32) 바이트 전부 + t·lastSpeed(f64)가 **비트까지** 같은가.
 * 고정 사례(perf-model.test의 CW-408 지문과 같은 조건) + 무작위 사례(경계 포함: n=10·2000, lag 0~8, radius 1~3, attract −1~1, 큰 noise, 큰 dt, 바람 0~4 밖 값).
 * 제품 wasm 판은 삼각함수를 JS Math에서 가져오므로, 여기서 같으면 남는 차이는 "wasm 실행기 자체"뿐(f64 산술은 IEEE라 같음 — 확인은 wasm 빌드 뒤 BLOCKED).
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fc from 'fast-check'
import { ParticleSim } from '../../src/loop/particles.ts'
import { ParticleSimJsOld } from './particles-js-old.ts'
import { readFileSync, existsSync } from 'node:fs'
import { ParticleSimRs } from '../../src/loop/particles-rs.ts'

const CLI = fileURLToPath(new URL(`../../../engine/rust-particles/target/release/particles-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url)) // Windows(PC 실행)도
const arg = (k: string, d: number) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d }
interface Case { n: number; seed: number; steps: number; dt: number; speed: number; coupling: number; noise: number; attract: number; lag: number; radius: number; force: number | 'cycle17' }

function js(c: Case, Sim: typeof ParticleSim = ParticleSim): Buffer {
  const s = new Sim(c.n, c.seed)
  for (let i = 0; i < c.steps; i++) s.step(c.dt, { speed: c.speed, coupling: c.coupling, noise: c.noise, attract: c.attract, lag: c.lag, radius: c.radius }, c.force === 'cycle17' ? (i % 17) / 8 : c.force)
  const tail = new Float64Array([s.t, s.lastSpeed])
  return Buffer.concat([Buffer.from(s.a.buffer), Buffer.from(s.x.buffer), Buffer.from(s.y.buffer), Buffer.from(tail.buffer)])
}
// --wasm: Rust 판을 네이티브 CLI 대신 **wasm**(app/src/loop/rust/cw_particles.wasm, build-wasm.sh)으로 — 제품과 같은 잇는 곳(ParticleSimRs) 그대로.
// 2026-11-25: wasm을 못 지어(BLOCKED) 이 길은 **아직 한 번도 돌지 않았다**.
const WASM = process.argv.includes('--wasm') ? fileURLToPath(new URL('../../src/loop/rust/cw_particles.wasm', import.meta.url)) : null
if (WASM && !existsSync(WASM)) { console.error(`wasm 파일 없음: ${WASM} — engine/rust-particles/build-wasm.sh 먼저`); process.exit(2) }
const WA = (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object; Instance: new (m: object, i: object) => { exports: unknown } } }).WebAssembly
const wasmMod = WASM ? new WA.Module(readFileSync(WASM)) : null
const WIMPORTS = { m: { jcos: Math.cos, jsin: Math.sin, jatan2: Math.atan2 } }
function rsWasm(c: Case): Buffer {
  const s = new ParticleSimRs(c.n, c.seed, new WA.Instance(wasmMod!, WIMPORTS).exports as never)
  for (let i = 0; i < c.steps; i++) s.step(c.dt, { speed: c.speed, coupling: c.coupling, noise: c.noise, attract: c.attract, lag: c.lag, radius: c.radius }, c.force === 'cycle17' ? (i % 17) / 8 : c.force)
  const tail = new Float64Array([s.t, s.lastSpeed])
  return Buffer.concat([Buffer.from(s.a.slice().buffer), Buffer.from(s.x.slice().buffer), Buffer.from(s.y.slice().buffer), Buffer.from(tail.buffer)])
}
function rs(c: Case): Buffer {
  if (wasmMod) return rsWasm(c)
  const r = spawnSync(CLI, ['run', c.n, c.seed, c.steps, c.dt, c.speed, c.coupling, c.noise, c.attract, c.lag, c.radius, c.force].map(String), { maxBuffer: 1 << 26 })
  if (r.status !== 0) throw new Error(`Rust 실패: ${String(r.stderr)}`)
  return r.stdout
}
function firstDiff(a: Buffer, b: Buffer, n: number): string {
  if (a.length !== b.length) return `길이 ${a.length} ≠ ${b.length}`
  for (let i = 0; i < a.length; i += 4) if (a.readUInt32LE(i) !== b.readUInt32LE(i)) { const k = Math.floor(i / 4), arr = k < n ? 'a' : k < 2 * n ? 'x' : k < 3 * n ? 'y' : 'tail'; return `${arr}[${k % n}] 다름` }
  return ''
}

const fixed: Case[] = [10, 300, 2000].map((n) => ({ n, seed: 3, steps: 300, dt: 1 / 60, speed: 1.3, coupling: 0.2, noise: 0.4, attract: 0, lag: 0, radius: 1, force: 'cycle17' as const }))
const richer: Case[] = [
  { n: 2000, seed: 11, steps: 200, dt: 1 / 60, speed: 1, coupling: 0.3, noise: 0.4, attract: 0.3, lag: 4, radius: 3, force: 0.5 },
  { n: 1000, seed: -7, steps: 500, dt: 1 / 30, speed: 5, coupling: 1, noise: 1, attract: -1, lag: 8, radius: 2, force: 4 },
  { n: 300, seed: 0, steps: 50, dt: 0.25, speed: 0, coupling: 0, noise: 0, attract: 1, lag: 1, radius: 3, force: 0 },
]
let ok = 0, bad = 0
const t0 = performance.now()
for (const c of [...fixed, ...richer]) {
  const ref = js(c), dr = firstDiff(ref, rs(c), c.n), dj = firstDiff(ref, js(c, ParticleSimJsOld), c.n)
  if (dr || dj) { bad++; console.log('다름', JSON.stringify(c), dr ? `Rust: ${dr}` : '', dj ? `JS옛판: ${dj}` : '') } else ok++
}
console.log(`고정 사례 ${ok}/${ok + bad} 비트 같음`)

// 성질 기반: fast-check가 사례를 만들고 줄임(실패하면 가장 작은 반례를 보여 줌)
const caseArb = fc.record({
  n: fc.oneof(fc.constantFrom(10, 2000), fc.integer({ min: 10, max: 2000 })),
  seed: fc.integer({ min: -1000, max: 100000 }),
  steps: fc.integer({ min: 1, max: 120 }),
  dt: fc.oneof(fc.constantFrom(1 / 60, 1 / 30, 1e-9), fc.double({ min: 1e-6, max: 0.5, noNaN: true })),
  speed: fc.double({ min: 0, max: 5, noNaN: true }), coupling: fc.double({ min: 0, max: 1, noNaN: true }), noise: fc.double({ min: 0, max: 1, noNaN: true }),
  attract: fc.oneof(fc.constant(0), fc.double({ min: -1, max: 1, noNaN: true })),
  lag: fc.integer({ min: 0, max: 8 }), radius: fc.integer({ min: 1, max: 3 }),
  force: fc.oneof(fc.constant('cycle17' as const), fc.double({ min: -2, max: 10, noNaN: true })),
})
const runs = arg('--runs', 300)
const res = fc.check(fc.property(caseArb, (c) => { const ref = js(c); return firstDiff(ref, rs(c), c.n) === '' && firstDiff(ref, js(c, ParticleSimJsOld), c.n) === '' }), { numRuns: runs, seed: arg('--seed', 42) })
console.log(res.failed ? `성질 기반 실패: 반례 ${JSON.stringify(res.counterexample)} (${res.numShrinks}번 줄임)` : `성질 기반 ${res.numRuns}/${runs} 사례 비트 같음`)
console.log(`걸린 시간 ${Math.round(performance.now() - t0) / 1000}s`)
process.exit(bad || res.failed ? 1 : 0)
