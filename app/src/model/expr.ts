/**
 * CW-703 첫 조각 — 작품 안에 **글로 쓴 계산 규칙**(식) 노드. 자바스크립트를 실행하지 않는다(eval·new Function 없음):
 * 이 파일의 작은 해석기만 돈다 — 숫자·변수 x(들어온 값)·t(결과 시계 초)·정한 함수·사칙/거듭제곱/비교/조건(?:)·정해진 횟수 반복(sum·fold, EXPR-LOOP-01). 할당(줄 머리 상태 말고)·바깥 접근 없음.
 * 크기 상한(글 2000자·노드 400개)이 있어 끝없이 돌 수 없다. 숫자가 아닌 결과(NaN·∞)는 0으로 내고 그렇다고 표시한다.
 * 상태(CW-800): prev(이 노드의 바로 앞 출력)·px(바로 앞 입력)를 쓰면 상태 노드 — 결과 바퀴가 이어서 계산(loop/expr-live.ts), effect stateful.
 *
 * PD-07 이름 붙인 상태(Max gen~의 History 차용): `이름 = 식;`을 앞에 여러 줄 쓰고 마지막에 내보낼 식. 이름은 다음 바퀴(샘플)까지 남는 상태 —
 * 그 줄보다 앞에서 읽으면 앞 바퀴 값(처음 0), 뒤에서 읽으면 이번에 정한 값. 반복·바깥 접근은 여전히 없음(줄 수·크기 상한). dt = 한 바퀴 시간(초).
 * 예) `ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)` — 위상을 스스로 쌓는 발진기.
 * 정직: 이것은 "임의 코드 노드"(JS·GLSL·WASM·DSP 컴파일)가 아니다. 그것은 새 보안 경계라 사용자 승인 대기(CODE-NODE-Q, OPEN_ISSUES).
 * EXPR-MEMORY-01(ADR-02 ②의 첫 조각 — 언어만 넓힘, 권한·CSP 변화 없음): `delay(값, 초)` = 그 값이 그만큼 전에 가졌던 값(아직 없으면 0).
 *   자리마다 자기 기억(둥근 버퍼)이 있고 그 자리가 계산될 때마다 한 칸씩 나아간다. 가장 짧은 지연은 한 바퀴(샘플) — 그래서 `y = x + 0.5 * delay(y, 0.01); y` 같은 되먹임이 된다.
 *   (그 되먹임은 한 바퀴 더 늦다 — 줄 머리 이름을 그 줄 안에서 읽으면 앞 바퀴 값이라서. 정확한 길이가 중요하면 초에서 dt를 빼서 쓴다.)
 *   메아리·빗살 필터·튕기는 현(Karplus–Strong)·플랜저·늦게 따라오는 움직임을 식으로 쓸 수 있다. 상한: 자리 MAX_DELAYS개 · MAX_DELAY_SECONDS초(또는 MAX_DELAY_SAMPLES칸). 칸 사이는 곧은 선으로 이음.
 *   차용: Max gen~ [delay]·Faust `@`·Karplus & Strong 1983. 반복문·버퍼 직접 쓰기는 아직 없음(끝없이 돌 수 없게).
 * 기법 차용: Pratt 연산자 우선순위 파싱(Pratt 1973) · Max [expr]·TouchDesigner 식처럼 "작은 식 언어"를 노드 안에 두는 방식.
 */

