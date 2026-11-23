/**
 * ADR-02 실행 방식 비교 측정 (R3, 2026-11-12) — **제품 코드 아님**. 앱은 이 파일을 싣지 않는다(문서 폴더의 재현용 스크립트).
 * 돌리기: `node docs/working/pk-reports/adr02-bench/bench.ts` (저장소 루트에서, Node 22+). QuickJS 줄은 `ADR02_QUICKJS=<quickjs-emscripten을 깐 폴더>`를 줄 때만.
 *
 * 같은 식(제품의 `parseExpr`가 만든 AST)을 다섯 방식으로 돌려 **값이 같은지**와 **소리 블록 하나(48kHz · 128샘플 · 예산 2.667ms) 시간**을 잰다:
 *  A 지금 방식 — 트리 해석(`evalExpr`, 제품 코드 그대로)
 *  B 닫힘 함수로 묶기 — AST를 한 번 훑어 작은 함수들의 사슬로(eval·새 권한 없음 — 지금 CSP 그대로 가능)
 *  C 우리가 만든 JS 글 → `new Function` (**참고용** — 배포본 CSP가 막는 길('unsafe-eval'), 제품에 쓰자는 것이 아님)
 *  D 우리가 만든 WASM — AST에서 바이트를 직접 생성(사람의 글이 실행기에 닿지 않음, 반복문 없음 → 끝없는 반복 불가). CSP 'wasm-unsafe-eval' 한 줄 필요
 *  E 자유 JS를 QuickJS(WASM 안 해석기)에서 — 범용 코드 후보(새 패키지 필요, 인터럽트로 끊을 수 있음)
 * 그리고 F: 다른 스레드(Worker)에 값을 보내고 받는 왕복 시간 — "격리된 자유 코드"를 조절값 주기로 쓸 때의 지연.
 */
import { performance } from 'node:perf_hooks'
import { Worker } from 'node:worker_threads'
import { createRequire } from 'node:module'
import { evalExpr, parseExpr, FUNCS, type Expr } from '../../../../app/src/model/expr.ts'

const RATE = 48000, BLOCK = 128, BUDGET = (BLOCK / RATE) * 1000
type Fn = (x: number, t: number) => number

// ── B: 닫힘 함수 ─────────────────────────────────────────────────────────────
function closure(e: Expr): Fn {
  switch (e.k) {
    case 'num': { const v = e.v; return () => v }
    case 'name': return () => 0
    case 'var': return e.name === 'x' ? (x) => x : e.name === 't' ? (_x, t) => t : e.name === 'pi' ? () => Math.PI : () => 0
    case 'un': { const a = closure(e.a); return e.op === '-' ? (x, t) => -a(x, t) : (x, t) => (a(x, t) ? 0 : 1) }
    case 'if': { const c = closure(e.c), a = closure(e.a), b = closure(e.b); return (x, t) => (c(x, t) ? a(x, t) : b(x, t)) }
    case 'call': {
      const f = FUNCS[e.fn][1] as (...a: number[]) => number, as = e.args.map(closure)
      if (as.length === 1) { const a = as[0]!; return (x, t) => f(a(x, t)) }
      if (as.length === 2) { const a = as[0]!, b = as[1]!; return (x, t) => f(a(x, t), b(x, t)) }
      const a = as[0]!, b = as[1]!, c = as[2]!; return (x, t) => f(a(x, t), b(x, t), c(x, t))
    }
    case 'bin': {
      const a = closure(e.a), b = closure(e.b)
      switch (e.op) {
        case '+': return (x, t) => a(x, t) + b(x, t); case '-': return (x, t) => a(x, t) - b(x, t); case '*': return (x, t) => a(x, t) * b(x, t); case '/': return (x, t) => a(x, t) / b(x, t)
        case '%': return (x, t) => a(x, t) % b(x, t); case '^': return (x, t) => a(x, t) ** b(x, t)
        case '<': return (x, t) => +(a(x, t) < b(x, t)); case '>': return (x, t) => +(a(x, t) > b(x, t)); case '<=': return (x, t) => +(a(x, t) <= b(x, t)); case '>=': return (x, t) => +(a(x, t) >= b(x, t))
        case '==': return (x, t) => +(a(x, t) === b(x, t)); case '!=': return (x, t) => +(a(x, t) !== b(x, t))
        case '&&': return (x, t) => (a(x, t) && b(x, t) ? 1 : 0); case '||': return (x, t) => (a(x, t) || b(x, t) ? 1 : 0)
      }
    }
  }
}

