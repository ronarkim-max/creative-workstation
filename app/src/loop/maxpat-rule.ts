/**
 * PK-15 (BUILD_SPEC §15 3~5단계 · §15.1 "`* 0.5 → mtof`를 우리 수식에 역이식하고 원본/우리 구현의 입력-출력 100개를 비교 · 그다음 gen~/상태/Delay/feedback").
 *
 * 1) 고른 상자까지 **파일에 적힌 실제 연결**을 입구 번호까지 따라 올라가 계산 사슬을 찾는다(하위 패치 안으로 들어갔다 나옴).
 *    다리 스냅숏(max-to-expr)과 달리 입구 번호를 알므로: 오른쪽 입구로 인자가 바뀌는 상자·왼쪽 입구가 여럿인 상자·다른 출구·상태 물체·고리는
 *    옮기지 않고 이유를 말한다(대충 비슷한 식으로 바꾸지 않음).
 * 2) 그 사슬을 우리 식(model/expr.ts)으로 옮긴다 — Max의 **정수 계산**(인자에 점 없는 `/ 2` 등)까지 같은 뜻으로(exact). 옛 옮기기
 *    (max-to-expr boxRule — 실수 계산)도 그대로 고를 수 있다(일부러 다르게 쓰는 변형 — 차이를 숨기지 않음).
 * 3) 같은 사슬을 **Max 뜻 모형**(이 파일의 숫자 해석기 — 옮긴 글과 따로 계산)으로 돌려 입력 100개에서 출력을 비교하고, 상자 하나씩 빼 보며
 *    (bypass) 출력이 얼마나 바뀌는지 잰다. 등급은 RECONSTRUCTED("우리 모형 위" 실험 — 원본 인과의 증명이 아님, PK-16과 같은 규칙) — 실제 Max에서 같은 100개를 재는 것은 실기기(R2).
 * 4) gen~ codebox(GenExpr)의 작은 부분집합 → 우리 식 소리(expr-voice, 샘플마다) — History·Param·samplerate. 뜻이 같다고 확인 못 하는 꼴은 거절.
 * 원본 .maxpat은 읽기만 한다.
 */
import { boxRule } from './max-to-expr.ts'
import { MAX_NAMES, parseExpr, runExpr } from '../model/expr.ts'
import { MAX_UI_VALUE, linesInto, locate, portBoxes, type Grade, type MaxpatAnalysis } from './maxpat-analyze.ts'
import type { MaxBox, MaxPatcher } from './maxpat-source.ts'

export interface ChainStep { box: MaxBox; patcher: MaxPatcher }
export interface MaxpatRule {
  /** 우리 식(사람이 고칠 수 있음) */
  source: string
  mode: 'exact' | 'float'
  /** 입력(x)이 된 곳 */
  input: { path: string; label: string; int: boolean }
  /** 입력 → 출력 순서의 계산 상자(자리·글) */
  steps: { path: string; text: string }[]
  notes: string[]
  grade: Grade
}
export type RuleResult = MaxpatRule | { error: string; at?: string }

const UI_INT = new Set(['number', 'toggle', 'live.toggle', 'kslider', 'slider', 'dial', 'rslider', 'umenu'])
const PASS = new Set(['outlet'])
/** 오른쪽 입구가 인자(두 번째 피연산자)를 바꾸는 물체 — 그 입구에 선이 있으면 처음 인자로 옮기면 패치와 달라짐 */
const ARG_INLETS = new Set(['+', '-', '*', '/', '%', '!-', '!/', 'pow', 'scale', 'clip', '+~', '-~', '*~', '/~', '!-~', '!/~', 'pow~', 'scale~', 'int', 'float', 'mtof', 'ftom'])
const STOP_STATE = new Set(['counter', 'accum', 'value', 'pv', 'metro', 'delay', 'pipe', 'line', 'drunk', 'random', 'urn', 'change', 'togedge', 'coll', 'table', 'zl', 'speedlim', 'qlim', 'line~', 'phasor~', 'cycle~', 'tapin~', 'tapout~', 'delay~', 'onepole~', 'lores~', 'slide~', 'rampsmooth~', 'poly~', 'gen~', 'noise~', 'sah~'])