export type Expr =
  | { k: 'num'; v: number }
  | { k: 'var'; name: 'x' | 't' | 'pi' | 'prev' | 'px' | 'dt' | 'u' | 'v' }
  | { k: 'name'; i: number }
  | { k: 'un'; op: '-' | '!'; a: Expr }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '%' | '^' | '<' | '>' | '<=' | '>=' | '==' | '!=' | '&&' | '||'; a: Expr; b: Expr }
  | { k: 'if'; c: Expr; a: Expr; b: Expr }
  | { k: 'call'; fn: keyof typeof FUNCS; args: Expr[] }
  | { k: 'delay'; i: number; a: Expr; s: Expr }
  /** EXPR-LOOP-01 정해진 횟수 반복: sum = Σ body(k = 0…n−1) · fold = a를 init에서 시작해 n번 a ← body. ks·as = 지역 칸 번호(k·a) */
  | { k: 'loop'; fold: boolean; n: number; ks: number; as: number; init: Expr | null; body: Expr }
  /** 반복 안의 지역 이름(k·a) 읽기 */
  | { k: 'local'; i: number }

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
/** 지연 자리 수·길이 상한(ASSUMPTION — 목소리 하나가 쥐는 기억: 자리 4 × 131,072칸 × 8바이트 ≈ 4MB까지) */
export const MAX_DELAYS = 4
export const MAX_DELAY_SECONDS = 2
export const MAX_DELAY_SAMPLES = 131072
const RESERVED = new Set(['x', 't', 'pi', 'prev', 'px', 'dt', 'delay'])
/**
 * EXPR-LOOP-01(ADR-02 ② "기억과 반복" · 사용자 2026-11-16 "진행"): **정해진 횟수 반복** 두 가지 —
 *   `sum(k, 16, sin(k * x) / (k + 1))` = k = 0…15에서 body를 차례로 더함(처음 0 + 첫 값 …).
 *   `fold(k, 8, a, 시작값, a * 0.5 + k)` = a를 시작값에서 시작해 k = 0…7마다 a ← body, 마지막 a.
 * 횟수는 **글로 쓴 정수 하나**(식이 아님 — 1~MAX_LOOP_N)라 끝없이 돌 수 없고, 겹친 반복까지 한 번 계산의 body 계산 수 합이 MAX_LOOP_WORK를 넘으면 받지 않는다.
 * 반복 안에서는 delay를 못 쓴다(자리가 한 번 계산에 여러 걸음 나아가 뜻이 흐려짐). k·a는 그 반복 안에서만 보이는 이름 — 상태 이름·정해진 이름과 겹치면 안 됨.
 * 차용: Faust `sum(i, n, e)`·`seq`(정해진 횟수 — 컴파일 때 펼침) · GLSL ES의 상수 횟수 for · 함수형 fold.
 */
export const MAX_LOOP_N = 256
export const MAX_LOOP_WORK = 4096
/** 동시에 보이는 지역 칸(반복 하나가 2칸 — 겹침 4단까지) */
export const MAX_LOCALS = 8
const LOOP_WORDS = new Set(['sum', 'fold'])
/**
 * EXPR-PICTURE-01(사용자 2026-11-13 20:13 "21번은 (가)"): **그림 식**에서만 켜지는 두 이름 — u = 가로 위치, v = 세로 위치(둘 다 0~1, 칸의 가운데 기준).
 * 좌표는 기존 결과 그림(입자·시뮬레이션)과 같다: 원점 = 왼쪽 위, u는 오른쪽으로, v는 **아래로** 커진다. x·t의 뜻은 그대로.
 * 다른 식(조절·소리)에서는 켜지지 않는다 — 그쪽에서 u·v를 상태 이름으로 써 온 작품이 달라지지 않게(parseExpr의 picture 옵션).
 */
export const PICTURE_NAMES = ['u', 'v'] as const
export interface ParseOptions { /** true면 u·v가 위치 이름(그림 식) */ picture?: boolean }
export interface StateSet { i: number; e: Expr }

export type ParseResult = { ok: true; ast: Expr; usesTime: boolean; usesInput: boolean; usesState: boolean; /** 그림 식에서 u 또는 v를 씀 */ usesPixel: boolean; sets: StateSet[]; names: string[]; /** delay 자리 수(0이면 지연 기억 없음) */ delays: number } | { ok: false; error: string; at: number }

