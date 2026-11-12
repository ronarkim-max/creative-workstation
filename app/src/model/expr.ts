/**
 * CW-703 첫 조각 — 작품 안에 **글로 쓴 계산 규칙**(식) 노드. 자바스크립트를 실행하지 않는다(eval·new Function 없음):
 * 이 파일의 작은 해석기만 돈다 — 숫자·변수 x(들어온 값)·t(결과 시계 초)·정한 함수·사칙/거듭제곱/비교/조건(?:). 반복·할당·바깥 접근 없음.
 * 크기 상한(글 2000자·노드 400개)이 있어 끝없이 돌 수 없다. 숫자가 아닌 결과(NaN·∞)는 0으로 내고 그렇다고 표시한다.
 * 상태(CW-800): prev(이 노드의 바로 앞 출력)·px(바로 앞 입력)를 쓰면 상태 노드 — 결과 바퀴가 이어서 계산(loop/expr-live.ts), effect stateful.
 *
 * PD-07 이름 붙인 상태(Max gen~의 History 차용): `이름 = 식;`을 앞에 여러 줄 쓰고 마지막에 내보낼 식. 이름은 다음 바퀴(샘플)까지 남는 상태 —
 * 그 줄보다 앞에서 읽으면 앞 바퀴 값(처음 0), 뒤에서 읽으면 이번에 정한 값. 반복·바깥 접근은 여전히 없음(줄 수·크기 상한). dt = 한 바퀴 시간(초).
 * 예) `ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)` — 위상을 스스로 쌓는 발진기.
 * 정직: 이것은 "임의 코드 노드"(JS·GLSL·WASM·DSP 컴파일)가 아니다. 그것은 새 보안 경계라 사용자 승인 대기(CODE-NODE-Q, OPEN_ISSUES).
 * 기법 차용: Pratt 연산자 우선순위 파싱(Pratt 1973) · Max [expr]·TouchDesigner 식처럼 "작은 식 언어"를 노드 안에 두는 방식.
 */

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'var'; name: 'x' | 't' | 'pi' | 'prev' | 'px' | 'dt' }
  | { k: 'name'; i: number }
  | { k: 'un'; op: '-' | '!'; a: Expr }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '%' | '^' | '<' | '>' | '<=' | '>=' | '==' | '!=' | '&&' | '||'; a: Expr; b: Expr }
  | { k: 'if'; c: Expr; a: Expr; b: Expr }
  | { k: 'call'; fn: keyof typeof FUNCS; args: Expr[] }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const FUNCS = {
  sin: [1, Math.sin], cos: [1, Math.cos], tan: [1, Math.tan], abs: [1, Math.abs], floor: [1, Math.floor], ceil: [1, Math.ceil], round: [1, Math.round],
  sqrt: [1, Math.sqrt], exp: [1, Math.exp], log: [1, Math.log], tanh: [1, Math.tanh], sign: [1, Math.sign],
  min: [2, Math.min], max: [2, Math.max], pow: [2, Math.pow], atan2: [2, Math.atan2], step: [2, (e: number, v: number) => (v >= e ? 1 : 0)],
  clamp: [3, clamp], mix: [3, (a: number, b: number, f: number) => a + (b - a) * f],
} as const satisfies Record<string, readonly [number, (...a: number[]) => number]>

export const MAX_SOURCE = 2000
export const MAX_NODES = 400
/** 이름 붙인 상태 수 상한(ASSUMPTION — 소리 스레드에서 샘플마다 도는 비용) */
export const MAX_NAMES = 8
const RESERVED = new Set(['x', 't', 'pi', 'prev', 'px', 'dt'])
export interface StateSet { i: number; e: Expr }

export type ParseResult = { ok: true; ast: Expr; usesTime: boolean; usesInput: boolean; usesState: boolean; sets: StateSet[]; names: string[] } | { ok: false; error: string; at: number }

