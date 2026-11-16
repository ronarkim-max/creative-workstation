/**
 * EXPR-LOOP-01 (ADR-02 ② "기억과 반복" — 사용자 2026-11-16 "진행 (권장)"). 등급: unit(실제 계산 · 실제 WebAssembly — Node의 V8).
 * 1) 문법: 횟수는 글로 쓴 정수 하나(1~256) · 한 번 계산의 반복 합 ≤ 4096 · 반복 안 delay 없음 · 이름 겹침 거절 — 끝없는 반복을 **쓸 수 없다**.
 * 2) 뜻: sum·fold가 손으로 센 값과 같다.
 * 3) 네 길(해석기 · 닫힘 함수 · 우리가 짠 WASM · 소리 처리기 두 길)이 비트까지 같다 — 고정 식 + 고정 시드 무작위 식 500개(반복·겹친 반복·상태·지연 섞음).
 * 4) WASM 바이트를 풀어 **모든 loop가 정해진 횟수 모양**인지, 반복 번호 칸을 다른 데서 쓰지 않는지 본다(끝남의 구조 증명).
 * 5) 셰이더(그림)·Max 내보내기도 반복을 정직하게 다룬다.
 */
import { describe, expect, it } from 'vitest'
import { EXPR_COMPILED, FUNCS, MAX_DELAYS, MAX_LOCALS, MAX_LOOP_N, MAX_LOOP_WORK, delayMemOf, delayStep, parseExpr, pictureParsed, runPixel, stepProgram, type Expr, type ParseResult } from './expr.ts'
import { emitExprWasm } from './expr-wasm.ts'
import { emitExprGlsl, stateRefusal } from './expr-glsl.ts'
import { exprToMax } from '../loop/max-to-expr.ts'
import { EXPR_VOICE_WORKLET, programOf, renderExprVoice } from '../loop/expr-voice.ts'

type Ok = Extract<ParseResult, { ok: true }>
const ok = (src: string, picture = false): Ok => { const p = parseExpr(src, { picture }); if (!p.ok) throw new Error(`${src}: ${p.error}`); return p }
const err = (src: string) => { const p = parseExpr(src); return p.ok ? '' : p.error }
const val = (src: string, x = 0, t = 0) => { const p = ok(src); return stepProgram(p, x, t, 0, 0, 1 / 48000, new Float64Array(p.names.length)).value }