export function parseExpr(src: string, opts?: ParseOptions): ParseResult {
  const picture = !!opts?.picture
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
  let i = 0, count = 0, usesTime = false, usesInput = false, usesState = false, usesPixel = false, delays = 0
  /** 지금 보이는 반복 지역 이름(안쪽이 뒤) · 겹친 반복의 곱(바깥 횟수들) · 지금까지 body 계산 수 */
  const scope: { name: string; slot: number }[] = []
  let loopMul = 1, loopWork = 0
  // 이름 붙인 상태: 줄 머리의 `이름 =`를 먼저 모아 번호를 정한다(앞에서 읽어도 앞 바퀴 값)
  const names: string[] = []
  for (let k = 0; k + 1 < toks.length; k++) if ((k === 0 || toks[k - 1]!.t === ';') && /^[A-Za-z_]/.test(toks[k]!.t) && toks[k + 1]!.t === '=') {
    const nm = toks[k]!.t
    if (RESERVED.has(nm) || (picture && (PICTURE_NAMES as readonly string[]).includes(nm)) || Object.hasOwn(FUNCS, nm)) return { ok: false, error: `"${nm}"는 정해진 이름이라 상태 이름으로 못 써요`, at: toks[k]!.at }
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
      if (picture && (t === 'u' || t === 'v')) { usesPixel = true; return mk({ k: 'var', name: t }) }
      // CW-800 상태: prev = 이 노드의 바로 앞 출력, px = 바로 앞 입력(결과 바퀴마다 이어짐 — 처음엔 0)
      if (t === 'prev' || t === 'px' || t === 'dt') { usesState = true; return mk({ k: 'var', name: t }) }
      for (let q = scope.length - 1; q >= 0; q--) if (scope[q]!.name === t) return mk({ k: 'local', i: scope[q]!.slot })
      if (names.includes(t)) { usesState = true; return mk({ k: 'name', i: names.indexOf(t) }) }
      if (LOOP_WORDS.has(t) && peek() === '(') return loop(t === 'fold')
      if (t === 'delay') {
        if (scope.length) fail('반복(sum·fold) 안에서는 delay를 못 써요 — 반복 밖에서 쓴 값을 이름으로 받아 쓰세요')
        if (delays >= MAX_DELAYS) fail(`delay는 ${MAX_DELAYS}자리까지예요`)
        const site = delays++; usesState = true
        eat('('); const a = expr(0); eat(','); const sec = expr(0); eat(')')
        return mk({ k: 'delay', i: site, a, s: sec })
      }
      if (!Object.hasOwn(FUNCS, t)) return fail(`모르는 이름 "${t}" (쓸 수 있는 것: x, t, pi, ${picture ? 'u, v, ' : ''}prev, px, dt, ${scope.length ? `${scope.map((q) => q.name).join(', ')}, ` : ''}${names.length ? `${names.join(', ')}, ` : ''}${Object.keys(FUNCS).join(', ')}, delay, sum, fold)`)
      const fn = t as keyof typeof FUNCS, args: Expr[] = []
      eat('(')
      if (peek() !== ')') { args.push(expr(0)); while (peek() === ',') { i++; args.push(expr(0)) } }
      eat(')')
      if (args.length !== FUNCS[fn][0]) fail(`${fn}는 값 ${FUNCS[fn][0]}개가 필요해요`)
      return mk({ k: 'call', fn, args })
    }
    return fail(`여기에 "${t}"가 올 수 없어요`)
  }
  /** 반복 지역 이름 하나 읽기(새 이름이어야 함) */
  const localName = (what: string): string => {
    const nm = peek()
    if (nm === undefined || !/^[A-Za-z_]\w*$/.test(nm)) return fail(`${what} 자리에는 새 이름(예: k)이 와야 해요`)
    if (RESERVED.has(nm) || LOOP_WORDS.has(nm) || Object.hasOwn(FUNCS, nm) || (picture && (PICTURE_NAMES as readonly string[]).includes(nm))) return fail(`"${nm}"는 정해진 이름이라 반복 이름으로 못 써요`)
    if (names.includes(nm)) return fail(`"${nm}"는 상태 이름이라 반복 이름으로 못 써요`)
    if (scope.some((q) => q.name === nm)) return fail(`"${nm}"는 바깥 반복이 이미 쓰는 이름이에요`)
    i++; return nm
  }
  const loop = (fold: boolean): Expr => {
    const what = fold ? 'fold' : 'sum'
    eat('(')
    const kn = localName(`${what}의 첫`)
    eat(',')
    const nt = peek()
    if (nt === undefined || !/^\d+$/.test(nt)) return fail(`${what}의 횟수는 정수 숫자 하나로 써요(식은 안 됨 — 끝없이 돌지 않게), 1~${MAX_LOOP_N}`)
    const n = Number(nt)
    if (n < 1 || n > MAX_LOOP_N) return fail(`${what}의 횟수는 1~${MAX_LOOP_N}이에요`)
    i++; eat(',')
    if (scope.length + 2 > MAX_LOCALS) return fail(`반복은 ${MAX_LOCALS / 2}단까지 겹칠 수 있어요`)
    const ks = scope.length, as = ks + 1
    let an = '', init: Expr | null = null
    if (fold) { an = localName('fold의 셋째(쌓는 값)'); if (an === kn) fail('두 이름이 같아요'); eat(','); init = expr(0); eat(',') }
    const work = loopWork + loopMul * n
    if (work > MAX_LOOP_WORK) return fail(`반복이 너무 많아요(한 번 계산에 ${MAX_LOOP_WORK}번까지 — 겹친 반복은 곱해짐)`)
    loopWork = work
    const outerMul = loopMul
    loopMul *= n
    // 두 칸을 늘 잡는다: k 칸 + (fold는 a · sum은 이름 없는 합 칸 — WASM이 합을 그 칸에 쌓음). 이름 ''은 어떤 글과도 안 맞음 — 안쪽 반복이 바깥의 합 칸을 덮지 않게
    scope.push({ name: kn, slot: ks }, { name: fold ? an : '', slot: as })
    const body = expr(0)
    scope.length = ks; loopMul = outerMul
    eat(')')
    return mk({ k: 'loop', fold, n, ks, as, init, body })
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
    return { ok: true, ast, usesTime, usesInput, usesState, usesPixel, sets, names, delays }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), at: (e as { at?: number }).at ?? 0 }
  }
}

