/**
 * EXPR-WASM-01 (ADR-02 ②). 등급: unit(실제 WebAssembly — Node의 V8에서 모듈을 올려 해석기와 걸음마다 견줌). 묶인 앱·소리 스레드에서 실제로 도는지는 e2e·묶인 앱 검사.
 * 우리가 짠 바이트 = 해석기(stepProgram, 묶기 끔)와 값·상태·"깨진 걸음 수"까지 비트로 같다: 고정 식 + 무작위 식(지연·상태 포함).
 */
import { describe, expect, it } from 'vitest'
import wasmSource from './expr-wasm.ts?raw'
import { EXPR_COMPILED, FUNCS, MAX_DELAYS, delayMemOf, delayStep, parseExpr, stepProgram, type Expr, type ParseResult } from './expr.ts'
import { EXPR_WASM, WASM_IMPORTS, emitExprWasm, exprWasmOf } from './expr-wasm.ts'

type Ok = Extract<ParseResult, { ok: true }>
type Inst = { step(x: number, t: number, prev: number, px: number, dt: number): number; bad: WebAssembly.Global } & Record<string, WebAssembly.Global>
function load(p: Ok, dt: number) {
  const bytes = emitExprWasm(p), mem = delayMemOf({})
  const m: Record<string, (...a: number[]) => number> = { fmod: (a, b) => a % b, powop: (a, b) => a ** b, dl: (i, v, s) => delayStep(mem, i, v, s, dt) }
  for (const [k, v] of Object.entries(FUNCS)) m[k] = v[1] as (...a: number[]) => number
  const inst = new WebAssembly.Instance(new WebAssembly.Module(bytes as BufferSource), { m })
  return { w: inst.exports as unknown as Inst, bytes }
}
const same = (a: number, b: number) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b))
/** 같은 입력 열을 해석기와 WASM에 넣어 걸음마다 값·상태·깨진 걸음을 견준다 */
function compare(p: Ok, steps: number, xAt: (i: number) => number, dt = 1 / 48000, what = '') {
  const { w } = load(p, dt), vars = new Float64Array(p.names.length)
  let prevA = 0, prevW = 0, px = 0, badA = 0
  EXPR_COMPILED.on = false
  try {
    for (let i = 0; i < steps; i++) {
      const x = xAt(i), t = i * dt
      const a = stepProgram(p, x, t, prevA, px, dt, vars); if (!a.finite) badA++
      const b = w.step(x, t, prevW, px, dt)
      if (!same(a.value, b)) throw new Error(`${what} 걸음 ${i}: 해석기 ${a.value} ≠ WASM ${b}`)
      for (let k = 0; k < p.names.length; k++) if (!same(vars[k]!, w[`g${k}`]!.value as number)) throw new Error(`${what} 걸음 ${i}: 상태 ${p.names[k]} ${vars[k]} ≠ ${w[`g${k}`]!.value}`)
      prevA = a.value; prevW = b; px = x
    }
  } finally { EXPR_COMPILED.on = true }
  expect(w.bad.value, `${what} 깨진 걸음 수`).toBe(badA)
  return badA
}
const FIXED = [
  '1', 'x', '-x^2', '!x', '!(0/0)', 'x > 0.5 ? 1 : 0', '(0/0) ? 1 : 2', 'sin(2 * pi * 220 * t + prev * x * 1.5)', 'clamp(x * 3 - 1, 0, 1) * mix(0.2, 0.9, x)', 'step(0.3, x) && step(x, 0.8)', 'x || t', '(0/0) || 0', '(0/0) && 1',
  'x % 0.3 + t % 0.07', 'atan2(x - 0.5, t - 0.5)', 'pow(x, 3) - x ^ 3', 'log(x - 0.5)', '1 / (x - x)', 'sqrt(x - 0.5) + abs(-x) + floor(x * 7) + ceil(-x * 7)', 'min(x, 0/0) + 1', 'max(-0, 0) + min(0, -0)', 'round(x * 7 - 3.5) + sign(x - 0.5) + tanh(x)',
  'x == x', '(x != x) + (1e308 * 10)', 'x * 1e7', '-(x * 1e7)', 'ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)', 'a = b + 1; b = a * 0.5; a - b + prev * 0.1 + px', 'boom = boom * 10 + 1; boom', 'bad = log(-1); bad + 1',
  'r = 3.2 + x; y = r * (y + (y == 0) * 0.3) * (1 - y - (y == 0) * 0.3); y * 2 - 1',
  's = (t < 0.01 ? sin(t * 9000) : 0) + 0.498 * (delay(s, 1 / 110) + delay(s, 1 / 110 + dt)); s', 'x > 0.5 ? delay(x, 0.001) : delay(prev + 1, 0.0007) * 0.5', '(delay(x, 0.0002) > 0.5) && (delay(t, 0.0003) > 0)',
  Array.from({ length: 30 }, (_, k) => `sin(2 * pi * ${110 + k * 7} * t) / ${k + 1}`).join(' + '),
]

