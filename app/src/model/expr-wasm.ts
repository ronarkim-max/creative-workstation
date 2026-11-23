/**
 * EXPR-WASM-01 (ADR-02 ② — 사용자 승인 2026-11-13 "보안 설정 한 줄") — 식을 **우리가 만든 WebAssembly 바이트**로 옮긴다(소리 스레드용).
 * 사람·AI가 쓴 글은 실행기에 닿지 않는다: 글 → 우리 파서의 식 트리(크기 상한) → 이 파일이 정해진 명령만으로 바이트를 짠다. 메모리·표·바깥 부르기 없음 · 반복은 정해진 횟수 모양 하나뿐(아래 boundedLoop) —
 * 부를 수 있는 것은 아래 정해 둔 수학 함수와 delay 한 걸음뿐(가져오기 목록이 고정). 그래서 끝없이 돌 수 없고, 식 밖의 무엇에도 닿지 못한다.
 * 뜻의 기준은 여전히 model/expr.ts의 해석기: 같은 순서·같은 수학 함수(sin 등은 JS 것을 불러 씀)라 값이 비트까지 같아야 한다(expr-wasm.test.ts).
 * 배포본에는 CSP `'wasm-unsafe-eval'` 한 줄이 필요하다(없으면 처리기가 닫힘 함수 길로 물러나고 그렇게 보고한다).
 *
 * 모듈 모양: 내보내는 것 `step(x, t, prev, px, dt) → 값`(상태 줄을 차례로 정하고 내보낼 값을 계산 — 깨진 값은 0, 상한 넘으면 상한, 그런 걸음 수를 `bad`에 셈) ·
 * `bad`(i32 전역) · `g0…`(이름 붙인 상태, f64 전역). 가져오는 것 `m.<수학 함수>` · `m.fmod` · `m.powop` · `m.dl(자리, 값, 초)`.
 * 차용: WebAssembly 1.0 바이너리 형식(W3C) — 손으로 짠 최소 모듈. 식 → 스택 기계 코드는 고전 후위 순회.
 */
import { FUNCS, MAX_LOCALS, STATE_LIMIT, type Expr, type ParseResult } from './expr.ts'

export const EXPR_WASM = { on: true }
/** 가져오기 이름(고정 순서) — 처리기가 같은 이름으로 채운다. dl만 (i32, f64, f64) → f64 */
export const WASM_IMPORTS: readonly { name: string; arity: number }[] = [
  ...Object.entries(FUNCS).map(([name, [arity]]) => ({ name, arity: arity as number })),
  { name: 'fmod', arity: 2 }, { name: 'powop', arity: 2 },
]
const IMPORT_INDEX = new Map(WASM_IMPORTS.map((x, i) => [x.name, i]))
const DL = WASM_IMPORTS.length // dl의 함수 번호
/** JS와 규칙(NaN·−0)이 같은 것만 기계 명령으로, 나머지는 JS의 같은 함수를 부른다 */
const NATIVE: Record<string, number> = { abs: 0x99, ceil: 0x9b, floor: 0x9c, sqrt: 0x9f, min: 0xa4, max: 0xa5 }

const leb = (n: number): number[] => { const out: number[] = []; do { let b = n & 0x7f; n >>>= 7; if (n) b |= 0x80; out.push(b) } while (n); return out }
/** f64.const — WebAssembly는 늘 작은 끝(little-endian). 기계의 바이트 순서에 기대지 않게 DataView로 */
const f64c = (v: number): number[] => { const d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, v, true); return [0x44, ...new Uint8Array(d.buffer)] }
const str = (s: string): number[] => [...leb(s.length), ...[...s].map((c) => c.charCodeAt(0))]
const section = (id: number, body: number[]): number[] => [id, ...leb(body.length), ...body]
// 지역 변수: 0 x · 1 t · 2 prev · 3 px · 4 dt · 5 T(f64 잠깐 쓰는 칸) · 6 broke(i32) · 7… 반복 지역 칸(EXPR-LOOP-01, MAX_LOCALS개 f64)
const T = 5, BROKE = 6, LOC0 = 7
/**
 * EXPR-LOOP-01: 반복 모양은 **이것 하나뿐** — 횟수 n은 식 글에 쓴 정수(상수)이고, 칸 K(반복 번호)는 이 모양의 시작·끝에서만 쓴다(본문 식은 K를 읽기만 함).
 *   K = 0 ; block ; loop ; (K >= n) 이면 block 밖으로 ; 본문 ; K = K + 1 ; loop 처음으로 ; end ; end
 * 그래서 늘 n번 돌고 끝난다(expr-wasm.test가 바이트를 풀어 모든 loop가 이 모양인지·K를 다른 데서 쓰지 않는지 본다).
 */