/**
 * 지연 기억: 자리마다 둥근 버퍼. 두 가지로 돈다 —
 *  · 고른 걸음(소리: dt가 늘 같음): 칸 번호로 바로 읽는다(빠름 · 소리 스레드 처리기와 같은 셈).
 *  · 고르지 않은 걸음(조절 식: 결과 바퀴 간격이 들쭉날쭉): 적을 때마다 그 자리의 시계(걸음마다 dt를 더한 값)를 함께 적고, "지금 − 초"가 놓인 두 기록 사이를 곧은 선으로 읽는다.
 *    처음 본 dt와 다른 dt가 오는 순간 이쪽으로 넘어가고(그때까지의 기록은 처음 dt 간격으로 적힌 것으로 친다) 다시 돌아가지 않는다. 기억이 2초를 못 담으면 늘린다(상한까지).
 * 시계는 **그 자리가 계산된 걸음**만 센다 — 조건식의 안 고른 쪽에 있는 delay는 그동안 멈춰 있다(흐른 시간이 아니라 계산된 걸음의 기억).
 */
interface DelaySite { b: Float64Array; w: number; /** 적힌 칸 수(길이까지) */ n: number; /** 기록을 실제로 덮어써 버린 적이 있나(꽉 찬 것과 다름 — 꽉 찼어도 아직 아무것도 안 버렸을 수 있음) */ dropped: boolean; dt0: number; /** 고르지 않은 걸음일 때만: 칸마다 적힌 때 */ T: Float64Array | null; clock: number }
export interface DelayMem { s: (DelaySite | undefined)[] }
const mems = new WeakMap<object, DelayMem>()
/** 이 노드의 상태 배열(vars)에 딸린 지연 기억 — 상태 배열이 버려지면 함께 사라지고, 식이 바뀌어 새 상태 배열이 생기면 빈 기억에서 시작 */
export function delayMemOf(vars: object): DelayMem {
  let m = mems.get(vars)
  if (!m) { m = { s: [] }; mems.set(vars, m) }
  return m
}
const fin = (v: number) => (Number.isFinite(v) ? v : 0)
/**
 * 지연 한 걸음: 이 자리가 `초`만큼 전에 받았던 값을 돌려주고(사이는 곧은 선), 이번 값을 적고, 한 걸음 나아간다.
 * 가장 짧게는 한 걸음 전(되먹임이 그 바퀴 안에서 돌지 않게) · 길게는 MAX_DELAY_SECONDS초(넘는 초는 그만큼으로) · 숫자가 아닌 값은 0으로 적고, 숫자가 아닌 초·음수는 한 걸음.
 * 아직 없던 때를 읽으면 0. 기억이 없으면(상태 없이 부름 — runExpr에 상태 배열을 안 준 경우) 늘 0: 기억을 지어내지 않는다.
 */
