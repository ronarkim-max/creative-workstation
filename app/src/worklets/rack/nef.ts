// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — nef(배 안 잔향). 초기 반사 = 갈래 지연 8개(7~79ms, 추정) · 후기 = 8선 FDN(하우스홀더 섞기, 선마다 T60 이득, 감쇠 필터) · 확산 올패스 2단 · freeze = 입력을 막고 고리 이득 1. 바깥을 가져오지 않음 */
/* eslint-disable */
// oxlint-disable
export function nefImpl(K: any) {
  return (io: any) => {
    const X = io.ix
    const sc = K.SR / 48000
    const LENS = [1153, 1409, 1693, 1987, 2311, 2633, 2969, 3307].map((v) => Math.round(v * sc))
    const lines = LENS.map((L) => new Float32Array(L + 64)), idx = new Int32Array(8), damp = new Float64Array(8)
    const ER = [7, 13, 19, 27, 37, 47, 61, 79].map((ms) => Math.round(ms * K.SR / 1000)), ERG = [0.9, -0.8, 0.7, -0.62, 0.55, -0.48, 0.42, -0.37]
    const eLen = Math.ceil(K.SR * 0.085) + 2, eb = [new Float32Array(eLen), new Float32Array(eLen)]
    let ew = 0
    const apL = [Math.round(142 * sc), Math.round(379 * sc)], ap = [new Float32Array(apL[0] + 1), new Float32Array(apL[1] + 1)], apI = new Int32Array(2)
    let ph = 0
    const o = new Float64Array(8), gains = new Float64Array(8)
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], fz = io2.ins[1], tcv = io2.ins[2], out = io2.outs[0]
      out.n = 1; out.st = true
      const T = p[X.time] * (io2.con[2] ? Math.pow(2, tcv.L[0][0]) : 1)
      const frozen = p[X.frz] > 0.5 || (io2.con[1] && fz.L[0][0] > 1)
      const dK = 1 - Math.exp(-K.TAU * p[X.colour] * 5 / K.SR)
      for (let l = 0; l < 8; l++) gains[l] = frozen ? 1 : Math.pow(10, (-3 * LENS[l]) / (T * K.SR))
      const dif = p[X.texture] * 0.7, early = p[X.early], mix = p[X.mix], modRate = p[X.mod]
      for (let i = 0; i < n; i++) {
        let xl = 0, xr = 0; for (let c = 0; c < x.n; c++) { xl += x.L[c][i]; xr += x.R[c][i] }
        if (frozen) { xl = 0; xr = 0 }
        eb[0][ew] = xl; eb[1][ew] = xr
        let el = 0, er = 0
        for (let t = 0; t < 8; t++) { const j = (ew - ER[t] + eLen) % eLen; if (t % 2) er += eb[1][j] * ERG[t]; else el += eb[0][j] * ERG[t] }
        ew = (ew + 1) % eLen
        // 확산: 올패스 2단(초기 반사를 퍼뜨려 후기 그물로)
        let d = (el + er) * 0.5
        for (let a = 0; a < 2; a++) { const b = ap[a], L = apL[a], j = apI[a]; const v = b[j]; const y = -dif * d + v; b[j] = d + dif * y; apI[a] = (j + 1) % L; d = y }
        ph += modRate / K.SR; if (ph >= 1) ph -= 1
        // 후기: 선 끝 읽기(약간 흔들림) → 하우스홀더 섞기 → 감쇠 → 다시 씀
        let sum = 0
        for (let l = 0; l < 8; l++) {
          const L = LENS[l], wob = Math.sin(K.TAU * (ph + l / 8)) * 6 * sc
          const pos = idx[l] - L + wob, i0 = Math.floor(pos), f = pos - i0, buf = lines[l], BL = buf.length
          const a0 = buf[((i0 % BL) + BL) % BL], a1 = buf[(((i0 + 1) % BL) + BL) % BL]
          o[l] = a0 + (a1 - a0) * f; sum += o[l]
        }
        const h = (2 / 8) * sum
        for (let l = 0; l < 8; l++) {
          let v = (o[l] - h) * gains[l]
          if (!frozen) { damp[l] += (v - damp[l]) * dK; v = damp[l] }
          const buf = lines[l]; buf[idx[l]] = v + d * 0.35; idx[l] = (idx[l] + 1) % buf.length
        }
        let wl = 0, wr = 0
        for (let l = 0; l < 8; l++) { if (l % 2) wr += o[l]; else wl += o[l] }
        wl = wl * 0.35 + el * early; wr = wr * 0.35 + er * early
        out.L[0][i] = xl * (1 - mix) + wl * mix; out.R[0][i] = xr * (1 - mix) + wr * mix
      }
    }
  }
}
