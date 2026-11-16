/**
 * EXPR-GLSL-01 등급: unit(만든 셰이더 글의 모양·거절 규칙 — 진짜 GPU에서 값이 해석기와 맞는지는 e2e expr-glsl.spec).
 */
import { describe, expect, it } from 'vitest'
import glslSource from './expr-glsl.ts?raw'
import { parseExpr } from './expr.ts'
import { EXPR_GLSL, EXPR_GLSL_HELPERS, emitExprGlsl } from './expr-glsl.ts'

const emit = (src: string) => emitExprGlsl(parseExpr(src))
describe('식 → 앱이 만든 GLSL(모양과 거절)', () => {
  it('상태 없는 식은 cwExpr(x, t, dt, u, v) 하나로 옮겨진다 · 같은 글이면 같은 셰이더 · 쓰는 입력을 알려 줌', () => {
    const a = emit('sin(2 * pi * x * 3 + t) * 0.5 + (x > 0.5 ? 1 : 0)'); if (!a.ok) throw new Error(a.why)
    expect(a.body).toContain('float cwExpr(float x, float t, float dt, float u, float v) { return cwGuard(')
    expect(a.uses).toEqual({ x: true, t: true, dt: false, u: false, v: false })
    expect(emit('sin(2 * pi * x * 3 + t) * 0.5 + (x > 0.5 ? 1 : 0)')).toEqual(a)
    const b = emit('5 % 3 + 2 ^ 3 + round(x) + step(0.5, x) + clamp(x, 0, 1) + mix(0, 1, x) + atan2(x, 1) + (!x) + (x && 1) + (x || 0) + min(x, 1) + max(x, 0) + pow(x, 2) + dt'); if (!b.ok) throw new Error(b.why)
    for (const part of ['cwMod(', 'cwPow(', 'floor(', 'cwB(', 'cwT(', 'atan(', 'min(', 'max(']) expect(b.body).toContain(part)
    expect(b.uses.dt).toBe(true)
  })
  it('거절(이유와 함께): 이름 붙인 상태 · prev · px · delay · 틀린 식 — 픽셀마다 따로 계산하는 셰이더에는 앞 걸음이 없다', () => {
    for (const src of ['y = y + x; y', 'prev * 0.9 + x', 'x - px', 'delay(x, 0.1)', 'k = k + dt; sin(k)']) { const r = emit(src); expect(r.ok, src).toBe(false); expect(!r.ok && r.why).toMatch(/셰이더로 옮길 수 없어요/) }
    expect(emit('sin(').ok).toBe(false)
  })
  it('만든 글에는 반복·건너뛰기·텍스처·다른 전역이 없다 — 식 트리의 연산과 정해 둔 도우미 이름뿐(가장 큰 식도)', () => {
    const big = [Array.from({ length: 24 }, (_, k) => `sin(2 * pi * ${110 + k * 7} * x + t) / ${k + 1}`).join(' + '), Array.from({ length: 30 }, (_, k) => `(x > ${k / 50} ? pow(x, ${k % 5}) : t % ${k + 1})`).join(' + ')]
    for (const src of big) {
      const r = emit(src); if (!r.ok) throw new Error(r.why)
      const words = new Set(r.body.replace(/\b\d+(\.\d+)?(e[+-]?\d+)?\b/g, ' ').match(/[A-Za-z_][A-Za-z0-9_]*/g))
      const allowed = new Set(['bool', 'float', 'return', 'if', 'cwT', 'cwB', 'cwNaN', 'cwMod', 'cwPow', 'cwGuard', 'cwExpr', 'isnan', 'isinf', 'intBitsToFloat', 'x7fc00000', 'trunc', 'fract', 'pow', 'mod', 'abs', 'clamp', 'v', 'a', 'b', 'p', 'x', 't', 'dt', 'u', 'e', 'sin', 'cos', 'tan', 'floor', 'ceil', 'sqrt', 'exp', 'log', 'tanh', 'sign', 'min', 'max', 'atan'])
      expect([...words].filter((w) => !allowed.has(w))).toEqual([])
      expect(r.body.length).toBeLessThan(40_000)
    }
    for (const banned of ['for', 'while', 'do ', 'texture', 'discard', 'gl_', 'uniform', '#']) expect(EXPR_GLSL_HELPERS).not.toContain(banned)
    // 옮기는 코드: while은 없고, for는 EXPR-LOOP-01의 상수 횟수 모양 하나뿐(사용자 11-16 ADR-02 ② "반복" 진행 — 예전 "반복문 없음"을 "정해진 횟수만"으로 바꿈).
    // 반복이 없는 위 식들의 만든 글에는 여전히 for가 없다(위 allowed 목록) — 반복이 든 식의 모양은 expr-loop.test가 본다
    const src = glslSource.split('export function emitExprGlsl')[1]!
    expect(src).not.toMatch(/\bwhile\s*\(/)
    const fors = src.match(/\bfor\s*\([^)]*\)/g) ?? []
    expect(fors.length).toBe(2)
    for (const f of fors) expect(f).toBe('for (int i = 0; i < ${e.n}; i++)')
  })
  it('끄면(EXPR_GLSL.on = false) 만들지 않는다', () => {
    EXPR_GLSL.on = false
    try { expect(emit('x')).toEqual({ ok: false, why: '셰이더 길이 꺼져 있음' }) } finally { EXPR_GLSL.on = true }
  })
})