export function parseExpr(src: string): ParseResult {
  if (typeof src !== 'string') return { ok: false, error: '식이 글이 아니에요', at: 0 }
  if (src.length > MAX_SOURCE) return { ok: false, error: `식이 ${MAX_SOURCE}자보다 길어요`, at: MAX_SOURCE }
  const toks: { t: string; at: number }[] = []
  const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[A-Za-z_]\w*|<=|>=|==|!=|&&|\|\||[-+*/%^()<>!?:,=;])/gy
  let m: RegExpExecArray | null, pos = 0
  while (pos < src.length) {
    re.lastIndex = pos
    if (!(m = re.exec(src))) { if (/^\s*$/.test(src.slice(pos))) break; return { ok: false, error: `알 수 없는 글자 "${src.slice(pos).trim()[0]}"`, at: pos } }
    toks.push({ t: m[1]!, at: pos }); pos = re.lastIndex
  }
  let i = 0, count = 0, usesTime = false, usesInput = false, usesState = false
  // 이름 붙인 상태: 줄 머리의 `이름 =`를 먼저 모아 번호를 정한다(앞에서 읽어도 앞 바퀴 값)
  const names: string[] = []
  for (let k = 0; k + 1 < toks.length; k++) if ((k === 0 || toks[k - 1]!.t === ';') && /^[A-Za-z_]/.test(toks[k]!.t) && toks[k + 1]!.t === '=') {
    const nm = toks[k]!.t
    if (RESERVED.has(nm) || Object.hasOwn(FUNCS, nm)) return { ok: false, error: `"${nm}"는 정해진 이름이라 상태 이름으로 못 써요`, at: toks[k]!.at }
    if (!names.includes(nm)) names.push(nm)
    if (names.length > MAX_NAMES) return { ok: false, error: `상태 이름은 ${MAX_NAMES}개까지예요`, at: toks[k]!.at }
  }
  const fail = (msg: string): never => { throw Object.assign(new Error(msg), { at: toks[i]?.at ?? src.length }) }
  const mk = <T extends Expr>(e: T): T => { if (++count > MAX_NODES) fail(`식이 너무 커요(${MAX_NODES}개 넘음)`); return e }
  const peek = () => toks[i]?.t
  const eat = (t: string) => { if (peek() !== t) fail(`"${t}"가 있어야 해요`); i++ }
  const BIN: Record<string, [number, 'L' | 'R']> = { '||': [1, 'L'], '&&': [2, 'L'], '==': [3, 'L'], '!=': [3, 'L'], '<': [4, 'L'], '>': [4, 'L'], '<=': [4, 'L'], '>=': [4, 'L'], '+': [5, 'L'], '-': [5, 'L'], '*': [6, 'L'], '/': [6, 'L'], '%': [6, 'L'], '^': [8, 'R'] }
  const atom = (): Expr => {
    const t = peek()
    if (t === undefined) return fail('식이 덜 끝났어요')
    i++
    if (/^[\d.]/.test(t)) { const v = Number(t); if (!Number.isFinite(v)) fail('숫자가 이상해요'); return mk({ k: 'num', v }) }
    if (t === '(') { const e = expr(0); eat(')'); return e }
    if (t === '-' || t === '!') return mk({ k: 'un', op: t, a: expr(7) }) // -x^2 = -(x^2)
    if (/^[A-Za-z_]/.test(t)) {
      if (t === 'x') { usesInput = true; return mk({ k: 'var', name: 'x' }) }
      if (t === 't') { usesTime = true; return mk({ k: 'var', name: 't' }) }
      if (t === 'pi') return mk({ k: 'var', name: 'pi' })
      // CW-800 상태: prev = 이 노드의 바로 앞 출력, px = 바로 앞 입력(결과 바퀴마다 이어짐 — 처음엔 0)
      if (t === 'prev' || t === 'px' || t === 'dt') { usesState = true; return mk({ k: 'var', name: t }) }
      if (names.includes(t)) { usesState = true; return mk({ k: 'name', i: names.indexOf(t) }) }
      if (!Object.hasOwn(FUNCS, t)) return fail(`모르는 이름 "${t}" (쓸 수 있는 것: x, t, pi, prev, px, dt, ${names.length ? `${names.join(', ')}, ` : ''}${Object.keys(FUNCS).join(', ')})`)
      const fn = t as keyof typeof FUNCS, args: Expr[] = []
      eat('(')
      if (peek() !== ')') { args.push(expr(0)); while (peek() === ',') { i++; args.push(expr(0)) } }
      eat(')')
      if (args.length !== FUNCS[fn][0]) fail(`${fn}는 값 ${FUNCS[fn][0]}개가 필요해요`)
      return mk({ k: 'call', fn, args })
    }
    return fail(`여기에 "${t}"가 올 수 없어요`)
  }
  const expr = (min: number): Expr => {
    let a = atom()
    for (;;) {
      const op = peek()
      if (op === '?' && min === 0) { i++; const x = expr(0); eat(':'); const y = expr(0); a = mk({ k: 'if', c: a, a: x, b: y }); continue }
      const info = op !== undefined ? BIN[op] : undefined
      if (!info || info[0] < min) return a
      i++
      const b = expr(info[1] === 'L' ? info[0] + 1 : info[0])
      a = mk({ k: 'bin', op: op as Extract<Expr, { k: 'bin' }>['op'], a, b })
    }
  }
  try {
    if (!toks.length) return { ok: false, error: '식이 비어 있어요', at: 0 }
    const sets: StateSet[] = []
    while (/^[A-Za-z_]/.test(peek() ?? '') && toks[i + 1]?.t === '=') { const nm = toks[i]!.t; i += 2; sets.push({ i: names.indexOf(nm), e: expr(0) }); eat(';'); if (i >= toks.length) fail('마지막에 내보낼 식이 있어야 해요') }
    const ast = expr(0)
    if (peek() === '=') fail('"="는 줄 머리의 상태 이름 뒤에만 써요(같은지 볼 때는 ==)')
    if (i < toks.length) fail(`남은 글이 있어요: "${toks[i]!.t}"`)
    if (names.length) usesState = true
    return { ok: true, ast, usesTime, usesInput, usesState, sets, names }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), at: (e as { at?: number }).at ?? 0 }
  }
}