export function delayStep(m: DelayMem | undefined, i: number, v: number, seconds: number, dt: number): number {
  if (!m || !Number.isInteger(i) || i < 0 || i >= MAX_DELAYS) return 0
  if (seconds > MAX_DELAY_SECONDS) seconds = MAX_DELAY_SECONDS
  const ok = dt > 0 && Number.isFinite(dt)
  let s = m.s[i]
  if (!s) s = m.s[i] = { b: new Float64Array(ok ? Math.min(MAX_DELAY_SAMPLES, Math.max(4, Math.ceil(MAX_DELAY_SECONDS / dt) + 2)) : 256), w: 0, n: 0, dropped: false, dt0: ok ? dt : 0, T: null, clock: 0 }
  if (s.T === null && ok && dt === s.dt0) {
    const b = s.b, len = b.length
    let n = seconds / dt
    if (!(n >= 1)) n = 1
    if (n > len - 2) n = len - 2
    const k = Math.floor(n), f = n - k, w = s.w
    const a0 = b[(w - k + len) % len]!, a1 = b[(w - k - 1 + len) % len]!
    b[w] = fin(v); s.w = (w + 1) % len; if (s.n < len) s.n++; else s.dropped = true
    return a0 + (a1 - a0) * f
  }
  return delayTimed(s, v, seconds, ok ? dt : 0)
}
function delayTimed(s: DelaySite, v: number, seconds: number, dt: number): number {
  let b = s.b, len = b.length
  if (!s.T) { // 고른 걸음에서 넘어옴: 지금까지의 기록은 처음 dt 간격으로 적힌 것. 가장 새 기록의 때를 0으로
    s.T = new Float64Array(len)
    for (let j = 0; j < s.n; j++) s.T[(s.w - 1 - j + len * 2) % len] = -j * s.dt0
    s.clock = 0
  }
  let T = s.T
  const now = s.clock + dt
  let out = 0
  if (s.n > 0) {
    const target = now - (seconds > 0 ? seconds : 0)
    let newer = (s.w - 1 + len) % len
    if (!(target < T[newer]!)) out = b[newer]! // 가장 짧게는 한 걸음 전
    else {
      let found = false
      for (let c = 1; c < s.n; c++) {
        const older = (newer - 1 + len) % len
        if (T[older]! <= target) { const span = T[newer]! - T[older]!; out = b[newer]! + (b[older]! - b[newer]!) * (span > 0 ? (T[newer]! - target) / span : 0); found = true; break }
        newer = older
      }
      if (!found) {
        // 기록보다 앞. 기록을 버린 적이 있으면(밀려난 때) 가장 오래된 값. 아직 없던 때면 0 — 다만 첫 기록 바로 앞 한 걸음(dt0)은 0에서 첫 값으로 곧게 이음
        // (고른 걸음 쪽이 빈 칸 0과 첫 값을 잇는 것과 같은 모양 — 걸음 간격이 살짝 바뀌는 순간 시작 부분이 툭 끊기지 않게)
        if (s.dropped) out = b[newer]! // Codex 3차: "꽉 참"이 아니라 "버린 적 있음"으로 가름(꽉 찼어도 버린 게 없으면 그 앞은 아직 없던 때)
        else { const first = T[newer]!, zero = first - s.dt0; out = s.dt0 > 0 && target > zero ? b[newer]! * ((target - zero) / s.dt0) : 0 }
      }
    }
  }
  // 꽉 찼을 때 가장 오래된 기록(s.w)을 덮어써도 되는 것은 **그다음으로 오래된 기록이 이미 2초보다 오래됐을 때만** — 2초 전을 읽으려면 그때를 사이에 낀 두 기록이 다 있어야 한다
  // (Codex 2차가 잡은 결함: 가장 오래된 것의 나이만 보면 사이에 낀 앞 기록을 먼저 버림). 아니면 늘림
  if (s.n === len && len < MAX_DELAY_SAMPLES && now - T[(s.w + 1) % len]! < MAX_DELAY_SECONDS) {
    const nl = Math.min(MAX_DELAY_SAMPLES, len * 2), nb = new Float64Array(nl), nT = new Float64Array(nl)
    for (let j = 0; j < len; j++) { const at = (s.w + j) % len; nb[j] = b[at]!; nT[j] = T[at]! }
    s.b = b = nb; s.T = T = nT; s.w = len; len = nl
  }
  b[s.w] = fin(v); T[s.w] = now; s.w = (s.w + 1) % len; if (s.n < len) s.n++; else s.dropped = true
  s.clock = now
  return out
}