const boundedLoop = (k: number, n: number, inner: number[]): number[] => [
  ...f64c(0), 0x21, ...leb(k),
  0x02, 0x40, 0x03, 0x40,
  0x20, ...leb(k), ...f64c(n), 0x66, 0x0d, 1,
  ...inner,
  0x20, ...leb(k), ...f64c(1), 0xa0, 0x21, ...leb(k), 0x0c, 0,
  0x0b, 0x0b,
]
/** JS의 참: 0도 NaN도 아님 → i32. (값을 T에 잠깐 두고 두 번 읽는다 — 그 사이에 다른 계산이 끼지 않음) */
const truthy = (code: number[]): number[] => [...code, 0x22, T, ...f64c(0), 0x62, 0x20, T, 0x20, T, 0x61, 0x71]

function body(e: Expr): number[] {
  switch (e.k) {
    case 'local': return [0x20, ...leb(LOC0 + e.i)]
    case 'loop': {
      const K = LOC0 + e.ks, A = LOC0 + e.as
      // 해석기와 같은 순서: sum은 A = 0, 매번 A = A + 본문 · fold는 A = 시작값, 매번 A = 본문(본문이 A·K를 읽음)
      if (e.fold) return [...body(e.init!), 0x21, ...leb(A), ...boundedLoop(K, e.n, [...body(e.body), 0x21, ...leb(A)]), 0x20, ...leb(A)]
      return [...f64c(0), 0x21, ...leb(A), ...boundedLoop(K, e.n, [0x20, ...leb(A), ...body(e.body), 0xa0, 0x21, ...leb(A)]), 0x20, ...leb(A)]
    }
    case 'num': return f64c(e.v)
    case 'name': return [0x23, ...leb(e.i)]
    case 'var': if (e.name === 'u' || e.name === 'v') throw new Error('그림 식의 위치(u·v)는 소리 계산에 없어요') // 조용히 π로 두지 않음
      return e.name === 'x' ? [0x20, 0] : e.name === 't' ? [0x20, 1] : e.name === 'prev' ? [0x20, 2] : e.name === 'px' ? [0x20, 3] : e.name === 'dt' ? [0x20, 4] : f64c(Math.PI)
    case 'delay': return [0x41, ...leb(e.i) /* i32.const은 부호 있는 LEB — 자리 0~3은 한 바이트라 같음 */, ...body(e.a), ...body(e.s), 0x10, ...leb(DL)]
    case 'un': return e.op === '-' ? [...body(e.a), 0x9a] : [...truthy(body(e.a)), 0x45, 0xb7]
    case 'if': return [...truthy(body(e.c)), 0x04, 0x7c, ...body(e.a), 0x05, ...body(e.b), 0x0b]
    case 'call': {
      const args = e.args.flatMap(body)
      if (Object.hasOwn(NATIVE, e.fn) && e.args.length === FUNCS[e.fn][0]) return [...args, NATIVE[e.fn]!]
      return [...args, 0x10, ...leb(IMPORT_INDEX.get(e.fn)!)]
    }
    case 'bin': {
      const cmp: Record<string, number> = { '<': 0x63, '>': 0x64, '<=': 0x65, '>=': 0x66, '==': 0x61, '!=': 0x62 }
      const ar: Record<string, number> = { '+': 0xa0, '-': 0xa1, '*': 0xa2, '/': 0xa3 }
      if (Object.hasOwn(ar, e.op)) return [...body(e.a), ...body(e.b), ar[e.op]!]
      if (Object.hasOwn(cmp, e.op)) return [...body(e.a), ...body(e.b), cmp[e.op]!, 0xb7]
      if (e.op === '%') return [...body(e.a), ...body(e.b), 0x10, ...leb(IMPORT_INDEX.get('fmod')!)]
      if (e.op === '^') return [...body(e.a), ...body(e.b), 0x10, ...leb(IMPORT_INDEX.get('powop')!)]
      // && · ||: 해석기처럼 양쪽을 다 계산한다(안에 delay가 있으면 그 자리도 한 걸음 나아가야 같다)
      return [...truthy(body(e.a)), ...truthy(body(e.b)), e.op === '&&' ? 0x71 : 0x72, 0xb7]
    }
  }
}
/** 스택 위 값을 T에 받아: 숫자가 아니면 0, 상한을 넘으면 ±상한으로 — 그랬으면 broke = 1. 끝나면 T에 고친 값 */
const guard = (): number[] => [
  0x21, T,
  0x20, T, 0x20, T, 0xa1, ...f64c(0), 0x62, // (T − T) ≠ 0 → 숫자가 아님(∞ − ∞, NaN)
  0x04, 0x40, ...f64c(0), 0x21, T, 0x41, 1, 0x21, BROKE,
  0x05, 0x20, T, 0x99, ...f64c(STATE_LIMIT), 0x64, 0x04, 0x40, ...f64c(STATE_LIMIT), 0x20, T, 0xa6, 0x21, T, 0x41, 1, 0x21, BROKE, 0x0b,
  0x0b,
]

