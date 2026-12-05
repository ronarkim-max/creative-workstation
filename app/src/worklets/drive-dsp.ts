// @ts-nocheck — 처리기에 글로 실리는 계산 함수(cw-music.ts가 toString으로 이어 붙임). 형식 대신 단위 시험(loop/music-drive-aa.test.ts)이 지킴
/* eslint-disable */
// oxlint-disable
/**
 * 드라이브(포화·클립) 커널 — 앨리어싱 줄이기(MUSIC-PRO 항목 7). 바깥을 가져오지 않음(오디오 처리기에 글로 실림).
 *
 * 1) 1차 ADAA(antiderivative antialiasing): y[n] = (F1(x[n]) − F1(x[n−1])) / (x[n] − x[n−1]), F1 = 곡선의 원시함수.
 *    |x[n] − x[n−1]| < 1e-5이면 f((x[n] + x[n−1]) / 2)로 대신(나눗셈 나쁜 조건). 약 0.5샘플 지연이 생김.
 *    출처: Parker·Zavalishin·Le Bivic, DAFx 2016 / J. Chowdhury, CCRMA ADAA 노트북(TOL 1e-5).
 *    tanh: F1 = ln cosh x = |x| + log1p(e^(−2|x|)) − ln 2(큰 x에서 넘치지 않는 식). 단단한 클립: F1 = x²/2(|x| ≤ 1) · |x| − 1/2(그 밖).
 * 2) 선택 오버샘플링 2× · 4×: 다상 반대역 IIR(두 갈래 1차 올패스 사슬) — 앞을 내다보는 지연이 없음(룩어헤드 0).
 *    단 위상이 선형이 아니라 낮은 주파수에서 몇 샘플의 군지연이 있음(아래 latency). 섞기(mix)의 건조 신호는 같은 필터 사슬을 지나게 해 위상을 맞춤.
 *    알려진 한계(정직): 1차 ADAA는 선형 구간에서 두 샘플 평균과 같아 높은 음이 조금 줄어듦(젖은 길만) — 1×: 15kHz −5dB · 2×: −1.1dB · 4×: −0.3dB(cos(πf/(os·fs))).
 *    계수 설계: 타원 반대역 원형(elliptic halfband)의 극을 두 올패스 갈래로 나눈 방식 — Laurent de Soras HIIR(PolyphaseIir2Designer)의
 *    공개 알고리즘을 여기서 직접 다시 씀(코드 복사 아님 · 식은 타원 함수 급수). 참고 비교: arXiv 2501.18470(다상 IIR 반대역 = 지연 0·FIR보다 싸다).
 *    1단(1×↔2×): 전이폭 0.04(높은 쪽 기준) · 저지 90dB → 계수 8개 — 48k에서 통과 ~20.2kHz, 저지 ~27.8kHz(잰 값: 상 −97dB · 접힘 −119dB).
 *    2단(2×↔4×): 전이폭 0.14 · 90dB → 계수 5개.
 */
