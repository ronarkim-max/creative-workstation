// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — biais(주파수 밀기). 힐버트 쌍(올패스 4단 × 2, Niemitalo 계수)으로 해석 신호를 만들고 같은 Hz만큼 돌림. 바깥을 가져오지 않음 */
/* eslint-disable */
// oxlint-disable
export function biaisImpl(K: any) {
  return (io: any) => {
    const A = [0.6923878, 0.9360654322959, 0.9882295226860, 0.9987488452737], B = [0.4021921162426, 0.8561710882420, 0.9722909545651, 0.9952884791278]
    const A2 = A.map((x) => x * x), B2 = B.map((x) => x * x)
    // 상태: 채널(2) × 경로(직접·루프 2) × 갈래(2) × 단(4) × [x1,x2,y1,y2]
    const st = new Float64Array(2 * 2 * 2 * 4 * 4), qd = new Float64Array(4)
    const ph = new Float64Array(4)
    const len = Math.ceil(K.SR * 1.05) + 2, buf = [new Float32Array(len), new Float32Array(len)]
    let w = 0
    const X = io.ix
    function hil(x: number, base: number, out: Float64Array, oi: number) {
      // 갈래 a(I)
      let a = x
      for (let s = 0; s < 4; s++) { const o = base + s * 4; const y = A2[s] * (a + st[o + 3]) - st[o + 1]; st[o + 1] = st[o]; st[o] = a; st[o + 3] = st[o + 2]; st[o + 2] = y; a = y }
      let b = x
      for (let s = 0; s < 4; s++) { const o = base + 16 + s * 4; const y = B2[s] * (b + st[o + 3]) - st[o + 1]; st[o + 1] = st[o]; st[o] = b; st[o + 3] = st[o + 2]; st[o + 2] = y; b = y }
      out[oi] = a; out[oi + 1] = b
    }
    const tmp = new Float64Array(2)
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], scv = io2.ins[1], out = io2.outs[0]
      out.n = 1; out.st = true
      const dir = p[X.dir], up = (1 + dir) / 2, dn = (1 - dir) / 2, bal = p[X.bal], mix = p[X.mix], feed = p[X.feed], spread = p[X.spread]
      const dly = Math.max(1, Math.round((p[X.ms] / 1000) * K.SR))
      const gD = Math.cos(bal * Math.PI / 2), gL = Math.sin(bal * Math.PI / 2), gDry = Math.cos(mix * Math.PI / 2), gWet = Math.sin(mix * Math.PI / 2)
      for (let i = 0; i < n; i++) {
        const hz0 = p[X.shift] + (io2.con[1] ? scv.L[0][i] * 200 : 0)
        for (let side = 0; side < 2; side++) {
          let xin = 0; for (let c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i]
          const hz = side === 1 ? hz0 * (1 - 2 * spread) : hz0
          // 바로 이동
          hil(xin, side * 64, tmp, 0)
          const I = tmp[0], Q = qd[side]; qd[side] = tmp[1] // 갈래 b를 한 표본 늦춤(90° 짝)
          let t = ph[side] + hz / K.SR; t -= Math.floor(t); ph[side] = t
          const c0 = Math.cos(K.TAU * t), s0 = Math.sin(K.TAU * t)
          const direct = up * (I * c0 + Q * s0) + dn * (I * c0 - Q * s0) // 이 올패스 쌍에서 Q는 I보다 90° 앞섬 → 위 옆띠 = I·cos + Q·sin
          // 루프: 지연선 끝을 다시 이동해 되먹임 → 반복할수록 계단처럼 더 멀리(feed)
          const rd = buf[side][(w - dly + len) % len]
          hil(rd, side * 64 + 32, tmp, 0)
          const I2 = tmp[0], Q2 = qd[side + 2]; qd[side + 2] = tmp[1]
          let t2 = ph[side + 2] + hz / K.SR; t2 -= Math.floor(t2); ph[side + 2] = t2
          const c1 = Math.cos(K.TAU * t2), s1 = Math.sin(K.TAU * t2)
          const loopOut = up * (I2 * c1 + Q2 * s1) + dn * (I2 * c1 - Q2 * s1)
          buf[side][w] = direct + Math.tanh(loopOut * feed / 5) * 5
          const wet = direct * gD + loopOut * gL
          const y = xin * gDry + wet * gWet
          if (side) out.R[0][i] = y; else out.L[0][i] = y
        }
        w = (w + 1) % len
      }
    }
  }
}