describe('EXPR-LOOP-01 문법 — 끝없는 반복은 쓸 수 없다', () => {
  it('받는 모양: sum(이름, 정수, 식) · fold(이름, 정수, 이름, 시작값, 식) · 겹침', () => {
    for (const s of ['sum(k, 16, sin(k * x))', 'fold(k, 8, a, 1, a * 0.5 + k)', 'sum(i, 3, sum(j, 4, i * j))', 'q = q + 1; sum(k, 4, q * k)', 'x + fold(k, 2, a, x, a * a) - 1']) expect(parseExpr(s).ok, s).toBe(true)
  })
  it('횟수는 글로 쓴 정수 하나 — 식·변수·소수·0·상한 넘음은 거절', () => {
    expect(err('sum(k, x, 1)')).toMatch(/정수 숫자 하나/)
    expect(err('sum(k, 2 + 2, 1)')).toMatch(/"," ?가 있어야|정수/) // 2 다음에 바로 ,가 와야 함
    expect(err('sum(k, 1.5, 1)')).toMatch(/정수 숫자 하나/)
    expect(err('sum(k, 0, 1)')).toMatch(new RegExp(`1~${MAX_LOOP_N}`))
    expect(err(`sum(k, ${MAX_LOOP_N + 1}, 1)`)).toMatch(new RegExp(`1~${MAX_LOOP_N}`))
    expect(parseExpr(`sum(k, ${MAX_LOOP_N}, 1)`).ok).toBe(true)
  })
  it(`한 번 계산의 반복 합 ≤ ${MAX_LOOP_WORK}(겹치면 곱해짐) · 겹침 ${MAX_LOCALS / 2}단까지`, () => {
    expect(parseExpr('sum(a, 64, sum(b, 63, 1))').ok).toBe(true) // 64 + 64·63 = 4096
    expect(err('sum(a, 64, sum(b, 64, 1))')).toMatch(/반복이 너무 많아요/) // 64 + 4096
    expect(err('sum(a, 200, 1) + sum(b, 200, 1) + sum(c, 200, 1) + sum(d, 200, 1) + sum(e, 200, 1) + sum(f, 200, 1) + sum(g, 200, 1) + sum(h, 200, 1) + sum(i, 200, 1) + sum(j, 200, 1) + sum(l, 200, 1) + sum(m, 200, 1) + sum(n, 200, 1) + sum(o, 200, 1) + sum(p, 200, 1) + sum(q, 200, 1) + sum(r, 200, 1) + sum(s, 200, 1) + sum(w, 200, 1) + sum(y, 200, 1) + sum(z, 200, 1)')).toMatch(/반복이 너무 많아요/)
    expect(parseExpr('sum(a, 2, sum(b, 2, sum(c, 2, sum(d, 2, 1))))').ok).toBe(true)
    expect(err('sum(a, 2, sum(b, 2, sum(c, 2, sum(d, 2, sum(e, 2, 1)))))')).toMatch(/4단까지/)
  })
  it('반복 안 delay는 거절 · 반복 이름은 그 안에서만 · 겹치는 이름 거절 · 옛 작품의 상태 이름 sum은 그대로', () => {
    expect(err('sum(k, 4, delay(x, 0.01))')).toMatch(/반복\(sum·fold\) 안에서는 delay/)
    expect(err('sum(k, 3, k) + k')).toMatch(/모르는 이름 "k"/)
    expect(err('sum(x, 3, 1)')).toMatch(/정해진 이름/)
    expect(err('sum(sin, 3, 1)')).toMatch(/정해진 이름/)
    expect(err('s = 1; sum(s, 3, 1)')).toMatch(/상태 이름/)
    expect(err('sum(k, 3, sum(k, 2, 1))')).toMatch(/바깥 반복이 이미/)
    expect(err('fold(k, 3, k, 0, 1)')).toMatch(/두 이름이 같아요/)
    expect(err('fold(k, 3, a, a, 1)')).toMatch(/모르는 이름 "a"/) // 시작값에서는 a·k가 아직 안 보임
    expect(val('sum = sum + x; sum', 2)).toBe(2) // 줄 머리에서 상태 이름으로 쓴 옛 작품(sum 뒤에 "("가 없음)
    expect(err('sum = 1; sum(k, 2, 1)')).not.toBe('') // 상태 이름이 된 sum은 반복으로 못 씀(정직한 오류)
    expect(parseExpr('u = 1; sum(k, 2, u)', { picture: false }).ok).toBe(true)
  })
})

describe('EXPR-LOOP-01 뜻 — 손으로 센 값', () => {
  it('sum·fold·겹침·k와 a 읽기', () => {
    expect(val('sum(k, 4, k)')).toBe(6)
    expect(val('fold(k, 5, a, 1, a * 2)')).toBe(32)
    expect(val('sum(i, 3, sum(j, 4, i * j))')).toBe(18)
    expect(val('fold(k, 4, a, 0, a * 10 + k)')).toBe(123)
    expect(val('sum(k, 3, x * k)', 2)).toBe(6)
    expect(val(`sum(k, ${MAX_LOOP_N}, sum(j, ${Math.floor(MAX_LOOP_WORK / MAX_LOOP_N) - 1}, 1))`)).toBe(MAX_LOOP_N * (Math.floor(MAX_LOOP_WORK / MAX_LOOP_N) - 1)) // 가장 큰 일도 끝까지 셈
    // 부분합 사인(가산 합성) — 반복으로 쓴 것 = 펼쳐 쓴 것(비트까지 — 더하는 순서가 같음)
    const unrolled = Array.from({ length: 8 }, (_, k) => `sin(${k + 1} * x) / ${k + 1}`).join(' + ')
    expect(Object.is(val('sum(k, 8, sin((k + 1) * x) / (k + 1))', 0.37), val(`0 + ${unrolled}`, 0.37))).toBe(true)
  })
})

