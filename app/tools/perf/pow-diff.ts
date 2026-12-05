/**
 * RUST-FORM-01 ① Math.pow 비트 비교: V8 ↔ Rust fdlibm 옮긴 판(engine/rust-particles fdlibm::pow, 네이티브 시험 전용).
 *   node tools/perf/pow-diff.ts [개수=2000000]   — form3d가 쓰는 꼴(밑 [0,1] · 지수 6) + 넓은 범위(밑 ±1e3·지수 −8~8·정수/반정수/아무 수)
 * glibc pow는 이 Node와 약 10%가 다름(실측) — 그래서 옮김. 제품 wasm은 JS Math.pow를 가져와 쓴다.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const N = Number(process.argv[2] ?? 2_000_000)
const CLI = fileURLToPath(new URL(`../../../engine/rust-particles/target/release/particles-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url))
let s = 0x2545f491 >>> 0; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const inp = new Float64Array(N * 2)
for (let i = 0; i < N; i++) {
  const k = i % 5
  inp[2 * i] = k <= 1 ? r() : k === 2 ? Math.fround(r()) : k === 3 ? (r() - 0.5) * 2000 : r() ** 8
  inp[2 * i + 1] = k <= 2 || k === 4 ? 6 : [Math.round((r() - 0.5) * 16), Math.round((r() - 0.5) * 16) + 0.5, (r() - 0.5) * 16][i % 3]!
}
const res = spawnSync(CLI, ['pow'], { input: Buffer.from(inp.buffer), maxBuffer: N * 8 + 1024 })
if (res.status !== 0) throw new Error(String(res.stderr))
const out = new Float64Array(res.stdout.buffer, res.stdout.byteOffset, N)
let bad6 = 0, badAny = 0, n6 = 0; const ex: string[] = []
for (let i = 0; i < N; i++) {
  const x = inp[2 * i]!, y = inp[2 * i + 1]!, js = Math.pow(x, y)
  if (y === 6) n6++
  if (!Object.is(js, out[i])) { if (y === 6) bad6++; else badAny++; if (ex.length < 6) ex.push(`pow(${x}, ${y}) JS ${js} Rust ${out[i]}`) }
}
console.log(JSON.stringify({ N, node: process.version, exp6: { n: n6, mismatches: bad6 }, other: { n: N - n6, mismatches: badAny }, examples: ex }))