/** 고른 상자에서 위로: 파일의 연결을 입구 번호까지 보고 */
export function walkChain(a: MaxpatAnalysis, targetPath: string): { steps: ChainStep[]; input: { box: MaxBox; int: boolean } } | { error: string; at?: string } {
  const at = locate(a.source.root, targetPath)
  if (!at) return { error: `${targetPath}: 그런 상자가 없어요` }
  let cur: MaxBox = at.box, p: MaxPatcher = at.patcher
  const parents = [...at.parents], steps: ChainStep[] = [], seen = new Set<string>()
  const fromLine = (box: MaxBox, inlet: number): { error: string; at: string } | { box: MaxBox; port: number } => {
    const ins = linesInto(p, box.id, inlet)
    if (!ins.length) return { error: `${box.text ?? box.maxclass}: 왼쪽 입구에 들어오는 선이 없어요`, at: box.path }
    if (ins.length > 1) return { error: `${box.text ?? box.maxclass}: 왼쪽 입구로 선 ${ins.length}개가 들어와요 — 어느 값이 x인지 하나로 정할 수 없어 옮기지 않아요`, at: box.path }
    const src = p.boxes.find((b) => b.id === ins[0]!.from.box)!
    return { box: src, port: ins[0]!.from.port }
  }
  /** 위 상자가 하위 패치면 그 출구 상자로 들어감. 다른 출구(하위 패치가 아닌데 port>0)면 false */
  const enterIfSub = (port: number): boolean => {
    if (cur.sub && cur.sub.classnamespace === 'box' && (cur.cls === 'patcher' || cur.maxclass === 'bpatcher')) {
      const o = portBoxes(cur.sub, 'out')[port]
      if (!o) return false
      parents.push(cur); p = cur.sub; cur = o
      return true
    }
    return port === 0
  }
  for (let guard = 0; guard < 512; guard++) {
    if (seen.has(cur.path)) return { error: `${cur.text ?? cur.maxclass}: 되먹임 고리 안이에요 — 상태 없는 식으로 옮길 수 없어요`, at: cur.path }
    seen.add(cur.path)
    if (MAX_UI_VALUE.has(cur.maxclass)) {
      if (!steps.length) return { error: '고른 상자가 숫자 상자예요 — 계산 상자를 골라 주세요', at: cur.path }
      return { steps: steps.reverse(), input: { box: cur, int: UI_INT.has(cur.maxclass) && cur.extra.floatoutput !== 1 } }
    }
    if (cur.maxclass === 'inlet') {
      if (!steps.length) return { error: '고른 상자가 입구예요 — 계산 상자를 골라 주세요', at: cur.path }
      const parent = parents.pop()
      if (!parent) return { steps: steps.reverse(), input: { box: cur, int: false } } // 맨 위 inlet(추상화) = x
      const k = portBoxes(p, 'in').indexOf(cur)
      const outer = locate(a.source.root, parent.path)!
      p = outer.patcher
      const r = fromLine(parent, k)
      if ('error' in r) return r
      cur = r.box; if (!enterIfSub(r.port)) return { error: `${r.box.text ?? r.box.maxclass}의 ${r.port + 1}번째 출구 — 첫 출구만 따라가요`, at: r.box.path }
      continue
    }
    if (cur.cls === 'receive') {
      const bus = a.buses.find((b) => b.domain === 'control' && b.receivers.includes(cur.path))
      if (!bus || bus.senders.length !== 1) return { error: `${cur.text}: 이름 길로 들어오는 값 — 보내는 곳이 ${bus?.senders.length ?? 0}곳이라 하나로 정할 수 없어요`, at: cur.path }
      const s = locate(a.source.root, bus.senders[0]!)!
      cur = s.box; p = s.patcher; parents.splice(0, parents.length, ...s.parents)
      const r = fromLine(cur, 0); if ('error' in r) return r
      cur = r.box; if (!enterIfSub(r.port)) return { error: `${r.box.text ?? r.box.maxclass}의 ${r.port + 1}번째 출구 — 첫 출구만 따라가요`, at: r.box.path }
      continue
    }
    if (!PASS.has(cur.maxclass)) {
      if (STOP_STATE.has(cur.cls)) return { error: `${cur.text}: 시간에 따라 상태를 쌓는 물체예요 — 상태 없는 식으로 옮기지 않아요(조각으로 뜯으면 구조·상태 그대로 담김)`, at: cur.path }
      const right = p.lines.filter((l) => l.to.box === cur.id && l.to.port > 0 && !l.disabled)
      if (right.length && (ARG_INLETS.has(cur.cls) || cur.cls === 'expr')) {
        const from = right.map((l) => p.boxes.find((b) => b.id === l.from.box)?.text ?? p.boxes.find((b) => b.id === l.from.box)?.maxclass).join(', ')
        return { error: `${cur.text}: ${right[0]!.to.port + 1}번째 입구로 값이 들어와(${from}) 인자가 실행 중에 바뀌어요 — 처음 인자로 옮기면 패치와 달라져서 옮기지 않아요`, at: cur.path }
      }
      steps.push({ box: cur, patcher: p })
    }
    const r = fromLine(cur, 0)
    if ('error' in r) return r
    cur = r.box
    if (!enterIfSub(r.port)) return { error: `${r.box.text ?? r.box.maxclass}의 ${r.port + 1}번째 출구에서 와요 — 첫 출구만 따라가요`, at: r.box.path }
  }
  return { error: '사슬이 너무 길어요(512 상자)' }
}

