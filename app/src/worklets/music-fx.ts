/**
 * 체인 효과(MUSIC-V1 filter·vca·drive·delay·reverb) — music-dsp.ts에서 책임별로 나눔(MUSIC-PRO 합침: 파일 크기 상한 tools/arch-budget.json).
 * 소리는 나누기 전과 비트 같음(동일성·골든 해시 시험). 처리기는 rolldown 묶음(MUSIC-PRO 3)이라 가져오기가 됨.
 * 실시간 안전: renderFx는 블록마다 돌며 배열·객체를 만들지 않음(시험 music-rt-safety가 이 함수 글도 감시). fxState는 그래프 때만.
 */
// oxlint-disable-next-line no-explicit-any
export function musicFx(SR: number, DR: any) {
  const TAU = Math.PI * 2
  const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)
  const dbToLin = (db: number) => Math.pow(10, db / 20)
  // oxlint-disable-next-line no-explicit-any
  const P = (m: any, name: string) => { const i = m.names.indexOf(name); return i < 0 ? 0 : m.eff[i]! }
  /** 박자 나눔(딜레이 박자) — music-dsp의 LFO와 같은 표 */
  const DIVS = [4, 2, 1, 0.5, 0.25, 0.125, 2 / 3, 1 / 3, 1 / 6, 1.5, 0.75]
  /** 리버브 초기 반사 탭(초) */
  const REV_TAPS = [0.0043, 0.0215, 0.0225, 0.0268, 0.0270, 0.0298, 0.0458, 0.0485, 0.0572, 0.0587, 0.0595, 0.0612, 0.0707, 0.0708, 0.0726, 0.0741, 0.0753, 0.0797]
  const OUTS8 = new Float32Array(8)
  function fxState(type: string) {
    if (type === 'filter') return { l1: 0, l2: 0, r1: 0, r2: 0 }
    if (type === 'vca') return { g: 1 }
    if (type === 'drive') return DR ? DR.make() : {}
    if (type === 'delay') { const n = Math.ceil(SR * 2.1) + 4; return { bl: new Float32Array(n), br: new Float32Array(n), w: 0, cur: -1, prev: -1, x: 1, lpL: 0, lpR: 0 } }
    if (type === 'reverb') {
      const lens = [1031, 1327, 1523, 1733, 1951, 2179, 2393, 2617].map((x) => Math.round((x * SR) / 44100))
      return { pre: new Float32Array(Math.ceil(SR * 0.21) + 2), pw: 0, lines: lens.map((n) => new Float32Array(n)), lens, idx: new Int32Array(8), lp: new Float64Array(8), er: new Float32Array(Math.ceil(SR * 0.09) + 2), ew: 0, gains: new Float64Array(8), tapOff: Int32Array.from(REV_TAPS, (t) => Math.round(t * SR)) }
    }
    return {}
  }
  // oxlint-disable-next-line no-explicit-any
  function renderFx(m: any, L: Float32Array, R: Float32Array, o: number, n: number, bpm: number) {
    const st = m.st
    if (m.type === 'filter') {
      const mode = Math.round(P(m, 'mode')), fc = clamp(P(m, 'cutoff'), 10, SR * 0.49), Q = P(m, 'q')
      const g = Math.tan((Math.PI * fc) / SR), k = 1 / Q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2
      for (let i = o; i < o + n; i++) {
        for (let c = 0; c < 2; c++) {
          const x = c ? R[i]! : L[i]!
          const s1 = c ? st.r1 : st.l1, s2 = c ? st.r2 : st.l2
          const v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
          const n1 = 2 * v1 - s1, n2 = 2 * v2 - s2
          if (c) { st.r1 = n1; st.r2 = n2 } else { st.l1 = n1; st.l2 = n2 }
          const y = mode === 0 ? v2 : mode === 1 ? x - k * v1 - v2 : v1
          if (c) R[i] = y; else L[i] = y
        }
      }
    } else if (m.type === 'vca') {
      const lvl = P(m, 'level'), sl = P(m, 'slew'), c = sl > 0 ? 1 - Math.exp(-1 / (sl * SR)) : 1
      for (let i = o; i < o + n; i++) { st.g += (lvl - st.g) * c; L[i] = L[i]! * st.g; R[i] = R[i]! * st.g }
    } else if (m.type === 'drive') {
      const pre = dbToLin(P(m, 'drive')), hard = P(m, 'mode') > 0.5, mix = P(m, 'mix'), out = dbToLin(P(m, 'out'))
      const aa = P(m, 'aa') > 0.5, os = Math.round(P(m, 'os'))
      if (!DR || (!aa && os === 0)) {
        // 예전 방식(ADAA 끔 · 1×) — 바뀌기 전 식 그대로(비트 같음)
        for (let i = o; i < o + n; i++) {
          const l = L[i]! * pre, r = R[i]! * pre
          const yl = hard ? clamp(l, -1, 1) : Math.tanh(l), yr = hard ? clamp(r, -1, 1) : Math.tanh(r)
          L[i] = (L[i]! * (1 - mix) + yl * mix) * out; R[i] = (R[i]! * (1 - mix) + yr * mix) * out
        }
      } else DR.process(st, L, R, o, n, pre, hard, mix, out, aa, os)
    } else if (m.type === 'delay') {
      const secs = P(m, 'useMs') > 0.5 ? P(m, 'ms') / 1000 : (DIVS[Math.round(P(m, 'rate'))]! * 60) / bpm
      const want = clamp(Math.round(secs * SR), 1, st.bl.length - 2)
      if (st.cur < 0) { st.cur = want; st.prev = want; st.x = 1 }
      if (want !== st.cur && st.x >= 1) { st.prev = st.cur; st.cur = want; st.x = 0 } // 시간 바꿈: 50ms 크로스페이드
      const fb = P(m, 'feedback'), mix = P(m, 'mix'), pp = P(m, 'pingpong') > 0.5, lc = 1 - Math.exp((-TAU * P(m, 'tone')) / SR), N = st.bl.length, xs = 1 / (0.05 * SR)
      for (let i = o; i < o + n; i++) {
        const w = st.x, dl = st.bl[(st.w - st.cur + N) % N]! * w + st.bl[(st.w - st.prev + N) % N]! * (1 - w), dr = st.br[(st.w - st.cur + N) % N]! * w + st.br[(st.w - st.prev + N) % N]! * (1 - w)
        if (st.x < 1) st.x = Math.min(1, st.x + xs)
        st.lpL += (dl - st.lpL) * lc; st.lpR += (dr - st.lpR) * lc
        const inL = L[i]!, inR = R[i]!
        if (pp) { st.bl[st.w] = (inL + inR) * 0.5 + st.lpR * fb; st.br[st.w] = st.lpL * fb }
        else { st.bl[st.w] = inL + st.lpL * fb; st.br[st.w] = inR + st.lpR * fb }
        st.w = (st.w + 1) % N
        L[i] = inL * (1 - mix) + dl * mix; R[i] = inR * (1 - mix) + dr * mix
      }
    } else if (m.type === 'reverb') {
      const pd = Math.round(P(m, 'predelay') * SR), dec = P(m, 'decay'), damp = P(m, 'damping'), mix = P(m, 'mix'), PN = st.pre.length, EN = st.er.length
      const gains = st.gains, taps = st.tapOff // 미리 만든 칸(그래프 때) — 감쇠 이득은 값이 바뀔 수 있어 블록마다 다시 셈
      for (let k = 0; k < 8; k++) gains[k] = Math.pow(10, (-3 * st.lens[k]) / (dec * SR))
      for (let i = o; i < o + n; i++) {
        const x = (L[i]! + R[i]!) * 0.5
        st.pre[st.pw] = x; const px = st.pre[(st.pw - pd + PN) % PN]!; st.pw = (st.pw + 1) % PN
        st.er[st.ew] = px; let el = 0, er = 0
        for (let k = 0; k < taps.length; k++) { const s = st.er[(st.ew - taps[k]! + EN) % EN]! * (0.85 - k * 0.035); if (k & 1) er += s; else el += s }
        st.ew = (st.ew + 1) % EN
        let sum = 0
        const outs = OUTS8 // 8칸(미리 만든 칸 — 예전엔 블록 버퍼를 빌렸음, 같은 Float32 정밀도)
        for (let k = 0; k < 8; k++) { const line = st.lines[k], y = line[st.idx[k]]!; st.lp[k] = y * (1 - damp) + st.lp[k] * damp; outs[k] = st.lp[k] * gains[k]; sum += outs[k]! }
        const h = (2 / 8) * sum
        let wl = 0, wr = 0
        for (let k = 0; k < 8; k++) { const line = st.lines[k]; line[st.idx[k]] = outs[k]! - h + px * 0.35; st.idx[k] = (st.idx[k] + 1) % st.lens[k]; if (k & 1) wr += outs[k]!; else wl += outs[k]! }
        const wetL = el * 0.3 + wl * 0.5, wetR = er * 0.3 + wr * 0.5
        L[i] = L[i]! * (1 - mix) + wetL * mix; R[i] = R[i]! * (1 - mix) + wetR * mix
      }
    }
  }
  return { fxState, renderFx }
}
