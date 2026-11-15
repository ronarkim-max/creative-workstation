// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — brin(여덟 채널 스트립). 바깥을 가져오지 않음. 채널마다(8개 동시) HP(켜면) → 로우 셸프 → 벨 → 하이 셸프 → LP(켜면) → 컴프 → 팬 → trim.
 * 필터 = RBJ 쿡북 바이쿼드(직접형 II 전치), 값은 구간마다 한 번 다시 셈. 컴프: 좌우 큰 쪽 피크 → dB 문턱·비율 → 어택/릴리즈로 부드럽게 · 메이크업 =
 * 문턱이 −12dB 아래일 때 (−12 − 문턱)·(1 − 1/비율)/2 dB(추정) · 0dBFS = 5V(추정 — 출력 미터 5V 약속). 팬 = ±45° 등전력(cos/sin).
 * gr 출력 = 줄인 dB × 0.5V(0..7V = 0..14dB, 추정). 폴리 입력은 채널을 합침.
 */
/* eslint-disable */
// oxlint-disable
export function brinImpl(K: any) {
  return (io: any) => {
    const F = 5, ON = new Uint8Array(F), V = new Float64Array(2), ST = new Float64Array(8 * 2 * F * 2), CO = new Float64Array(8 * F * 5), ENV = new Float64Array(8), GR = new Float64Array(8)
    const ix = io.ix
    const id = (n: string, k: number) => ix[n + k]
    const biq = (o: number, type: number, f: number, gDb: number, q: number) => {
      const w = (2 * Math.PI * K.clamp(f, 5, K.SR * 0.45)) / K.SR, cw = Math.cos(w), sw = Math.sin(w), A = Math.pow(10, gDb / 40)
      let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0
      if (type === 0) { const al = sw / (2 * 0.7071); b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al } // HP
      else if (type === 4) { const al = sw / (2 * 0.7071); b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al } // LP
      else if (type === 2) { const al = sw / (2 * q); b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A } // 벨
      else { const al = (sw / 2) * Math.SQRT2, sa = 2 * Math.sqrt(A) * al; if (type === 1) { b0 = A * (A + 1 - (A - 1) * cw + sa); b1 = 2 * A * (A - 1 - (A + 1) * cw); b2 = A * (A + 1 - (A - 1) * cw - sa); a0 = A + 1 + (A - 1) * cw + sa; a1 = -2 * (A - 1 + (A + 1) * cw); a2 = A + 1 + (A - 1) * cw - sa } else { b0 = A * (A + 1 + (A - 1) * cw + sa); b1 = -2 * A * (A - 1 + (A + 1) * cw); b2 = A * (A + 1 + (A - 1) * cw - sa); a0 = A + 1 - (A - 1) * cw + sa; a1 = 2 * (A - 1 - (A + 1) * cw); a2 = A + 1 - (A - 1) * cw - sa } }
      CO[o] = b0 / a0; CO[o + 1] = b1 / a0; CO[o + 2] = b2 / a0; CO[o + 3] = a1 / a0; CO[o + 4] = a2 / a0
    }
    return (io2: any, n: number) => {
      const p = io2.p
      for (let k = 1; k <= 8; k++) {
        const c = k - 1, x = io2.ins[c], o = io2.outs[c], gro = io2.outs[8 + c]
        o.n = 1; o.st = true; gro.n = 1; gro.st = false
        ON[0] = p[id('hpo', k)] > 0.5 ? 1 : 0; ON[1] = Math.abs(p[id('lsg', k)]) > 1e-6 ? 1 : 0; ON[2] = Math.abs(p[id('bg', k)]) > 1e-6 ? 1 : 0; ON[3] = Math.abs(p[id('hsg', k)]) > 1e-6 ? 1 : 0; ON[4] = p[id('lpo', k)] > 0.5 ? 1 : 0
        biq((c * F + 0) * 5, 0, p[id('hp', k)], 0, 0.7071); biq((c * F + 1) * 5, 1, p[id('lsf', k)], p[id('lsg', k)], 0.7071); biq((c * F + 2) * 5, 2, p[id('bf', k)], p[id('bg', k)], p[id('bq', k)]); biq((c * F + 3) * 5, 3, p[id('hsf', k)], p[id('hsg', k)], 0.7071); biq((c * F + 4) * 5, 4, p[id('lp', k)], 0, 0.7071)
        const thr = p[id('ct', k)], ratio = p[id('cr', k)], atk = Math.exp(-1 / Math.max(1, p[id('ca', k)] * 0.001 * K.SR)), rel = Math.exp(-1 / Math.max(1, p[id('cl', k)] * 0.001 * K.SR))
        const mk = thr < -12 ? ((-12 - thr) * (1 - 1 / ratio)) / 2 : 0
        const pan = (p[id('pn', k)] / 45) * (Math.PI / 4) + Math.PI / 4, gl = Math.cos(pan) * Math.SQRT2, gr = Math.sin(pan) * Math.SQRT2
        const trim = Math.pow(10, p[id('tr', k)] / 20)
        for (let i = 0; i < n; i++) {
          let l = 0, r = 0
          for (let q = 0; q < x.n; q++) { l += x.L[q][i]; r += x.R[q][i] }
          V[0] = l; V[1] = r
          for (let s = 0; s < 2; s++) {
            let y = V[s]
            for (let f = 0; f < F; f++) {
              if (!ON[f]) continue
              const co = (c * F + f) * 5, so = ((c * 2 + s) * F + f) * 2
              const out = CO[co] * y + ST[so]; ST[so] = CO[co + 1] * y - CO[co + 3] * out + ST[so + 1]; ST[so + 1] = CO[co + 2] * y - CO[co + 4] * out; y = out
            }
            V[s] = y
          }
          // 컴프: 피크(5V = 0dBFS) → 목표 줄임 dB → 어택/릴리즈
          const lev = Math.max(Math.abs(V[0]), Math.abs(V[1])) / 5, db = lev > 1e-9 ? 20 * Math.log10(lev) : -200
          const want = db > thr ? (db - thr) * (1 - 1 / ratio) : 0
          ENV[c] = want > ENV[c] ? want + (ENV[c] - want) * atk : want + (ENV[c] - want) * rel
          GR[c] = ENV[c]
          const g = Math.pow(10, (mk - ENV[c]) / 20) * trim
          o.L[0][i] = V[0] * g * gl; o.R[0][i] = V[1] * g * gr
          gro.L[0][i] = Math.min(14, ENV[c]) * 0.5
        }
        gro.R[0].set(gro.L[0].subarray(0, n))
      }
    }
  }
}
