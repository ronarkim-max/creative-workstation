/**
 * EXPR-GLSL-01(ADR-02 ②의 그림 쪽 · 사용자 승인 2026-11-13 07:2x "보안 설정 한 줄(식을 우리 WASM·셰이더로)" · 17:39 "이미 승인된 셰이더 쪽 식 실행을 진행"):
 * 같은 식 트리를 **앱이 직접** GLSL ES 3.00 글로 옮긴다 — 픽셀(또는 꼭짓점)마다 GPU가 계산. 사람·AI·파일에서 들어오는 것은 여전히 식 글뿐이고, 셰이더 글은 받지 않는다.
 * 만드는 글의 모양: 함수 되부름·텍스처 읽기 없음 · 반복은 식의 sum·fold(EXPR-LOOP-01)에서 나온 **상수 횟수 for**만(반복마다 도우미 함수 하나 — 안쪽 반복이 먼저 정의됨) — 끝없이 돌 수 없음. 쓰는 이름은 이 파일이 정한 것뿐.
 * 뜻의 기준은 해석기(expr.ts). 다만 GPU는 32비트 실수라 **비트까지 같지는 않다**(시험은 허용 오차로 견줌) — 큰 t에서는 정밀도가 먼저 떨어진다.
 * 옮기지 못하는 식(정직하게 거절): 이름 붙인 상태 · prev · px · delay — 픽셀마다 따로 계산하는 셰이더에는 "앞 걸음"이 없다(그런 식은 소리·조절값 쪽에서 돈다).
 * 정의 밖 계산(음수의 log·sqrt, 0으로 나누기 등)은 해석기에서는 NaN/무한 → 마지막에 0이지만 GPU마다 다를 수 있다 — 마지막 지킴(숫자가 아니면 0 · ±1e6)은 같이 넣되 그 경우의 일치는 약속하지 않는다.
 */
import { MAX_LOCALS, STATE_LIMIT, type Expr, type ParseResult } from './expr.ts'

export const EXPR_GLSL = { on: true }
export type ExprGlsl = { ok: true; body: string; uses: { x: boolean; t: boolean; dt: boolean; u: boolean; v: boolean } } | { ok: false; why: string }

/** 식 값 함수 `float cwExpr(float x, float t, float dt, float u, float v)`(u·v = 그림 식의 위치, 왼쪽 위가 0·0)와 도우미들(셰이더 조각 — #version·main은 쓰는 쪽이 붙임) */
export const EXPR_GLSL_HELPERS = `
bool cwT(float v) { return v != 0.0 && !isnan(v); }
float cwB(bool b) { return b ? 1.0 : 0.0; }
float cwNaN() { return intBitsToFloat(0x7fc00000); }
float cwMod(float a, float b) { return a - b * trunc(a / b); }
float cwPow(float a, float b) {
  if (b == 0.0) return 1.0;
  if (a >= 0.0) return pow(a, b);
  if (fract(b) != 0.0) return cwNaN();
  float p = pow(-a, b);
  return mod(abs(b), 2.0) == 1.0 ? -p : p;
}
float cwGuard(float v) { if (isnan(v) || isinf(v)) return 0.0; return clamp(v, -${STATE_LIMIT.toFixed(1)}, ${STATE_LIMIT.toFixed(1)}); }
`
const lit = (v: number): string => { if (!Number.isFinite(v)) return 'cwNaN()'; const s = Math.fround(v) === v && Number.isInteger(v) && Math.abs(v) < 1e9 ? v.toFixed(1) : v.toExponential(9); return v < 0 ? `(${s})` : s }
const ONE: Record<string, string> = { sin: 'sin', cos: 'cos', tan: 'tan', abs: 'abs', floor: 'floor', ceil: 'ceil', sqrt: 'sqrt', exp: 'exp', log: 'log', tanh: 'tanh', sign: 'sign' }

/**
 * 픽셀(또는 꼭짓점)마다 따로 계산하는 쪽에 **없는 것**을 쓰는 식의 이유(없으면 null) — 이름 붙인 상태 · prev · px · delay.
 * 셰이더 변환과 CPU 그림이 같은 기준을 쓴다(EXPR-PICTURE-01: 한쪽만 그리고 다른 쪽은 거절하는 일이 없게).
 */
/** 식 그림(픽셀마다 계산)에서 못 쓰는 것 — stateRefusal이 거르는 것과 같은 목록(AI·사람 설명 글이 이 목록에서 만들어짐, 요청표 60) */
export const PICTURE_NO_STATE = ['이름 붙인 상태 줄(`이름 = 식;`)', 'prev', 'px', 'delay'] as const
export function stateRefusal(p: Extract<ParseResult, { ok: true }>): string | null {
  if (p.sets.length || p.names.length) return '이름 붙인 상태가 있는 식은 셰이더로 옮길 수 없어요(픽셀마다 따로 계산 — 앞 걸음이 없음)'
  if (p.delays) return 'delay가 있는 식은 셰이더로 옮길 수 없어요(기억이 없음)'
  let name: string | null = null
  const walk = (e: Expr): void => {
    switch (e.k) {
      case 'var': if (e.name === 'prev' || e.name === 'px') name ??= e.name; return
      case 'un': walk(e.a); return
      case 'if': walk(e.c); walk(e.a); walk(e.b); return
      case 'call': e.args.forEach(walk); return
      case 'bin': walk(e.a); walk(e.b); return
      case 'delay': walk(e.a); walk(e.s); return
      case 'loop': if (e.init) walk(e.init); walk(e.body); return
      default: return
    }
  }
  walk(p.ast)
  return name ? `${name}(앞 걸음 값)을 쓰는 식은 셰이더로 옮길 수 없어요` : null
}