// ── 네 길 비교 ─────────────────────────────────────────────────────────────
type Inst = { step(x: number, t: number, prev: number, px: number, dt: number): number; bad: WebAssembly.Global } & Record<string, WebAssembly.Global>
function loadWasm(p: Ok, dt: number) {
  const mem = delayMemOf({})
  const m: Record<string, (...a: number[]) => number> = { fmod: (a, b) => a % b, powop: (a, b) => a ** b, dl: (i, v, s) => delayStep(mem, i, v, s, dt) }
  for (const [k, v] of Object.entries(FUNCS)) m[k] = v[1] as (...a: number[]) => number
  return new WebAssembly.Instance(new WebAssembly.Module(emitExprWasm(p) as BufferSource), { m }).exports as unknown as Inst
}
const same = (a: number, b: number) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b))
/** 해석기 · 닫힘 함수 · WASM을 걸음마다(값·상태·깨진 걸음 수) 견준다 */
function compare3(p: Ok, steps: number, xAt: (i: number) => number, what: string) {
  const dt = 1 / 48000, w = loadWasm(p, dt), vi = new Float64Array(p.names.length), vc = new Float64Array(p.names.length)
  let pi = 0, pc = 0, pw = 0, px = 0, badI = 0
  for (let i = 0; i < steps; i++) {
    const x = xAt(i), t = i * dt
    EXPR_COMPILED.on = false; const a = stepProgram(p, x, t, pi, px, dt, vi); EXPR_COMPILED.on = true
    const c = stepProgram(p, x, t, pc, px, dt, vc)
    const b = w.step(x, t, pw, px, dt)
    if (!a.finite) badI++
    if (!same(a.value, c.value)) throw new Error(`${what} 걸음 ${i}: 해석기 ${a.value} ≠ 닫힘 ${c.value}`)
    if (!same(a.value, b)) throw new Error(`${what} 걸음 ${i}: 해석기 ${a.value} ≠ WASM ${b}`)
    for (let k = 0; k < p.names.length; k++) if (!same(vi[k]!, vc[k]!) || !same(vi[k]!, w[`g${k}`]!.value as number)) throw new Error(`${what} 걸음 ${i}: 상태 ${k}`)
    pi = a.value; pc = c.value; pw = b; px = x
  }
  expect(w.bad.value, `${what} 깨진 걸음 수`).toBe(badI)
  return badI
}
const LOOP_FIXED = [
  'sum(k, 16, sin((k + 1) * 2 * pi * 110 * t) / (k + 1)) * 0.5', 'fold(k, 12, a, x, a * (3.7 - x * 0.3) * (1 - a))', 'sum(i, 5, sum(j, 6, (i - j) % 3 ? sin(i * t + j * x) : -0))',
  'fold(k, 6, a, prev, a > 0.5 ? a - 0.1 * k : a + 0.07 * x)', 'q = q * 0.9 + sum(k, 3, k * dt); fold(k, 4, a, q, a ^ 0.5) + px', 'sum(k, 7, (0/0) * (k == 3)) + 1', 'sum(k, 4, log(x - k))', 'fold(k, 3, a, -0, a * -1)',
  'y = x + 0.3 * delay(y, 0.002); sum(k, 4, y * k) + fold(k, 2, a, y, sin(a))', 'sum(k, 3, 1e300 * 1e300 * (k - 1))',
]
describe('EXPR-LOOP-01 네 길이 비트까지 같다', () => {
  for (const src of LOOP_FIXED) it(`해석기 = 닫힘 함수 = WASM · ${src}`, () => {
    const p = ok(src)
    for (const x of [0, 0.25, 0.731, 1, -0.4, 3]) compare3(p, 300, (i) => (i % 7 === 3 ? x * 0.5 : x), `x=${x}`)
  })
  it('무작위 식 500개 × 30걸음(반복·겹친 반복·fold의 a·상태·지연·조건·함수, 고정 시드)', () => {
    let seed = 1116; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
    const pick = <X,>(xs: readonly X[]): X => xs[Math.floor(rnd() * xs.length)]!
    const OPS = ['+', '-', '*', '/', '%', '^', '<', '>', '<=', '>=', '==', '!=', '&&', '||'] as const, VARS = ['x', 't', 'pi', 'prev', 'px', 'dt'] as const, FN = Object.keys(FUNCS) as (keyof typeof FUNCS)[]
    let sites = 0, names = 0, loops = 0
    const gen = (d: number, vis: number[], next: number, inLoop: boolean): Expr => {
      const r = rnd()
      if (d > 0 && next + 2 <= MAX_LOCALS && r > 0.86) {
        loops++; const fold = rnd() < 0.5, n = pick([1, 2, 3, 5]), ks = next, as = next + 1
        const init = fold ? gen(d - 1, vis, next, inLoop) : null
        return { k: 'loop', fold, n, ks, as, init, body: gen(d - 1, fold ? [...vis, ks, as] : [...vis, ks], next + 2, true) }
      }
      if (!inLoop && d > 0 && sites < MAX_DELAYS && r > 0.8) return { k: 'delay', i: sites++, a: gen(d - 1, vis, next, inLoop), s: { k: 'num', v: pick([0, 1 / 48000, 0.0003, 0.001]) } }
      if (d <= 0 || r < 0.2) {
        if (vis.length && rnd() < 0.4) return { k: 'local', i: pick(vis) }
        return rnd() < 0.5 ? { k: 'num', v: pick([0, 1, -1, 0.5, 2, 3.25, 1e-9, 1e9, -0]) } : names && rnd() < 0.3 ? { k: 'name', i: Math.floor(rnd() * names) } : { k: 'var', name: pick(VARS) }
      }
      if (r < 0.3) return { k: 'un', op: pick(['-', '!'] as const), a: gen(d - 1, vis, next, inLoop) }
      if (r < 0.4) return { k: 'if', c: gen(d - 1, vis, next, inLoop), a: gen(d - 1, vis, next, inLoop), b: gen(d - 1, vis, next, inLoop) }
      if (r < 0.6) { const fn = pick(FN); return { k: 'call', fn, args: Array.from({ length: FUNCS[fn][0] }, () => gen(d - 1, vis, next, inLoop)) } }
      return { k: 'bin', op: pick(OPS), a: gen(d - 1, vis, next, inLoop), b: gen(d - 1, vis, next, inLoop) }
    }
    let withLoop = 0, nested = 0
    for (let n = 0; n < 500; n++) {
      sites = 0; names = Math.floor(rnd() * 3); loops = 0
      const sets = Array.from({ length: names }, (_, i) => ({ i, e: gen(3, [], 0, false) })), ast = gen(5, [], 0, false)
      const p: Ok = { ok: true, ast, sets, names: Array.from({ length: names }, (_, i) => `n${i}`), usesTime: true, usesInput: true, usesState: true, usesPixel: false, delays: sites }
      if (loops) withLoop++; if (loops > 1) nested++
      compare3(p, 30, () => pick([0, 1, -1, rnd() * 4 - 2, 1e7]), `식 ${n}`)
    }
    expect(withLoop).toBeGreaterThan(250); expect(nested).toBeGreaterThan(80) // 반복·겹친 반복이 실제로 많이 들어 있었음
  })
})