/** 해석된 식 → WebAssembly 모듈 바이트. 상한(노드 400개·이름 8개·지연 4자리)은 파서가 이미 지켰다 */
export function emitExprWasm(p: Extract<ParseResult, { ok: true }>): Uint8Array {
  const names = p.names.length, BAD = names
  const types = [[0x60, 1, 0x7c, 1, 0x7c], [0x60, 2, 0x7c, 0x7c, 1, 0x7c], [0x60, 3, 0x7c, 0x7c, 0x7c, 1, 0x7c], [0x60, 3, 0x7f, 0x7c, 0x7c, 1, 0x7c], [0x60, 5, 0x7c, 0x7c, 0x7c, 0x7c, 0x7c, 1, 0x7c]]
  const imports = [...WASM_IMPORTS.map((i) => [...str('m'), ...str(i.name), 0, i.arity - 1]), [...str('m'), ...str('dl'), 0, 3]]
  const globals = [...Array.from({ length: names }, () => [0x7c, 1, ...f64c(0), 0x0b]), [0x7f, 1, 0x41, 0, 0x0b]]
  const exports = [[...str('step'), 0, ...leb(imports.length)], [...str('bad'), 3, ...leb(BAD)], ...Array.from({ length: names }, (_, i) => [...str(`g${i}`), 3, ...leb(i)])]
  const code = [
    3, 1, 0x7c, 1, 0x7f, ...leb(MAX_LOCALS), 0x7c, // 지역: f64 하나(T) · i32 하나(broke) · 반복 칸 f64 MAX_LOCALS개
    ...p.sets.flatMap((s) => [...body(s.e), ...guard(), 0x20, T, 0x24, ...leb(s.i)]),
    ...body(p.ast), ...guard(),
    0x20, BROKE, 0x04, 0x40, 0x23, ...leb(BAD), 0x41, 1, 0x6a, 0x24, ...leb(BAD), 0x0b,
    0x20, T, 0x0b,
  ]
  return new Uint8Array([
    0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, [types.length, ...types.flat()]),
    ...section(2, [...leb(imports.length), ...imports.flat()]),
    ...section(3, [1, 4]),
    ...section(6, [...leb(globals.length), ...globals.flat()]),
    ...section(7, [...leb(exports.length), ...exports.flat()]),
    ...section(10, [1, ...leb(code.length), ...code]),
  ])
}

const cache = new Map<string, Uint8Array | null>()
/** 식 글 → 바이트(같은 글은 한 번만 짬). 식이 틀렸거나 꺼 두었으면 null */
export function exprWasmOf(source: string, parsed: ParseResult): Uint8Array | null {
  if (!EXPR_WASM.on || !parsed.ok) return null
  let b = cache.get(source)
  if (b === undefined) { try { b = emitExprWasm(parsed) } catch { b = null } if (cache.size > 200) cache.clear(); cache.set(source, b) }
  return b
}
