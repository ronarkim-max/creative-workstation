// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — ton(네 파형) · vanne(여덟 밸브). 바깥을 가져오지 않음(처리기에 글로 실림). 근거: model/music-rack-defs.ts 각 줄 src.
 */
/* eslint-disable */
// oxlint-disable

export function tonImpl(K: any) {
  return (io: any) => {
    const ph = new Float64Array(K.MAXCH * 4), tri = new Float64Array(K.MAXCH), dc = new Float64Array(K.MAXCH)
    const T = [io.ix.t1, io.ix.t2, io.ix.t3, io.ix.t4], PW = io.ix.pw, AA = io.ix.aa
    const src = new Int32Array(4), MIXW = [1.6, 1.2, 0.8, 0.4] // 블록마다 새로 만들지 않음(실시간 안전)
    return (io2: any, n: number) => {
      const p = io2.p, o = io2.outs, sum = o[4]
      // 피치 입력 넷: 아래로 노멀 — 부분 s는 s 이하에서 마지막으로 꽂힌 단자를 읽음
      let last = -1
      for (let s = 0; s < 4; s++) { if (io2.con[s]) last = s; src[s] = last }
      let ch = 1
      for (let s = 0; s < 4; s++) if (src[s] >= 0 && io2.ins[src[s]].n > ch) ch = io2.ins[src[s]].n
      for (let s = 0; s < 5; s++) { o[s].n = ch; o[s].st = false }
      const pw = p[PW], aa = AA === undefined ? 0 : Math.round(p[AA]) // 1 = 4차 B-spline BLEP + 삼각 BLAMP(새는 적분 없음) · 0 = 예전
      for (let c = 0; c < ch; c++) {
        const sl = o[0].L[c], tl = o[1].L[c], wl = o[2].L[c], ql = o[3].L[c], ml = sum.L[c]
        for (let i = 0; i < n; i++) {
          let mix = 0
          for (let s = 0; s < 4; s++) {
            const pin = src[s] >= 0 ? io2.ins[src[s]] : null
            const v = pin ? pin.L[pin.n === 1 ? 0 : Math.min(c, pin.n - 1)][i] : 0
            const f = K.clamp(261.6256 * Math.pow(2, p[T[s]] / 12 + v), 0.01, K.SR * 0.45)
            const dt = f / K.SR, k = c * 4 + s
            let t = ph[k] + dt; if (t >= 1) t -= Math.floor(t); ph[k] = t
            let y = 0
            if (s === 0) y = Math.sin(K.TAU * t)
            else if (aa) {
              if (s === 1) { const t2 = t + 0.5 - Math.floor(t + 0.5); y = 1 - 4 * Math.abs(t - 0.5) + 8 * dt * (K.blamp(t, dt) - K.blamp(t2, dt)) }
              else if (s === 2) y = 2 * t - 1 - K.blep4(t, dt)
              else { let q = t < pw ? 1 : -1; q += K.blep4(t, dt); const t2 = t + (1 - pw) - Math.floor(t + (1 - pw)); q -= K.blep4(t2, dt); y = q }
            } else if (s === 1) {
              // 삼각 = 띠 제한 사각의 적분(새는 적분 + 직류 제거 서보)
              let sq = t < 0.5 ? 1 : -1; sq += K.blep(t, dt); const t2 = t + 0.5 - Math.floor(t + 0.5); sq -= K.blep(t2, dt)
              tri[c] = tri[c] * (1 - dt * 0.01) + sq * dt * 4
              dc[c] += (tri[c] - dc[c]) * 0.0005
              y = tri[c] - dc[c]
            } else if (s === 2) y = 2 * t - 1 - K.blep(t, dt)
            else { let q = t < pw ? 1 : -1; q += K.blep(t, dt); const t2 = t + (1 - pw) - Math.floor(t + (1 - pw)); q -= K.blep(t2, dt); y = q }
            const vv = y * 5
            if (s === 0) sl[i] = vv; else if (s === 1) tl[i] = vv; else if (s === 2) wl[i] = vv; else ql[i] = vv
            mix += vv * MIXW[s]
          }
          const m = mix / 4
          ml[i] = 5 * Math.tanh(m / 5)
        }
        for (let s = 0; s < 5; s++) o[s].R[c].set(o[s].L[c].subarray(0, n))
      }
    }
  }
}

