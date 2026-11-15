// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-d.test.ts)이 지킴
/**
 * 랙 모듈 구현 — essaim(공진 무리). 바깥을 가져오지 않음. 근거: 매뉴얼 essaim 절 · defs src(추정 표시).
 * 마디 7개(+ rake 25) = 직렬 봉우리 필터(RBJ peaking biquad). 상태 a·b = 프리셋 두 개, morph = 마디마다 주파수(로그)·이득(dB)·Q(로그) 보간.
 * 매크로: shift 2^(shift + shift cv V) · pinch Q × 4^pinch · spread 기하 중심에서 간격 × 2^spread · scale 7마디 이득 배율 ·
 * rake 배음열(첫 마디 주파수 × (i+1))로 굽힘 + 마디 round(25·rake) 추가(첫 마디 × 8.., +9dB·Q 12 — 추정) · tilt 20Hz 위로 옥타브마다 tilt/10 dB · bite 이득 × (1 + 1.5·bite).
 * 계수는 구간 머리에서 다시 셈(블록 rate — 무리 움직임은 블록마다). 프리셋 마디 값은 우리 것(추정).
 */
/* eslint-disable */
// oxlint-disable
export function essaimImpl(K: any) {
  return (io: any) => {
    const X = io.ix, MN = 32
    // 프리셋: [주파수 Hz, 이득 dB, Q] × 7
    const PR = [
      [[100, 0, 1], [200, 0, 1], [400, 0, 1], [800, 0, 1], [1600, 0, 1], [3200, 0, 1], [6400, 0, 1]], // flat
      [[2000, -6, 0.7], [3000, -12, 0.7], [4500, -18, 0.7], [6500, -18, 0.7], [9000, -18, 0.7], [12000, -18, 0.7], [15000, -18, 0.7]], // lowpass
      [[40, -18, 0.7], [60, -18, 0.7], [90, -18, 0.7], [130, -18, 0.7], [180, -12, 0.7], [250, -6, 0.7], [350, -3, 0.7]], // highpass
      [[800, 18, 4], [100, -12, 0.7], [150, -12, 0.7], [5000, -12, 0.7], [8000, -12, 0.7], [12000, -12, 0.7], [60, -12, 0.7]], // bandpass
      [[1000, -24, 8], [500, 0, 1], [2000, 0, 1], [250, 0, 1], [4000, 0, 1], [8000, 0, 1], [125, 0, 1]], // notch
      [[220, 12, 8], [440, 12, 8], [660, 12, 8], [880, 12, 8], [1100, 12, 8], [1320, 12, 8], [1540, 12, 8]], // comb
      [[300, 15, 20], [441, 15, 20], [648, 15, 20], [953, 15, 20], [1401, 15, 20], [2059, 15, 20], [3027, 15, 20]], // ring
      [[600, -12, 0.8], [900, -12, 0.8], [1300, -12, 0.8], [400, -6, 0.8], [2000, -6, 0.8], [3000, -3, 1], [250, -3, 1]], // scoop
      [[2900, 15, 6], [1150, 15, 6], [800, 18, 6], [3500, 8, 6], [400, 0, 1], [6000, 0, 1], [150, 0, 1]], // vowel(아)
      [[333, 10, 9], [517, 10, 9], [781, 10, 9], [1193, 10, 9], [1777, 10, 9], [2699, 10, 9], [4111, 10, 9]], // swarm
    ]
    const b0 = new Float64Array(MN), b1 = new Float64Array(MN), b2 = new Float64Array(MN), a1 = new Float64Array(MN), a2 = new Float64Array(MN)
    const z = new Float64Array(MN * 4)
    const nf = new Float64Array(MN), ng = new Float64Array(MN), nq = new Float64Array(MN)
    let nn = 7
    const coef = (k: number, f: number, db: number, q: number) => {
      const A = Math.pow(10, db / 40), w = 2 * Math.PI * Math.min(f, K.SR * 0.45) / K.SR, al = Math.sin(w) / (2 * q), cw = Math.cos(w), a0 = 1 + al / A
      b0[k] = (1 + al * A) / a0; b1[k] = (-2 * cw) / a0; b2[k] = (1 - al * A) / a0; a1[k] = (-2 * cw) / a0; a2[k] = (1 - al / A) / a0
    }
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], out = io2.outs[0]
      const pa = PR[Math.round(p[X.pa])] || PR[0], pb = PR[Math.round(p[X.pb])] || PR[0]
      const mo = Math.min(1, Math.max(0, p[X.morph] + (io2.con[1] ? io2.ins[1].L[0][0] / 10 : 0)))
      const sh = Math.pow(2, Math.max(-2, Math.min(2, p[X.shift] + (io2.con[2] ? io2.ins[2].L[0][0] : 0))))
      const pq = Math.pow(4, p[X.pinch]), sp = Math.pow(2, p[X.spread]), scl = p[X.scale], bite = 1 + 1.5 * p[X.bite], tilt = p[X.tilt]
      const rake = Math.min(1, Math.max(0, p[X.rake] + (io2.con[3] ? io2.ins[3].L[0][0] / 10 : 0)))
      let lc = 0
      for (let k = 0; k < 7; k++) {
        const A = pa[k], B = pb[k]
        nf[k] = Math.exp(Math.log(A[0]) * (1 - mo) + Math.log(B[0]) * mo); ng[k] = A[1] * (1 - mo) + B[1] * mo; nq[k] = Math.exp(Math.log(A[2]) * (1 - mo) + Math.log(B[2]) * mo)
        lc += Math.log(nf[k])
      }
      const cen = Math.exp(lc / 7)
      for (let k = 0; k < 7; k++) {
        let f = cen * Math.pow(nf[k] / cen, sp) * sh
        if (rake > 0) { const h = nf[0] * sh * (k + 1); f = Math.exp(Math.log(f) * (1 - rake) + Math.log(h) * rake) }
        nf[k] = f; ng[k] = ng[k] * scl * bite; nq[k] = nq[k] * pq
      }
      nn = 7 + Math.round(25 * rake)
      for (let j = 7; j < nn; j++) { nf[j] = nf[0] * (j + 1); ng[j] = 9 * rake * bite; nq[j] = 12 * pq }
      for (let k = 0; k < nn; k++) { const g = ng[k] + (tilt > 0 ? tilt * Math.max(0, Math.log2(nf[k] / 20)) / 10 : 0); coef(k, nf[k], Math.max(-40, Math.min(30, g)), Math.max(0.1, Math.min(60, nq[k]))) }
      out.n = 1; out.st = true
      const mix = p[X.mix]
      for (let s = 0; s < 2; s++) {
        const o = s ? out.R[0] : out.L[0]
        for (let i = 0; i < n; i++) {
          let v = 0; for (let c = 0; c < x.n; c++) v += s ? x.R[c][i] : x.L[c][i]
          const dry = v
          for (let k = 0; k < nn; k++) {
            const zi = (k * 2 + s) * 2
            const y = b0[k] * v + z[zi]
            z[zi] = b1[k] * v - a1[k] * y + z[zi + 1]
            z[zi + 1] = b2[k] * v - a2[k] * y
            v = y
          }
          o[i] = dry * (1 - mix) + v * mix
        }
      }
    }
  }
}