// ── 소리 처리기(두 길 · WASM 길) = 메인 쪽 ─────────────────────────────────
type Proc = { port: { onmessage: ((m: { data: unknown }) => void) | null }; process(i: unknown, o: Float32Array[][], p: Record<string, Float32Array>): boolean }
function runWorklet(source: string, seconds: number, sr: number, x: number, interp: boolean, wasm: Uint8Array | null) {
  let Cls: (new () => Proc) | undefined
  const reports: { mode: string; bad: number }[] = []
  class Base { port = { onmessage: null as ((m: { data: unknown }) => void) | null, postMessage: (m: unknown) => { reports.push(m as { mode: string; bad: number }) } } }
  // 시험에서만 원문을 함수로 올린다(앱은 AudioWorklet.addModule — eval 아님)
  new Function('sampleRate', 'registerProcessor', 'AudioWorkletProcessor', EXPR_VOICE_WORKLET)(sr, (_: string, c: new () => Proc) => { Cls = c }, Base)
  const proc = new Cls!()
  proc.port.onmessage!({ data: { prog: programOf(source), interp, wasm } })
  const n = Math.round(seconds * sr), out = new Float32Array(n)
  for (let i = 0; i < n; i += 128) { const b = new Float32Array(Math.min(128, n - i)); proc.process([], [[b]], { x: new Float32Array([x]), level: new Float32Array([1]) }); out.set(b, i) }
  return { out, reports }
}
describe('EXPR-LOOP-01 소리 처리기의 세 길 = 메인 쪽(샘플마다 비트)', () => {
  for (const src of ['sum(k, 12, sin((k + 1) * 2 * pi * 110 * t) / (k + 1)) * 0.4', 'fold(k, 10, a, 0.3 + 0.4 * (t * 50 % 1) + x * 0.01, a * 3.9 * (1 - a)) * 2 - 1', 'y = 0.2 * sin(2 * pi * 220 * t) + 0.5 * delay(y, 0.003); sum(k, 3, y / (k + 1))'])
    it(src, () => {
      const sr = 16000, p = ok(src), wasm = emitExprWasm(p)
      const w = runWorklet(src, 0.4, sr, 0.7, false, wasm), c = runWorklet(src, 0.4, sr, 0.7, false, null), i = runWorklet(src, 0.4, sr, 0.7, true, null)
      const m = renderExprVoice(src, 0.4, sr, () => Math.fround(0.7)).pcm
      expect(w.reports[0]!.mode).toBe('wasm'); expect(c.reports[0]!.mode).toBe('closure'); expect(i.reports[0]!.mode).toBe('interp')
      for (let k = 0; k < m.length; k++) {
        if (!Object.is(w.out[k], m[k])) throw new Error(`샘플 ${k}: WASM ${w.out[k]} ≠ 메인 ${m[k]}`)
        if (!Object.is(c.out[k], m[k])) throw new Error(`샘플 ${k}: 닫힘 ${c.out[k]} ≠ 메인 ${m[k]}`)
        if (!Object.is(i.out[k], m[k])) throw new Error(`샘플 ${k}: 해석기 ${i.out[k]} ≠ 메인 ${m[k]}`)
      }
      let peak = 0; for (const v of m) peak = Math.max(peak, Math.abs(v)); expect(peak).toBeGreaterThan(0.05)
    })
})

