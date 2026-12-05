/**
 * RUST-PUSH-01 ② 차등 + 성질 기반: JS stepPushCpu(제품, f32 흉내) ↔ Rust f32 판(engine/rust-push, 네이티브) — pos·vel 바이트 전부 + 단계마다 반경 안 수·돌린 수.
 *   (먼저) cd engine/rust-push && cargo build --release
 *   cd app && node tools/perf/push-diff.ts [--runs 300] [--seed 42] [--wasm]
 * --wasm(RUST-ON-01): Rust 판을 네이티브 CLI 대신 **저장소의 wasm**(app/src/loop/rust/cw_push.wasm)으로 — 제품과 같은 잇는 곳(push-rs.ts stepPushCpuSel · 작업 칸 복사 그대로).
 *   wasm 단계가 실제로 불렸는지 세고(0번이면 실패), 길이 JS로 물러난 단계 수도 같이 낸다.
 */
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fc from 'fast-check'
import { initPushState, pushConstants, stepPushCpu, type PushFieldSettings } from '../../src/loop/push-field.ts'
import { PUSH_RS, PUSH_RS_MAX, pushRsStatus, setPushRsFactory, stepPushCpuSel, type PushRsFactory } from '../../src/loop/push-rs.ts'

const CLI = fileURLToPath(new URL(`../../../engine/rust-push/target/release/push-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url))
const arg = (k: string, d: number) => { const i = process.argv.indexOf(k); return i > 0 ? Number(process.argv[i + 1]) : d }
export interface PCase { count: number; seed: number; steps: number; limit: number; s: PushFieldSettings; dt: number; moveCenter: boolean }
const u32 = (v: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b }
export function pushBlob(c: PCase, mode = 0, steps = c.steps): { blob: Buffer; consts: Float32Array[] } {
  const st = initPushState(c.count, c.seed, c.s.bound), consts: Float32Array[] = []
  for (let i = 0; i < (mode === 1 ? 1 : c.steps); i++) consts.push(pushConstants(c.moveCenter ? { ...c.s, cx: c.s.cx + Math.sin(i * 0.2) * 0.5, cz: c.s.cz - Math.cos(i * 0.3) * 0.3 } : c.s, i % 4 === 3 ? c.dt * 2 : c.dt))
  return { blob: Buffer.concat([u32(st.count), u32(steps), u32(c.limit), u32(mode), Buffer.from(st.pos.buffer), Buffer.from(st.vel.buffer), ...consts.map((x) => Buffer.from(x.buffer))]), consts }
}
function js(c: PCase, consts: Float32Array[]): Buffer {
  const st = initPushState(c.count, c.seed, c.s.bound), ins: number[] = [], ran: number[] = []
  for (const k of consts) { ran.push(stepPushCpu(st, k, c.limit)); ins.push(st.inside) }
  return Buffer.concat([Buffer.from(st.pos.buffer), Buffer.from(st.vel.buffer), Buffer.from(Uint32Array.from(ins).buffer), Buffer.from(Uint32Array.from(ran).buffer)])
}
function rs(c: PCase): { out: Buffer; consts: Float32Array[] } {
  const { blob, consts } = pushBlob(c)
  const r = spawnSync(CLI, [], { input: blob, maxBuffer: 1 << 26 })
  if (r.status !== 0) throw new Error(String(r.stderr))
  return { out: r.stdout, consts }
}
const WASM = process.argv.includes('--wasm') ? fileURLToPath(new URL('../../src/loop/rust/cw_push.wasm', import.meta.url)) : null
if (WASM && !existsSync(WASM)) { console.error(`wasm 파일 없음: ${WASM}`); process.exit(2) }
const WA = (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object; Instance: new (m: object, i: object) => { exports: Record<string, unknown> } } }).WebAssembly
export const wasmCalls = { step: 0, jsFallback: 0 }
if (WASM) {
  const mod = new WA.Module(readFileSync(WASM))
  setPushRsFactory((() => { const e = new WA.Instance(mod, {}).exports, step = e.step as (n: number, l: number) => number; return { ...e, step: (n: number, l: number) => { wasmCalls.step++; const r = step(n, l); if (r === 0xffffffff) wasmCalls.jsFallback++; return r } } }) as unknown as PushRsFactory)
  PUSH_RS.on = true
}
/** 제품 잇는 곳(stepPushCpuSel) — wasm이 켜져 있으면 Rust wasm, 아니면 JS */
function rsWasm(c: PCase): { out: Buffer; consts: Float32Array[] } {
  const { consts } = pushBlob(c)
  const st = initPushState(c.count, c.seed, c.s.bound), ins: number[] = [], ran: number[] = []
  for (const k of consts) { ran.push(stepPushCpuSel(st, k, c.limit)); ins.push(st.inside) }
  if (!PUSH_RS.on) throw new Error(`wasm 길이 꺼짐: ${pushRsStatus().why}`)
  return { out: Buffer.concat([Buffer.from(st.pos.buffer), Buffer.from(st.vel.buffer), Buffer.from(Uint32Array.from(ins).buffer), Buffer.from(Uint32Array.from(ran).buffer)]), consts }
}
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const dbl = (min: number, max: number) => fc.double({ min, max, noNaN: true })
  const arb = fc.record({
    count: fc.oneof(fc.constantFrom(1, 10000), fc.integer({ min: 0, max: 4000 })), seed: fc.integer({ min: -100, max: 99999 }), steps: fc.integer({ min: 1, max: 60 }),
    limit: fc.oneof(fc.constant(1e9), fc.integer({ min: 0, max: 5000 })),
    s: fc.record({ count: fc.constant(0), seed: fc.constant(0), cx: dbl(-2, 2), cy: dbl(-2, 2), cz: dbl(-2, 2), radius: fc.oneof(fc.constant(0), dbl(0, 3)), strength: dbl(-50, 50), damping: dbl(0, 20), bound: fc.oneof(fc.constant(1), dbl(1e-6, 4)) }),
    dt: fc.oneof(fc.constantFrom(1 / 60, 0, 1e-9), dbl(1e-6, 0.5)), moveCenter: fc.boolean(),
  })
  let bad = 0
  const check = (c: PCase) => { const r = WASM ? rsWasm(c) : rs(c), j = js(c, r.consts); if (!j.equals(r.out)) { bad++; return false } return true }
  const fixed: PCase[] = [{ count: 10000, seed: 3, steps: 120, limit: 1e9, s: { count: 0, seed: 0, cx: 0, cy: 0, cz: 0, radius: 0.6, strength: 4, damping: 1.5, bound: 1 }, dt: 1 / 60, moveCenter: true }]
  const t0 = performance.now()
  for (const c of fixed) check(c)
  const res = fc.check(fc.property(arb, check), { numRuns: arg('--runs', 300), seed: arg('--seed', 42) })
  if (WASM && !(wasmCalls.step > 0)) { console.error('wasm 단계가 한 번도 불리지 않음'); process.exit(1) }
  console.log(JSON.stringify({ path: WASM ? `wasm(${PUSH_RS_MAX} 칸 · 제품 잇는 곳)` : 'native CLI', ...(WASM ? { wasmSteps: wasmCalls.step, jsFallbackSteps: wasmCalls.jsFallback } : {}), fixedOk: bad === 0, runs: res.numRuns, failed: res.failed, counterexample: res.failed ? res.counterexample : undefined, seconds: Math.round(performance.now() - t0) / 1000 }))
  process.exit(bad || res.failed ? 1 : 0)
}