// ---------- 값(타입 붙은 숫자)과 옮긴 글 ----------
interface Num { v: number; int: boolean }
interface Val { text: string; int: boolean }
const trunc = (v: number) => (v < 0 ? Math.ceil(v) : Math.floor(v))
const isAtom = (t: string) => /^(x|[A-Za-z_]\w*|-?\d+(\.\d+)?(e-?\d+)?)$/.test(t)
const isFloatLit = (s: string) => /[.e]/i.test(s)
const numArg = (s: string | undefined) => (s !== undefined && /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s) ? Number(s) : null)

/** 옮기는 중의 프로그램: 두 번 쓰는 값은 이름(상태 줄)에 담는다 — 매 바퀴 처음부터 다시 정하므로 바퀴 사이 기억은 아님 */
class Prog {
  sets: string[] = []; n = 0
  atom(t: string): string { if (isAtom(t)) return t; if (this.n >= MAX_NAMES) throw new Error(`중간값 이름이 ${MAX_NAMES}개를 넘어요 — 사슬이 길어 옮기지 않아요`); const nm = `m${++this.n}`; this.sets.push(`${nm} = ${t};`); return nm }
  T(t: string): string { const a = this.atom(t); return `(${a} < 0 ? ceil(${a}) : floor(${a}))` }
}

// ---------- Max expr 작은 해석기(타입: $i·점 없는 수 = 정수, $f·점 있는 수 = 실수 — Max expr 설명의 C식 규칙) ----------
type MExpr = { k: 'num'; v: number; int: boolean } | { k: 'in'; int: boolean } | { k: 'un'; op: '-' | '!'; a: MExpr } | { k: 'bin'; op: string; a: MExpr; b: MExpr } | { k: 'call'; fn: string; args: MExpr[] }
const M_FUNCS: Record<string, number> = { abs: 1, min: 2, max: 2, pow: 2, sqrt: 1, exp: 1, log: 1, log10: 1, sin: 1, cos: 1, tan: 1, tanh: 1, floor: 1, ceil: 1, int: 1, float: 1, fmod: 2 }
export function parseMaxExpr(body: string): { ok: true; e: MExpr } | { ok: false; error: string } {
  const toks = body.match(/\$[if]\d+|\d+\.?\d*(?:e-?\d+)?|\.\d+(?:e-?\d+)?|[A-Za-z_]\w*|<=|>=|==|!=|&&|\|\||[-+*/%()<>!,]|\S/gi) ?? []
  let i = 0
  const BIN: Record<string, number> = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 }
  const fail = (m: string): never => { throw new Error(m) }
  const atom = (): MExpr => {
    const t = toks[i++]
    if (t === undefined) return fail('식이 덜 끝났어요')
    if (/^\$[if]\d+$/i.test(t)) { if (t.slice(2) !== '1') fail(`${t}: 두 번째 이상 입력은 옮기지 않아요`); return { k: 'in', int: t[1]!.toLowerCase() === 'i' } }
    if (/^[\d.]/.test(t)) return { k: 'num', v: Number(t), int: !isFloatLit(t) }
    if (t === '(') { const e = ex(0); if (toks[i++] !== ')') fail('")"가 있어야 해요'); return e }
    if (t === '-' || t === '!') return { k: 'un', op: t, a: ex(7) }
    if (/^[A-Za-z_]/.test(t)) {
      if (!(t in M_FUNCS)) fail(`expr 함수 ${t}는 옮길 줄 몰라요`)
      if (toks[i++] !== '(') fail(`${t} 뒤에 "("`)
      const args: MExpr[] = []
      if (toks[i] !== ')') { args.push(ex(0)); while (toks[i] === ',') { i++; args.push(ex(0)) } }
      if (toks[i++] !== ')') fail('")"가 있어야 해요')
      if (args.length !== M_FUNCS[t]) fail(`${t}는 값 ${M_FUNCS[t]}개`)
      return { k: 'call', fn: t, args }
    }
    return fail(`"${t}"는 옮길 줄 몰라요`)
  }
  const ex = (min: number): MExpr => {
    let a = atom()
    for (;;) { const op = toks[i]; const pr = op !== undefined ? BIN[op] : undefined; if (pr === undefined || pr < min) return a; i++; a = { k: 'bin', op: op!, a, b: ex(pr + 1) } }
  }
  try { const e = ex(0); if (i < toks.length) fail(`남은 글 "${toks[i]}"`); return { ok: true, e } } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) } }
}
const mInt = (e: MExpr): boolean => e.k === 'num' || e.k === 'in' ? e.int : e.k === 'un' ? (e.op === '!' || mInt(e.a)) : e.k === 'bin' ? (/^[<>=!&|]/.test(e.op) || (mInt(e.a) && mInt(e.b))) : e.fn === 'int' || ((e.fn === 'abs' || e.fn === 'min' || e.fn === 'max') && e.args.every(mInt))
/** Max 뜻 모형: 숫자로 직접 계산(옮긴 글과 따로) */
function evalM(e: MExpr, x: number): number {
  switch (e.k) {
    case 'num': return e.v
    case 'in': return e.int ? trunc(x) : x
    case 'un': return e.op === '-' ? -evalM(e.a, x) : evalM(e.a, x) ? 0 : 1
    case 'call': { const a = e.args.map((q) => evalM(q, x)); switch (e.fn) {
      case 'int': return trunc(a[0]!); case 'float': return a[0]!; case 'log10': return Math.log10(a[0]!); case 'fmod': return a[0]! % a[1]!
      default: return (Math as unknown as Record<string, (...v: number[]) => number>)[e.fn]!(...a) } }
    case 'bin': {
      const a = evalM(e.a, x), b = evalM(e.b, x), int = mInt(e.a) && mInt(e.b)
      switch (e.op) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b
        case '/': return int ? (b === 0 ? 0 : trunc(a / b)) : a / b
        case '%': return int ? (b === 0 ? 0 : a % b) : a % b
        case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b); case '==': return +(a === b); case '!=': return +(a !== b)
        case '&&': return a && b ? 1 : 0; default: return a || b ? 1 : 0
      }
    }
  }
}
function emitM(e: MExpr, x: Val, P: Prog): string {
  switch (e.k) {
    case 'num': return String(e.v)
    case 'in': return e.int && !x.int ? P.T(x.text) : `(${x.text})`
    case 'un': return e.op === '-' ? `(-${emitM(e.a, x, P)})` : `(!${emitM(e.a, x, P)})`
    case 'call': {
      const a = e.args.map((q) => emitM(q, x, P))
      if (e.fn === 'int') return mInt(e.args[0]!) ? a[0]! : P.T(a[0]!)
      if (e.fn === 'float') return a[0]!
      if (e.fn === 'log10') return `(log(${a[0]}) / log(10))`
      if (e.fn === 'fmod') return `(${a[0]} % ${a[1]})`
      return `${e.fn}(${a.join(', ')})`
    }
    case 'bin': {
      const a = emitM(e.a, x, P), b = emitM(e.b, x, P), int = mInt(e.a) && mInt(e.b)
      if (e.op === '/' && int) { const bb = P.atom(b); return `(${bb} == 0 ? 0 : ${P.T(`${P.atom(a)} / ${bb}`)})` }
      if (e.op === '%' && int) { const bb = P.atom(b); return `(${bb} == 0 ? 0 : ${a} % ${bb})` }
      return `(${a} ${e.op} ${b})`
    }
  }
}