// ── WASM 바이트 풀기: 모든 loop가 정해진 횟수 모양 ─────────────────────────
type Ins = { op: number; imm: number; at: number }
function uleb(b: Uint8Array, at: number): [number, number] { let r = 0, s = 0, i = at; for (;;) { const v = b[i++]!; r |= (v & 0x7f) << s; s += 7; if (!(v & 0x80)) return [r >>> 0, i] } }
/** 우리 모듈의 코드 칸을 명령 열로(우리가 내는 명령만 앎 — 모르는 명령이 나오면 실패) */
function decode(bytes: Uint8Array): Ins[] {
  let at = 8
  while (at < bytes.length) {
    const id = bytes[at]!; const [size, body] = uleb(bytes, at + 1)
    if (id === 10) {
      let [, i] = uleb(bytes, body); [, i] = uleb(bytes, i) // 함수 수(1) · 본문 크기
      let [groups, j] = uleb(bytes, i)
      for (let g = 0; g < groups; g++) { [, j] = uleb(bytes, j); j++ } // (개수, 형) 묶음
      const out: Ins[] = [], end = body + size
      const NONE = new Set([0x05, 0x0b, 0x45, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x6a, 0x71, 0x72, 0x99, 0x9a, 0x9b, 0x9c, 0x9f, 0xa0, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xb7])
      while (j < end) {
        const op = bytes[j]!, here = j; j++
        if (op === 0x44) { out.push({ op, imm: new DataView(bytes.buffer, bytes.byteOffset + j, 8).getFloat64(0, true), at: here }); j += 8 }
        else if ([0x20, 0x21, 0x22, 0x23, 0x24, 0x10, 0x0c, 0x0d, 0x41].includes(op)) { const [v, k] = uleb(bytes, j); out.push({ op, imm: v, at: here }); j = k }
        else if (op === 0x02 || op === 0x03 || op === 0x04) { out.push({ op, imm: bytes[j]!, at: here }); j++ }
        else if (NONE.has(op)) out.push({ op, imm: 0, at: here })
        else throw new Error(`모르는 명령 0x${op.toString(16)} @${here}`)
      }
      return out
    }
    at = body + size
  }
  throw new Error('코드 칸 없음')
}
function checkLoops(p: Ok, expectLoops: number) {
  const ins = decode(emitExprWasm(p))
  const loops = ins.map((x, i) => (x.op === 0x03 ? i : -1)).filter((i) => i >= 0)
  expect(loops.length).toBe(expectLoops)
  const counters = new Set<number>()
  for (const li of loops) {
    // 앞: K = 0 ; block ; loop
    const K = ins[li - 2]!.imm
    expect([ins[li - 3]!.op, ins[li - 3]!.imm, ins[li - 2]!.op, ins[li - 1]!.op, ins[li - 1]!.imm, ins[li]!.imm]).toEqual([0x44, 0, 0x21, 0x02, 0x40, 0x40])
    // 머리: (K >= n) 이면 block 밖으로 — n은 상수 1~MAX_LOOP_N
    expect([ins[li + 1]!.op, ins[li + 1]!.imm, ins[li + 2]!.op, ins[li + 3]!.op, ins[li + 4]!.op, ins[li + 4]!.imm]).toEqual([0x20, K, 0x44, 0x66, 0x0d, 1])
    const n = ins[li + 2]!.imm; expect(Number.isInteger(n) && n >= 1 && n <= MAX_LOOP_N).toBe(true)
    // 짝 맞는 end 찾기 → 그 앞: K = K + 1 ; br 0 · 그 뒤 block의 end
    let depth = 0, e = li
    for (let i = li; i < ins.length; i++) { const o = ins[i]!.op; if (o === 0x02 || o === 0x03 || o === 0x04) depth++; else if (o === 0x0b) { depth--; if (depth === 0) { e = i; break } } }
    // 짝 맞는 end 바로 앞: K = K + 1 ; br 0(loop 처음으로) · end(loop) · end(block)
    const tail = ins.slice(e - 5, e + 2).map((x) => [x.op, x.op === 0x44 || x.op === 0x20 || x.op === 0x21 || x.op === 0x0c ? x.imm : null])
    expect(tail).toEqual([[0x20, K], [0x44, 1], [0xa0, null], [0x21, K], [0x0c, 0], [0x0b, null], [0x0b, null]])
    counters.add(K)
  }
  // 반복 번호 칸(K)은 모양 안의 두 곳(시작 0 · 끝 +1)에서만 쓰인다 — 본문 식이 K를 바꿔 끝을 미룰 수 없다
  for (const K of counters) expect(ins.filter((x) => (x.op === 0x21 || x.op === 0x22) && x.imm === K).length).toBe(2 * loops.filter((li) => ins[li - 2]!.imm === K).length)
  // 가지 뛰기는 모양 안의 것뿐(반복마다 br_if 하나 · br 하나)
  expect(ins.filter((x) => x.op === 0x0d).length).toBe(loops.length); expect(ins.filter((x) => x.op === 0x0c).length).toBe(loops.length)
}
describe('EXPR-LOOP-01 WASM 바이트 — 모든 반복은 정해진 횟수 모양', () => {
  it('고정 식과 무작위 겹친 반복에서 loop마다 모양·상수 횟수·번호 칸 보호', () => {
    checkLoops(ok('x + 1'), 0)
    checkLoops(ok('sum(k, 16, sin(k * x))'), 1)
    checkLoops(ok('fold(k, 8, a, 1, a * 0.5 + k) + sum(i, 3, sum(j, 4, i * j))'), 3)
    // 겹친 sum: 안쪽 반복의 번호 칸이 바깥의 합 칸과 겹치지 않는다(처음 짠 판의 결함 — 이 시험이 잡음) · 값도 해석기와 같음
    compare3(ok('sum(i, 3, sum(j, 4, i * j)) + sum(a, 2, sum(b, 2, sum(c, 2, a + b + c)))'), 3, () => 0, '겹친 sum')
    checkLoops(ok('sum(a, 2, sum(b, 2, sum(c, 2, fold(d, 2, e, a, e + b * c * d))))'), 4)
    checkLoops(ok('q = sum(k, 5, q + k); fold(k, 2, a, q, a > 1 ? a : -a)'), 2)
  })
})

