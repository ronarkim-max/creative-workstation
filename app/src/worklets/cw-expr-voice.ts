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