/** 상자 하나의 Max 뜻(모형)과 옮긴 글. 정수 계산: 인자에 점이 없으면(또는 인자 없음) 들어온 값을 정수로 바꿔 정수로 계산 — Max 산술 물체 설명 */
interface BoxSem { model: (n: Num) => Num; emit: (x: Val, P: Prog) => Val; note?: string }
function boxSem(b: MaxBox): BoxSem | { error: string } {
  const t = b.text ?? b.maxclass, sig = b.cls.endsWith('~'), op = sig ? b.cls.slice(0, -1) : b.cls
  const sigNote = sig ? `${b.head}는 소리 신호 상자 — 같은 계산을 조절 식으로(샘플마다 아님)` : undefined
  const ar: Record<string, (x: number, a: number) => number> = { '+': (x, a) => x + a, '-': (x, a) => x - a, '*': (x, a) => x * a, '/': (x, a) => x / a, '%': (x, a) => x % a, '!-': (x, a) => a - x, '!/': (x, a) => a / x }
  const arT: Record<string, (x: string, a: string) => string> = { '+': (x, a) => `${x} + ${a}`, '-': (x, a) => `${x} - ${a}`, '*': (x, a) => `${x} * ${a}`, '/': (x, a) => `${x} / ${a}`, '%': (x, a) => `${x} % ${a}`, '!-': (x, a) => `${a} - ${x}`, '!/': (x, a) => `${a} / ${x}` }
  if (ar[op]) {
    const raw = b.args[0] ?? '0', a = numArg(raw)
    if (a === null) return { error: `${t}: 인자가 숫자가 아님` }
    const int = !sig && !isFloatLit(raw)
    const f = ar[op]!, g = arT[op]!
    const divlike = op === '/' || op === '%' || op === '!/'
    return {
      model: (n) => { if (!int) return { v: f(n.v, a), int: false }; const xi = trunc(n.v); if (divlike && (op === '!/' ? xi : a) === 0) return { v: 0, int: true }; return { v: op === '/' || op === '!/' ? trunc(f(xi, a)) : f(xi, a), int: true } },
      emit: (x, P) => {
        if (!int) return { text: `(${g(x.text, String(a))})`, int: false }
        const xi = x.int ? x.text : P.T(x.text)
        if (op === '/') return a === 0 ? { text: '0', int: true } : { text: P.T(g(P.atom(xi), String(a))), int: true }
        if (op === '!/') { const q = P.atom(xi); return { text: `(${q} == 0 ? 0 : ${P.T(g(q, String(a)))})`, int: true } }
        if (op === '%') { if (a === 0) return { text: '0', int: true }; return { text: `(${g(P.atom(xi), String(a))})`, int: true } }
        return { text: `(${g(xi, String(a))})`, int: true }
      },
      ...(sigNote ? { note: sigNote } : int ? { note: `${t}: Max 정수 계산 그대로(들어온 값을 정수로)` } : {}),
    }
  }
  if (op === 'scale') {
    const raws = b.args.slice(0, 4), v = raws.map(numArg)
    if (v.length < 4 || v.some((q) => q === null)) return { error: `${t}: scale은 숫자 인자 4개가 필요` }
    if (b.args.length > 4) return { error: `${t}: 지수(5번째 인자)가 있는 scale은 옮기지 않아요(곡선 뜻 확인 전)` }
    const [l, h, ol, oh] = v as number[], int = !raws.some(isFloatLit)
    const lin = (x: number) => ol! + (x - l!) * (oh! - ol!) / (h! - l!)
    const r = boxRule(t, 'X')
    if ('error' in r) return r
    return {
      model: (n) => (int ? { v: trunc(lin(n.v)), int: true } : { v: lin(n.v), int: false }),
      emit: (x, P) => { const e = r.expr.replaceAll('X', `(${x.text})`); return int ? { text: P.T(e), int: true } : { text: e, int: false } },
      ...(int ? { note: `${t}: 인자가 모두 정수라 Max는 정수를 냄 — 그대로` } : {}),
    }
  }
  if (op === 'mtof' || op === 'ftom' || op === 'abs' || op === 'sqrt' || op === 'clip') {
    const r = boxRule(t, 'X')
    if ('error' in r) return r
    const fn: Record<string, (x: number) => number> = { mtof: (x) => 440 * 2 ** ((x - 69) / 12), ftom: (x) => 69 + 12 * Math.log(x / 440) / Math.log(2), abs: Math.abs, sqrt: Math.sqrt }
    if (op === 'clip') {
      const lo = numArg(b.args[0]), hi = numArg(b.args[1])
      if (lo === null || hi === null) return { error: `${t}: clip은 숫자 인자 2개` }
      return { model: (n) => ({ v: Math.min(hi, Math.max(lo, n.v)), int: n.int && Number.isInteger(lo) && Number.isInteger(hi) }), emit: (x) => ({ text: r.expr.replaceAll('X', `(${x.text})`), int: x.int }) }
    }
    return { model: (n) => ({ v: fn[op]!(n.v), int: op === 'abs' ? n.int : false }), emit: (x) => ({ text: r.expr.replaceAll('X', `(${x.text})`), int: op === 'abs' ? x.int : false }), ...(sigNote ? { note: sigNote } : {}) }
  }
  if (op === 'expr') {
    const m = parseMaxExpr(b.args.join(' '))
    if (!m.ok) return { error: `${t}: ${m.error}` }
    return { model: (n) => ({ v: evalM(m.e, n.v), int: mInt(m.e) }), emit: (x, P) => ({ text: emitM(m.e, x, P), int: mInt(m.e) }), ...(mInt(m.e) ? { note: `${t}: 정수 계산($i·점 없는 수) 그대로` } : {}) }
  }
  if ((op === 'trigger' && b.args.length === 1 && (b.args[0] === 'f' || b.args[0] === 'i')) || ((op === 'int' || op === 'float') && !b.args.length)) {
    const toInt = b.args[0] === 'i' || op === 'int'
    return { model: (n) => (toInt ? { v: trunc(n.v), int: true } : { v: n.v, int: false }), emit: (x, P) => (toInt ? { text: x.int ? x.text : P.T(x.text), int: true } : { text: x.text, int: false }), note: `${t}: ${toInt ? '정수로' : '실수로'} 바꾸는 상자(${op === 'trigger' ? '보내는 순서는 하나뿐' : '기억(오른쪽 입구)은 안 쓰임'})` }
  }
  return { error: `${t}: 이 상자는 옮길 줄 몰라요` }
}