/** 반복 지역 칸(해석기·닫힘 함수가 함께 씀 — 식 계산은 차례로만 일어나고 겹친 반복은 서로 다른 칸이라 안전) */
const LOC = new Float64Array(MAX_LOCALS)
export function evalExpr(e: Expr, x: number, t: number, prev = 0, px = 0, dt = 0, vars?: ArrayLike<number>, u = 0, v = 0): number {
  const ev = (a: Expr) => evalExpr(a, x, t, prev, px, dt, vars, u, v)
  switch (e.k) {
    case 'local': return LOC[e.i]!
    case 'loop': {
      // 뜻의 기준: sum은 acc = 0에서 acc = acc + body를 k = 0…n−1 차례로 · fold는 a = init 뒤 a = body(그때 a·k가 보임). 모든 길이 이 순서를 따른다
      if (e.fold) { let a = ev(e.init!); for (let k = 0; k < e.n; k++) { LOC[e.ks] = k; LOC[e.as] = a; a = ev(e.body) } return a }
      let acc = 0
      for (let k = 0; k < e.n; k++) { LOC[e.ks] = k; acc = acc + ev(e.body) }
      return acc
    }
    case 'delay': { const v = ev(e.a), sec = ev(e.s); return delayStep(vars ? delayMemOf(vars) : undefined, e.i, v, sec, dt) }
    case 'num': return e.v
    case 'name': return vars?.[e.i] ?? 0
    case 'var': return e.name === 'x' ? x : e.name === 't' ? t : e.name === 'prev' ? prev : e.name === 'px' ? px : e.name === 'dt' ? dt : e.name === 'u' ? u : e.name === 'v' ? v : Math.PI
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
export interface ExprCtx { x: number; t: number; prev: number; px: number; dt: number; /** 그림 식의 위치(없으면 0) */ u?: number; pv?: number; v: ArrayLike<number>; /** 지연 기억(없으면 delay는 0) */ m?: DelayMem | undefined }
export type ExprFn = (c: ExprCtx) => number
const NO_VARS: ArrayLike<number> = new Float64Array(0)
export function compileExpr(e: Expr): ExprFn {
  switch (e.k) {
    case 'local': { const i = e.i; return () => LOC[i]! }
    case 'loop': {
      const n = e.n, ks = e.ks, as = e.as, b = compileExpr(e.body)
      if (e.fold) { const init = compileExpr(e.init!); return (c) => { let a = init(c); for (let k = 0; k < n; k++) { LOC[ks] = k; LOC[as] = a; a = b(c) } return a } }
      return (c) => { let acc = 0; for (let k = 0; k < n; k++) { LOC[ks] = k; acc = acc + b(c) } return acc }
    }
    case 'num': { const v = e.v; return () => v }
    case 'name': { const i = e.i; return (c) => c.v[i] ?? 0 }
    case 'delay': { const i = e.i, a = compileExpr(e.a), sec = compileExpr(e.s); return (c) => { const v = a(c), q = sec(c); return delayStep(c.m, i, v, q, c.dt) } }
    case 'var': switch (e.name) { case 'x': return (c) => c.x; case 't': return (c) => c.t; case 'prev': return (c) => c.prev; case 'px': return (c) => c.px; case 'dt': return (c) => c.dt; case 'u': return (c) => c.u ?? 0; case 'v': return (c) => c.pv ?? 0; default: return () => Math.PI }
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
interface CompiledProgram { out: ExprFn; sets: { i: number; f: ExprFn }[]; ctx: ExprCtx; delays: number }
const compiled = new WeakMap<object, CompiledProgram>()
/** 해석된 식마다 한 번만 묶는다(해석 결과 객체에 붙여 둠 — 식이 버려지면 함께 사라짐) */
function compiledOf(p: Extract<ParseResult, { ok: true }>): CompiledProgram {
  let c = compiled.get(p)
  if (!c) { c = { out: compileExpr(p.ast), sets: p.sets.map((s) => ({ i: s.i, f: compileExpr(s.e) })), ctx: { x: 0, t: 0, prev: 0, px: 0, dt: 0, v: NO_VARS, m: undefined }, delays: p.delays }; compiled.set(p, c) }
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
/** 그림 식으로 읽기(u·v 켜짐) — 같은 글도 다른 식과 따로 캐시 */
const pictureCache = new Map<string, ParseResult>()
export function pictureParsed(src: string): ParseResult {
  let p = pictureCache.get(src)
  if (!p) { p = parseExpr(src, { picture: true }); if (pictureCache.size > 200) pictureCache.clear(); pictureCache.set(src, p) }
  return p
}
/**
 * 그림 식의 한 점 값(EXPR-PICTURE-01) — 해석기/닫힘 함수 기준. GPU(expr-glsl.ts)가 이 값과 견주어진다.
 * 상태(prev·px·이름·delay)는 점마다 따로라 없다: 그런 식은 앞 걸음 0으로 계산되지만 그림은 이를 그리지 않는다(loop/expr-picture.ts가 거절 이유를 말함).
 * 숫자가 아니면 0, 상한(±STATE_LIMIT)으로 자름 — GPU 쪽 cwGuard와 같은 마지막 지킴.
 */
export function runPixel(p: Extract<ParseResult, { ok: true }>, x: number, t: number, dt: number, u: number, v: number): number {
  let r: number
  if (EXPR_COMPILED.on) { const k = compiledOf(p), c = k.ctx; c.x = x; c.t = t; c.prev = 0; c.px = 0; c.dt = dt; c.u = u; c.pv = v; c.v = NO_VARS; c.m = undefined; r = k.out(c); c.u = 0; c.pv = 0 } else r = evalExpr(p.ast, x, t, 0, 0, dt, undefined, u, v)
  if (!Number.isFinite(r)) return 0
  return Math.abs(r) > STATE_LIMIT ? Math.sign(r) * STATE_LIMIT : r
}
/** 한 바퀴: 상태 줄을 차례로 정하고(깨진 값은 0, 상한으로 자름 — 그렇다고 finite=false) 내보낼 값을 계산. vars는 이 노드의 상태(바뀜) */
export function stepProgram(p: Extract<ParseResult, { ok: true }>, x: number, t: number, prev: number, px: number, dt: number, vars: { [i: number]: number; length: number }): { value: number; finite: boolean } {
  let finite = true
  if (EXPR_COMPILED.on) {
    const k = compiledOf(p), c = k.ctx
    c.x = x; c.t = t; c.prev = prev; c.px = px; c.dt = dt; c.v = vars; c.m = k.delays ? delayMemOf(vars) : undefined
    for (const q of k.sets) {
      let v = q.f(c)
      if (!Number.isFinite(v)) { v = 0; finite = false } else if (Math.abs(v) > STATE_LIMIT) { v = Math.sign(v) * STATE_LIMIT; finite = false }
      vars[q.i] = v
    }
    const v = k.out(c)
    c.v = NO_VARS; c.m = undefined // 남의 상태 배열·기억을 붙들고 있지 않게(식 함수는 숫자 계산뿐이라 던지지 않음 — 던져도 다음 부름이 모든 칸을 다시 채움)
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
/** 주의(EXPR-MEMORY-01): `vars`(이 노드의 상태 배열)를 안 주면 부를 때마다 빈 상태에서 계산한다 — 이름 상태는 0, delay는 0. 이어지는 계산은 같은 `vars`를 계속 줘야 한다 */
export function runExpr(src: string, x: number, t: number, prev = 0, px = 0, dt = 0, vars?: { [i: number]: number; length: number }): { value: number; finite: boolean } {
  const p = exprParsed(src)
  if (!p.ok) return { value: 0, finite: false }
  if (p.sets.length || vars || p.delays) return stepProgram(p, x, t, prev, px, dt, vars ?? new Float64Array(p.names.length))
  let v: number
  if (EXPR_COMPILED.on) { const k = compiledOf(p), c = k.ctx; c.x = x; c.t = t; c.prev = prev; c.px = px; c.dt = dt; c.v = NO_VARS; c.m = undefined; v = k.out(c) } else v = evalExpr(p.ast, x, t, prev, px, dt)
  if (!Number.isFinite(v)) return { value: 0, finite: false }
  if (Math.abs(v) > STATE_LIMIT) return { value: Math.sign(v) * STATE_LIMIT, finite: false }
  return { value: v, finite: true }
}
