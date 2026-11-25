/**
 * RUST-FORM-01 ③ 벤치: 3D 형태 한 단계 — 옛 JS(form3d-js-old.ts) ↔ 지금 JS(제품) ↔ Rust 네이티브(engine/rust-form3d — **wasm 아님**).
 *   cd app && node --expose-gc tools/perf/form3d-bench.ts [--rounds 5] [--out <json>]
 * 번갈아(라운드마다 차례를 돌림) · 라운드별 부하 기록. 입력: dt 1/60(하위 단계 4번) · 바람 2 · 숨 0.3 · 입자 600개 누르기.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadavg, cpus } from 'node:os'
import { writeFileSync } from 'node:fs'
import { SurfaceForm, formNode, formSettings } from '../../src/loop/form3d.ts'
import { ParticleSim } from '../../src/loop/particles.ts'
import { SurfaceFormJsOld } from './form3d-js-old.ts'
import { blob, type FCase } from './form3d-diff-lib.ts'
import { stat } from './stats.ts'

const CLI = fileURLToPath(new URL(`../../../engine/rust-form3d/target/release/form3d-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url))
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
const ROUNDS = Number(arg('--rounds') ?? 5), WARM = 20, REPS = 150
const base = formSettings(formNode())
const configs = [{ name: 'detail 4(642점)', detail: 4 }, { name: 'detail 5(2562점)', detail: 5 }]
const sim = new ParticleSim(600, 3); for (let i = 0; i < 30; i++) sim.step(1 / 60, { speed: 1, coupling: 0.3, noise: 0.4 }, 0.5)
const field = { x: Float32Array.from(sim.x), y: Float32Array.from(sim.y), count: sim.count }
function jsRun(detail: number, F: typeof SurfaceForm): number[] {
  const f = new F(detail, 5), inp = { push: 2, pulse: 0.3, twist: 0.1, field }
  for (let i = 0; i < WARM; i++) f.step(1 / 60, base, inp)
  ;(globalThis as { gc?: () => void }).gc?.()
  const ts: number[] = []
  for (let i = 0; i < REPS; i++) { const a = performance.now(); f.step(1 / 60, base, inp); ts.push(performance.now() - a) }
  return ts
}
function rsRun(detail: number): number[] {
  const c: FCase = { detail, seed: 5, steps: 1, dt: 1 / 60, s: base, push: 2, pulse: 0.3, twist: 0.1, field: 600, pseed: 3, pushWave: false }
  const r = spawnSync(CLI, [], { input: blob(c, [{ dt: 1 / 60, push: 2, pulse: 0.3, twist: 0.1, x: field.x, y: field.y }], 1, WARM + REPS) })
  if (r.status !== 0) throw new Error(String(r.stderr))
  return String(r.stdout).trim().split('\n').map(Number).slice(WARM)
}
type S = ReturnType<typeof stat>
const out: { config: string; round: number; load1: number; old: S; js: S; rs: S }[] = []
for (let round = 0; round < ROUNDS; round++) for (const c of configs) {
  const order = [['old', () => jsRun(c.detail, SurfaceFormJsOld)], ['js', () => jsRun(c.detail, SurfaceForm)], ['rs', () => rsRun(c.detail)]] as const
  const got: Record<string, S> = {}
  for (let k = 0; k < 3; k++) { const [name, run] = order[(k + round) % 3]!; got[name] = stat(run()) }
  out.push({ config: c.name, round, load1: Math.round(loadavg()[0]! * 100) / 100, old: got.old!, js: got.js!, rs: got.rs! })
  console.log(`R${round} ${c.name.padEnd(18)} 부하 ${loadavg()[0]!.toFixed(2)} · 옛 JS ${got.old!.mean.toFixed(3)}/${got.old!.p95.toFixed(3)} | JS ${got.js!.mean.toFixed(3)}/${got.js!.p95.toFixed(3)} | Rust ${got.rs!.mean.toFixed(3)}/${got.rs!.p95.toFixed(3)} ms(평균/p95)`)
}
const med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)]!, cut = (v: number, b: number) => Math.round((1 - v / b) * 1000) / 10
const summary = configs.map((c) => { const r = out.filter((x) => x.config === c.name), o = med(r.map((x) => x.old.mean)), j = med(r.map((x) => x.js.mean)), s = med(r.map((x) => x.rs.mean)); return { config: c.name, oldJs: o, js: j, rs: s, jsCut: cut(j, o), rsCut: cut(s, o), rsVsJs: cut(s, j) } })
console.table(summary)
const file = arg('--out')
if (file) writeFileSync(file, JSON.stringify({ id: 'RUST-FORM-01-bench', at: new Date().toISOString(), cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, rounds: ROUNDS, reps: REPS, target: 'native x86_64 (NOT wasm)', summary, rows: out }, null, 1))
