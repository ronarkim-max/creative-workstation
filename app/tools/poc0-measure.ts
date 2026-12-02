/**
 * RUE PoC-0 [VM] 측정 — 계획 §9 M1(크기별 짓기·재빌드 비용 + 블록 시간)·M7(블록 크기 64/128/4096 비트 비교).
 *   node --single-threaded tools/poc0-measure.ts [반복=20] → '@@POC0 {...}' 한 줄(결과 문서 docs/working/final/RUE_POC0_MEASURE_20261126.md)
 * 음악 엔진(music-dsp + 앱 Pd 커널 = 앱이 쓰는 처리기, AudioWorklet 밖 Node) — 실제 PC·브라우저 처리기 시간은 아님([PC] 따로).
 * 짓기 시간 = e.graph(새 패치) + 그 뒤 첫 블록(짓기가 첫 블록으로 미뤄져도 잡히게) − 평상시 블록 하나.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { musicDsp } from '../src/worklets/music-dsp.ts'
import { pdKernel } from '../src/worklets/pd-kernel.ts'
import { engineGraph } from '../src/loop/music-graph.ts'
import { song } from './pd-io-fixture.ts'
import { PD_PATCH_MAX } from '../src/model/music-pd.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))) as object
const REPS = Number(process.argv[2] ?? 20)
const SIZES = [50, 100, 200, 400, 800, 1600, 3200]

/** 신호 상자 n개: [osc~ f] → [*~ g] 쌍 n/2 → 모두 [dac~ 1 2] */
export function patchOf(n: number): string {
  const lines: string[] = [], pairs = Math.max(1, n >> 1), dac = 2 * pairs
  for (let k = 0; k < pairs; k++) lines.push(`obj 10 ${k * 2} osc~ ${110 + k};`, `obj 60 ${k * 2} *~ ${(0.5 / pairs).toFixed(6)};`)
  lines.push(`obj 10 ${dac * 2} dac~ 1 2;`)
  for (let k = 0; k < pairs; k++) lines.push(`connect ${2 * k} 0 ${2 * k + 1} 0;`, `connect ${2 * k + 1} 0 ${dac} 0;`, `connect ${2 * k + 1} 0 ${dac} 1;`)
  return lines.join('\n') + '\n'
}
const engine = () => musicDsp(48000, 0, (r: number) => pdKernel(r, () => mod as never))
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]! }
const ms = (t0: bigint) => Number(process.hrtime.bigint() - t0) / 1e6

function m1(n: number) {
  const len = patchOf(n).length
  if (len > PD_PATCH_MAX) return { n, skipped: `패치 글 ${len}자 > 앱 상한 PD_PATCH_MAX ${PD_PATCH_MAX}자(앱 길로는 못 지음)` }
  const worst: number[] = [], blocks: number[] = [], dsp: number[] = [], steady: number[] = [], L = new Float32Array(128), R = new Float32Array(128)
  for (let r = 0; r < REPS; r++) {
    // oxlint-disable-next-line no-explicit-any
    const states: any[] = []
    const e = musicDsp(48000, 0, (sr: number) => { const pk = pdKernel(sr, () => mod as never); const b0 = pk.build; pk.build = (g, prev) => { const p = b0(g, prev); states.push(p); return p }; return pk })
    e.prepare(128)
    e.graph(engineGraph(song([{ id: 'a', pd: { patch: 'obj 10 10 osc~ 1;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\n' } }])))
    let f = 0; for (let i = 0; i < 200; i++) { e.process(L, R, 128, f); f += 128 }
    const want = patchOf(n); e.graph(engineGraph(song([{ id: 'a', pd: { patch: want } }])))
    const p = states.at(-1)
    let k = 0, w = 0
    for (; k < 5000; k++) { const t0 = process.hrtime.bigint(); e.process(L, R, 128, f); f += 128; w = Math.max(w, ms(t0)); if (p.patch === want && p.want === null && p.building === null && !p.clearing) break }
    if (p.patch !== want) throw new Error(`M1 n=${n}: 5000블록 안에 못 바꿔 끼움(${p.note})`)
    for (let i = 0; i < 20; i++) { e.process(L, R, 128, f); f += 128 } // 데우기
    const t1 = process.hrtime.bigint(); for (let i = 0; i < 200; i++) { e.process(L, R, 128, f); f += 128 }
    worst.push(w); blocks.push(k + 1); dsp.push(p.dspMs); steady.push(ms(t1) / 200)
    let peak = 0; for (let i = 0; i < 128; i++) peak = Math.max(peak, Math.abs(L[i]!))
    if (!(peak > 0)) throw new Error(`M1 n=${n}: 소리 없음`)
  }
  const r3 = (x: number) => Math.round(x * 1000) / 1000, sum = (xs: number[]) => ({ p50: r3(q(xs, 0.5)), p95: r3(q(xs, 0.95)), max: r3(Math.max(...xs)) })
  return { n, chars: len, swapBlocks: sum(blocks), worstBlockMs: sum(worst), dsp1Ms: sum(dsp), steadyBlockMs: sum(steady), over: worst.filter((x) => x > BUDGET).length }
}
const BUDGET = 128 / 48000 * 1000 // 블록 하나 기한(ms)

/** M7: 같은 패치 같은 길이를 블록 크기만 바꿔 — 첫 차이 표본(없으면 -1) */
function m7() {
  const N = 48000, P = 'obj 10 10 osc~ 220;\nobj 10 40 lop~ 800;\nobj 10 70 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n'
  const render = (bs: number) => {
    const e = engine(); e.prepare(bs); e.graph(engineGraph(song([{ id: 'a', pd: { patch: P } }])))
    const out = new Float32Array(N), L = new Float32Array(bs), R = new Float32Array(bs)
    for (let f = 0; f < N; f += bs) { e.process(L, R, bs, f); out.set(L.subarray(0, Math.min(bs, N - f)), f) }
    return out
  }
  const base = render(128), diff = (o: Float32Array) => { for (let i = 0; i < N; i++) if (o[i] !== base[i]) return i; return -1 }
  return { frames: N, vs128: { b64: diff(render(64)), b4096: diff(render(4096)) } }
}

if (import.meta.main ?? process.argv[1]?.endsWith('poc0-measure.ts')) {
  const out = { reps: REPS, node: process.version, budgetMs: Math.round(BUDGET * 1000) / 1000, m1: SIZES.map(m1), m7: m7() }
  console.log('@@POC0 ' + JSON.stringify(out))
}
