/** AudioWorklet 식 소리 처리기 원문. LIMIT = model/expr.ts STATE_LIMIT(expr-voice.test가 지킴). 가져오는 것 없음 — 배포본은 assets/cw-expr-voice-worklet.js 파일로. */
export const EXPR_VOICE_WORKLET = String.raw`
const F = { sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, tanh: Math.tanh, sign: Math.sign,
  min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2, step: (e, v) => (v >= e ? 1 : 0), clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mix: (a, b, f) => a + (b - a) * f }
const LIMIT = 1e6
let V = new Float64Array(0) // 지금 계산 중인 목소리의 이름 붙인 상태(ev가 읽음)
function ev(e, x, t, prev, px) {
  switch (e.k) {
    case 'num': return e.v
    case 'name': return V[e.i] || 0
    case 'var': return e.name === 'x' ? x : e.name === 't' ? t : e.name === 'prev' ? prev : e.name === 'px' ? px : e.name === 'dt' ? 1 / sampleRate : Math.PI
    case 'un': { const a = ev(e.a, x, t, prev, px); return e.op === '-' ? -a : a ? 0 : 1 }
    case 'if': return ev(e.c, x, t, prev, px) ? ev(e.a, x, t, prev, px) : ev(e.b, x, t, prev, px)
    case 'call': { const f = Object.prototype.hasOwnProperty.call(F, e.fn) ? F[e.fn] : null; if (!f) return NaN; const a = e.args.map((q) => ev(q, x, t, prev, px)); return f(...a) }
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
// ADR-02 ① EXPR-CLOSURE-01: 식 트리를 한 번 훑어 작은 함수들의 사슬로(자바스크립트 글을 만들어 실행하지 않음 — eval·new Function 없음, 권한 그대로).
// 뜻은 위 ev(해석기)와 같다 — model/expr.ts compileExpr와 같은 모양(expr-voice.test가 두 길을 샘플마다 견줌). c = { x, t, prev, px, dt }, 이름 상태는 V.
function comp(e) {
  if (!e) return () => NaN
  switch (e.k) {
    case 'num': { const v = e.v; return () => v }
    case 'name': { const i = e.i; return () => V[i] || 0 }
    case 'var': switch (e.name) { case 'x': return (c) => c.x; case 't': return (c) => c.t; case 'prev': return (c) => c.prev; case 'px': return (c) => c.px; case 'dt': return (c) => c.dt; default: return () => Math.PI }
    case 'un': { const a = comp(e.a); return e.op === '-' ? (c) => -a(c) : (c) => (a(c) ? 0 : 1) }
    case 'if': { const q = comp(e.c), a = comp(e.a), b = comp(e.b); return (c) => (q(c) ? a(c) : b(c)) }
    case 'call': {
      const f = Object.prototype.hasOwnProperty.call(F, e.fn) ? F[e.fn] : null, as = (e.args || []).map(comp)
      if (!f) return () => NaN
      if (as.length === 1) { const a = as[0]; return (c) => f(a(c)) }
      if (as.length === 2) { const a = as[0], b = as[1]; return (c) => f(a(c), b(c)) }
      if (as.length === 3) { const a = as[0], b = as[1], d = as[2]; return (c) => f(a(c), b(c), d(c)) }
      return (c) => f(...as.map((q) => q(c)))
    }
    case 'bin': {
      const a = comp(e.a), b = comp(e.b)
      switch (e.op) {
        case '+': return (c) => a(c) + b(c); case '-': return (c) => a(c) - b(c); case '*': return (c) => a(c) * b(c); case '/': return (c) => a(c) / b(c)
        case '%': return (c) => a(c) % b(c); case '^': return (c) => a(c) ** b(c)
        case '<': return (c) => +(a(c) < b(c)); case '>': return (c) => +(a(c) > b(c)); case '<=': return (c) => +(a(c) <= b(c)); case '>=': return (c) => +(a(c) >= b(c))
        case '==': return (c) => +(a(c) === b(c)); case '!=': return (c) => +(a(c) !== b(c))
        case '&&': return (c) => { const p = a(c), q = b(c); return p && q ? 1 : 0 }; case '||': return (c) => { const p = a(c), q = b(c); return p || q ? 1 : 0 }
      }
    }
  }
  return () => NaN
}
// 계산에 든 시간 재기: 소리 스레드에 performance가 있으면 그것, 없으면 Date.now(1ms 눈금 — 여러 덩어리를 더하면 평균은 맞음)
// 재는 것은 **샘플 계산 고리만**(묶기·채널 복사·보고는 빼고) — "식 계산 부하"이지 처리기 전체 비용이 아니다. 어느 시계로 쟀는지 보고에 싣는다.
const CLOCK = typeof performance === 'object' && performance && typeof performance.now === 'function' ? 'performance' : 'date'
const NOW = CLOCK === 'performance' ? () => performance.now() : () => Date.now()
class CwExprVoice extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'x', defaultValue: 0, automationRate: 'k-rate' }, { name: 'level', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }] }
  constructor(options) {
    super(); const po = (options && options.processorOptions) || {}; this.interp = !!po.interp; this.c = { x: 0, t: 0, prev: 0, px: 0, dt: 1 / sampleRate }
    this.set(po.prog || null); this.prev = 0; this.px = 0; this.bad = 0; this.clipped = 0; this.n = 0; this.ms = 0; this.reportAt = sampleRate / 4; this.frame = 0
    this.port.onmessage = (m) => { if (!m.data) return; if ('interp' in m.data) this.interp = !!m.data.interp; if ('prog' in m.data) this.set(m.data.prog) } // 길(interp)은 식과 함께 보낼 때만 바뀐다 — 해석기 길에서는 묶지도 않음
  }
  set(prog) {
    this.prog = prog; this.vars = new Float64Array(prog ? prog.n : 0); this.prev = 0; this.px = 0
    // 묶기는 식이 바뀔 때 한 번(샘플마다가 아님). 묶다가 실패하면 해석기로 돈다(소리를 끊지 않음)
    this.out = null; this.sets = null
    if (prog && !this.interp) try { this.out = comp(prog.ast); this.sets = (prog.sets || []).map((q) => ({ i: q.i, f: comp(q.e) })) } catch (_) { this.out = null; this.sets = null }
  }
  process(_in, outputs, params) {
    const out = outputs[0][0], x = params.x[0], level = params.level[0], prog = this.prog
    V = this.vars
    const t0 = NOW()
    if (prog && this.out && !this.interp) {
      const c = this.c, f = this.out, sets = this.sets
      c.x = x
      for (let i = 0; i < out.length; i++) {
        c.t = (this.frame + i) / sampleRate; c.prev = this.prev; c.px = this.px
        let broke = false
        for (let k = 0; k < sets.length; k++) { let w = sets[k].f(c); if (!Number.isFinite(w)) { w = 0; broke = true } else if (Math.abs(w) > LIMIT) { w = Math.sign(w) * LIMIT; broke = true } V[sets[k].i] = w }
        let v = f(c)
        if (!Number.isFinite(v)) { broke = true; v = 0 } else if (Math.abs(v) > LIMIT) { broke = true; v = Math.sign(v) * LIMIT }
        if (broke) this.bad++
        this.prev = v; this.px = x
        if (v > 1 || v < -1) this.clipped++
        out[i] = Math.max(-1, Math.min(1, v)) * level
      }
    } else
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
    this.ms += NOW() - t0
    for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(out)
    this.frame += out.length; this.n += out.length
    // PK-09: 보고마다 그 순간 상태(다음 샘플 직전) — at = 소리 장치 샘플 번호(currentFrame, 이 덩어리 뒤) · own = 이 목소리 자기 시계(t = own/샘플률)
    if (this.n >= this.reportAt) { this.port.postMessage({ bad: this.bad, clipped: this.clipped, n: this.n, ms: this.ms, clock: CLOCK, mode: prog && this.out && !this.interp ? 'closure' : 'interp', state: { at: typeof currentFrame === 'number' ? currentFrame + out.length : -1, own: this.frame, prev: this.prev, px: this.px, x, vars: Array.from(this.vars || []) } }); this.bad = 0; this.clipped = 0; this.n = 0; this.ms = 0 }
    return true
  }
}
registerProcessor('cw-expr-voice', CwExprVoice)
`