export function emitExprGlsl(p: ParseResult): ExprGlsl {
  if (!EXPR_GLSL.on) return { ok: false, why: '셰이더 길이 꺼져 있음' }
  if (!p.ok) return { ok: false, why: p.error }
  const why = stateRefusal(p); if (why) return { ok: false, why }
  const uses = { x: false, t: false, dt: false, u: false, v: false }
  let bad: string | null = null
  /** 반복 도우미 함수들(안쪽이 먼저) — `float cwLn(x, t, dt, u, v, L[, init])`, L = 반복 지역 칸(값으로 넘어와 그 안에서만 바뀜) */
  const loops: string[] = []
  const sig = `float x, float t, float dt, float u, float v, float L[${MAX_LOCALS}]`
  const g = (e: Expr): string => {
    switch (e.k) {
      case 'local': return `L[${e.i}]`
      case 'loop': {
        const init = e.fold ? g(e.init!) : '', b = g(e.body), name = `cwL${loops.length}`
        loops.push(e.fold
          ? `float ${name}(${sig}, float a0) { float a = a0; for (int i = 0; i < ${e.n}; i++) { L[${e.ks}] = float(i); L[${e.as}] = a; a = ${b}; } return a; }`
          : `float ${name}(${sig}) { float acc = 0.0; for (int i = 0; i < ${e.n}; i++) { L[${e.ks}] = float(i); acc = acc + ${b}; } return acc; }`)
        return e.fold ? `${name}(x, t, dt, u, v, L, ${init})` : `${name}(x, t, dt, u, v, L)`
      }
      case 'num': return lit(e.v)
      case 'var':
        if (e.name === 'prev' || e.name === 'px') { bad = `${e.name}(앞 걸음 값)을 쓰는 식은 셰이더로 옮길 수 없어요`; return '0.0' } // stateRefusal이 먼저 거르지만 한 번 더
        if (e.name === 'pi') return '3.141592653589793'
        uses[e.name] = true; return e.name
      case 'name': case 'delay': bad = '상태·기억이 있는 식은 셰이더로 옮길 수 없어요'; return '0.0'
      case 'un': return e.op === '-' ? `(-${g(e.a)})` : `cwB(!cwT(${g(e.a)}))`
      case 'if': return `(cwT(${g(e.c)}) ? ${g(e.a)} : ${g(e.b)})`
      case 'call': {
        const a = e.args.map(g)
        if (ONE[e.fn]) return `${ONE[e.fn]}(${a[0]})`
        switch (e.fn) {
          case 'round': return `floor(${a[0]} + 0.5)` // Math.round: 반은 위로
          case 'min': return `min(${a[0]}, ${a[1]})`; case 'max': return `max(${a[0]}, ${a[1]})`
          case 'pow': return `cwPow(${a[0]}, ${a[1]})`; case 'atan2': return `atan(${a[0]}, ${a[1]})`
          case 'step': return `cwB(${a[1]} >= ${a[0]})`
          case 'clamp': return `min(${a[2]}, max(${a[1]}, ${a[0]}))`
          case 'mix': return `(${a[0]} + (${a[1]} - ${a[0]}) * ${a[2]})`
          default: bad = `모르는 함수 ${String(e.fn)}`; return '0.0'
        }
      }
      case 'bin': {
        const a = g(e.a), b = g(e.b)
        switch (e.op) {
          case '+': case '-': case '*': case '/': return `(${a} ${e.op} ${b})`
          case '%': return `cwMod(${a}, ${b})`; case '^': return `cwPow(${a}, ${b})`
          case '<': case '>': case '<=': case '>=': case '==': case '!=': return `cwB(${a} ${e.op} ${b})`
          case '&&': return `cwB(cwT(${a}) && cwT(${b}))`; case '||': return `cwB(cwT(${a}) || cwT(${b}))`
        }
      }
    }
  }
  const body = g(p.ast)
  if (bad) return { ok: false, why: bad }
  if (!loops.length) return { ok: true, body: `${EXPR_GLSL_HELPERS}\nfloat cwExpr(float x, float t, float dt, float u, float v) { return cwGuard(${body}); }\n`, uses }
  const zero = `float[${MAX_LOCALS}](${Array(MAX_LOCALS).fill('0.0').join(', ')})`
  return { ok: true, body: `${EXPR_GLSL_HELPERS}\n${loops.join('\n')}\nfloat cwExpr(float x, float t, float dt, float u, float v) { float L[${MAX_LOCALS}] = ${zero}; return cwGuard(${body}); }\n`, uses }
}