describe('우리가 짠 WebAssembly = 해석기(비트까지 · 상태 · 깨진 걸음 수)', () => {
  for (const src of FIXED) it(src.length > 70 ? `${src.slice(0, 67)}…(${src.length}자)` : src, () => {
    const p = parseExpr(src); if (!p.ok) throw new Error(p.error)
    for (const x of [0, 0.25, 0.731, 1, -0.4, 3]) compare(p, 600, (i) => (i % 5 === 4 ? x * 0.5 : x), 1 / 48000, `x=${x}`)
  })
  it('무작위 식 800개 × 40걸음(연산·함수·조건·상태 읽기·지연 전부, 상태 줄 0~2개)', () => {
    let seed = 4242; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
    const pick = <X,>(xs: readonly X[]): X => xs[Math.floor(rnd() * xs.length)]!
    const OPS = ['+', '-', '*', '/', '%', '^', '<', '>', '<=', '>=', '==', '!=', '&&', '||'] as const, VARS = ['x', 't', 'pi', 'prev', 'px', 'dt'] as const, FN = Object.keys(FUNCS) as (keyof typeof FUNCS)[]
    let sites = 0, names = 0
    const gen = (d: number): Expr => {
      const r = rnd()
      if (d > 0 && sites < MAX_DELAYS && r > 0.94) return { k: 'delay', i: sites++, a: gen(d - 1), s: rnd() < 0.5 ? { k: 'num', v: pick([0, 1 / 48000, 0.0003, 0.001, 5]) } : gen(d - 1) }
      if (d <= 0 || r < 0.18) return rnd() < 0.5 ? { k: 'num', v: pick([0, 1, -1, 0.5, 2, 3.25, 1e-9, 1e9, 220, -0]) } : names && rnd() < 0.3 ? { k: 'name', i: Math.floor(rnd() * names) } : { k: 'var', name: pick(VARS) }
      if (r < 0.28) return { k: 'un', op: pick(['-', '!'] as const), a: gen(d - 1) }
      if (r < 0.38) return { k: 'if', c: gen(d - 1), a: gen(d - 1), b: gen(d - 1) }
      if (r < 0.6) { const fn = pick(FN); return { k: 'call', fn, args: Array.from({ length: FUNCS[fn][0] }, () => gen(d - 1)) } }
      return { k: 'bin', op: pick(OPS), a: gen(d - 1), b: gen(d - 1) }
    }
    let broke = 0, withDelay = 0, withState = 0
    for (let n = 0; n < 800; n++) {
      sites = 0; names = Math.floor(rnd() * 3)
      const sets = Array.from({ length: names }, (_, i) => ({ i, e: gen(4) })), ast = gen(5)
      const p: Ok = { ok: true, ast, sets, names: Array.from({ length: names }, (_, i) => `n${i}`), usesTime: true, usesInput: true, usesState: true, usesPixel: false, delays: sites }
      if (sites) withDelay++; if (names) withState++
      broke += compare(p, 40, () => pick([0, 1, -1, rnd() * 4 - 2, 1e7]), 1 / 48000, `식 ${n}`)
    }
    expect(withDelay).toBeGreaterThan(100); expect(withState).toBeGreaterThan(300); expect(broke).toBeGreaterThan(500) // 지연·상태·깨지는 걸음이 실제로 많이 들어 있었음
  })
  it('모듈이 가진 것은 정해 둔 것뿐: 가져오기 = 수학 함수 표 + fmod·powop·dl, 내보내기 = step·bad·이름 상태 — 메모리·표·시작 함수 없음, 반복은 정해진 횟수 모양(boundedLoop) 하나뿐', () => {
    const p = parseExpr('a = a + x; b = delay(a, 0.01); sin(a) + b'); if (!p.ok) throw new Error(p.error)
    const mod = new WebAssembly.Module(emitExprWasm(p) as BufferSource)
    expect(WebAssembly.Module.imports(mod).map((i) => `${i.module}.${i.name}:${i.kind}`)).toEqual([...WASM_IMPORTS.map((i) => `m.${i.name}:function`), 'm.dl:function'])
    expect(WebAssembly.Module.exports(mod).map((e) => `${e.name}:${e.kind}`)).toEqual(['step:function', 'bad:global', 'g0:global', 'g1:global'])
    // 짜는 쪽 원문: 메모리 명령·eval·new Function이 없다. EXPR-LOOP-01(사용자 11-16 ADR-02 ② "기억과 반복" 진행) 뒤로 반복(loop 0x03)·가지 뛰기(br 0x0c / br_if 0x0d)는
    // **boundedLoop 한 함수 안에서만** 나온다 — 그 밖에서 내면 실패(예전 "반복 명령 없음"을 "정해진 횟수 모양만"으로 바꿈; 실제 바이트 모양은 expr-loop.test의 바이트 풀기 시험이 모든 반복에 대해 확인)
    const src = wasmSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(src).not.toMatch(/\beval\s*\(|new\s+Function|0x28\b|0x36\b|0x3f\b|0x40,\s*0x00/)
    const bl = /const boundedLoop = [\s\S]*?\n\]/.exec(src)?.[0] ?? ''
    expect(bl).toMatch(/0x03/)
    expect(src.replace(bl, '')).not.toMatch(/0x03\b|0x0c\b|0x0d\b/)
  })
  it('크기 상한: 파서가 받는 가장 큰 식들도 모듈이 16KB를 넘지 않는다(소리 스레드에서 한 번에 올리는 크기) · 숫자 상수는 작은 끝 바이트', () => {
    const big = [Array.from({ length: 30 }, (_, k) => `sin(2 * pi * ${110 + k * 7} * t) / ${k + 1}`).join(' + '), Array.from({ length: 56 }, (_, k) => `clamp(x, ${k}, t)`).join(' + '), `${Array.from({ length: 8 }, (_, k) => `n${k} = n${k} * 0.5 + x;`).join(' ')} ${Array.from({ length: 4 }, (_, k) => `delay(n${k}, 0.01)`).join(' + ')} + ${Array.from({ length: 60 }, () => '(x ? t : px)').join(' + ')}`]
    for (const src of big) { const p = parseExpr(src); if (!p.ok) throw new Error(p.error); expect(emitExprWasm(p).length).toBeLessThan(16384) }
    const one = parseExpr('1.5'); if (!one.ok) throw new Error(one.error)
    const b = [...emitExprWasm(one)], at = b.findIndex((v, i) => v === 0x44 && b[i + 7] === 0xf8 && b[i + 8] === 0x3f) // 1.5 = 00 00 00 00 00 00 f8 3f
    expect(at).toBeGreaterThan(0)
  })
  it('끄면(EXPR_WASM.on = false) 바이트를 만들지 않는다 · 틀린 식도 null · 같은 글은 한 번만 짠다', () => {
    const src = 'sin(t * 300) * x', p = parseExpr(src)
    const a = exprWasmOf(src, p); expect(a).toBeInstanceOf(Uint8Array); expect(exprWasmOf(src, p)).toBe(a)
    expect(exprWasmOf('sin(', parseExpr('sin('))).toBeNull()
    EXPR_WASM.on = false; try { expect(exprWasmOf(src, p)).toBeNull() } finally { EXPR_WASM.on = true }
  })
})
