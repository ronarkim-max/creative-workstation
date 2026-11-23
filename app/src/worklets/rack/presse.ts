// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — presse(세 띠 압축). 4차 Linkwitz-Riley 크로스오버 둘(버터워스 2차 두 번) → 대역마다 이득·스위치·압축 → 합. 바깥을 가져오지 않음 */
/* eslint-disable */
// oxlint-disable
export function presseImpl(K: any) {
  return (io: any) => {
    const X = io.ix
    // 2차 biquad 상태: 채널 2 × 필터 8(저역1 a,b · 고역1 a,b · 저역2 a,b · 고역2 a,b) × [x1,x2,y1,y2]
    const z = new Float64Array(2 * 8 * 4), env = new Float64Array(2 * 3)
    const co = new Float64Array(4 * 5) // 계수 4개(저1·고1·저2·고2) × [b0,b1,b2,a1,a2]
    let lastX1 = -1, lastX2 = -1
    const G = new Float64Array(3), ON = new Float64Array(3), bands = new Float64Array(3)
    const design = (slot: number, f: number, hi: boolean) => {
      const w0 = K.TAU * f / K.SR, cw = Math.cos(w0), sw = Math.sin(w0), q = Math.SQRT1_2, al = sw / (2 * q), a0 = 1 + al
      const o = slot * 5
      if (hi) { co[o] = (1 + cw) / 2 / a0; co[o + 1] = -(1 + cw) / a0; co[o + 2] = (1 + cw) / 2 / a0 } else { co[o] = (1 - cw) / 2 / a0; co[o + 1] = (1 - cw) / a0; co[o + 2] = (1 - cw) / 2 / a0 }
      co[o + 3] = -2 * cw / a0; co[o + 4] = (1 - al) / a0
    }
    const bq = (x: number, ch: number, fi: number, slot: number) => {
      const o = (ch * 8 + fi) * 4, c = slot * 5
      const y = co[c] * x + co[c + 1] * z[o] + co[c + 2] * z[o + 1] - co[c + 3] * z[o + 2] - co[c + 4] * z[o + 3]
      z[o + 1] = z[o]; z[o] = x; z[o + 3] = z[o + 2]; z[o + 2] = y
      return y
    }
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], out = io2.outs[0]
      out.n = 1; out.st = true
      const f1 = Math.min(p[X.x1], p[X.x2]), f2 = Math.max(p[X.x1], p[X.x2])
      if (f1 !== lastX1) { design(0, f1, false); design(1, f1, true); lastX1 = f1 }
      if (f2 !== lastX2) { design(2, f2, false); design(3, f2, true); lastX2 = f2 }
      const amt = p[X.amount], tm = p[X.time]
      const aK = 1 - Math.exp(-1 / (0.01 * tm * K.SR)), rK = 1 - Math.exp(-1 / (0.12 * tm * K.SR))
      const ratio = 1 + 2 * amt, thr = 5 * Math.pow(10, -18 / 20) // 비율 3:1(amount 1에서), 문턱 −18dB(5V 기준) — 추정
      G[0] = Math.pow(10, p[X.g1] / 20); G[1] = Math.pow(10, p[X.g2] / 20); G[2] = Math.pow(10, p[X.g3] / 20); ON[0] = p[X.on1]; ON[1] = p[X.on2]; ON[2] = p[X.on3]
      for (let i = 0; i < n; i++) {
        for (let side = 0; side < 2; side++) {
          let xin = 0; for (let c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i]
          // 저역 = LP1²(x) · 나머지 = HP1²(x) → 중역 = LP2²(나머지) · 고역 = HP2²(나머지)
          const lo = bq(bq(xin, side, 0, 0), side, 1, 0)
          const rest = bq(bq(xin, side, 2, 1), side, 3, 1)
          const mid = bq(bq(rest, side, 4, 2), side, 5, 2)
          const high = bq(bq(rest, side, 6, 3), side, 7, 3)
          bands[0] = lo; bands[1] = mid; bands[2] = high
          let y = 0
          for (let b = 0; b < 3; b++) {
            let v = bands[b] * G[b]
            if (ON[b] < 0.5) { y += bands[b]; continue } // 끈 대역 = 그대로 지나감(추정)
            if (amt > 0) {
              const ei = side * 3 + b, a = Math.abs(v)
              env[ei] += (a - env[ei]) * (a > env[ei] ? aK : rK)
              if (env[ei] > thr) { const over = env[ei] / thr; v *= Math.pow(over, 1 / ratio - 1) }
            }
            y += v
          }
          if (side) out.R[0][i] = y; else out.L[0][i] = y
        }
      }
    }
  }
}
