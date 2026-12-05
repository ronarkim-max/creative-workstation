/**
 * RUST-FORM-01 ② 차등 시험 + 성질 기반(fast-check): JS SurfaceForm(제품, 뜻의 기준) ↔ 옛 JS(form3d-js-old.ts) ↔ Rust 판(engine/rust-form3d, 네이티브 + fdlibm).
 *   (먼저) cd engine/rust-form3d && cargo build --release
 *   cd app && node tools/perf/form3d-diff.ts [--runs 200] [--seed 42]
 * 판정: 옛 JS = 새 JS는 **언제나 비트 같음**. Rust: 바람(push)이 0인 열은 pow가 값에 닿지 않으므로 **비트 같음**, 바람이 있는 열은 네이티브 pow가 V8과 끝자리가
 * 다를 수 있어(pow-diff.ts 실측 약 4.5%) **최대 차이를 잰다**(표면이 감쇠하는 파동이라 퍼지지 않는지). 제품 wasm은 JS Math.pow를 가져오므로 그 차이가 없다(미검증 — BLOCKED).
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fc from 'fast-check'
import { SurfaceForm, formNode, formSettings, icosphere } from '../../src/loop/form3d.ts'
import { ParticleSim } from '../../src/loop/particles.ts'
import { SurfaceFormJsOld } from './form3d-js-old.ts'
import { blob, type FCase, type StepIn } from './form3d-diff-lib.ts'

const CLI = fileURLToPath(new URL(`../../../engine/rust-form3d/target/release/form3d-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url))
const arg = (k: string, d: number) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d }

/** 같은 입력열(입자 자리 포함)을 만들어 둠 — 세 판이 같은 것을 먹음 */
function inputs(c: FCase): StepIn[] {
  const sim = c.field ? new ParticleSim(c.field, c.pseed) : null, out: StepIn[] = []
  for (let i = 0; i < c.steps; i++) {
    sim?.step(1 / 60, { speed: 1.2, coupling: 0.3, noise: 0.5 }, 0.6)
    out.push({ dt: i % 5 === 2 ? c.dt * 2 : c.dt, push: c.pushWave ? c.push * Math.sin(i * 0.13) : c.push, pulse: c.pulse, twist: c.twist, x: sim ? Float32Array.from(sim.x) : null, y: sim ? Float32Array.from(sim.y) : null })
  }
  return out
}
function runJs(c: FCase, ins: StepIn[], F: typeof SurfaceForm): Buffer {
  const f = new F(c.detail, c.seed)
  for (const s of ins) f.step(s.dt, c.s, { push: s.push, pulse: s.pulse, twist: s.twist, field: s.x ? { x: s.x, y: s.y!, count: s.x.length } : null })
  const tail = Buffer.alloc(20); tail.writeDoubleLE(f.t, 0); tail.writeDoubleLE(f.angle, 8); tail.writeUInt32LE(f.nonFinite, 16)
  return Buffer.concat([Buffer.from(f.d.buffer), Buffer.from(f.v.buffer), tail])
}
function runRs(c: FCase, ins: StepIn[]): Buffer {
  const r = spawnSync(CLI, [], { input: blob(c, ins), maxBuffer: 1 << 26 })
  if (r.status !== 0) throw new Error(`Rust 실패: ${String(r.stderr)}`)
  return r.stdout
}
function compare(a: Buffer, b: Buffer, n: number): { same: boolean; maxD: number; maxV: number } {
  if (a.length !== b.length) return { same: false, maxD: Infinity, maxV: Infinity }
  let maxD = 0, maxV = 0
  for (let i = 0; i < n; i++) { maxD = Math.max(maxD, Math.abs(a.readFloatLE(4 * i) - b.readFloatLE(4 * i))); maxV = Math.max(maxV, Math.abs(a.readFloatLE(4 * (n + i)) - b.readFloatLE(4 * (n + i)))) }
  return { same: a.equals(b), maxD, maxV }
}
const base = formSettings(formNode())
const caseArb = fc.record({
  detail: fc.integer({ min: 1, max: 5 }), seed: fc.integer({ min: -50, max: 999 }), steps: fc.integer({ min: 1, max: 60 }),
  dt: fc.oneof(fc.constantFrom(1 / 60, 1 / 30, 1e-9), fc.double({ min: 1e-5, max: 0.2, noNaN: true })),
  s: fc.record({ detail: fc.constant(0), radius: fc.constant(base.radius), seed: fc.constant(0), tension: fc.double({ min: 0, max: 40, noNaN: true }), stiffness: fc.double({ min: 0, max: 40, noNaN: true }), damping: fc.double({ min: 0, max: 20, noNaN: true }), pushGain: fc.double({ min: 0, max: 8, noNaN: true }), swarmGain: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 8, noNaN: true })), spin: fc.double({ min: -2, max: 2, noNaN: true }) }),
  push: fc.oneof(fc.constant(0), fc.double({ min: -6, max: 6, noNaN: true })), pulse: fc.double({ min: -6, max: 6, noNaN: true }), twist: fc.double({ min: -6, max: 6, noNaN: true }),
  field: fc.oneof(fc.constant(0), fc.integer({ min: 10, max: 2000 })), pseed: fc.integer({ min: 0, max: 99 }), pushWave: fc.boolean(),
})
const t0 = performance.now()
let oldBad = 0, exactBad = 0, exactN = 0, tolN = 0, tolSame = 0, worst = { d: 0, v: 0 }
const check = (c: FCase) => {
  const ins = inputs(c), js = runJs(c, ins, SurfaceForm), old = runJs(c, ins, SurfaceFormJsOld), rs = runRs(c, ins), n = icosphere(c.detail).pos.length / 3
  if (!js.equals(old)) { oldBad++; console.log('옛 JS ≠ 새 JS', JSON.stringify(c)) }
  const cmp = compare(js, rs, n)
  if (c.push === 0) { exactN++; if (!cmp.same) { exactBad++; console.log('바람 0인데 Rust 다름', JSON.stringify(c), cmp) } } else { tolN++; if (cmp.same) tolSame++; worst = { d: Math.max(worst.d, cmp.maxD), v: Math.max(worst.v, cmp.maxV) } }
  return true
}
const fixed: FCase[] = [3, 4, 5].map((detail) => ({ detail, seed: 5, steps: 120, dt: 1 / 60, s: base, push: 0, pulse: 0.5, twist: 0.2, field: 600, pseed: 3, pushWave: false }))
fixed.push({ ...fixed[1]!, push: 2.5, pushWave: true }, { ...fixed[2]!, push: -4, s: { ...base, tension: 40, pushGain: 8 } })
for (const c of fixed) check(c)
fc.assert(fc.property(caseArb, check), { numRuns: arg('--runs', 200), seed: arg('--seed', 42) })
console.log(JSON.stringify({ cases: fixed.length + arg('--runs', 200), oldVsNewMismatch: oldBad, rustExact: { n: exactN, mismatch: exactBad }, rustWithPush: { n: tolN, bitSame: tolSame, maxAbsD: worst.d, maxAbsV: worst.v }, seconds: Math.round(performance.now() - t0) / 1000 }))
process.exit(oldBad || exactBad ? 1 : 0)
