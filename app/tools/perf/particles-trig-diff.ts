/**
 * RUST-PART-01 ① 삼각함수 비트 비교: 이 Node(V8)의 Math.cos·sin·atan2 ↔ Rust 네이티브(glibc) — 입자 계산이 쓰는 범위의 값들.
 *   node tools/perf/particles-trig-diff.ts [개수=2000000] [fd|std]   (먼저 engine/rust-particles에서 cargo build --release)
 * wasm 판은 JS Math를 가져와 부르므로 이 비교와 무관하게 같다 — 이 시험은 "네이티브 판이 V8과 같은가"(네이티브 차등 시험을 믿을 수 있나)를 본다.
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const N = Number(process.argv[2] ?? 2_000_000)
const CLI = fileURLToPath(new URL(`../../../engine/rust-particles/target/release/particles-cli${process.platform === 'win32' ? '.exe' : ''}`, import.meta.url)) // Windows(PC 실행)도
let s = 0x9e3779b9 >>> 0; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const inp = new Float64Array(N * 2)
for (let i = 0; i < N; i++) {
  const k = i % 4
  // 각도: 작은 범위·큰 누적 각도(방향이 걸음마다 쌓임)·f32로 반올림된 각도 / atan2 인자: 이웃 합(±700)·작은 차이
  inp[2 * i] = k === 0 ? (r() - 0.5) * 4 * Math.PI : k === 1 ? (r() - 0.5) * 2000 : k === 2 ? Math.fround((r() - 0.5) * 200) : (r() - 0.5) * 1400
  inp[2 * i + 1] = k === 3 ? (r() - 0.5) * 1400 : (r() - 0.5) * 2
}
const res = spawnSync(CLI, ['trig', process.argv[3] ?? 'fd'], { input: Buffer.from(inp.buffer), maxBuffer: N * 24 + 1024 })
if (res.status !== 0) throw new Error(String(res.stderr))
const out = new Float64Array(res.stdout.buffer, res.stdout.byteOffset, N * 3)
const bad = { cos: 0, sin: 0, atan2: 0 }, ex: string[] = []
for (let i = 0; i < N; i++) {
  const y = inp[2 * i]!, x = inp[2 * i + 1]!
  const js = [Math.cos(y), Math.sin(y), Math.atan2(y, x)]
  ;(['cos', 'sin', 'atan2'] as const).forEach((k, j) => { if (!Object.is(js[j], out[3 * i + j])) { bad[k]++; if (ex.length < 6) ex.push(`${k}(${y}${k === 'atan2' ? ', ' + x : ''}) JS ${js[j]} Rust ${out[3 * i + j]}`) } })
}
console.log(JSON.stringify({ N, node: process.version, v8: process.versions.v8, mismatches: bad, examples: ex }))