export function evalExpr(e: Expr, x: number, t: number, prev = 0, px = 0, dt = 0, vars?: ArrayLike<number>): number {
  const ev = (a: Expr) => evalExpr(a, x, t, prev, px, dt, vars)
  switch (e.k) {
    case 'num': return e.v
    case 'name': return vars?.[e.i] ?? 0
    case 'var': return e.name === 'x' ? x : e.name === 't' ? t : e.name === 'prev' ? prev : e.name === 'px' ? px : e.name === 'dt' ? dt : Math.PI
    case 'un': { const a = ev(e.a); return e.op === '-' ? -a : a ? 0 : 1 }
    case 'if': return ev(e.c) ? ev(e.a) : ev(e.b)
    case 'call': { const [, f] = FUNCS[e.fn]; return (f as (...a: number[]) => number)(...e.args.map(ev)) }
    case 'bin': {
      const a = ev(e.a), b = ev(e.b)
      switch (e.op) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a % b; case '^': return a ** b
        case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b); case '==': return +(a === b); case '!=': return +(a !== b)
        case '&&': return a && b ? 1 : 0; case '||': return a || b ? 1 : 0
      }
    }
  }
}

/**
 * ADR-02 ① 닫힘 함수 묶기(EXPR-CLOSURE-01, 사용자 위임 2026-11-12 22:19) — 식 트리를 **한 번** 훑어 작은 함수들의 사슬로 만든다.
 * 자바스크립트 글을 만들어 실행하지 않는다(eval·new Function·WASM 없음 — 배포본 CSP 그대로, 새 권한 없음). 언어·뜻은 그대로이고 빠르기만 달라진다.
 * 뜻의 기준은 여전히 위 `evalExpr`(해석기): 계산 순서·쓰는 수학 함수가 같아 값이 **비트까지 같아야** 한다(expr-compile.test.ts가 고정 식 + 무작위 식으로 지킴 — 시험한 식에서 확인한 것이지 모든 식의 증명은 아님).
 * 같은 식 글을 여러 노드가 쓰면 묶은 것과 값 칸(ctx)을 함께 쓴다 — 부를 때마다 모든 칸을 다시 채우므로 차례로 부르는 한 안전(식 안에서 같은 식을 다시 부르는 길은 언어에 없음).
 * 되돌리기: `EXPR_COMPILED.on = false`면 모든 길이 해석기로 돈다(시험·비교·문제 때).
 * 차용: 닫힘 함수 사슬("closure compilation" — Feeley & Lapalme 1987, 해석기를 미리 풀어 두는 고전 기법). 잰 근거: pk-reports/ADR-02-comparison-R3.md B열.
 */
