/**
 * CW-703 첫 조각 — 작품 안에 **글로 쓴 계산 규칙**(식) 노드. 자바스크립트를 실행하지 않는다(eval·new Function 없음):
 * 이 파일의 작은 해석기만 돈다 — 숫자·변수 x(들어온 값)·t(결과 시계 초)·정한 함수·사칙/거듭제곱/비교/조건(?:). 반복·할당·바깥 접근 없음.
 * 크기 상한(글 2000자·노드 400개)이 있어 끝없이 돌 수 없다. 숫자가 아닌 결과(NaN·∞)는 0으로 내고 그렇다고 표시한다.
 * 상태(CW-800): prev(이 노드의 바로 앞 출력)·px(바로 앞 입력)를 쓰면 상태 노드 — 결과 바퀴가 이어서 계산(loop/expr-live.ts), effect stateful.
 *
 * 정직: 이것은 "임의 코드 노드"(JS·GLSL·WASM·DSP 컴파일)가 아니다. 그것은 새 보안 경계라 사용자 승인 대기(CODE-NODE-Q, OPEN_ISSUES).
 * 기법 차용: Pratt 연산자 우선순위 파싱(Pratt 1973) · Max [expr]·TouchDesigner 식처럼 "작은 식 언어"를 노드 안에 두는 방식.
 */

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'var'; name: 'x' | 't' | 'pi' | 'prev' | 'px' }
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

export type ParseResult = { ok: true; ast: Expr; usesTime: boolean; usesInput: boolean; usesState: boolean } | { ok: false; error: string; at: number }

export function parseExpr(src: string): ParseResult {
  if (typeof src !== 'string') return { ok: false, error: '식이 글이 아니에요', at: 0 }
  if (src.length > MAX_SOURCE) return { ok: false, error: `식이 ${MAX_SOURCE}자보다 길어요`, at: MAX_SOURCE }
  const toks: { t: string; at: number }[] = []
  const re = /\s*(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|[A-Za-z_]\w*|<=|>=|==|!=|&&|\|\||[-+*/%^()<>!?:,])/gy
  let m: RegExpExecArray | null, pos = 0
  while (pos < src.length) {
    re.lastIndex = pos
    if (!(m = re.exec(src))) { if (/^\s*$/.test(src.slice(pos))) break; return { ok: false, error: `알 수 없는 글자 "${src.slice(pos).trim()[0]}"`, at: pos } }
    toks.push({ t: m[1]!, at: pos }); pos = re.lastIndex
  }
  let i = 0, count = 0, usesTime = false, usesInput = false, usesState = false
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
      if (t === 'prev' || t === 'px') { usesState = true; return mk({ k: 'var', name: t }) }
      if (!Object.hasOwn(FUNCS, t)) return fail(`모르는 이름 "${t}" (쓸 수 있는 것: x, t, pi, prev, px, ${Object.keys(FUNCS).join(', ')})`)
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
    const ast = expr(0)
    if (i < toks.length) fail(`남은 글이 있어요: "${toks[i]!.t}"`)
    return { ok: true, ast, usesTime, usesInput, usesState }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), at: (e as { at?: number }).at ?? 0 }
  }
}

export function evalExpr(e: Expr, x: number, t: number, prev = 0, px = 0): number {
  const ev = (a: Expr) => evalExpr(a, x, t, prev, px)
  switch (e.k) {
    case 'num': return e.v
    case 'var': return e.name === 'x' ? x : e.name === 't' ? t : e.name === 'prev' ? prev : e.name === 'px' ? px : Math.PI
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

/** 노드의 식을 x·t에서 계산. 해석 안 되거나 숫자가 아니면 0(그 이유는 exprProblem) */
const cache = new Map<string, ParseResult>()
/** 상태 식이 끝없이 커지지 않게(되먹임 prev) — 넘으면 이 값으로 자르고 finite=false로 알림 */
export const STATE_LIMIT = 1e6
export function exprParsed(src: string): ParseResult {
  let p = cache.get(src)
  if (!p) { p = parseExpr(src); if (cache.size > 200) cache.clear(); cache.set(src, p) }
  return p
}
export function runExpr(src: string, x: number, t: number, prev = 0, px = 0): { value: number; finite: boolean } {
  const p = exprParsed(src)
  if (!p.ok) return { value: 0, finite: false }
  const v = evalExpr(p.ast, x, t, prev, px)
  if (!Number.isFinite(v)) return { value: 0, finite: false }
  if (Math.abs(v) > STATE_LIMIT) return { value: Math.sign(v) * STATE_LIMIT, finite: false }
  return { value: v, finite: true }
}
