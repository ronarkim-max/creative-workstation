/**
 * ADR-02 ② 다시 재기 (2026-11-16, EXPR-LOOP-01) — **제품 코드 그대로**의 세 길을 소리 블록 하나(48kHz · 128샘플, 예산 2.667ms)로 잰다. 앱은 이 파일을 싣지 않는다.
 *  A 해석기(evalExpr — 묶기 끔) · B 닫힘 함수(stepProgram 기본) · D 우리가 짠 WASM(emitExprWasm — 소리 처리기와 같은 가져오기)
 * 돌리기(저장소 루트): `node docs/working/pk-reports/adr02-bench/bench-loop.ts` (Node 22+ · 형식 벗기기)
 * 정직: 이 클라우드의 Node(V8)에서 잰 값 — 사용자 PC Chromium 소리 스레드가 아님. 실제 소리 스레드 값은 e2e expr-loop.spec / expr-closure.spec가 보고.
 */
import { performance } from 'node:perf_hooks'
import { EXPR_COMPILED, FUNCS, delayMemOf, delayStep, parseExpr, stepProgram, type ParseResult } from '../../../../app/src/model/expr.ts'
import { emitExprWasm } from '../../../../app/src/model/expr-wasm.ts'

type Ok = Extract<ParseResult, { ok: true }>
const RATE = 48000, BLOCK = 128, BUDGET = (BLOCK / RATE) * 1000, BLOCKS = 3000, DT = 1 / RATE
const CASES: [string, string][] = [
  ['사인 30개 합(펼쳐 씀 — 노드 400개 상한 안의 큰 식)', Array.from({ length: 30 }, (_, k) => `sin(2 * pi * ${110 + k * 7} * t) / ${k + 1}`).join(' + ')],
  ['같은 30개를 반복으로: sum(k, 30, …)', 'sum(k, 30, sin(2 * pi * (110 + k * 7) * t) / (k + 1))'],
  ['반복이라 쓸 수 있게 된 66개: sum(k, 66, …)(펼치면 노드 상한을 넘음)', 'sum(k, 66, sin(2 * pi * (110 + k * 7) * t) / (k + 1))'],
  ['fold 12번 로지스틱 지도', 'fold(k, 12, a, 0.3 + 0.4 * (t * 50 % 1), a * 3.9 * (1 - a))'],
  ['겹친 반복 8×8', 'sum(i, 8, sum(j, 8, sin(t * (i + 1) * 300 + j) / (i + j + 1)))'],
  ['큰 반복 sum(k, 256, …) — 문법이 받는 가장 긴 한 겹', 'sum(k, 256, sin(2 * pi * (55 + k) * t) / (k + 1))'],
]
function wasmOf(p: Ok) {
  const mem = delayMemOf({})
  const m: Record<string, (...a: number[]) => number> = { fmod: (a, b) => a % b, powop: (a, b) => a ** b, dl: (i, v, s) => delayStep(mem, i, v, s, DT) }
  for (const [k, v] of Object.entries(FUNCS)) m[k] = v[1] as (...a: number[]) => number
  return (new WebAssembly.Instance(new WebAssembly.Module(emitExprWasm(p) as BufferSource), { m }).exports as unknown as { step(x: number, t: number, prev: number, px: number, dt: number): number }).step
}
function time(run: (t0: number) => number): { p50: number; p99: number; sum: number } {
  const xs: number[] = []; let sum = 0
  for (let b = 0; b < BLOCKS; b++) { const t0 = performance.now(); sum += run(b * BLOCK); xs.push(performance.now() - t0) }
  xs.sort((a, b) => a - b)
  return { p50: xs[Math.floor(xs.length / 2)]!, p99: xs[Math.floor(xs.length * 0.99)]!, sum }
}
const pct = (ms: number) => `${ms.toFixed(4)}ms (${((ms / BUDGET) * 100).toFixed(1)}%)`
console.log(`| 식 | A 해석기 | B 닫힘 함수 | D 우리가 짠 WASM | 같은 값 |\n|---|---|---|---|---|`)
for (const [label, src] of CASES) {
  const p = parseExpr(src); if (!p.ok) throw new Error(`${label}: ${p.error}`)
  const vars = new Float64Array(p.names.length), step = wasmOf(p)
  const blockA = (f: number) => { EXPR_COMPILED.on = false; let s = 0; for (let i = 0; i < BLOCK; i++) s += stepProgram(p, 0.5, (f + i) * DT, 0, 0, DT, vars).value; EXPR_COMPILED.on = true; return s }
  const blockB = (f: number) => { let s = 0; for (let i = 0; i < BLOCK; i++) s += stepProgram(p, 0.5, (f + i) * DT, 0, 0, DT, vars).value; return s }
  const blockD = (f: number) => { let s = 0; for (let i = 0; i < BLOCK; i++) s += step(0.5, (f + i) * DT, 0, 0, DT); return s }
  for (let w = 0; w < 200; w++) { blockA(w); blockB(w); blockD(w) } // 데우기
  const a = time(blockA), b = time(blockB), d = time(blockD)
  console.log(`| ${label} | ${pct(a.p50)} · p99 ${a.p99.toFixed(3)} | ${pct(b.p50)} · p99 ${b.p99.toFixed(3)} | ${pct(d.p50)} · p99 ${d.p99.toFixed(3)} | ${Object.is(a.sum, b.sum) && Object.is(a.sum, d.sum) ? '비트까지 같음' : `다름 ${a.sum} ${b.sum} ${d.sum}`} |`)
}
