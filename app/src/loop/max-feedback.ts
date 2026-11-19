/**
 * MAX-FEEDBACK-01 (2026-11-18) — Max 패치(.maxpat)의 **되먹임 고리**를 읽어 그림·3D 쪽의 고칠 수 있는 보통 구조로 옮긴다(읽기만 — 원본·Max를 건드리지 않음).
 *
 * 1) 고리(maxpat-analyze findLoops가 찾은 것)를 **점화식**으로 읽는다. 받는 꼴(이 밖은 옮기지 않고 이유를 말함):
 *    - 신호 고리: [tapin~] → [tapout~ D ms] → (·[*~ g] · [+~]/[-~]에 바깥 신호 x 또는 상수 · [clip~ lo hi])* → [tapin~]
 *        y[n] = (… x[n] ± g·y[n−D] …)   (D = tapout~ 인자 ms → 걸음 수는 옮길 때 정함)
 *    - 제어 고리: [f init]/[i init] ↔ [+ c] 또는 [* c]  (셈·쌓기·줄어듦)
 *        y[n] = y[n−1] + c  /  y[n] = y[n−1] · c ,  y[−1] = init   (걸음 = 한 번 두드림(bang))
 * 2) 옮기는 곳:
 *    - 그림: 식 노드(상태 식 — `y = …; y`)가 프레임마다 같은 점화식을 돌고 그 값이 식 그림의 x로 들어간다(식 그림 자체는 점마다 기억이 없어서 되먹임은 앞의 식 노드가 가짐).
 *    - 3D: Blender Geometry Nodes **Simulation Zone**(상태 D칸 = 밀어 넣는 기억) spec — integrations/blender-embed/gn_feedback_from_spec.py가 진짜 bpy로 새 .blend를 짓는다.
 * 3) 기준 수열: `simulateLoop` — 고리의 상자를 선 따라 한 걸음씩 도는 **Max 뜻 모형**(읽은 점화식과 따로 계산). 등급 RECONSTRUCTED: 실제 Max 실행에서 잰 것이 아니다.
 *
 * 잃는 것(숨기지 않음): 샘플 단위 지연 → 프레임(걸음) 단위 · 신호 벡터 지연의 최소 길이 · 소리 자체(값의 움직임만 옮김) · Max의 실행 순서·정수/실수 섞임(섞이면 거절).
 */
import { linesInto, locate, type Loop, type MaxpatAnalysis } from './maxpat-analyze.ts'
import type { MaxBox, MaxPatcher } from './maxpat-source.ts'

export type FbOp =
  | { k: 'mul'; c: number; at: string }
  | { k: 'addc'; c: number; at: string }
  /** 바깥 입력 x와 합침: 'x+v' · 'x-v'(v가 오른쪽 입구) · 'v-x'(v가 왼쪽 입구) */
  | { k: 'mix'; form: 'x+v' | 'x-v' | 'v-x'; at: string }
  | { k: 'clip'; lo: number; hi: number; at: string }
export interface FeedbackEq {
  domain: 'signal' | 'control'
  /** 지연: 신호 = tapout~ ms(걸음 수는 옮길 때 fps로 정함) · 제어 = 한 걸음 */
  delayMs: number | null
  ops: FbOp[]
  /** y[−1](제어 고리의 저장 상자 인자). 신호 고리는 0 */
  init: number
  /** 바깥 입력이 들어오는가(mix가 있음) */
  hasInput: boolean
  /** 정수 계산(제어 고리가 i/int + 점 없는 인자) */
  int: boolean
  boxes: { path: string; text: string }[]
  /** 사람이 읽는 점화식(D는 글자로) */
  text: string
}
export type FeedbackRead = { ok: true; eq: FeedbackEq } | { ok: false; why: string; at?: string }

