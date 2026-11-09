/**
 * PD-07 첫 조각 — **식 소리**: 사람·AI가 글로 쓴 식이 소리 파형을 **샘플마다** 직접 계산한다(1초에 수만 번).
 * FM처럼 정해 둔 합성 방식의 값만 바꾸는 것이 아니라, 소리를 만드는 계산 법칙 자체를 새로 쓴다.
 *
 * 같은 식 언어(model/expr.ts — 자바스크립트 아님, eval 없음, 크기 상한)를 쓴다 → 새 보안 경계가 아니다(CODE-NODE-Q 임의 코드와 다름).
 *  - x = 조절 입력(연결대로 계산한 값 — 결과 바퀴에서, 소리 쪽에서는 부드럽게 따라감)
 *  - t = 소리 시계(초, 샘플마다 1/샘플률씩) · pi
 *  - prev = 이 식의 바로 앞 샘플 값(되먹임 — 한 샘플 지연) · px = 바로 앞 샘플의 x · dt = 1/샘플률
 *  - `이름 = 식;` 줄 = 샘플마다 이어지는 상태(위상·필터·혼돈 지도 등을 스스로 쌓음, gen~ History 차용)
 *  - 한 샘플의 출력 = 식 값을 −1..1로 자른 것 × Level. prev는 자르기 전 값(상한 STATE_LIMIT) — 되먹임 지도(logistic 등)가 그대로 돈다.
 *  - 숫자가 아닌 값(NaN·∞)은 0으로, 상한을 넘은 값은 상한으로 내고 센다(조용히 고치지 않고 알림).
 * 실제 소리: 브라우저 AudioWorklet 안에서 이 파일의 EXPR_VOICE_WORKLET(식 트리 해석기)가 돈다. 같은 뜻의 계산을 renderExprVoice가
 * 메인 쪽에서 해(AI 관찰·시험) — 두 계산이 같은지 단위 시험이 샘플 단위로 맞춰 본다(expr-voice.test.ts).
 *
 * 차용: 샘플 단위 식 합성은 bytebeat(Viznut 2011)·Max gen~ / codebox·SuperCollider의 한 줄 합성 관행, 되먹임 FM(prev)은
 * Yamaha DX 계열 operator feedback. 우리 쪽 결정(ASSUMPTION): 목소리 상한 4, 출력은 잘라서(−1..1) 섞음.
 */
import type { GraphNode, Project } from '../model/types.ts'
import { exprParsed, stepProgram, type Expr, type StateSet } from '../model/expr.ts'
import { STATE_LIMIT } from '../model/expr.ts'
import { controlAt, type LiveValues } from './control-graph.ts'

export const EXPR_VOICE_NODE = 'node-expr-voice'
export const MAX_EXPR_VOICES = 4
export const EXPR_VOICE_PORT = 'in'

/** 식 소리 노드: 소리 종류 + 식 */
export const isExprVoice = (n: GraphNode | undefined): boolean => !!n && n.kind === 'audio' && n.code?.lang === 'expr'

/** 처음 식: 되먹임 FM 한 줄(x가 클수록 거칠어짐) */
export const EXPR_VOICE_START = 'sin(2 * pi * 220 * t + prev * x * 1.5)'