/**
 * 고른 상자까지의 계산을 우리 식으로. mode 'exact' = Max 뜻 그대로(정수 계산 포함) · 'float' = 옛 옮기기(max-to-expr boxRule, 실수 계산 —
 * 그 차이는 compareRule이 반례로 보여 줌).
 */
export function ruleFromMaxpat(a: MaxpatAnalysis, targetPath: string, mode: 'exact' | 'float' = 'exact'): RuleResult {
  const w = walkChain(a, targetPath)
  if ('error' in w) return w
  const notes: string[] = []
  const inputInt = w.input.int
  if (inputInt) notes.push(`입력 ${w.input.box.maxclass}는 정수만 냄`)
  if (mode === 'float') {
    let x = 'x'
    for (const s of w.steps) { const r = boxRule(s.box.text ?? s.box.maxclass, x); if ('error' in r) return { error: r.error, at: s.box.path }; x = r.expr; if (r.note) notes.push(r.note) }
    const ok = parseExpr(x); if (!ok.ok) return { error: `옮긴 식이 우리 식 언어에 맞지 않아요: ${ok.error}` }
    return { source: x, mode, input: { path: w.input.box.path, label: w.input.box.varname ?? w.input.box.maxclass, int: inputInt }, steps: w.steps.map((s) => ({ path: s.box.path, text: s.box.text ?? s.box.maxclass })), notes: [...notes, '실수 계산으로 옮김(Max 정수 계산과 다를 수 있음)'], grade: 'RECONSTRUCTED' }
  }
  const P = new Prog()
  let v: Val = { text: 'x', int: false }
  try {
    if (inputInt) v = { text: P.T('x'), int: true }
    for (const s of w.steps) {
      const sem = boxSem(s.box)
      if ('error' in sem) return { error: sem.error, at: s.box.path }
      v = sem.emit(v, P); if (sem.note) notes.push(sem.note)
    }
  } catch (e) { return { error: e instanceof Error ? e.message : String(e) } }
  const source = [...P.sets, v.text].join(' ')
  const ok = parseExpr(source)
  if (!ok.ok) return { error: `옮긴 식이 우리 식 언어에 맞지 않아요: ${ok.error}` }
  return { source, mode, input: { path: w.input.box.path, label: w.input.box.varname ?? w.input.box.maxclass, int: inputInt }, steps: w.steps.map((s) => ({ path: s.box.path, text: s.box.text ?? s.box.maxclass })), notes, grade: 'RECONSTRUCTED' }
}