export function driveDsp() {
  const LN2 = Math.LN2, TOL = 1e-5
  function design(tr: number, att: number) {
    let k = Math.tan(((1 - tr * 2) * Math.PI) / 4); k *= k
    const kk = Math.pow(1 - k * k, 0.25), e = (0.5 * (1 - kk)) / (1 + kk), e2 = e * e, e4 = e2 * e2
    const q = e * (1 + e4 * (2 + e4 * (15 + 150 * e4)))
    const ap = Math.pow(10, -att / 10), a = ap / (1 - ap)
    let order = Math.ceil(Math.log((a * a) / 16) / Math.log(q)); if (order % 2 === 0) order++
    const nc = (order - 1) / 2, c = new Float64Array(nc)
    for (let i = 0; i < nc; i++) {
      const cc = i + 1
      let num = 0, j = 1, t = 0
      for (let ii = 0; ; ii++) { t = Math.pow(q, ii * (ii + 1)) * Math.sin(((ii * 2 + 1) * cc * Math.PI) / order) * j; num += t; j = -j; if (Math.abs(t) <= 1e-100 || ii > 200) break }
      num *= Math.pow(q, 0.25)
      let den = 0; j = -1
      for (let ii = 1; ; ii++) { t = Math.pow(q, ii * ii) * Math.cos((ii * 2 * cc * Math.PI) / order) * j; den += t; j = -j; if (Math.abs(t) <= 1e-100 || ii > 200) break }
      den += 0.5
      const ww = num / den, w2 = ww * ww, x = Math.sqrt((1 - w2 * k) * (1 - w2 / k)) / (1 + w2)
      c[i] = (1 - x) / (1 + x)
    }
    return c
  }
  const C1 = design(0.04, 90), C2 = design(0.14, 90)
  const hbNew = (c: Float64Array) => ({ c, ux: new Float64Array(c.length), uy: new Float64Array(c.length), dx: new Float64Array(c.length), dy: new Float64Array(c.length), o0: 0, o1: 0 })
  const hbReset = (h: any) => { h.ux.fill(0); h.uy.fill(0); h.dx.fill(0); h.dy.fill(0); h.o0 = 0; h.o1 = 0 }
  /** 올림: 입력 1 → h.o0, h.o1(앞·뒤 두 샘플). 짝수 번째 계수 = 앞 갈래, 홀수 = 뒤 갈래 */
  function up(h: any, x: number) {
    const c = h.c, ux = h.ux, uy = h.uy
    let a = x, b = x
    for (let i = 0; i < c.length; i++) {
      if ((i & 1) === 0) { const y = (a - uy[i]) * c[i] + ux[i]; ux[i] = a; uy[i] = y; a = y }
      else { const y = (b - uy[i]) * c[i] + ux[i]; ux[i] = b; uy[i] = y; b = y }
    }
    h.o0 = a; h.o1 = b
  }
  /** 내림: 앞 x0 · 뒤 x1 → 1 */
  function down(h: any, x0: number, x1: number) {
    const c = h.c, dx = h.dx, dy = h.dy
    let a = x1, b = x0
    for (let i = 0; i < c.length; i++) {
      if ((i & 1) === 0) { const y = (a - dy[i]) * c[i] + dx[i]; dx[i] = a; dy[i] = y; a = y }
      else { const y = (b - dy[i]) * c[i] + dx[i]; dx[i] = b; dy[i] = y; b = y }
    }
    return 0.5 * (a + b)
  }
  const F1s = (x: number) => { const a = Math.abs(x); return a + Math.log1p(Math.exp(-2 * a)) - LN2 }
  const F1h = (x: number) => { const a = Math.abs(x); return a <= 1 ? 0.5 * x * x : a - 0.5 }
  const fh = (x: number) => (x < -1 ? -1 : x > 1 ? 1 : x)
  /** 곡선 하나(ADAA 켬/끔). s = 채널 상태(x1·F1 이전 값) */
  function shape(s: any, x: number, hard: boolean, aa: boolean) {
    if (!aa) return hard ? fh(x) : Math.tanh(x)
    const F = hard ? F1h(x) : F1s(x), d = x - s.x1
    let y: number
    if (Math.abs(d) < TOL) { const m = 0.5 * (x + s.x1); y = hard ? fh(m) : Math.tanh(m) } else y = (F - s.F1) / d
    s.x1 = x; s.F1 = F
    return y
  }
  /** 낮은 주파수 군지연(바탕 샘플 수) — 선형 구간에서 사슬 임펄스의 무게중심 = DC 군지연(정확). ADAA는 선형 곡선에서 정확히 두 샘플 평균 = 0.5 높은 샘플 */
  function measure(os: number) {
    const a = hbNew(C1), b = hbNew(C2)
    let s = 0, sn = 0
    for (let n = 0; n < 6000; n++) {
      const x = n === 0 ? 1 : 0
      let y = x
      if (os === 2) { up(a, x); y = down(a, a.o0, a.o1) }
      else if (os === 4) { up(a, x); const p0 = a.o0, p1 = a.o1; up(b, p0); const q0 = b.o0, q1 = b.o1; up(b, p1); const r0 = down(b, q0, q1), r1 = down(b, b.o0, b.o1); y = down(a, r0, r1) }
      s += y; sn += n * y
    }
    return sn / s
  }
  const chainDelay: Record<number, number> = { 1: 0, 2: measure(2), 4: measure(4) }
  /** 드라이브 전체 지연(바탕 샘플) — 건조 신호를 이만큼 늦춰야 섞을 때 위상이 맞음 */
  const latency = (os: number, aa: boolean) => chainDelay[os]! + (aa ? 0.5 / os : 0)

  /** 채널 상태: 젖은 길(a·b 반대역 + ADAA) · 건조 길(같은 반대역 da·db + 반 샘플 Thiran) */
  function chNew() { return { a: hbNew(C1), b: hbNew(C2), s: { x1: 0, F1: 0 }, da: hbNew(C1), db: hbNew(C2), tx: 0, ty: 0 } }
  /** 모듈 상태(두 채널) — 그래프를 만들 때 한 번(소리 스레드 블록 안 할당 없음) */
  function make() { return { ch: [chNew(), chNew()], os: -1, aa: -1, D: 0 } }
  function reset(st: any, os: number, aa: boolean) {
    for (const c of st.ch) { hbReset(c.a); hbReset(c.b); hbReset(c.da); hbReset(c.db); c.s.x1 = 0; c.s.F1 = 0; c.tx = 0; c.ty = 0 }
    st.os = os; st.aa = aa ? 1 : 0; st.D = latency(os, aa)
  }
  /** 젖은 신호 한 샘플(채널 c) */
  function wet(st: any, c: any, x: number, hard: boolean, aa: boolean) {
    const os = st.os
    if (os === 1) return shape(c.s, x, hard, aa)
    if (os === 2) { up(c.a, x); const y0 = shape(c.s, c.a.o0, hard, aa), y1 = shape(c.s, c.a.o1, hard, aa); return down(c.a, y0, y1) }
    up(c.a, x); const p0 = c.a.o0, p1 = c.a.o1
    up(c.b, p0); const y0 = shape(c.s, c.b.o0, hard, aa), y1 = shape(c.s, c.b.o1, hard, aa)
    up(c.b, p1); const y2 = shape(c.s, c.b.o0, hard, aa), y3 = shape(c.s, c.b.o1, hard, aa)
    const r0 = down(c.b, y0, y1), r1 = down(c.b, y2, y3)
    return down(c.a, r0, r1)
  }
  /** 건조 길의 "곡선 자리": ADAA가 선형 구간에서 내는 반 샘플 지연을 크기 평탄한 1차 Thiran 올패스(η = 1/3 → DC 지연 0.5)로 */
  const half = (c: any, x: number, aa: boolean) => { if (!aa) return x; const y = (x - c.ty) / 3 + c.tx; c.tx = x; c.ty = y; return y }
  /**
   * 건조 신호(채널 c): 젖은 길과 같은 반대역 필터 사슬을 지남(곡선만 빼고) → IIR의 주파수마다 다른 위상까지 같아져
   * 섞기에서 빗살 패임이 없음. 반대역 한 쌍(올림+내림)은 통과대역에서 크기가 평탄(잰 값 ±0.001dB 안)이라 건조 음색은 그대로.
   */
  function dry(st: any, c: any, x: number, aa: boolean) {
    const os = st.os
    if (os === 1) return half(c, x, aa)
    if (os === 2) { up(c.da, x); const y0 = half(c, c.da.o0, aa), y1 = half(c, c.da.o1, aa); return down(c.da, y0, y1) }
    up(c.da, x); const p0 = c.da.o0, p1 = c.da.o1
    up(c.db, p0); const y0 = half(c, c.db.o0, aa), y1 = half(c, c.db.o1, aa)
    up(c.db, p1); const y2 = half(c, c.db.o0, aa), y3 = half(c, c.db.o1, aa)
    const r0 = down(c.db, y0, y1), r1 = down(c.db, y2, y3)
    return down(c.da, r0, r1)
  }
  /** 제자리 처리. osIdx: 0 = 1× · 1 = 2× · 2 = 4× */
  function process(st: any, L: Float32Array, R: Float32Array, o: number, n: number, pre: number, hard: boolean, mix: number, out: number, aa: boolean, osIdx: number) {
    const os = osIdx >= 1.5 ? 4 : osIdx >= 0.5 ? 2 : 1
    if (st.os !== os || st.aa !== (aa ? 1 : 0)) reset(st, os, aa)
    const cl = st.ch[0], cr = st.ch[1]
    for (let i = o; i < o + n; i++) {
      const l = L[i]!, r = R[i]!
      const yl = wet(st, cl, l * pre, hard, aa), yr = wet(st, cr, r * pre, hard, aa)
      L[i] = (dry(st, cl, l, aa) * (1 - mix) + yl * mix) * out; R[i] = (dry(st, cr, r, aa) * (1 - mix) + yr * mix) * out
    }
  }
  /** process와 같되 pre·mix·out이 표본마다(PRE[i − o] … — 칸 안 직선 보간 ZIP-01). 값이 같으면 process와 비트 같음 */
  function processR(st: any, L: Float32Array, R: Float32Array, o: number, n: number, PRE: Float64Array, hard: boolean, MIX: Float64Array, OUT: Float64Array, aa: boolean, osIdx: number) {
    const os = osIdx >= 1.5 ? 4 : osIdx >= 0.5 ? 2 : 1
    if (st.os !== os || st.aa !== (aa ? 1 : 0)) reset(st, os, aa)
    const cl = st.ch[0], cr = st.ch[1]
    for (let i = o; i < o + n; i++) {
      const l = L[i]!, r = R[i]!, pre = PRE[i - o]!, mix = MIX[i - o]!, out = OUT[i - o]!
      const yl = wet(st, cl, l * pre, hard, aa), yr = wet(st, cr, r * pre, hard, aa)
      L[i] = (dry(st, cl, l, aa) * (1 - mix) + yl * mix) * out; R[i] = (dry(st, cr, r, aa) * (1 - mix) + yr * mix) * out
    }
  }
  return { make, process, processR, latency, coefs: { C1, C2 }, shape }
}