// ── C: JS 글(참고) ───────────────────────────────────────────────────────────
function js(e: Expr): string {
  switch (e.k) {
    case 'num': return `(${Number.isFinite(e.v) ? e.v : 0})`
    case 'name': return '0'
    case 'var': return e.name === 'x' ? 'x' : e.name === 't' ? 't' : e.name === 'pi' ? 'Math.PI' : '0'
    case 'un': return e.op === '-' ? `(-${js(e.a)})` : `(${js(e.a)}?0:1)`
    case 'if': return `(${js(e.c)}?${js(e.a)}:${js(e.b)})`
    case 'call': return `F.${e.fn}(${e.args.map(js).join(',')})`
    case 'bin': {
      const a = js(e.a), b = js(e.b), op = e.op
      if (op === '^') return `(${a}**${b})`
      if (op === '==' || op === '!=') return `(+(${a}${op}=${b}))`
      if (op === '<' || op === '>' || op === '<=' || op === '>=') return `(+(${a}${op}${b}))`
      if (op === '&&' || op === '||') return `((${a}${op}${b})?1:0)`
      return `(${a}${op}${b})`
    }
  }
}

// ── D: WASM 바이트를 직접 생성 ───────────────────────────────────────────────
const leb = (n: number): number[] => { const out: number[] = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b) } while (n); return out }
const f64 = (v: number): number[] => [0x44, ...new Uint8Array(new Float64Array([v]).buffer)]
const str = (s: string): number[] => [...leb(s.length), ...[...s].map((c) => c.charCodeAt(0))]
const section = (id: number, body: number[]): number[] => [id, ...leb(body.length), ...body]
const IMPORTS: { name: string; arity: number; f: (...a: number[]) => number }[] = [
  ...Object.entries(FUNCS).map(([name, [arity, f]]) => ({ name, arity: arity as number, f: f as (...a: number[]) => number })),
  { name: 'fmod', arity: 2, f: (a, b) => a % b }, { name: 'powop', arity: 2, f: (a, b) => a ** b },
]
const NATIVE: Record<string, number> = { abs: 0x99, ceil: 0x9b, floor: 0x9c, sqrt: 0x9f, min: 0xa4, max: 0xa5 }
function wasmBody(e: Expr): number[] {
  const truthy = (a: Expr) => [...wasmBody(a), ...f64(0), 0x62] // f64.ne 0 → i32
  switch (e.k) {
    case 'num': return f64(e.v)
    case 'name': return f64(0)
    case 'var': return e.name === 'x' ? [0x20, 0] : e.name === 't' ? [0x20, 1] : f64(e.name === 'pi' ? Math.PI : 0)
    case 'un': return e.op === '-' ? [...wasmBody(e.a), 0x9a] : [...truthy(e.a), 0x45, 0xb8]
    case 'if': return [...truthy(e.c), 0x04, 0x7c, ...wasmBody(e.a), 0x05, ...wasmBody(e.b), 0x0b]
    case 'call': {
      const args = e.args.flatMap(wasmBody)
      // min·max는 JS와 NaN·−0 규칙이 같아 기계 명령으로, 나머지(sin 등)는 JS의 같은 함수를 불러 값이 비트까지 같게
      if (e.fn in NATIVE) return [...args, NATIVE[e.fn]!]
      return [...args, 0x10, ...leb(IMPORTS.findIndex((i) => i.name === e.fn))]
    }
    case 'bin': {
      const a = wasmBody(e.a), b = wasmBody(e.b)
      const cmp: Record<string, number> = { '<': 0x63, '>': 0x64, '<=': 0x65, '>=': 0x66, '==': 0x61, '!=': 0x62 }
      const ar: Record<string, number> = { '+': 0xa0, '-': 0xa1, '*': 0xa2, '/': 0xa3 }
      if (e.op in ar) return [...a, ...b, ar[e.op]!]
      if (e.op in cmp) return [...a, ...b, cmp[e.op]!, 0xb8]
      if (e.op === '%') return [...a, ...b, 0x10, ...leb(IMPORTS.findIndex((i) => i.name === 'fmod'))]
      if (e.op === '^') return [...a, ...b, 0x10, ...leb(IMPORTS.findIndex((i) => i.name === 'powop'))]
      return [...truthy(e.a), ...truthy(e.b), e.op === '&&' ? 0x71 : 0x72, 0xb8]
    }
  }
}
function wasm(e: Expr): { fn: Fn; bytes: number } {
  const types = [1, 2, 3].map((n) => [0x60, n, ...Array(n).fill(0x7c), 1, 0x7c])
  const body = [0, ...wasmBody(e), 0x0b] // 지역 변수 0개 · 반복문 없음
  const bytes = new Uint8Array([
    0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, [types.length, ...types.flat()]),
    ...section(2, [IMPORTS.length, ...IMPORTS.flatMap((i) => [...str('m'), ...str(i.name), 0, i.arity - 1])]),
    ...section(3, [1, 1]),
    ...section(7, [1, ...str('f'), 0, ...leb(IMPORTS.length)]),
    ...section(10, [1, ...leb(body.length), ...body]),
  ])
  const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes), { m: Object.fromEntries(IMPORTS.map((i) => [i.name, i.f])) })
  return { fn: inst.exports.f as Fn, bytes: bytes.length }
}