/** Max 뜻 모형으로 사슬을 돌림(옮긴 글을 쓰지 않음). bypass = 그 자리 상자를 지나가게(그대로 통과) */
export function modelChain(a: MaxpatAnalysis, targetPath: string, x: number, bypass: ReadonlySet<string> = new Set()): number | { error: string } {
  const w = walkChain(a, targetPath)
  if ('error' in w) return w
  let n: Num = w.input.int ? { v: trunc(x), int: true } : { v: x, int: false }
  for (const s of w.steps) {
    if (bypass.has(s.box.path)) continue
    const sem = boxSem(s.box)
    if ('error' in sem) return sem
    n = sem.model(n)
  }
  return n.v
}

export interface RuleComparison { n: number; same: number; maxAbsDiff: number; counterexamples: { input: number; max: number; ours: number }[]; grade: Grade; says: string }
/** §15.1 "입력-출력 100개 비교" — 우리 식(옮긴 글) 대 Max 뜻 모형. 실제 Max 값과의 비교는 실기기(R2) */
export function compareRule(a: MaxpatAnalysis, rule: MaxpatRule, targetPath: string, inputs: readonly number[]): RuleComparison {
  const ce: RuleComparison['counterexamples'] = []
  let same = 0, maxAbsDiff = 0
  for (const x of inputs) {
    const m = modelChain(a, targetPath, x)
    if (typeof m !== 'number') return { n: 0, same: 0, maxAbsDiff: NaN, counterexamples: [], grade: 'UNAVAILABLE', says: m.error }
    const ours = runExpr(rule.source, x, 0).value, max = Number.isFinite(m) ? m : 0
    const d = Math.abs(ours - max), tol = 1e-9 * Math.max(1, Math.abs(max))
    if (d <= tol) same++; else if (ce.length < 8) ce.push({ input: x, max, ours })
    maxAbsDiff = Math.max(maxAbsDiff, d)
  }
  return { n: inputs.length, same, maxAbsDiff, counterexamples: ce, grade: 'RECONSTRUCTED',
    says: `${inputs.length}개 중 ${same}개 같음(최대 차이 ${maxAbsDiff.toPrecision(3)}) — Max 뜻 모형(우리가 만든 것) 위 실험, 실제 Max 값과의 비교는 아직` }
}

export interface Contribution { path: string; text: string; meanAbsChange: number; maxAbsChange: number }
/** §15-4 개입 실험(복제 위에서): 상자 하나씩 빼 보고(bypass) 출력이 얼마나 바뀌나 — 원인 하나를 정하지 않고 모두 보임 */
export function intervene(a: MaxpatAnalysis, targetPath: string, inputs: readonly number[]): { contributions: Contribution[]; grade: Grade; says: string } | { error: string } {
  const w = walkChain(a, targetPath)
  if ('error' in w) return w
  const base = inputs.map((x) => modelChain(a, targetPath, x))
  if (base.some((v) => typeof v !== 'number')) return { error: (base.find((v) => typeof v !== 'number') as { error: string }).error }
  const contributions = w.steps.map((s) => {
    let sum = 0, mx = 0
    inputs.forEach((x, i) => { const v = modelChain(a, targetPath, x, new Set([s.box.path])) as number, d = Math.abs((Number.isFinite(v) ? v : 0) - (base[i] as number)); sum += d; mx = Math.max(mx, d) })
    return { path: s.box.path, text: s.box.text ?? s.box.maxclass, meanAbsChange: sum / inputs.length, maxAbsChange: mx }
  })
  return { contributions, grade: 'RECONSTRUCTED', says: '상자 하나씩 빼 본 출력 변화(Max 뜻 모형 위 — 실제 Max 개입은 실기기)' }
}