export function vanneImpl(K: any) {
  return (io: any) => {
    const MD: number[] = [], AM: number[] = []
    for (let k = 1; k <= 8; k++) { MD.push(io.ix['md' + k]); AM.push(io.ix['am' + k]) }
    const CVN = io.ix.cvn
    const cvOf = new Int32Array(8) // 블록마다 새로 만들지 않음(실시간 안전)
    const slew = new Float64Array(8 * K.MAXCH * 2), hold = new Float64Array(8 * K.MAXCH * 2), prevCv = new Float64Array(8 * K.MAXCH).fill(0)
    return (io2: any, n: number) => {
      const p = io2.p, ins = io2.ins, outs = io2.outs, sum = outs[8]
      let sumCh = 1
      let lastCv = -1
      for (let r = 0; r < 8; r++) { const ci = r * 2 + 1; if (io2.con[ci]) lastCv = ci; cvOf[r] = io2.con[ci] ? ci : p[CVN] > 0.5 ? lastCv : -1 }
      for (let r = 0; r < 8; r++) {
        const x = ins[r * 2], o = outs[r], mode = Math.round(p[MD[r]]), amt = p[AM[r]], cvi = cvOf[r], cv = cvi >= 0 ? ins[cvi] : null
        const ch = Math.max(x.n, cv ? cv.n : 1)
        o.n = ch; o.st = true
        for (let c = 0; c < ch; c++) {
          const xc = x.n === 1 ? 0 : Math.min(c, x.n - 1), cl = cv ? cv.L[cv.n === 1 ? 0 : Math.min(c, cv.n - 1)] : null
          for (let side = 0; side < 2; side++) {
            const xi = side ? x.R[xc] : x.L[xc], oo = side ? o.R[c] : o.L[c], si = (r * K.MAXCH + c) * 2 + side
            for (let i = 0; i < n; i++) {
              const sc = cl ? cl[i] / 10 : 1
              const v = xi[i]
              let y = 0
              switch (mode) {
                case 0: y = v * amt * 2 * sc; break // vca 0..2, 가운데 1
                case 1: y = v * (amt * 2 - 1) * sc; break // atn −1..+1
                case 2: y = v + (amt * 10 - 5) * sc; break // ofs −5..+5V
                case 3: { const t = amt * 0.5 * Math.max(0, sc) * K.SR; const kk = t > 1 ? 1 - Math.exp(-1 / t) : 1; slew[si] += (v - slew[si]) * kk; y = slew[si]; break } // slw 0..500ms
                case 4: y = Math.abs(v); break // rct
                case 5: { // s+h: cv가 1V를 넘어 오를 때 잡음
                  const pc = (r * K.MAXCH + c)
                  const cur = cl ? cl[i] : 0
                  if (side === 0 && cur > 1 && prevCv[pc] <= 1) { hold[si] = v; hold[si + 1] = (x.R[xc])[i] }
                  if (side === 0) prevCv[pc] = cur
                  y = hold[(r * K.MAXCH + c) * 2 + side]; break
                }
                default: y = 0
              }
              oo[i] = y
            }
          }
        }
        if (!io2.outCon[r] && mode !== 6 && (io2.con[r * 2] || mode === 2)) { if (ch > sumCh) sumCh = ch }
      }
      sum.n = sumCh; sum.st = true
      for (let c = 0; c < sumCh; c++) { sum.L[c].fill(0, 0, n); sum.R[c].fill(0, 0, n) }
      for (let r = 0; r < 8; r++) {
        const mode = Math.round(p[MD[r]]), o = outs[r]
        if (io2.outCon[r] || mode === 6) continue // 자기 out이 꽂힌 행·off는 합계에서 빠짐
        if (!io2.con[r * 2] && mode !== 2) continue // 입력 없는 행은 소리를 내지 않음(ofs만 직류를 냄)
        for (let c = 0; c < sumCh; c++) { const oc = o.n === 1 ? 0 : Math.min(c, o.n - 1); if (o.n > 1 && c >= o.n) continue; const ol = o.L[oc], orr = o.R[oc], sl = sum.L[c], sr = sum.R[c]; for (let i = 0; i < n; i++) { sl[i] += ol[i]; sr[i] += orr[i] } }
      }
    }
  }
}
