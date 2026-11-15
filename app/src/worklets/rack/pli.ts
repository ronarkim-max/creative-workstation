// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — pli(접힘). 단계마다 1차 ADAA(앨리어싱 줄이기). 곡선 tanh(x + b) − tanh(b)(b = bias·0.6 천장 비) — b ≠ 0이면 비대칭(짝수 고조파). 단계를 이어 거침(소수 단계는 섞음). 바깥을 가져오지 않음 */
/* eslint-disable */
// oxlint-disable
export function pliImpl(K: any) {
  return (io: any) => {
    const X = io.ix, rnd = K.seeded(io.seed), dc = new Float64Array(2), dcx = new Float64Array(2)
    // 1차 ADAA(MUSIC-PRO 7): 단계마다 이전 입력(sx) — 곡선 f(v) = tanh(v + b) − tanh(b)의 원시함수 F(v) = ln cosh(v + b) − v·tanh(b).
    // b가 표본마다 바뀔 수 있어 F(이전)도 지금 b로 다시 계산(나눗셈 앞뒤가 같은 곡선). |Δ| < 1e-5면 중간점 f. 단계마다 약 0.5샘플 지연.
    // 출처: Parker·Zavalishin·Le Bivic DAFx 2016, J. Chowdhury CCRMA ADAA 노트북. 소수 단계 섞기는 입력도 반 샘플 늦춘 것(vh)과 섞어 위상을 맞춤.
    const sx = new Float64Array(2 * 17), vp = new Float64Array(2)
    const lnc = (x: number) => { const a = Math.abs(x); return a + Math.log1p(Math.exp(-2 * a)) - Math.LN2 }
    const stage = (k: number, v: number, b: number, tb: number) => {
      const x1 = sx[k], d = v - x1
      sx[k] = v
      if (Math.abs(d) < 1e-5) return Math.tanh(0.5 * (v + x1) + b) - tb
      return (lnc(v + b) - v * tb - (lnc(x1 + b) - x1 * tb)) / d
    }
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], bcv = io2.ins[1], out = io2.outs[0]
      out.n = 1; out.st = true
      const gain = Math.pow(10, (1 + 39 * p[X.drive]) / 20), stages = p[X.stages], whole = Math.floor(stages), frac = stages - whole
      const noise = p[X.noise] * p[X.noise] * 5 * Math.pow(10, -12 / 20), mix = p[X.mix]
      for (let i = 0; i < n; i++) {
        const bias0 = K.clamp(p[X.bias] + (io2.con[1] ? bcv.L[0][i] / 5 : 0), -1, 1)
        for (let side = 0; side < 2; side++) {
          let xin = 0; for (let c = 0; c < x.n; c++) xin += side ? x.R[c][i] : x.L[c][i]
          const b = (side === 1 ? bias0 * (1 - 2 * p[X.spread]) : bias0) * 0.6
          let v = (xin / 5) * gain + (noise ? (rnd() * 2 - 1) * noise / 5 : 0)
          const tb = Math.tanh(b), base = side * 17
          for (let s = 0; s < whole; s++) v = stage(base + s, v, b, tb)
          if (frac > 0) { const vh = 0.5 * (v + vp[side]); vp[side] = v; const nx = stage(base + 16, v, b, tb); v = vh + (nx - vh) * frac }
          // 직류 제거(비대칭이 만든 치우침) — 1차 고역 통과 약 10Hz
          const y0 = v * 5
          const hp = y0 - dcx[side] + 0.9987 * dc[side]; dcx[side] = y0; dc[side] = hp
          const wet = K.clamp(hp, -5, 5) // 5V 천장 클리퍼
          const y = xin * (1 - mix) + wet * mix
          if (side) out.R[0][i] = y; else out.L[0][i] = y
        }
      }
    }
  }
}
