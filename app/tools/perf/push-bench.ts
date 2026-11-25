/**
 * RUST-PUSH-01 ③ 벤치: 밀어내기 장 CPU 한 단계(입자 1만·2천) — JS stepPushCpu ↔ Rust f32 네이티브(**wasm 아님**). 번갈아 라운드, 부하 기록.
 *   cd app && node --expose-gc tools/perf/push-bench.ts [--rounds 5] [--out <json>]
 * JS 쪽은 구조를 바꿀 것이 없음(이미 형식 배열·할당 없음·f32 흉내) — 대조군 없음.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { loadavg, cpus } from 'node:os'
import { writeFileSync } from 'node:fs'
import { initPushState, pushConstants, stepPushCpu } from '../../src/loop/push-field.ts'
import { pushBlob, type PCase } from './push-diff.ts'
import { stat } from './stats.ts'
const CLI = fileURLToPath(new URL(`../../../engine/rust-push/target/release/push-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url))
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
const ROUNDS = Number(arg('--rounds') ?? 5), WARM = 30, REPS = 200
const s = { count: 0, seed: 0, cx: 0, cy: 0, cz: 0, radius: 0.6, strength: 4, damping: 1.5, bound: 1 }
type S = ReturnType<typeof stat>
const out: { count: number; round: number; load1: number; js: S; rs: S }[] = []
for (let round = 0; round < ROUNDS; round++) for (const count of [2000, 10000]) {
  const runJs = () => { const st = initPushState(count, 3), c = pushConstants(s, 1 / 60); for (let i = 0; i < WARM; i++) stepPushCpu(st, c); (globalThis as { gc?: () => void }).gc?.(); const ts: number[] = []; for (let i = 0; i < REPS; i++) { const a = performance.now(); stepPushCpu(st, c); ts.push(performance.now() - a) } return stat(ts) }
  const runRs = () => { const c: PCase = { count, seed: 3, steps: 1, limit: 1e9, s, dt: 1 / 60, moveCenter: false }; const r = spawnSync(CLI, [], { input: pushBlob(c, 1, WARM + REPS).blob }); if (r.status !== 0) throw new Error(String(r.stderr)); return stat(String(r.stdout).trim().split('\n').map(Number).slice(WARM)) }
  const [js, rs] = round % 2 ? [runJs(), runRs()] : (() => { const b = runRs(); return [runJs(), b] })()
  out.push({ count, round, load1: Math.round(loadavg()[0]! * 100) / 100, js, rs })
  console.log(`R${round} 입자 ${count} 부하 ${loadavg()[0]!.toFixed(2)} · JS ${js.mean.toFixed(3)}/${js.p95.toFixed(3)} | Rust ${rs.mean.toFixed(3)}/${rs.p95.toFixed(3)} ms`)
}
const med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)]!
const summary = [2000, 10000].map((count) => { const r = out.filter((x) => x.count === count), j = med(r.map((x) => x.js.mean)), q = med(r.map((x) => x.rs.mean)); return { count, js: j, rs: q, rsCut: Math.round((1 - q / j) * 1000) / 10 } })
console.table(summary)
const file = arg('--out')
if (file) writeFileSync(file, JSON.stringify({ id: 'RUST-PUSH-01-bench', at: new Date().toISOString(), cpu: cpus()[0]?.model, cores: cpus().length, node: process.version, target: 'native x86_64 (NOT wasm)', summary, rows: out }, null, 1))