export const EXPR_COMPILED = { on: true }
/** 한 바퀴의 값들(닫힘 함수가 읽는 곳 — 바퀴마다 새로 만들지 않고 값만 바꿔 씀) */
export interface ExprCtx { x: number; t: number; prev: number; px: number; dt: number; v: ArrayLike<number> }
export type ExprFn = (c: ExprCtx) => number
const NO_VARS: ArrayLike<number> = new Float64Array(0)
export function compileExpr(e: Expr): ExprFn {
  switch (e.k) {
    case 'num': { const v = e.v; return () => v }
    case 'name': { const i = e.i; return (c) => c.v[i] ?? 0 }
    case 'var': switch (e.name) { case 'x': return (c) => c.x; case 't': return (c) => c.t; case 'prev': return (c) => c.prev; case 'px': return (c) => c.px; case 'dt': return (c) => c.dt; default: return () => Math.PI }
    case 'un': { const a = compileExpr(e.a); return e.op === '-' ? (c) => -a(c) : (c) => (a(c) ? 0 : 1) }
    case 'if': { const q = compileExpr(e.c), a = compileExpr(e.a), b = compileExpr(e.b); return (c) => (q(c) ? a(c) : b(c)) }
    case 'call': {
      const f = FUNCS[e.fn][1] as (...a: number[]) => number, as = e.args.map(compileExpr)
      if (as.length === 1) { const a = as[0]!; return (c) => f(a(c)) }
      if (as.length === 2) { const a = as[0]!, b = as[1]!; return (c) => f(a(c), b(c)) }
      if (as.length === 3) { const a = as[0]!, b = as[1]!, d = as[2]!; return (c) => f(a(c), b(c), d(c)) }
      return (c) => f(...as.map((q) => q(c))) // 파서는 값 1~3개만 내지만, 다른 개수의 트리가 와도 해석기와 같은 뜻으로
    }
    case 'bin': {
      const a = compileExpr(e.a), b = compileExpr(e.b)
      // 해석기와 같은 순서: a 먼저, b 다음(둘 다 늘 계산 — && · ||도 건너뛰지 않음. 부작용이 없어 값은 같지만 순서를 맞춰 둠)
      switch (e.op) {
        case '+': return (c) => a(c) + b(c); case '-': return (c) => a(c) - b(c); case '*': return (c) => a(c) * b(c); case '/': return (c) => a(c) / b(c)
        case '%': return (c) => a(c) % b(c); case '^': return (c) => a(c) ** b(c)
        case '<': return (c) => +(a(c) < b(c)); case '>': return (c) => +(a(c) > b(c)); case '<=': return (c) => +(a(c) <= b(c)); case '>=': return (c) => +(a(c) >= b(c))
        case '==': return (c) => +(a(c) === b(c)); case '!=': return (c) => +(a(c) !== b(c))
        case '&&': return (c) => { const p = a(c), q = b(c); return p && q ? 1 : 0 }; case '||': return (c) => { const p = a(c), q = b(c); return p || q ? 1 : 0 }
      }
    }
  }
}
interface CompiledProgram { out: ExprFn; sets: { i: number; f: ExprFn }[]; ctx: ExprCtx }
const compiled = new WeakMap<object, CompiledProgram>()
/** 해석된 식마다 한 번만 묶는다(해석 결과 객체에 붙여 둠 — 식이 버려지면 함께 사라짐) */
function compiledOf(p: Extract<ParseResult, { ok: true }>): CompiledProgram {
  let c = compiled.get(p)
  if (!c) { c = { out: compileExpr(p.ast), sets: p.sets.map((s) => ({ i: s.i, f: compileExpr(s.e) })), ctx: { x: 0, t: 0, prev: 0, px: 0, dt: 0, v: NO_VARS } }; compiled.set(p, c) }
  return c
}

