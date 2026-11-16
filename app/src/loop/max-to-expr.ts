/**
 * PD-08A A6 · 심화 설계 S4 "Max patch와 구조/계산 규칙을 교환" · DOMINO-009 RULE 이식(출력 복사가 아니라 계산 규칙):
 * Max 패치에서 고른 상자까지 **실제로 이어진 계산 상자들**(+ − × ÷ · !- · !/ · scale · expr · mtof · ftom …)을 우리 식 언어로 옮긴다.
 * 정직:
 *  - 옮길 수 있는 상자만. 모르는 상자를 만나면 거기서 멈추고 "이 상자는 못 옮김"(대충 비슷한 것으로 바꾸지 않음).
 *  - Max의 정수 계산(인자에 점 없는 `* 2`에 정수가 들어오면 정수 결과)·두 번째 입력(오른쪽 inlet)으로 바뀌는 인자는 옮기지 않음 — 처음 인자 그대로, 실수 계산.
 *  - 소리 신호 상자(`*~` 등)는 같은 계산을 조절 식으로 옮김(샘플마다가 아님) — 그렇다고 적는다.
 *  - Max 쪽 원본은 바꾸지 않는다(읽은 구조에서 옮김). 옮긴 식은 우리 쪽 원본 — 사람이 고칠 수 있음.
 */
import type { TdOp } from './td-structure.ts'
import { parseExpr, type Expr } from '../model/expr.ts'

export interface MaxRule { source: string; boxes: string[]; notes: string[]; stopAt: string | null }

const num = (s: string | undefined) => (s !== undefined && /^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s) ? String(Number(s)) : null) // Max는 "0."처럼 점으로 끝나는 실수를 씀
const wrap = (e: string) => `(${e})`