// ── 그림(셰이더)·Max 내보내기 ───────────────────────────────────────────────
describe('EXPR-LOOP-01 그림·Max', () => {
  it('셰이더: 반복마다 상수 횟수 for 도우미 하나(안쪽이 먼저) · prev가 반복 안에 있어도 거절 · CPU 그림은 반복을 계산', () => {
    const p = ok('sum(i, 3, sum(j, 4, sin(u * (i + 1) + v * (j + 1)))) / 12', true), g = emitExprGlsl(p)
    if (!g.ok) throw new Error(g.why)
    const fors = g.body.match(/for \(int i = 0; i < (\d+); i\+\+\)/g) ?? []
    expect(fors).toEqual(['for (int i = 0; i < 4; i++)', 'for (int i = 0; i < 3; i++)']) // 안쪽(4)이 먼저 정의됨
    expect(g.body).not.toMatch(/\bwhile\b|texture|discard|uniform/)
    expect(g.body.indexOf('float cwL0(')).toBeLessThan(g.body.indexOf('float cwL1('))
    expect(stateRefusal(ok('sum(k, 3, prev * k)'))).toMatch(/prev/)
    expect(stateRefusal(p)).toBeNull()
    // CPU 기준(그림 식): 반복 결과 = 손으로 센 값
    const pic = pictureParsed('sum(k, 4, u * k)'); if (!pic.ok) throw new Error(pic.error)
    expect(runPixel(pic, 0, 0, 0, 0.5, 0.25)).toBe(0 + 0.5 + 1 + 1.5) // u·k를 k = 0…3에서 더함
  })
  it('Max [expr]에는 반복이 없어 정직하게 거절', () => {
    const r = exprToMax('sum(k, 3, x * k)')
    expect(r.ok).toBe(false); if (!r.ok) expect(r.error).toMatch(/반복\(sum·fold\)은 Max \[expr\]에 없어요/)
  })
})
