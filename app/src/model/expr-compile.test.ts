/**
 * EXPR-CLOSURE-01 (ADR-02 ①) — 닫힘 함수로 묶은 식 = 해석기(evalExpr)와 **비트까지 같은 값**. 등급: unit(실제 계산, 두 길을 같은 입력으로 돌려 Object.is로 비교).
 * 고정 식(제품·시험·보고서에 나오는 것 + 상태·깨지는 값) + 무작위로 만든 식 1,500개. 언어·권한은 그대로(eval·new Function·WASM을 쓰지 않음을 원문에서 확인).
 */
import { describe, expect, it } from 'vitest'
import exprSource from './expr.ts?raw'
import { EXPR_COMPILED, FUNCS, MAX_DELAYS, delayMemOf, compileExpr, evalExpr, parseExpr, runExpr, stepProgram, type Expr, type ExprCtx } from './expr.ts'

const FIXED = [
  '1', 'x', 't', 'pi', '-x^2', '!x', 'x > 0.5 ? 1 : 0', 'sin(2 * pi * 220 * t)', 'sin(2 * pi * 220 * t + prev * x * 1.5)',
  'clamp(x * 3 - 1, 0, 1) * mix(0.2, 0.9, x)', 'step(0.3, x) && step(x, 0.8)', 'x || t', 'x % 0.3 + t % 0.07', 'atan2(x - 0.5, t - 0.5)', 'pow(x, 3) - x ^ 3',
  'log(x - 0.5)', '1 / (x - x)', 'sqrt(-1)', '0 / 0 == 0 / 0', 'x == x', '(x != x) + (1e308 * 10)', '-(1e308 * 10) < 0', 'tanh(1e6 * x) * sign(x - 0.5)', 'round(x * 7) / 7 + floor(t * 3) - ceil(-t)',
  'ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)', 'acc = acc + x * dt; acc', 'a = b + 1; b = a * 0.5; a - b + prev * 0.1 + px',
  'r = 3.2 + x; y = r * (y + (y == 0) * 0.3) * (1 - y - (y == 0) * 0.3); y * 2 - 1', 'boom = boom * 10 + 1; boom', 'bad = log(-1); bad + 1',
  Array.from({ length: 30 }, (_, k) => `sin(2 * pi * ${110 + k * 7} * t) / ${k + 1}`).join(' + '),
]
const same = (a: number, b: number) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b))
const XS = [0, 0.25, 0.5, 0.731, 1, -0.4, 3]