const num = (s: string | undefined): number | null => { if (s === undefined || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null; const v = Number(s); return Number.isFinite(v) ? v : null }
const hasDot = (s: string | undefined) => !!s && /[.e]/i.test(s)
const label = (b: MaxBox) => b.text ?? b.maxclass
const fmt = (v: number) => String(Math.round(v * 1e9) / 1e9)

function samePatcher(a: MaxpatAnalysis, loop: Loop): { p: MaxPatcher; boxes: MaxBox[] } | string {
  let p: MaxPatcher | null = null; const boxes: MaxBox[] = []
  for (const path of loop.boxes) {
    const at = locate(a.source.root, path); if (!at) return `상자 ${path}를 찾을 수 없어요`
    if (p && at.patcher !== p) return '하위 패치를 넘나드는 고리는 옮기지 않아요'
    p = at.patcher; boxes.push(at.box)
  }
  return p ? { p, boxes } : '빈 고리예요'
}

/** 고리 → 점화식. 받는 꼴이 아니면 이유(대충 비슷한 식으로 바꾸지 않음) */
export function readFeedback(a: MaxpatAnalysis, loop: Loop): FeedbackRead {
  const sp = samePatcher(a, loop); if (typeof sp === 'string') return { ok: false, why: sp }
  const { p, boxes } = sp, inLoop = new Set(boxes.map((b) => b.id)), byId = new Map(p.boxes.map((b) => [b.id, b]))
  const names = (bs: readonly MaxBox[]) => bs.map((b) => ({ path: b.path, text: label(b) }))
  if (loop.domain === 'signal') {
    if (!loop.delayed) return { ok: false, why: '지연 없는 신호 고리 — Max가 돌리지 않는 사슬이라 옮길 움직임이 없어요' }
    const tin = boxes.filter((b) => b.cls === 'tapin~'), tout = boxes.filter((b) => b.cls === 'tapout~')
    if (boxes.some((b) => b.cls === 'send~' || b.cls === 'receive~')) return { ok: false, why: 'send~/receive~로 도는 고리는 옮기지 않아요(지연이 신호 벡터 크기에 달려 파일만으로 모름)' }
    if (tin.length !== 1 || tout.length !== 1) return { ok: false, why: `tapin~ ${tin.length}개 · tapout~ ${tout.length}개 — 지연 줄 하나짜리 고리만 옮겨요` }
    const to = tout[0]!, ti = tin[0]!
    if (to.args.length !== 1) return { ok: false, why: `${label(to)} — 탭이 하나(지연 시간 인자 하나)인 것만 옮겨요`, at: to.path }
    const ms = num(to.args[0]); if (ms === null || ms <= 0) return { ok: false, why: `${label(to)} — 지연 시간을 숫자로 읽을 수 없어요`, at: to.path }
    if (linesInto(p, to.id).some((l) => l.from.box !== ti.id)) return { ok: false, why: `${label(to)} — 지연 시간이 바깥에서 바뀌는 고리는 옮기지 않아요`, at: to.path }
    const ops: FbOp[] = []; let cur = to, port = 0, guard = 0, hasInput = false
    for (;;) {
      if (++guard > 64) return { ok: false, why: '고리가 너무 길어요(상자 64개까지)' }
      const outs = p.lines.filter((l) => !l.disabled && l.from.box === cur.id && inLoop.has(l.to.box) && (cur === to ? l.from.port === port : true))
      const next = outs.filter((l) => l.from.port === 0)
      if (outs.length !== 1 || next.length !== 1) return { ok: false, why: `${label(cur)}에서 고리 안으로 가는 길이 ${outs.length}개 — 한 줄로 도는 고리만 옮겨요`, at: cur.path }
      const l = next[0]!, b = byId.get(l.to.box)!
      if (b === ti) { if (l.to.port !== 0) return { ok: false, why: 'tapin~의 입구가 이상해요', at: ti.path }; break }
      const others = linesInto(p, b.id).filter((q) => !(q.from.box === cur.id && q.to.port === l.to.port && q.from.port === l.from.port))
      if (others.some((q) => inLoop.has(q.from.box))) return { ok: false, why: `${label(b)} — 고리 안에서 두 갈래가 만나요(한 줄로 도는 고리만 옮겨요)`, at: b.path }
      if (b.cls === '*~') {
        const c = num(b.args[0])
        if (l.to.port !== 0 || c === null || b.args.length !== 1) return { ok: false, why: `${label(b)} — 곱하는 수가 인자로 적힌 것만 옮겨요`, at: b.path }
        if (others.length) return { ok: false, why: `${label(b)} — 곱하는 수가 바깥에서 바뀌는 고리는 옮기지 않아요`, at: b.path }
        ops.push({ k: 'mul', c, at: b.path })
      } else if (b.cls === '+~' || b.cls === '-~') {
        const c = b.args.length ? num(b.args[0]) : null
        if (b.args.length > 1 || (b.args.length === 1 && c === null)) return { ok: false, why: `${label(b)} — 인자를 숫자로 읽을 수 없어요`, at: b.path }
        const otherPort = l.to.port === 0 ? 1 : 0, ext = others.filter((q) => q.to.port === otherPort)
        if (others.some((q) => q.to.port === l.to.port)) return { ok: false, why: `${label(b)} — 되먹임과 같은 입구로 다른 신호가 들어와요(합이 달라짐)`, at: b.path }
        if (ext.length > 1) return { ok: false, why: `${label(b)} — 바깥 입력이 둘 이상이에요`, at: b.path }
        if (ext.length === 1) {
          if (hasInput) return { ok: false, why: '바깥 입력이 고리의 두 곳으로 들어와요 — 한 곳으로 들어오는 고리만 옮겨요', at: b.path }
          hasInput = true
          ops.push({ k: 'mix', form: b.cls === '+~' ? 'x+v' : l.to.port === 0 ? 'v-x' : 'x-v', at: b.path })
        } else if (c !== null) {
          if (l.to.port !== 0) return { ok: false, why: `${label(b)} — 되먹임이 오른쪽 입구로 들어가면 인자가 덮여요`, at: b.path }
          ops.push({ k: 'addc', c: b.cls === '+~' ? c : -c, at: b.path })
        } else return { ok: false, why: `${label(b)} — 다른 쪽 입구에 아무것도 없어요`, at: b.path }
      } else if (b.cls === 'clip~') {
        const lo = num(b.args[0]), hi = num(b.args[1])
        if (l.to.port !== 0 || lo === null || hi === null || lo > hi || others.length) return { ok: false, why: `${label(b)} — 범위가 인자로 적힌 것만 옮겨요`, at: b.path }
        ops.push({ k: 'clip', lo, hi, at: b.path })
      } else return { ok: false, why: `${label(b)} — 고리 안의 이 상자는 옮기지 않아요(받는 것: *~ 수 · +~ · -~ · clip~ lo hi · tapin~/tapout~)`, at: b.path }
      cur = b; port = 0
    }
    if (!ops.length) return { ok: false, why: '고리 안에 계산이 없어요' }
    const eq: FeedbackEq = { domain: 'signal', delayMs: ms, ops, init: 0, hasInput, int: false, boxes: names(boxes), text: '' }
    eq.text = `y[n] = ${eqText(eq, 'y[n−D]')}  (D = ${fmt(ms)} ms)`
    return { ok: true, eq }
  }
  // 제어 고리: 저장 상자 ↔ 계산 상자
  if (boxes.length !== 2) return { ok: false, why: `제어 고리 상자 ${boxes.length}개 — 저장 상자(f·i)와 계산 상자(+ · *) 둘로 된 것만 옮겨요` }
  const store = boxes.find((b) => ['float', 'int', 'f', 'i'].includes(b.cls) || ['f', 'i'].includes(b.head)), calc = boxes.find((b) => b !== store)
  if (!store || !calc || !['+', '*'].includes(calc.cls)) return { ok: false, why: `${boxes.map(label).join(' · ')} — 저장 상자(f·i)와 [+ 수] 또는 [* 수]로 된 고리만 옮겨요` }
  const isInt = store.cls === 'int' || store.head === 'i'
  const c = num(calc.args[0])
  if (c === null || calc.args.length !== 1) return { ok: false, why: `${label(calc)} — 수가 인자로 적힌 것만 옮겨요`, at: calc.path }
  if (isInt !== !hasDot(calc.args[0])) return { ok: false, why: `${label(store)} · ${label(calc)} — 정수와 실수가 섞여 Max가 중간에 소수를 버려요(그 뜻까지 같다고 확인 못 해 옮기지 않아요)`, at: calc.path }
  const fwd = p.lines.filter((l) => !l.disabled && l.from.box === store.id && l.to.box === calc.id), back = p.lines.filter((l) => !l.disabled && l.from.box === calc.id && l.to.box === store.id)
  if (fwd.length !== 1 || fwd[0]!.from.port !== 0 || fwd[0]!.to.port !== 0) return { ok: false, why: `${label(store)} → ${label(calc)} — 저장 값이 계산 상자의 왼쪽 입구로 가는 고리만 옮겨요`, at: calc.path }
  if (back.length !== 1 || back[0]!.from.port !== 0 || back[0]!.to.port !== 1) return { ok: false, why: `${label(calc)} → ${label(store)} — 결과가 저장 상자의 오른쪽 입구(기억만 바꿈)로 돌아오는 고리만 옮겨요(왼쪽이면 끝없이 돎)`, at: store.path }
  if (linesInto(p, calc.id).length !== 1) return { ok: false, why: `${label(calc)} — 수가 바깥에서 바뀌는 고리는 옮기지 않아요`, at: calc.path }
  if (linesInto(p, store.id, 1).length !== 1) return { ok: false, why: `${label(store)} — 기억이 바깥에서도 바뀌는 고리는 옮기지 않아요`, at: store.path }
  const init = store.args.length ? num(store.args[0]) : 0
  if (init === null || (isInt && !Number.isInteger(init))) return { ok: false, why: `${label(store)} — 처음 값을 읽을 수 없어요`, at: store.path }
  const eq: FeedbackEq = { domain: 'control', delayMs: null, ops: [calc.cls === '+' ? { k: 'addc', c, at: calc.path } : { k: 'mul', c, at: calc.path }], init, hasInput: false, int: isInt, boxes: names(boxes), text: '' }
  eq.text = `y[n] = ${eqText(eq, 'y[n−1]')}  (y[−1] = ${fmt(init)} · 걸음 = 한 번 두드림)`
  return { ok: true, eq }
}

function eqText(eq: FeedbackEq, fed: string): string {
  let s = fed
  for (const o of eq.ops) s = o.k === 'mul' ? `${fmt(o.c)}·${/^[a-z[\]−0-9D]+$/i.test(s) ? s : `(${s})`}` : o.k === 'addc' ? `${s} ${o.c < 0 ? '−' : '+'} ${fmt(Math.abs(o.c))}` : o.k === 'mix' ? (o.form === 'x+v' ? `x[n] + ${s}` : o.form === 'x-v' ? `x[n] − (${s})` : `(${s}) − x[n]`) : `clip(${s}, ${fmt(o.lo)}, ${fmt(o.hi)})`
  return s
}

/** 지연 ms → 걸음 수(프레임). 제어 고리는 1. 잃는 것: 한 걸음보다 짧은 차이 */
export function stepsOf(eq: FeedbackEq, fps = 30): number {
  return eq.delayMs === null ? 1 : Math.max(1, Math.round(eq.delayMs / 1000 * fps))
}
export const MAX_FB_STEPS = 32

/** 점화식을 그대로 N걸음(읽은 식 쪽 계산 — simulateLoop와 견주는 상대) */
export function runEq(eq: FeedbackEq, xs: readonly number[], D: number): number[] {
  const y: number[] = []
  for (let n = 0; n < xs.length; n++) {
    let v = n - D >= 0 ? y[n - D]! : eq.domain === 'control' ? eq.init : 0
    for (const o of eq.ops) v = o.k === 'mul' ? v * o.c : o.k === 'addc' ? v + o.c : o.k === 'mix' ? (o.form === 'x+v' ? xs[n]! + v : o.form === 'x-v' ? xs[n]! - v : v - xs[n]!) : Math.min(o.hi, Math.max(o.lo, v))
    y.push(v)
  }
  return y
}

/**
 * Max 뜻 모형: 고리의 상자를 **선 따라** 한 걸음씩 돈다(readFeedback의 ops를 쓰지 않고 파일의 상자·선을 다시 읽음).
 * 신호: 지연 줄(길이 D걸음)에서 꺼낸 값이 상자들을 지나 tapin~에 적힘 → 그 값이 y[n]. 제어: 두드릴 때마다 저장 값 → 계산 → 기억.
 * 실제 Max 실행이 아님(RECONSTRUCTED).
 */
export function simulateLoop(a: MaxpatAnalysis, loop: Loop, xs: readonly number[], D: number): number[] | { error: string } {
  const sp = samePatcher(a, loop); if (typeof sp === 'string') return { error: sp }
  const { p, boxes } = sp, ids = new Set(boxes.map((b) => b.id)), byId = new Map(p.boxes.map((b) => [b.id, b]))
  const arg = (b: MaxBox, i = 0) => Number(b.args[i] ?? 0)
  const out: number[] = []
  if (loop.domain === 'control') {
    const store = boxes.find((b) => ['f', 'i'].includes(b.head) || ['float', 'int'].includes(b.cls)), calc = boxes.find((b) => b !== store)
    if (!store || !calc) return { error: '저장·계산 상자를 못 찾음' }
    let mem = store.args.length ? arg(store) : 0
    for (let n = 0; n < xs.length; n++) { const r = calc.cls === '+' ? mem + arg(calc) : calc.cls === '*' ? mem * arg(calc) : NaN; if (Number.isNaN(r)) return { error: `모르는 계산 상자 ${calc.cls}` }; mem = r; out.push(r) }
    return out
  }
  const tout = boxes.find((b) => b.cls === 'tapout~'), tin = boxes.find((b) => b.cls === 'tapin~')
  if (!tout || !tin) return { error: 'tapin~/tapout~ 없음' }
  const line: number[] = []
  for (let n = 0; n < xs.length; n++) {
    let v = n - D >= 0 ? line[n - D]! : 0, cur = tout
    for (let g = 0; g < 80; g++) {
      const l = p.lines.find((q) => !q.disabled && q.from.box === cur.id && q.from.port === 0 && ids.has(q.to.box)); if (!l) return { error: `${cur.cls}에서 길이 끊김` }
      const b = byId.get(l.to.box)!
      if (b === tin) break
      const ext = linesInto(p, b.id).some((q) => !ids.has(q.from.box))
      if (b.cls === '*~') v = v * arg(b)
      else if (b.cls === '+~') v = ext ? xs[n]! + v : v + arg(b)
      else if (b.cls === '-~') v = ext ? (l.to.port === 0 ? v - xs[n]! : xs[n]! - v) : v - arg(b)
      else if (b.cls === 'clip~') v = Math.min(arg(b, 1), Math.max(arg(b, 0), v))
      else return { error: `모르는 상자 ${b.cls}` }
      cur = b
    }
    line.push(v); out.push(v)
  }
  return out
}

/** 우리 식(상태 식 한 줄 — 사람이 고칠 수 있음). D걸음 전 값: D=1이면 y(바로 앞 걸음), D≥2면 delay(y, (D−1)·dt) — delay는 "지난 걸음의 y"를 한 칸 더 늦게 돌려주므로 */
export function eqToExpr(eq: FeedbackEq, D: number): { source: string } | { error: string } {
  if (D < 1 || D > MAX_FB_STEPS || !Number.isInteger(D)) return { error: `지연은 1~${MAX_FB_STEPS}걸음까지 옮겨요` }
  const n = (v: number) => (v < 0 ? `(0 - ${fmt(-v)})` : fmt(v))
  if (D > 1 && eq.init !== 0) return { error: '처음 값이 있는 긴 지연은 옮기지 않아요' }
  // 처음 값(제어 고리의 저장 상자 인자): 식의 상태는 늘 0에서 시작하므로 — 더하기 고리는 0에서 센 것에 처음 값을 더해 내고(정확히 같음),
  // 곱하기 고리는 "아직 0이면 처음 값에서"(값이 정확히 0이 되면 처음 값에서 다시 시작 — keptLost가 적음)
  if (eq.init !== 0) {
    const o = eq.ops[0]
    if (eq.ops.length !== 1 || !o || (o.k !== 'addc' && o.k !== 'mul')) return { error: '처음 값이 있는 이 고리는 옮기지 않아요' }
    return { source: o.k === 'addc' ? `z = (z + ${n(o.c)}); z + ${n(eq.init)}` : `y = (y == 0 ? ${n(eq.init)} : y) * ${n(o.c)}; y` }
  }
  let s = D === 1 ? 'y' : `delay(y, ${D - 1} * dt)`
  for (const o of eq.ops) s = o.k === 'mul' ? `${s} * ${n(o.c)}` : o.k === 'addc' ? `(${s} + ${n(o.c)})` : o.k === 'mix' ? (o.form === 'x+v' ? `(x + ${s})` : o.form === 'x-v' ? `(x - ${s})` : `(${s} - x)`) : `clamp(${s}, ${n(o.lo)}, ${n(o.hi)})`
  return { source: `y = ${s}; y` }
}

/** Blender Simulation Zone spec(gn_feedback_from_spec.py가 짓는다). x: 'socket' = 그룹 입력 x(사람이 값·키프레임을 줌) · 그 밖은 측정용(장면 프레임에서 만듦) */
export type FbInput = { mode: 'socket' } | { mode: 'impulse'; amp: number } | { mode: 'step'; amp: number } | { mode: 'sine'; amp: number; w: number }
export interface GnFeedbackSpec { version: 1; kind: 'feedback'; steps: number; init: number; ops: ({ k: 'mul'; c: number } | { k: 'addc'; c: number } | { k: 'mix'; form: 'x+v' | 'x-v' | 'v-x' } | { k: 'clip'; lo: number; hi: number })[]; input: FbInput; source: string }
export function eqToGnSpec(eq: FeedbackEq, D: number, input: FbInput = { mode: 'socket' }): GnFeedbackSpec | { error: string } {
  if (D < 1 || D > MAX_FB_STEPS || !Number.isInteger(D)) return { error: `지연은 1~${MAX_FB_STEPS}걸음까지 옮겨요` }
  if (D > 1 && eq.init !== 0) return { error: '처음 값이 있는 긴 지연은 옮기지 않아요' }
  return { version: 1, kind: 'feedback', steps: D, init: eq.init, ops: eq.ops.map((o) => (o.k === 'mul' ? { k: 'mul', c: o.c } : o.k === 'addc' ? { k: 'addc', c: o.c } : o.k === 'mix' ? { k: 'mix', form: o.form } : { k: 'clip', lo: o.lo, hi: o.hi })), input, source: eq.text }
}

/** 측정·시험용 입력 수열(n = 1부터 — 장면 프레임 번호와 같게): impulse = 첫 걸음만 amp */
export function inputSeries(input: FbInput, N: number, socket = 0): number[] {
  return Array.from({ length: N }, (_, i) => { const n = i + 1; return input.mode === 'socket' ? socket : input.mode === 'impulse' ? (n === 1 ? input.amp : 0) : input.mode === 'step' ? input.amp : input.amp * Math.sin(n * input.w) })
}

/** 옮기면 그대로인 것 · 잃는 것(화면·파일에 함께 적음) */
export function keptLost(eq: FeedbackEq, D: number, fps = 30): { kept: string[]; lost: string[] } {
  const kept = [`고리 모양(${eq.ops.map((o) => (o.k === 'mul' ? `×${fmt(o.c)}` : o.k === 'addc' ? `${o.c < 0 ? '−' : '+'}${fmt(Math.abs(o.c))}` : o.k === 'mix' ? '바깥 입력과 합침' : `가두기 ${fmt(o.lo)}~${fmt(o.hi)}`)).join(' → ')} → 되돌아옴)`, '계수·범위의 숫자', `지연이 걸음 ${D}칸이라는 관계`]
  const lost = eq.domain === 'signal'
    ? [`지연의 단위: ${fmt(eq.delayMs!)} ms(소리 샘플 단위) → ${D}프레임(${fps}장/초에서 ${fmt(D / fps * 1000)} ms) — 한 프레임보다 짧은 차이는 사라짐`, '소리 자체(샘플마다의 값) — 값의 움직임만 옮김', '바깥 입력의 내용(옮긴 쪽 입력 x에 사람이 새로 이음)']
    : ['걸음의 때: Max에서는 두드릴(bang) 때마다 한 걸음 → 옮긴 쪽은 프레임마다 한 걸음', ...(eq.int ? ['정수 계산이라는 표시(값은 같음 — 정수에 정수를 더하고 곱하므로)'] : []), ...(eq.init !== 0 && eq.ops[0]?.k === 'mul' ? ['처음 값: 식 쪽은 값이 정확히 0이 되면 처음 값에서 다시 시작함(Blender 쪽은 Simulation Zone의 처음 상태라 그렇지 않음)'] : [])]
  return { kept, lost }
}

export interface FeedbackOffer { loop: Loop; read: FeedbackRead; steps: number; expr?: string; gn?: GnFeedbackSpec; problem?: string; kept: string[]; lost: string[] }
/** 이 패치의 고리마다: 읽은 점화식(또는 거절 이유)과 옮길 것 */
export function feedbackOffers(a: MaxpatAnalysis, fps = 30): FeedbackOffer[] {
  return a.loops.map((loop) => {
    const read = readFeedback(a, loop)
    if (!read.ok) return { loop, read, steps: 0, kept: [], lost: [] }
    const D = stepsOf(read.eq, fps), e = eqToExpr(read.eq, D), g = eqToGnSpec(read.eq, D)
    return { loop, read, steps: D, ...('error' in e ? { problem: e.error } : { expr: e.source }), ...('error' in g ? {} : { gn: g }), ...keptLost(read.eq, D, fps) }
  })
}