// ── 재기 ────────────────────────────────────────────────────────────────────
function timeBlocks(fn: Fn, blocks = 3000): { p50: number; p99: number; sum: number } {
  const times = new Float64Array(blocks)
  let sum = 0, n = 0
  for (let w = 0; w < 300; w++) for (let i = 0; i < BLOCK; i++) sum += fn(0.5, (n++) / RATE) // 데우기
  sum = 0; n = 0
  for (let b = 0; b < blocks; b++) {
    const t0 = performance.now()
    for (let i = 0; i < BLOCK; i++) sum += fn(0.5, (n++) / RATE)
    times[b] = performance.now() - t0
  }
  times.sort()
  return { p50: times[blocks >> 1]!, p99: times[Math.floor(blocks * 0.99)]!, sum }
}
const EXPRS: [string, string][] = [
  ['사인 하나', 'sin(2 * pi * 220 * t)'],
  ['사인 66개 합(큰 식)', Array.from({ length: 66 }, (_, k) => `sin(t * ${100 + k * 7})`).join(' + ')],
  ['FM + 접기 + 조건', 'clamp(mix(sin(2 * pi * 220 * t + 3 * sin(2 * pi * 330 * t)), tanh(4 * sin(2 * pi * 55 * t)), x), -0.8, 0.8) * (t % 0.5 < 0.25 ? 1 : 0.5)'],
  ['키프레임 움직임(R2, 조각 24개)', Array.from({ length: 24 }, (_, k) => `${(0.1 + k * 0.01).toFixed(2)} * clamp(((t % 1.91667) - ${(k * 0.08).toFixed(2)}) / 0.08, 0, 1)`).join(' + ')],
]
const fmt = (ms: number) => `${ms.toFixed(4)}ms(${((ms / BUDGET) * 100).toFixed(1)}%)`
const rows: string[] = []
const perSample: string[] = []
for (const [name, src] of EXPRS) {
  const p = parseExpr(src)
  if (!p.ok) throw new Error(`${name}: ${p.error}`)
  const ast = p.ast
  const A: Fn = (x, t) => evalExpr(ast, x, t)
  const B = closure(ast)
  const C = new Function('F', `return (x,t)=>${js(ast)}`)(Object.fromEntries(Object.entries(FUNCS).map(([k, v]) => [k, v[1]]))) as Fn // 참고용(제품에서 안 씀)
  const D = wasm(ast)
  // 독립 검토(Codex 2026-11-12) #6: "합이 같음"은 샘플마다 같다는 증명이 아니다 → 앞 2만 샘플을 하나씩 비교(비트까지)
  let diff = 0
  for (let n = 0; n < 20000; n++) { const t = n / RATE, x = (n % 97) / 97, a = A(x, t); for (const f of [B, C, D.fn]) if (!Object.is(f(x, t), a)) diff++ }
  perSample.push(`${name}: 샘플별 다른 값 ${diff}개 / ${20000 * 3}`)
  const r = { A: timeBlocks(A), B: timeBlocks(B), C: timeBlocks(C), D: timeBlocks(D.fn) }
  const same = (v: number) => (v === r.A.sum ? '비트 같음' : `다름(차이 ${Math.abs(v - r.A.sum).toExponential(2)})`)
  rows.push(`| ${name}(${src.length}자) | ${fmt(r.A.p50)} · p99 ${r.A.p99.toFixed(3)} | ${fmt(r.B.p50)} · p99 ${r.B.p99.toFixed(3)} · ${same(r.B.sum)} | ${fmt(r.C.p50)} · ${same(r.C.sum)} | ${fmt(r.D.p50)} · p99 ${r.D.p99.toFixed(3)} · ${same(r.D.sum)} · ${D.bytes}바이트 |`)
}
console.log(`블록 = ${BLOCK}샘플 @ ${RATE}Hz, 예산 ${BUDGET.toFixed(3)}ms · Node ${process.version} · p50(예산 대비 %)`)
console.log('| 식 | A 트리 해석(지금) | B 닫힘 함수(CSP 그대로) | C JS 글+new Function(참고) | D 우리가 만든 WASM |\n|---|---|---|---|---|')
console.log(rows.join('\n'))
console.log('샘플별 비교(B·C·D 대 A, x도 바꿔 가며): ' + perSample.join(' · '))