/** 상자 하나: 들어온 식 x → 나가는 식. 못 옮기면 null + 이유 */
export function boxRule(text: string, x: string): { expr: string; note?: string } | { error: string } {
  // MAX-FLOAT-TEXT: Max 9.0 cannot tell its own box text — the bridge reads it from the saved patch and marks what it
  // could not be sure of. Never translate a marked box (it once turned "* 0.5" into "x * 0").
  const mark = /\u27e8([^\u27e9]*)\u27e9/.exec(text)
  if (mark) return { error: `${text.replace(mark[0], '').trim()}: ${mark[1]}` }
  const parts = text.trim().split(/\s+/), head = parts[0] ?? '', sig = head.endsWith('~'), op = sig ? head.slice(0, -1) : head
  const sigNote = sig ? `${head}는 소리 신호 상자 — 같은 계산을 조절 식으로(샘플마다 아님)` : undefined
  const a = parts[1]
  const bin: Record<string, (v: string) => string> = { '+': (v) => `${x} + ${v}`, '-': (v) => `${x} - ${v}`, '*': (v) => `${x} * ${v}`, '/': (v) => `${x} / ${v}`, '!-': (v) => `${v} - ${x}`, '!/': (v) => `${v} / ${x}`, pow: (v) => `pow(${x}, ${v})` }
  if (bin[op]) {
    const v = num(a ?? '0')
    if (v === null) return { error: `${text}: 인자가 숫자가 아님` }
    return { expr: wrap(bin[op]!(v)), ...(sigNote ? { note: sigNote } : (a && !a.includes('.') && op !== 'pow' ? { note: `${text}: Max에서는 정수가 들어오면 정수 계산 — 여기서는 실수` } : {})) }
  }
  if (op === 'scale') {
    const [l, h, ol, oh] = parts.slice(1, 5).map(num)
    if ([l, h, ol, oh].some((v) => v === null)) return { error: `${text}: scale은 숫자 인자 4개가 필요` }
    return { expr: wrap(`${ol} + (${x} - ${l}) * (${oh} - ${ol}) / (${h} - ${l})`), ...(parts.length > 5 ? { note: `${text}: 지수(5번째 인자)는 옮기지 않음 — 직선` } : {}) }
  }
  if (op === 'mtof') return { expr: wrap(`440 * pow(2, (${x} - 69) / 12)`), ...(sigNote ? { note: sigNote } : {}) }
  if (op === 'ftom') return { expr: wrap(`69 + 12 * log(${x} / 440) / log(2)`), ...(sigNote ? { note: sigNote } : {}) }
  if (op === 'abs' || op === 'sqrt') return { expr: `${op}(${x})`, ...(sigNote ? { note: sigNote } : {}) }
  if (op === 'clip') { const [lo, hi] = parts.slice(1, 3).map(num); if (lo === null || hi === null) return { error: `${text}: clip은 숫자 인자 2개` }; return { expr: `clamp(${x}, ${lo}, ${hi})` } }
  if (op === 'expr') {
    const body = parts.slice(1).join(' ')
    if (/\$[fi][2-9]/.test(body)) return { error: `${text}: 두 번째 이상 입력($f2…)은 옮기지 않음` }
    const e = body.replace(/\$[fi]1/g, wrap(x)).replace(/\bint\(/g, 'floor(')
    const r = parseExpr(e.replaceAll(wrap(x), '(x)'))
    if (!r.ok) return { error: `${text}: 우리 식 언어로 못 읽음 — ${r.error}` }
    return { expr: wrap(e), ...(/\bint\(/.test(body) ? { note: `${text}: int()는 floor()로(음수에서 다름)` } : {}) }
  }
  return { error: `${text}: 이 상자는 옮길 줄 몰라요` }
}

const UI_SOURCE = new Set(['flonum', 'number', 'slider', 'dial', 'live.dial', 'live.slider', 'live.numbox', 'kslider'])

/** 고른 상자에서 첫 입력을 따라 위로(Max 구조 그대로) — 숫자 상자·슬라이더를 만나면 그것이 x */
export function maxRule(ops: readonly TdOp[], targetPath: string): MaxRule | { error: string } {
  const byPath = new Map(ops.map((o) => [o.path, o]))
  const chain: TdOp[] = []
  let cur = byPath.get(targetPath), stopAt: string | null = null
  const seen = new Set<string>()
  while (cur && !seen.has(cur.path)) {
    seen.add(cur.path)
    if (UI_SOURCE.has(cur.type)) { stopAt = cur.name; break }
    chain.unshift(cur)
    cur = cur.inputs[0] ? byPath.get(cur.inputs[0]) : undefined
  }
  if (!chain.length) return { error: '고른 상자가 숫자 상자예요 — 계산 상자를 골라 주세요' }
  let x = 'x'
  const notes: string[] = []
  for (const b of chain) {
    const r = boxRule(b.name, x)
    if ('error' in r) return { error: r.error }
    x = r.expr; if (r.note) notes.push(r.note)
  }
  const check = parseExpr(x)
  if (!check.ok) return { error: `옮긴 식이 우리 식 언어에 맞지 않아요: ${check.error}` }
  return { source: x, boxes: chain.map((b) => b.name), notes, stopAt }
}

/**
 * 반대 방향(S4 "제약 맞으면 Max patch로 내보내고"): 우리 식 → Max [expr] 글. 같은 뜻을 확인한 것만 옮김:
 *  x → $f1 · ^ → pow() (Max에서 ^는 비트 연산) · % → fmod() (Max %는 정수) · clamp/mix/step/sign은 풀어 씀 · pi는 숫자.
 *  옮기지 않음(이유와 거절): t·dt(시계)·prev·px·이름 붙인 상태(Max expr는 상태가 없음) · 조건식(?:) · round.
 */
export function exprToMax(src: string): { ok: true; text: string } | { ok: false; error: string } {
  const r = parseExpr(src)
  if (!r.ok) return { ok: false, error: r.error }
  if (r.sets.length) return { ok: false, error: '이름 붙인 상태(name = …;)는 Max [expr]에 없어요' }
  let bad = ''
  const p = (e: Expr): string => {
    if (bad) return ''
    switch (e.k) {
      case 'num': return Number.isInteger(e.v) ? `${e.v}.` : String(e.v)
      case 'var': if (e.name === 'x') return '$f1'; if (e.name === 'pi') return String(Math.PI); bad = `${e.name}(${e.name === 't' || e.name === 'dt' ? '시계' : '지난 값'})는 Max [expr]에 없어요`; return ''
      case 'name': bad = '이름 붙인 상태는 Max [expr]에 없어요'; return ''
      case 'delay': bad = 'delay(지연 기억)는 Max [expr]에 없어요 — Max에서는 [delay~]·gen~으로 따로 만들어야 해요'; return ''
      case 'loop': case 'local': bad = '반복(sum·fold)은 Max [expr]에 없어요 — Max에서는 gen~의 for 반복으로 따로 만들어야 해요'; return ''
      case 'un': return e.op === '-' ? `(-${p(e.a)})` : `(!${p(e.a)})`
      case 'bin': return e.op === '^' ? `pow(${p(e.a)}, ${p(e.b)})` : e.op === '%' ? `fmod(${p(e.a)}, ${p(e.b)})` : `(${p(e.a)} ${e.op} ${p(e.b)})`
      case 'if': bad = '조건식(?:)은 Max [expr]에서 같은 뜻을 확인하지 못해 옮기지 않아요'; return ''
      case 'call': {
        const a = e.args.map(p)
        if (e.fn === 'clamp') return `min(max(${a[0]}, ${a[1]}), ${a[2]})`
        if (e.fn === 'mix') return `(${a[0]} + (${a[1]} - ${a[0]}) * ${a[2]})`
        if (e.fn === 'step') return `(${a[1]} >= ${a[0]})`
        if (e.fn === 'sign') return `((${a[0]} > 0.) - (${a[0]} < 0.))`
        if (e.fn === 'round') { bad = 'round는 Max [expr]에서 같은 반올림을 확인하지 못해 옮기지 않아요'; return '' }
        return `${e.fn}(${a.join(', ')})`
      }
    }
  }
  const text = p(r.ast)
  if (bad) return { ok: false, error: bad }
  if (text.length > 480) return { ok: false, error: '식이 너무 길어요(Max 상자 한 줄)' }
  return { ok: true, text }
}