describe('묶은 식 = 해석기(비트까지)', () => {
  for (const src of FIXED) it(src.length > 70 ? `${src.slice(0, 67)}…(${src.length}자)` : src, () => {
    const p = parseExpr(src); if (!p.ok) throw new Error(p.error)
    const names = p.names.length
    for (const x of XS) {
      const va = new Float64Array(names), vb = new Float64Array(names)
      let pa = 0, pb = 0, pxa = 0
      for (let i = 0; i < 400; i++) {
        const t = i / 48000 + (i % 7) * 0.013, dt = 1 / 48000
        EXPR_COMPILED.on = false; const a = stepProgram(p, x, t, pa, pxa, dt, va)
        EXPR_COMPILED.on = true; const b = stepProgram(p, x, t, pb, pxa, dt, vb)
        if (!same(a.value, b.value) || a.finite !== b.finite) throw new Error(`샘플 ${i} x=${x}: 해석기 ${a.value}/${a.finite} ≠ 묶음 ${b.value}/${b.finite}`)
        for (let k = 0; k < names; k++) if (!same(va[k]!, vb[k]!)) throw new Error(`샘플 ${i}: 상태 ${p.names[k]} ${va[k]} ≠ ${vb[k]}`)
        pa = a.value; pb = b.value; pxa = x
      }
    }
  })

  it('무작위 식 1,500개(깊이 6, 연산·함수·조건·상태 읽기 전부) — 자르기 전 날값까지 같다(NaN·±∞·-0 포함)', () => {
    let seed = 20261112
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!
    const OPS = ['+', '-', '*', '/', '%', '^', '<', '>', '<=', '>=', '==', '!=', '&&', '||'] as const, VARS = ['x', 't', 'pi', 'prev', 'px', 'dt'] as const, FN = Object.keys(FUNCS) as (keyof typeof FUNCS)[]
    let sites = 0
    const gen = (d: number): Expr => {
      const r = rnd()
      if (d > 0 && sites < MAX_DELAYS && r > 0.93) return { k: 'delay', i: sites++, a: gen(d - 1), s: rnd() < 0.5 ? { k: 'num', v: pick([0, 1 / 48000, 0.0003, 0.001, 5]) } : gen(d - 1) } // EXPR-MEMORY-01: 지연 자리도 섞음
      if (d <= 0 || r < 0.18) return rnd() < 0.5 ? { k: 'num', v: pick([0, 1, -1, 0.5, 2, 3.25, 1e-9, 1e9, 220]) } : rnd() < 0.85 ? { k: 'var', name: pick(VARS) } : { k: 'name', i: Math.floor(rnd() * 3) }
      if (r < 0.28) return { k: 'un', op: pick(['-', '!'] as const), a: gen(d - 1) }
      if (r < 0.38) return { k: 'if', c: gen(d - 1), a: gen(d - 1), b: gen(d - 1) }
      if (r < 0.6) { const fn = pick(FN); return { k: 'call', fn, args: Array.from({ length: FUNCS[fn][0] }, () => gen(d - 1)) } }
      return { k: 'bin', op: pick(OPS), a: gen(d - 1), b: gen(d - 1) }
    }
    let nonFinite = 0, total = 0, withDelay = 0
    for (let n = 0; n < 1500; n++) {
      sites = 0
      const e = gen(6), f = compileExpr(e), vars = new Float64Array([rnd() * 4 - 2, rnd(), -0]), vars2 = Float64Array.from(vars) // 지연 기억은 상태 배열마다 따로 — 두 길이 각자 자기 기억을 씀
      if (sites) withDelay++
      for (let i = 0; i < 12; i++) {
        const c: ExprCtx = { x: pick([0, 1, -1, rnd() * 4 - 2, 1e7]), t: rnd() * 10, prev: rnd() * 2 - 1, px: rnd(), dt: 1 / 48000, v: vars2, m: delayMemOf(vars2) }
        const a = evalExpr(e, c.x, c.t, c.prev, c.px, c.dt, vars), b = f(c)
        total++; if (!Number.isFinite(a)) nonFinite++
        if (!same(a, b)) throw new Error(`식 ${n} 입력 ${i}: 해석기 ${a} ≠ 묶음 ${b} · ${JSON.stringify(e).slice(0, 300)}`)
      }
    }
    expect(total).toBe(18000)
    expect(withDelay).toBeGreaterThan(100) // 지연이 든 식도 실제로 많이 비교됨
    expect(nonFinite).toBeGreaterThan(200) // 깨지는 값도 실제로 비교에 들어 있었음(비교가 쉬운 값만 본 것이 아님)
  })

  it('runExpr(상태 없는 길)도 같고, 끄면(EXPR_COMPILED.on=false) 해석기로 돈다 · 이름 상태를 안 주면 0', () => {
    for (const src of ['sin(x * 3) + t', 'log(x - 2)', 'x * 1e7', 'ph = ph + x; ph']) for (const x of XS) {
      EXPR_COMPILED.on = false; const a = runExpr(src, x, 0.37, 0.2, 0.1, 0.01)
      EXPR_COMPILED.on = true; const b = runExpr(src, x, 0.37, 0.2, 0.1, 0.01)
      expect(b).toEqual(a)
    }
    const p = parseExpr('q = q + 1; q'); if (!p.ok) throw new Error(p.error)
    expect(compileExpr(p.ast)({ x: 0, t: 0, prev: 0, px: 0, dt: 0, v: [] })).toBe(0)
  })

  it('새 권한 없음: 식 엔진 원문에 eval·new Function·WebAssembly·import()가 없다', () => {
    const src = exprSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(src).not.toMatch(/\beval\s*\(|new\s+Function|WebAssembly|import\s*\(/)
  })
})