export function exprVoiceNode(id = EXPR_VOICE_NODE, source = EXPR_VOICE_START): GraphNode {
  return {
    id, kind: 'audio', label: '식 소리(샘플마다 계산)', mock: false, effects: ['stateful', 'reads-time', 'device-output'], code: { lang: 'expr', source },
    ports: [{ id: EXPR_VOICE_PORT, label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Audio', direction: 'out', domain: 'audio' }],
    params: [{ id: 'level', label: 'Level', base: 0.3, min: 0, max: 1, unit: 'amplitude' }],
  }
}

const levelOf = (n: GraphNode) => { const v = n.params.find((q) => q.id === 'level')?.base; return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.3 }

/** 결과(Result)의 소리 입력에 바로 이어진 식 소리 노드(작품 순서, 상한 전) */
export function soundingExprVoiceIds(p: Project): string[] {
  const { nodes, edges, nodeOrder } = p.composition
  const reaching = new Set(Object.values(edges).filter((e) => {
    const t = nodes[e.target.nodeId]
    return t?.kind === 'output' && t.ports.some((port) => port.id === e.target.portId && port.domain === 'audio')
  }).map((e) => e.source.nodeId))
  return nodeOrder.filter((id) => reaching.has(id) && isExprVoice(nodes[id]))
}

/** 소리 스레드로 보내는 식(JSON으로 옮길 수 있는 모양) */
export interface ExprProgram { ast: Expr; sets: StateSet[]; n: number }
export interface ExprVoiceSettings { source: string; prog: ExprProgram | null; error: string | null; x: number; level: number }
export const programOf = (source: string): ExprProgram | null => { const r = exprParsed(source); return r.ok ? { ast: r.ast, sets: r.sets, n: r.names.length } : null }

/** 지금 소리를 내는 식 소리들(최대 MAX_EXPR_VOICES) — x는 연결대로(control-graph), 식이 틀리면 ast=null(그 목소리는 조용히, 이유 error) */
export function exprVoices(p: Project, t: number, off?: ReadonlySet<string>, live?: LiveValues): { voices: Map<string, ExprVoiceSettings>; over: number } {
  const ids = soundingExprVoiceIds(p), voices = new Map<string, ExprVoiceSettings>()
  for (const id of ids.slice(0, MAX_EXPR_VOICES)) {
    const n = p.composition.nodes[id]!, r = exprParsed(n.code!.source)
    const x = controlAt(p, id, EXPR_VOICE_PORT, t, off, live)
    voices.set(id, { source: n.code!.source, prog: r.ok ? { ast: r.ast, sets: r.sets, n: r.names.length } : null, error: r.ok ? null : r.error, x: Number.isFinite(x) ? x : 0, level: levelOf(n) })
  }
  return { voices, over: Math.max(0, ids.length - MAX_EXPR_VOICES) }
}

export interface Rendered { pcm: Float32Array; bad: number; clipped: number; sampleRate: number }

/**
 * 메인 쪽에서 식 소리를 그린다(AudioWorklet과 같은 뜻). xAt(초) = 그 순간의 조절 입력(관찰은 결과 바퀴 간격으로 계단).
 * 소리 쪽은 x를 부드럽게 따라가지만(딸깍 방지) 여기서는 계단 — 그래서 실제 소리와는 **근사**.
 */
/**
 * PK-09: 소리 스레드가 보고한 그 순간 상태(ExprVoiceState)에서 이어 그리기 — own = 그 목소리 자기 시계의 샘플 번호(t = own/샘플률), prev·px·이름 붙인 상태.
 * 없으면 예전처럼 처음(0)부터.
 */
export interface ExprVoiceStart { own: number; prev: number; px: number; vars: readonly number[] }
export function renderExprVoice(source: string, seconds: number, sampleRate: number, xAt: (t: number) => number = () => 0, level = 1, start?: ExprVoiceStart): Rendered {
  const r = exprParsed(source)
  const n = Math.max(0, Math.round(seconds * sampleRate)), pcm = new Float32Array(n)
  if (!r.ok) return { pcm, bad: n, clipped: 0, sampleRate }
  let prev = start?.prev ?? 0, px = start?.px ?? 0, bad = 0, clipped = 0
  const vars = new Float64Array(r.names.length), dt = 1 / sampleRate, own = start?.own ?? 0
  if (start) for (let i = 0; i < vars.length; i++) vars[i] = Number.isFinite(start.vars[i]) ? start.vars[i]! : 0
  for (let i = 0; i < n; i++) {
    const t = (own + i) / sampleRate, x = xAt(t)
    const s = stepProgram(r, x, t, prev, px, dt, vars), v = s.value
    if (!s.finite) bad++
    prev = v; px = x
    if (v > 1 || v < -1) clipped++
    pcm[i] = Math.max(-1, Math.min(1, v)) * level
  }
  return { pcm, bad, clipped, sampleRate }
}

export interface PcmStats { rms: number; peak: number; dc: number; zeroCrossHz: number; clippedShare: number; badShare: number }

/**
 * 반복 주기(기술 사실): 정규화 자기상관이 가장 큰 지연(20Hz~2kHz 범위)과 그 값. 값이 1에 가까우면 같은 모양이 그 주기로 되풀이,
 * 0에 가까우면 되풀이 없음(잡음·혼돈). 주기 배가는 주기 Hz가 반·4분의 1로 내려가는 것으로 보인다. 취향 판단 아님.
 * 차용: 자기상관 음높이 추정(Rabiner 1977) — 여기서는 "되풀이되는가"만 본다.
 */
export function repetition(pcm: Float32Array, sampleRate: number, from = 0, len = pcm.length - from): { periodHz: number; periodicity: number } {
  const minLag = Math.max(2, Math.floor(sampleRate / 2000)), maxLag = Math.min(Math.floor(sampleRate / 20), Math.floor(len / 2))
  let best = 0, bestLag = 0
  const n = len - maxLag
  if (n <= 0) return { periodHz: 0, periodicity: 0 }
  let e0 = 0; for (let i = 0; i < n; i++) e0 += pcm[from + i]! ** 2
  // 처음 언덕(가까운 샘플끼리 비슷한 것)은 건너뛴다: 상관이 한 번 0 아래로 내려간 뒤의 봉우리들 중 가장 큰 것,
  // 그 배수 지연도 거의 같은 값이라 **가장 짧은 지연**(가장 큰 값 − 0.02 이내)을 주기로 본다(배수를 주기로 잘못 읽지 않게)
  const rs = new Float64Array(maxLag + 1)
  let dipped = false, start = 0
  for (let lag = 1; lag <= maxLag; lag++) {
    let c = 0, e1 = 0
    for (let i = 0; i < n; i++) { const a = pcm[from + i]!, b = pcm[from + i + lag]!; c += a * b; e1 += b * b }
    rs[lag] = e0 > 0 && e1 > 0 ? c / Math.sqrt(e0 * e1) : 0
    if (!dipped && rs[lag]! < 0) { dipped = true; start = lag }
  }
  if (dipped) {
    for (let lag = Math.max(start, minLag); lag <= maxLag; lag++) best = Math.max(best, rs[lag]!)
    for (let lag = Math.max(start, minLag); lag <= maxLag; lag++) if (rs[lag]! >= best - 0.02 && rs[lag]! >= rs[lag - 1]! && (lag === maxLag || rs[lag]! >= rs[lag + 1]!)) { bestLag = lag; break }
  }
  return { periodHz: bestLag ? sampleRate / bestLag : 0, periodicity: Math.max(0, best) }
}
/** 기술 사실만(좋다·나쁘다 판단 없음): 세기·최댓값·치우침(DC)·0을 지나는 횟수/초(대략의 높이·거칠기)·잘린 몫·깨진 몫 */
export function pcmStats(r: Rendered): PcmStats {
  const { pcm, sampleRate } = r, n = pcm.length || 1
  let sum = 0, sq = 0, peak = 0, zc = 0
  for (let i = 0; i < pcm.length; i++) { const v = pcm[i]!; sum += v; sq += v * v; peak = Math.max(peak, Math.abs(v)); if (i && (pcm[i - 1]! < 0) !== (v < 0)) zc++ }
  return { rms: Math.sqrt(sq / n), peak, dc: sum / n, zeroCrossHz: zc / 2 / (pcm.length / sampleRate || 1), clippedShare: r.clipped / n, badShare: r.bad / n }
}

/**
 * AudioWorklet 처리기 원문(소리 스레드에서 돈다). eval·new Function 없이 **식 트리(JSON)** 를 해석한다 — model/expr.ts evalExpr와 같은 뜻.
 * 바깥에 닿는 것 없음(네트워크·파일·DOM 없음 — AudioWorklet에는 원래 없다). 받는 것: 식 트리(만들 때 processorOptions, 바뀌면 port 메시지), x·level(AudioParam).
 * 0.25초마다 깨진 샘플·잘린 샘플 수를 돌려준다.
 */
export const EXPR_VOICE_WORKLET = String.raw`
const F = { sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, tanh: Math.tanh, sign: Math.sign,
  min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2, step: (e, v) => (v >= e ? 1 : 0), clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mix: (a, b, f) => a + (b - a) * f }
const LIMIT = ${STATE_LIMIT}
let V = new Float64Array(0) // 지금 계산 중인 목소리의 이름 붙인 상태(ev가 읽음)
function ev(e, x, t, prev, px) {
  switch (e.k) {
    case 'num': return e.v
    case 'name': return V[e.i] || 0
    case 'var': return e.name === 'x' ? x : e.name === 't' ? t : e.name === 'prev' ? prev : e.name === 'px' ? px : e.name === 'dt' ? 1 / sampleRate : Math.PI
    case 'un': { const a = ev(e.a, x, t, prev, px); return e.op === '-' ? -a : a ? 0 : 1 }
    case 'if': return ev(e.c, x, t, prev, px) ? ev(e.a, x, t, prev, px) : ev(e.b, x, t, prev, px)
    case 'call': { const f = F[e.fn]; if (!f) return NaN; const a = e.args.map((q) => ev(q, x, t, prev, px)); return f(...a) }
    case 'bin': {
      const a = ev(e.a, x, t, prev, px), b = ev(e.b, x, t, prev, px)
      switch (e.op) {
        case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return a / b; case '%': return a % b; case '^': return a ** b
        case '<': return +(a < b); case '>': return +(a > b); case '<=': return +(a <= b); case '>=': return +(a >= b); case '==': return +(a === b); case '!=': return +(a !== b)
        case '&&': return a && b ? 1 : 0; case '||': return a || b ? 1 : 0
      }
    }
  }
  return NaN
}
class CwExprVoice extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'x', defaultValue: 0, automationRate: 'k-rate' }, { name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }] }
  constructor(options) {
    super(); this.set((options && options.processorOptions && options.processorOptions.prog) || null); this.prev = 0; this.px = 0; this.bad = 0; this.clipped = 0; this.n = 0; this.reportAt = sampleRate / 4; this.frame = 0
    this.port.onmessage = (m) => { if (m.data && 'prog' in m.data) this.set(m.data.prog) }
  }
  set(prog) { this.prog = prog; this.vars = new Float64Array(prog ? prog.n : 0); this.prev = 0; this.px = 0 }
  process(_in, outputs, params) {
    const out = outputs[0][0], x = params.x[0], level = params.level[0], prog = this.prog
    V = this.vars
    for (let i = 0; i < out.length; i++) {
      if (!prog) { out[i] = 0; continue }
      const t = (this.frame + i) / sampleRate
      let broke = false
      for (const s of prog.sets) { let w = ev(s.e, x, t, this.prev, this.px); if (!Number.isFinite(w)) { w = 0; broke = true } else if (Math.abs(w) > LIMIT) { w = Math.sign(w) * LIMIT; broke = true } V[s.i] = w }
      let v = ev(prog.ast, x, t, this.prev, this.px)
      if (!Number.isFinite(v)) { broke = true; v = 0 } else if (Math.abs(v) > LIMIT) { broke = true; v = Math.sign(v) * LIMIT }
      if (broke) this.bad++
      this.prev = v; this.px = x
      if (v > 1 || v < -1) this.clipped++
      out[i] = Math.max(-1, Math.min(1, v)) * level
    }
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out)
    this.frame += out.length; this.n += out.length
    // PK-09: 보고마다 그 순간 상태(다음 샘플 직전) — at = 소리 장치 샘플 번호(currentFrame, 이 덩어리 뒤) · own = 이 목소리 자기 시계(t = own/샘플률)
    if (this.n >= this.reportAt) { this.port.postMessage({ bad: this.bad, clipped: this.clipped, n: this.n, state: { at: typeof currentFrame === 'number' ? currentFrame + out.length : -1, own: this.frame, prev: this.prev, px: this.px, x, vars: Array.from(this.vars || []) } }); this.bad = 0; this.clipped = 0; this.n = 0 }
    return true
  }
}
registerProcessor('cw-expr-voice', CwExprVoice)
`