// ── E: QuickJS(자유 JS 후보) ────────────────────────────────────────────────
if (process.env.ADR02_QUICKJS) {
  const req = createRequire(`${process.env.ADR02_QUICKJS}/`)
  const { getQuickJS } = req('quickjs-emscripten') as { getQuickJS(): Promise<{ newContext(): { evalCode(c: string): { value?: { dispose(): void }; error?: { dispose(): void } }; dump(h: unknown): unknown; runtime: { setInterruptHandler(f: () => boolean): void; setMemoryLimit(n: number): void }; dispose(): void } }> }
  const Q = await getQuickJS(), vm = Q.newContext()
  vm.runtime.setMemoryLimit(8 << 20)
  const run = (code: string) => { const r = vm.evalCode(code); if (r.error) { const d = vm.dump(r.error); r.error.dispose(); throw new Error(JSON.stringify(d)) } const d = vm.dump(r.value); r.value!.dispose(); return d }
  run(`var n=0; function block(){ var s=0; for(var i=0;i<${BLOCK};i++){ var t=(n++)/${RATE}; s+=Math.sin(2*Math.PI*220*t); } return s }`)
  const one = new Float64Array(1500)
  for (let i = 0; i < one.length; i++) { const t0 = performance.now(); run('block()'); one[i] = performance.now() - t0 }
  one.sort()
  run(`var m=0; function big(){ var s=0; for(var i=0;i<${BLOCK};i++){ var t=(m++)/${RATE}; for(var k=0;k<66;k++) s+=Math.sin(t*(100+k*7)); } return s }`)
  const big = new Float64Array(600)
  for (let i = 0; i < big.length; i++) { const t0 = performance.now(); run('big()'); big[i] = performance.now() - t0 }
  big.sort()
  // 끝없는 반복을 끊을 수 있나: 인터럽트 처리기가 50ms 뒤 true
  const start = performance.now(); let cut = false
  vm.runtime.setInterruptHandler(() => performance.now() - start > 50)
  try { run('while(true){}') } catch { cut = true }
  const cutMs = performance.now() - start
  // 바깥 기능이 없나
  vm.runtime.setInterruptHandler(() => false)
  const outside = run(`[typeof fetch, typeof require, typeof process, typeof XMLHttpRequest, typeof WebSocket, typeof globalThis.window].join()`)
  console.log(`\nE QuickJS(자유 JS, 한 블록을 VM 안 반복으로): 사인 하나 p50 ${fmt(one[one.length >> 1]!)} · p99 ${one[Math.floor(one.length * 0.99)]!.toFixed(3)}ms | 사인 66개 p50 ${fmt(big[big.length >> 1]!)} · p99 ${big[Math.floor(big.length * 0.99)]!.toFixed(3)}ms`)
  console.log(`E 끝없는 반복: ${cut ? `끊김(${cutMs.toFixed(0)}ms 뒤 — 처리기가 정한 50ms)` : '못 끊음'} · 바깥 기능: ${String(outside)} · 메모리 상한 8MB 설정`)
  vm.dispose()
} else console.log('\nE QuickJS: ADR02_QUICKJS를 주지 않아 재지 않음')

// ── F: 다른 스레드 왕복 ─────────────────────────────────────────────────────
const worker = new Worker('const { parentPort } = require("node:worker_threads"); parentPort.on("message", (m) => parentPort.postMessage(Math.sin(m)))', { eval: true })
const trips = new Float64Array(2000)
for (let i = 0; i < trips.length; i++) {
  const t0 = performance.now()
  await new Promise<void>((ok) => { worker.once('message', () => ok()); worker.postMessage(i) })
  trips[i] = performance.now() - t0
}
trips.sort()
await worker.terminate()
console.log(`F 다른 스레드에 값 하나 보내고 받기: p50 ${trips[trips.length >> 1]!.toFixed(3)}ms · p99 ${trips[Math.floor(trips.length * 0.99)]!.toFixed(3)}ms (블록 예산 ${BUDGET.toFixed(3)}ms — 샘플마다는 못 쓰고 조절값(초당 수십 번)에는 쓸 만한지)`)