// ---------- gen~ codebox(GenExpr) 부분집합 → 우리 식 소리 ----------
export interface GenTranslation { source: string; notes: string[]; histories: string[]; params: { name: string; value: number }[]; grade: Grade }
const GEN_FUNCS = new Set(['sin', 'cos', 'tan', 'tanh', 'abs', 'sqrt', 'exp', 'log', 'pow', 'min', 'max', 'floor', 'ceil', 'clamp', 'clip', 'mix', 'fmod'])
/**
 * 받는 꼴: `History n(초깃값);` · `Param n(기본값);` · `이름 = 식;` · `out1 = 식;` · 주석. in1 → x(조절 입력 — gen에서는 소리 신호였을 수 있음),
 * samplerate → (1 / dt), twopi/pi/halfpi. 거절: if/for/while·Data/Buffer/Delay·out2 이상·모르는 함수(wrap·noise·phasor…)·
 * History를 쓴 뒤 다시 읽기(gen의 "한 샘플 지연" 뜻과 우리 줄 순서 뜻이 갈림)·이름을 정하기 전에 읽기.
 * History 초깃값이 0이 아니면 "처음인가" 상태 하나(g__started)를 더해 첫 샘플에만 초깃값을 읽게 함(우리 상태는 0에서 시작).
 * captured: 뜯은 순간(= 저장된 파일)의 Param 값 — gen~ 상자 글의 `@이름 값`(genCapturedParams). STATE-DEFAULT-01(붙일 때 기본 = 담은 상태)에 따라
 * 있으면 코드의 기본값 대신 그 값으로 고정하고 노트에 둘 다 적는다. 비워 주면 코드 기본값(처음부터).
 * (처음엔 저장 값을 (값 − 초깃값)으로 옮겼는데, 혼돈 지도(logistic r=3.9)에서 반올림 차이가 수십 샘플 만에 커져 샘플 단위로 달라짐 — 시험이 잡음.)
 */
