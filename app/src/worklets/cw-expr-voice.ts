/** AudioWorklet 식 소리 처리기 원문. LIMIT = model/expr.ts STATE_LIMIT(expr-voice.test가 지킴). 가져오는 것 없음 — 배포본은 assets/cw-expr-voice-worklet.js 파일로. */
export const EXPR_VOICE_WORKLET = String.raw`
const F = { sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, tanh: Math.tanh, sign: Math.sign,
  min: Math.min, max: Math.max, pow: Math.pow, atan2: Math.atan2, step: (e, v) => (v >= e ? 1 : 0), clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mix: (a, b, f) => a + (b - a) * f }
const LIMIT = 1e6
let V = new Float64Array(0) // 지금 계산 중인 목소리의 이름 붙인 상태(ev가 읽음)
// EXPR-MEMORY-01: delay(값, 초) — model/expr.ts delayStep과 같은 뜻(자리마다 둥근 버퍼, 가장 짧게 1샘플, 칸 사이 곧은 선). 상한도 같아야 함(expr-voice.test가 지킴).
const MAX_DELAYS = 4, MAX_DELAY_SECONDS = 2, MAX_DELAY_SAMPLES = 131072
let D = null // 지금 계산 중인 목소리의 지연 기억 { buf: [], w: Int32Array }
const DT = 1 / sampleRate // 메인 쪽과 **같은 식**으로 칸 수를 센다(초 ÷ dt) — 초 × 샘플률로 세면 끝자리가 달라질 수 있음
const DELAY_LEN = Math.min(MAX_DELAY_SAMPLES, Math.max(4, Math.ceil(MAX_DELAY_SECONDS / DT) + 2))
function dl(i, v, seconds) {
  const m = D
  if (!m || !Number.isInteger(i) || i < 0 || i >= MAX_DELAYS) return 0
  if (seconds > MAX_DELAY_SECONDS) seconds = MAX_DELAY_SECONDS
  let b = m.buf[i]
  if (!b) b = m.buf[i] = new Float64Array(DELAY_LEN) // 보통은 식을 받을 때 미리 잡혀 있다(set) — 자리 수가 안 온 옛 모양일 때만 여기서
  const len = b.length
  let n = seconds / DT
  if (!(n >= 1)) n = 1
  if (n > len - 2) n = len - 2
  const k = Math.floor(n), f = n - k, w = m.w[i]
  const a0 = b[(w - k + len) % len], a1 = b[(w - k - 1 + len) % len]
  b[w] = Number.isFinite(v) ? v : 0
  m.w[i] = (w + 1) % len
  return a0 + (a1 - a0) * f
}
// EXPR-LOOP-01: 반복 지역 칸 — model/expr.ts와 같은 뜻(sum: acc = 0, acc = acc + body · fold: a = init, a = body), 횟수는 트리에 적힌 상수(파서가 1~256 · 일의 합 4096으로 막음)
const LOC = new Float64Array(8)
const LOOP_N_MAX = 256
function ev(e, x, t, prev, px) {
  switch (e.k) {
    case 'local': return LOC[e.i] // || 0 쓰지 않음: −0·NaN도 메인(model/expr.ts)과 비트까지 같게
    case 'loop': {
      const n = Math.min(LOOP_N_MAX, e.n | 0) // 메인이 준 트리를 믿되, 처리기 쪽에서도 횟수를 한 번 더 막음
      if (e.fold) { let a = ev(e.init, x, t, prev, px); for (let k = 0; k < n; k++) { LOC[e.ks] = k; LOC[e.as] = a; a = ev(e.body, x, t, prev, px) } return a }
      let acc = 0
      for (let k = 0; k < n; k++) { LOC[e.ks] = k; acc = acc + ev(e.body, x, t, prev, px) }
      return acc
    }
    case 'num': return e.v
    case 'name': return V[e.i] || 0
    case 'delay': { const v = ev(e.a, x, t, prev, px), q = ev(e.s, x, t, prev, px); return dl(e.i, v, q) }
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
    case 'local': { const i = e.i; return () => LOC[i] }
    case 'loop': {
      const n = Math.min(LOOP_N_MAX, e.n | 0), ks = e.ks, as = e.as, b = comp(e.body)
      if (e.fold) { const init = comp(e.init); return (c) => { let a = init(c); for (let k = 0; k < n; k++) { LOC[ks] = k; LOC[as] = a; a = b(c) } return a } }
      return (c) => { let acc = 0; for (let k = 0; k < n; k++) { LOC[ks] = k; acc = acc + b(c) } return acc }
    }
    case 'num': { const v = e.v; return () => v }
    case 'name': { const i = e.i; return () => V[i] || 0 }
    case 'delay': { const i = e.i, a = comp(e.a), q = comp(e.s); return (c) => { const v = a(c), sec = q(c); return dl(i, v, sec) } }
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
    this.set(po.prog || null, po.wasm); this.prev = 0; this.px = 0; this.bad = 0; this.clipped = 0; this.n = 0; this.ms = 0; this.reportAt = sampleRate / 4; this.frame = 0
    this.port.onmessage = (m) => { if (!m.data) return; if ('interp' in m.data) this.interp = !!m.data.interp; if ('prog' in m.data) this.set(m.data.prog, m.data.wasm) } // 길(interp)은 식과 함께 보낼 때만 바뀐다 — 해석기 길에서는 묶지도 않음
  }
  // EXPR-WASM-01: 메인 쪽이 식 트리에서 짠 WebAssembly 바이트(wasm)가 함께 오면 그것으로 돈다 — 가져오기는 아래 정해 둔 수학 함수와 delay 한 걸음뿐.
  // 못 올리면(배포본 CSP에 'wasm-unsafe-eval'이 없거나 바이트가 잘못됨) 닫힘 함수 길로 물러나고, 보고의 mode가 그렇게 말한다.
  set(prog, wasm) {
    this.w = null
    if (prog && wasm && !this.interp && typeof WebAssembly === 'object') try {
      const m = { fmod: (a, b) => a % b, powop: (a, b) => a ** b, dl: (i, v, s) => dl(i, v, s) }
      for (const k in F) if (Object.prototype.hasOwnProperty.call(F, k)) m[k] = F[k]
      const inst = new WebAssembly.Instance(new WebAssembly.Module(wasm), { m })
      if (typeof inst.exports.step === 'function' && inst.exports.bad) this.w = inst.exports
    } catch (_) { this.w = null }
    this.setRest(prog)
  }
  setRest(prog) {
    this.prog = prog; this.vars = new Float64Array(prog ? prog.n : 0); this.prev = 0; this.px = 0
    this.mem = { buf: [], w: new Int32Array(MAX_DELAYS) } // 식이 바뀌면 지연 기억도 처음부터
    for (let i = 0; prog && i < Math.min(MAX_DELAYS, prog.d | 0); i++) this.mem.buf[i] = new Float64Array(DELAY_LEN) // 소리 계산 고리 밖(식을 받는 순간)에서 미리 잡음
    // 묶기는 식이 바뀔 때 한 번(샘플마다가 아님). 묶다가 실패하면 해석기로 돈다(소리를 끊지 않음)
    this.out = null; this.sets = null
    if (prog && !this.interp && !this.w) try { this.out = comp(prog.ast); this.sets = (prog.sets || []).map((q) => ({ i: q.i, f: comp(q.e) })) } catch (_) { this.out = null; this.sets = null }
  }
  process(_in, outputs, params) {
    const out = outputs[0][0], x = params.x[0], level = params.level[0], prog = this.prog
    V = this.vars; D = this.mem
    const t0 = NOW()
    if (prog && this.w && !this.interp) {
      // 우리가 짠 모듈은 멈출(trap) 명령이 없지만, 그래도 던지면 이 덩어리는 조용히 두고 닫힘 함수 길로 물러난다(소리 스레드를 죽이지 않음)
      try {
        const step = this.w.step
        for (let i = 0; i < out.length; i++) {
          const v = step(x, (this.frame + i) / sampleRate, this.prev, this.px, DT)
          this.prev = v; this.px = x
          if (v > 1 || v < -1) this.clipped++
          out[i] = Math.max(-1, Math.min(1, v)) * level
        }
        const b = this.w.bad.value; if (b) { this.bad += b; this.w.bad.value = 0 }
      } catch (_) { this.w = null; this.setRest(prog); out.fill(0) }
    } else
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
    if (this.n >= this.reportAt) { this.port.postMessage({ bad: this.bad, clipped: this.clipped, n: this.n, ms: this.ms, clock: CLOCK, mode: prog && this.w && !this.interp ? 'wasm' : prog && this.out && !this.interp ? 'closure' : 'interp', state: { at: typeof currentFrame === 'number' ? currentFrame + out.length : -1, own: this.frame, prev: this.prev, px: this.px, x, vars: this.w ? Array.from(this.vars || [], (_, k) => (this.w['g' + k] ? this.w['g' + k].value : 0)) : Array.from(this.vars || []) } }); this.bad = 0; this.clipped = 0; this.n = 0; this.ms = 0 }
    return true
  }
}
registerProcessor('cw-expr-voice', CwExprVoice)
`
