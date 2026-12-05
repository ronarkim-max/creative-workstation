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
  /**
   * 칸 안 직선 보간(P1-07 ZIP-01 — 지퍼 잡음): 들리는 값(eff)은 조절 격자(32프레임)마다·락 순간에만 바뀐다. 그대로 곱하면 값이 32프레임마다
   * 계단으로 뛰어 1.5 kHz(48k) 계단 잡음이 남(LFO → VCA·믹스, 값 램프 중). 값이 바뀌면 **바뀐 프레임부터 그 격자 칸 끝까지 곧게** 이어
   * 칸 끝 표본에서 정확히 새 값 → 그 뒤는 새 값 그대로(근사 없음). 값은 절대 프레임과 바뀐 순간만의 함수라 처리기 블록 크기와 무관(실시간 = WAV 비트 같음).
   * 값이 안 바뀌면 곱해지는 수가 예전과 비트 같음(from = to). 대가: 조절이 최대 한 칸(32프레임 = 0.67 ms @48k) 늦게 다 닿음.
   * z[4j..]: 시작값 · 목표 · 시작 프레임 · 길이(0 = 다 닿음). 결과는 RA[s][0..n−1](미리 만든 칸 — 블록 안 할당 없음).
   */
  /**
   * DEN-01: JS는 CPU의 '아주 작은 수를 0으로'(FTZ/DAZ)를 못 켬 → 소리가 멎은 뒤 되먹임 상태가 비정규 수(float64 < 2.2e−308)에 영영 머물러
   * 표본마다 느린 계산이 됨(잰 것: 필터 상태가 3e−323에서 멈추지 않음). 1e−30(−600 dB) 아래 상태는 0으로 — 들리는 소리는 그대로.
   */
  const DEN = 1e-30
  const GRID = 32, RA = [new Float64Array(4096), new Float64Array(4096), new Float64Array(4096)]
  const rampNew = () => new Float64Array(12).fill(NaN)
  function ramp(z: Float64Array, j: number, v: number, f: number, n: number, s: number) {
    const b = j * 4, out = RA[s]!
    if (z[b + 1] !== v) {
      if (z[b + 1] !== z[b + 1]) { z[b] = v; z[b + 1] = v; z[b + 2] = f; z[b + 3] = 0 } // 처음: 바로 그 값(새 모듈은 계단 없음 — 시작 상태가 두 길에서 같음)
      else {
        const len = z[b + 3]!, k = f - 1 - z[b + 2]!
        z[b] = len > 0 && k < len ? z[b]! + (z[b + 1]! - z[b]!) * (k / len) : z[b + 1]! // 직전 표본(f − 1)에 들리던 값
        z[b + 1] = v; z[b + 2] = f - 1; z[b + 3] = GRID - (((f % GRID) + GRID) % GRID) // 칸 끝 표본에서 k = 길이 → 정확히 새 값
      }
    }
    const a = z[b]!, d = z[b + 1]! - a, f0 = z[b + 2]!, len = z[b + 3]!
    for (let i = 0; i < n; i++) { const k = f + i - f0; out[i] = len > 0 && k < len ? a + d * (k / len) : v }
    return out
  }
  function fxState(type: string) {
    if (type === 'filter') return { l1: 0, l2: 0, r1: 0, r2: 0, z: rampNew() }
    if (type === 'vca') return { g: 1, z: rampNew() }
    if (type === 'drive') { const s = DR ? DR.make() : {}; s.z = rampNew(); return s }
    if (type === 'delay') { const n = Math.ceil(SR * 2.1) + 4; return { bl: new Float32Array(n), br: new Float32Array(n), w: 0, cur: -1, prev: -1, x: 1, lpL: 0, lpR: 0, z: rampNew() } }
    if (type === 'reverb') {
      const lens = [1031, 1327, 1523, 1733, 1951, 2179, 2393, 2617].map((x) => Math.round((x * SR) / 44100))
      return { z: rampNew(), pre: new Float32Array(Math.ceil(SR * 0.21) + 2), pw: 0, lines: lens.map((n) => new Float32Array(n)), lens, idx: new Int32Array(8), lp: new Float64Array(8), er: new Float32Array(Math.ceil(SR * 0.09) + 2), ew: 0, gains: new Float64Array(8), tapOff: Int32Array.from(REV_TAPS, (t) => Math.round(t * SR)) }
    }
    return {}
  }
  // oxlint-disable-next-line no-explicit-any
  /** f = L[o]의 절대 프레임(칸 안 직선 보간의 기준) */
  function renderFx(m: any, L: Float32Array, R: Float32Array, o: number, n: number, bpm: number, f: number) {
    const st = m.st, z = st.z
    if (m.type === 'filter') {
      // TPT(ZDF) 상태 변수 필터 — 계수 g·k를 표본마다 바꿔도 안정(Zavalishin식 구조) → 칸 안에서 g·k를 곧게 이음
      const mode = Math.round(P(m, 'mode')), fc = clamp(P(m, 'cutoff'), 10, SR * 0.49), Q = P(m, 'q')
      const G = ramp(z, 0, Math.tan((Math.PI * fc) / SR), f, n, 0), Kk = ramp(z, 1, 1 / Q, f, n, 1)
      for (let i = o; i < o + n; i++) {
        const g = G[i - o]!, k = Kk[i - o]!, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2
        for (let c = 0; c < 2; c++) {
          const x = c ? R[i]! : L[i]!
          const s1 = c ? st.r1 : st.l1, s2 = c ? st.r2 : st.l2
          const v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
          let n1 = 2 * v1 - s1, n2 = 2 * v2 - s2
          if (n1 < DEN && n1 > -DEN) n1 = 0; if (n2 < DEN && n2 > -DEN) n2 = 0 // DEN-01: 꼬리가 아주 작은 수(denormal)에 머물지 않게
          if (c) { st.r1 = n1; st.r2 = n2 } else { st.l1 = n1; st.l2 = n2 }
          const y = mode === 0 ? v2 : mode === 1 ? x - k * v1 - v2 : v1
          if (c) R[i] = y; else L[i] = y
        }
      }
    } else if (m.type === 'vca') {
      const lv = ramp(z, 0, P(m, 'level'), f, n, 0), sl = P(m, 'slew'), c = sl > 0 ? 1 - Math.exp(-1 / (sl * SR)) : 1
      for (let i = o; i < o + n; i++) { st.g += (lv[i - o]! - st.g) * c; L[i] = L[i]! * st.g; R[i] = R[i]! * st.g }
    } else if (m.type === 'drive') {
      const PRE = ramp(z, 0, dbToLin(P(m, 'drive')), f, n, 0), hard = P(m, 'mode') > 0.5, MIX = ramp(z, 1, P(m, 'mix'), f, n, 1), OUT = ramp(z, 2, dbToLin(P(m, 'out')), f, n, 2)
      const aa = P(m, 'aa') > 0.5, os = Math.round(P(m, 'os'))
      if (!DR || (!aa && os === 0)) {
        // 예전 방식(ADAA 끔 · 1×) — 바뀌기 전 식 그대로(값이 그대로면 비트 같음)
        for (let i = o; i < o + n; i++) {
          const pre = PRE[i - o]!, mix = MIX[i - o]!, out = OUT[i - o]!
          const l = L[i]! * pre, r = R[i]! * pre
          const yl = hard ? clamp(l, -1, 1) : Math.tanh(l), yr = hard ? clamp(r, -1, 1) : Math.tanh(r)
          L[i] = (L[i]! * (1 - mix) + yl * mix) * out; R[i] = (R[i]! * (1 - mix) + yr * mix) * out
        }
      } else DR.processR(st, L, R, o, n, PRE, hard, MIX, OUT, aa, os)
    } else if (m.type === 'delay') {
      const secs = P(m, 'useMs') > 0.5 ? P(m, 'ms') / 1000 : (DIVS[Math.round(P(m, 'rate'))]! * 60) / bpm
      const want = clamp(Math.round(secs * SR), 1, st.bl.length - 2)
      if (st.cur < 0) { st.cur = want; st.prev = want; st.x = 1 }
      if (want !== st.cur && st.x >= 1) { st.prev = st.cur; st.cur = want; st.x = 0 } // 시간 바꿈: 50ms 크로스페이드
      const FB = ramp(z, 0, P(m, 'feedback'), f, n, 0), MX = ramp(z, 1, P(m, 'mix'), f, n, 1), pp = P(m, 'pingpong') > 0.5, lc = 1 - Math.exp((-TAU * P(m, 'tone')) / SR), N = st.bl.length, xs = 1 / (0.05 * SR)
      for (let i = o; i < o + n; i++) {
        const fb = FB[i - o]!, mix = MX[i - o]!, w = st.x, dl = st.bl[(st.w - st.cur + N) % N]! * w + st.bl[(st.w - st.prev + N) % N]! * (1 - w), dr = st.br[(st.w - st.cur + N) % N]! * w + st.br[(st.w - st.prev + N) % N]! * (1 - w)
        if (st.x < 1) st.x = Math.min(1, st.x + xs)
        st.lpL += (dl - st.lpL) * lc; st.lpR += (dr - st.lpR) * lc; if (st.lpL < DEN && st.lpL > -DEN) st.lpL = 0; if (st.lpR < DEN && st.lpR > -DEN) st.lpR = 0
        const inL = L[i]!, inR = R[i]!
        if (pp) { st.bl[st.w] = (inL + inR) * 0.5 + st.lpR * fb; st.br[st.w] = st.lpL * fb }
        else { st.bl[st.w] = inL + st.lpL * fb; st.br[st.w] = inR + st.lpR * fb }
        st.w = (st.w + 1) % N
        L[i] = inL * (1 - mix) + dl * mix; R[i] = inR * (1 - mix) + dr * mix
      }
    } else if (m.type === 'reverb') {
      const pd = Math.round(P(m, 'predelay') * SR), dec = P(m, 'decay'), damp = P(m, 'damping'), MX = ramp(z, 0, P(m, 'mix'), f, n, 0), PN = st.pre.length, EN = st.er.length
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
        for (let k = 0; k < 8; k++) { const line = st.lines[k], y = line[st.idx[k]]!; st.lp[k] = y * (1 - damp) + st.lp[k] * damp; if (st.lp[k] < DEN && st.lp[k] > -DEN) st.lp[k] = 0; outs[k] = st.lp[k] * gains[k]; sum += outs[k]! }
        const h = (2 / 8) * sum
        let wl = 0, wr = 0
        for (let k = 0; k < 8; k++) { const line = st.lines[k]; line[st.idx[k]] = outs[k]! - h + px * 0.35; st.idx[k] = (st.idx[k] + 1) % st.lens[k]; if (k & 1) wr += outs[k]!; else wl += outs[k]! }
        const wetL = el * 0.3 + wl * 0.5, wetR = er * 0.3 + wr * 0.5
        const mix = MX[i - o]!
        L[i] = L[i]! * (1 - mix) + wetL * mix; R[i] = R[i]! * (1 - mix) + wetR * mix
      }
    }
  }
  /** 마스터 뒤 부드러운 한계(0.8부터 1.0으로 접힘) — 넘친 샘플 수를 셈(music-dsp에서 옮김, 식 그대로) */
  function lim(x: number, stats: { clipped: number }) { const a = Math.abs(x); if (a <= 0.8) return x; stats.clipped++; return Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)) }
  /** 한 극 5 ms(트랙 음량 gainCur와 같은 상수) — 충분히 가까우면 목표 그대로(값이 그대로면 곱하는 수가 예전과 비트 같음) */
  const GC = 1 - Math.exp(-1 / (0.005 * SR))
  function glide(c: number, t: number) { if (c === t) return t; const d = t - c; return Math.abs(d) < 1e-9 ? t : c + d * GC }
  /** glide 둘(마스터 · 리턴)을 칸 s[0]·s[1]에서 바로(실수 인자·돌림값 없음 — 인라인 안 될 때 수 상자 할당을 막음, 검토 P3-2) */
  function glideMR(s: Float64Array, m: number, r: number) { s[0] = glide(s[0]!, m); s[1] = glide(s[1]!, r) }
  return { fxState, renderFx, ramp, lim, glide, glideMR }
}