export function genToExpr(code: string, captured: Readonly<Record<string, number>> = {}): GenTranslation | { error: string } {
  const text = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ')
  if (/[{}]|\b(if|for|while|else|return)\b/.test(text)) return { error: 'gen 코드에 if·for·while·{ }가 있어요 — 우리 식은 줄 순서 계산만 해서 옮기지 않아요' }
  const stmts = text.split(';').map((s) => s.trim()).filter(Boolean)
  const hist = new Map<string, number>(), params = new Map<string, number>(), notes: string[] = []
  const body: { name: string; rhs: string }[] = []
  for (const s of stmts) {
    let m: RegExpMatchArray | null
    if ((m = s.match(/^(Data|Buffer|Delay)\b/))) return { error: `gen ${m[1]}는 우리 식에 없어요(옮기지 않음)` }
    if ((m = s.match(/^History\s+([A-Za-z_]\w*)\s*(?:\(\s*(-?[\d.e]+)\s*\))?$/))) { hist.set(m[1]!, m[2] ? Number(m[2]) : 0); continue }
    if ((m = s.match(/^Param\s+([A-Za-z_]\w*)\s*(?:\(\s*(-?[\d.e]+)[^)]*\))?$/))) { params.set(m[1]!, m[2] ? Number(m[2]) : 0); continue }
    if ((m = s.match(/^([A-Za-z_]\w*)\s*=(?!=)\s*([\s\S]+)$/))) { body.push({ name: m[1]!, rhs: m[2]! }); continue }
    return { error: `"${s.slice(0, 40)}" — 이 꼴은 옮길 줄 몰라요` }
  }
  const outs = body.filter((b) => /^out\d+$/.test(b.name))
  if (outs.some((o) => o.name !== 'out1')) return { error: '출구가 둘 이상(out2…)이에요 — 우리 식 소리는 출구 하나' }
  if (outs.length !== 1) return { error: 'out1을 정확히 한 번 정해야 해요' }
  const assigned = new Map<string, number>()
  body.forEach((b, i) => { if (assigned.has(b.name)) assigned.set(b.name, -1); else assigned.set(b.name, i) })
  for (const [n, i] of assigned) if (i < 0) return { error: `${n}을(를) 두 번 정해요 — 옮기지 않아요` }
  for (const n of params.keys()) if (assigned.has(n)) return { error: `Param ${n}에 값을 써요 — 옮기지 않아요` }
  const ours = (n: string) => `g_${n}`
  const pv = (n: string) => (n in captured && Number.isFinite(captured[n]) ? captured[n]! : params.get(n)!)
  const needStart = [...hist].some(([h, v]) => v !== 0 && assigned.has(h))
  const names = [...assigned.keys(), ...(needStart ? ['__started'] : [])]
  if (names.length > MAX_NAMES) return { error: `이름이 ${names.length}개 — 우리 식은 ${MAX_NAMES}개까지` }
  const lines: string[] = []
  for (let i = 0; i < body.length; i++) {
    const { name, rhs } = body[i]!
    let bad = ''
    const tr = rhs.replace(/[A-Za-z_]\w*(\s*\()?/g, (w, call: string | undefined) => {
      const id = w.replace(/\s*\($/, '')
      if (call) { if (!GEN_FUNCS.has(id)) { bad ||= `gen 함수 ${id}는 옮길 줄 몰라요`; return w } return id === 'clip' ? 'clamp(' : id === 'fmod' ? '__fmod(' : `${id}(` }
      if (id === 'in1') return 'x'
      if (/^in\d+$/.test(id)) { bad ||= `${id}: 두 번째 이상 입력은 옮기지 않아요`; return w }
      if (id === 'samplerate' || id === 'SAMPLERATE') return '(1 / dt)'
      if (id === 'twopi') return '(2 * pi)'
      if (id === 'halfpi') return '(pi / 2)'
      if (id === 'pi' || id === 'PI') return 'pi'
      if (params.has(id)) return `(${pv(id)})`
      if (hist.has(id)) {
        const wi = assigned.get(id)
        if (wi !== undefined && wi < i) { bad ||= `History ${id}를 쓴 뒤에 다시 읽어요 — gen(한 샘플 지연)과 뜻이 갈려 옮기지 않아요`; return w }
        const init = hist.get(id)!
        return init && wi !== undefined ? `(${ours('__started')} ? ${ours(id)} : ${init})` : init ? `(${init})` : ours(id)
      }
      if (assigned.has(id)) { if (assigned.get(id)! >= i) { bad ||= `${id}를 정하기 전에 읽어요 — 옮기지 않아요`; return w } return ours(id) }
      bad ||= `모르는 이름 ${id}`; return w
    })
    if (bad) return { error: bad }
    const rhsOurs = tr.replace(/__fmod\(([^,()]+),([^()]+)\)/g, '(($1) % ($2))')
    if (/__fmod/.test(rhsOurs)) return { error: 'fmod 안에 괄호가 있는 식은 옮기지 않아요' }
    lines.push(`${ours(name)} = ${rhsOurs};`)
  }
  if (needStart) lines.push(`${ours('__started')} = 1;`)
  for (const [h] of hist) if (!assigned.has(h)) notes.push(`History ${h}에 쓰는 줄이 없음 — 늘 초깃값`)
  for (const [h, v] of hist) if (v && assigned.has(h)) notes.push(`History ${h}(${v}): 우리 상태는 0에서 시작 — '처음인가' 상태(g__started)로 첫 샘플에만 ${v}를 읽음(같은 값 그대로, 계산 없이)`)
  for (const [p, v] of params) notes.push(p in captured && captured[p] !== v
    ? `Param ${p} = ${captured[p]}(담은 상태 — gen~ 상자에 저장된 @${p}; 코드 기본값은 ${v}) — 원래는 바깥 메시지로 바꾸던 값, 옮긴 식에서 직접 고치기`
    : `Param ${p} = ${v}(${p in captured ? '담은 상태 = ' : ''}코드 기본값으로 고정 — 원래는 바깥 메시지로 바꾸던 값, 옮긴 식에서 직접 고치기)`)
  for (const k of Object.keys(captured)) if (!params.has(k)) notes.push(`gen~ 상자의 @${k} — 이 코드에 Param ${k}가 없어 쓰지 않음`)
  notes.push('우리 식 소리는 출력을 −1..1로 자름(gen은 자르지 않음) · in1은 조절 입력 x(소리 신호가 아님)')
  const source = [...lines, ours('out1')].join(' ')
  const ok = parseExpr(source)
  if (!ok.ok) return { error: `옮긴 식이 우리 식 언어에 맞지 않아요: ${ok.error}` }
  return { source, notes, histories: [...hist.keys()], params: [...params].map(([name]) => ({ name, value: pv(name) })), grade: 'RECONSTRUCTED' }
}

/**
 * gen~ 상자 글에 저장된 Param 값(`gen~ @r 3.95` — Max는 gen~의 Param을 상자 속성으로 받음). 숫자 하나인 것만(아니면 읽지 않음 — 지어내지 않음).
 * 이것이 .maxpat 파일이 가진 "그 순간 상태"다(실행 중 바뀐 값은 파일에 없음 — RUNTIME 값은 다리로만).
 */
export function genCapturedParams(box: MaxBox): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(box.attrs)) if (v.length === 1 && /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/.test(v[0]!)) out[k] = Number(v[0])
  return out
}