/** 노드의 식을 x·t에서 계산. 해석 안 되거나 숫자가 아니면 0(그 이유는 exprProblem) */
const cache = new Map<string, ParseResult>()
/** 상태 식이 끝없이 커지지 않게(되먹임 prev) — 넘으면 이 값으로 자르고 finite=false로 알림 */
export const STATE_LIMIT = 1e6
export function exprParsed(src: string): ParseResult {
  let p = cache.get(src)
  if (!p) { p = parseExpr(src); if (cache.size > 200) cache.clear(); cache.set(src, p) }
  return p
}
/** 한 바퀴: 상태 줄을 차례로 정하고(깨진 값은 0, 상한으로 자름 — 그렇다고 finite=false) 내보낼 값을 계산. vars는 이 노드의 상태(바뀜) */
export function stepProgram(p: Extract<ParseResult, { ok: true }>, x: number, t: number, prev: number, px: number, dt: number, vars: { [i: number]: number; length: number }): { value: number; finite: boolean } {
  let finite = true
  if (EXPR_COMPILED.on) {
    const k = compiledOf(p), c = k.ctx
    c.x = x; c.t = t; c.prev = prev; c.px = px; c.dt = dt; c.v = vars
    for (const q of k.sets) {
      let v = q.f(c)
      if (!Number.isFinite(v)) { v = 0; finite = false } else if (Math.abs(v) > STATE_LIMIT) { v = Math.sign(v) * STATE_LIMIT; finite = false }
      vars[q.i] = v
    }
    const v = k.out(c)
    c.v = NO_VARS // 남의 상태 배열을 붙들고 있지 않게(식 함수는 숫자 계산뿐이라 던지지 않음 — 던져도 다음 부름이 모든 칸을 다시 채움)
    if (!Number.isFinite(v)) return { value: 0, finite: false }
    if (Math.abs(v) > STATE_LIMIT) return { value: Math.sign(v) * STATE_LIMIT, finite: false }
    return { value: v, finite }
  }
  for (const s of p.sets) {
    let v = evalExpr(s.e, x, t, prev, px, dt, vars)
    if (!Number.isFinite(v)) { v = 0; finite = false } else if (Math.abs(v) > STATE_LIMIT) { v = Math.sign(v) * STATE_LIMIT; finite = false }
    vars[s.i] = v
  }
  const v = evalExpr(p.ast, x, t, prev, px, dt, vars)
  if (!Number.isFinite(v)) return { value: 0, finite: false }
  if (Math.abs(v) > STATE_LIMIT) return { value: Math.sign(v) * STATE_LIMIT, finite: false }
  return { value: v, finite }
}
export function runExpr(src: string, x: number, t: number, prev = 0, px = 0, dt = 0, vars?: { [i: number]: number; length: number }): { value: number; finite: boolean } {
  const p = exprParsed(src)
  if (!p.ok) return { value: 0, finite: false }
  if (p.sets.length || vars) return stepProgram(p, x, t, prev, px, dt, vars ?? new Float64Array(p.names.length))
  let v: number
  if (EXPR_COMPILED.on) { const k = compiledOf(p), c = k.ctx; c.x = x; c.t = t; c.prev = prev; c.px = px; c.dt = dt; c.v = NO_VARS; v = k.out(c) } else v = evalExpr(p.ast, x, t, prev, px, dt)
  if (!Number.isFinite(v)) return { value: 0, finite: false }
  if (Math.abs(v) > STATE_LIMIT) return { value: Math.sign(v) * STATE_LIMIT, finite: false }
  return { value: v, finite: true }
}
