// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — scie(톱니 떼). 바깥을 가져오지 않음. 근거: model/music-rack-defs-b.ts src */
/* eslint-disable */
// oxlint-disable
export function scieImpl(K: any) {
  return (io: any) => {
    const MAXV = 16, ph = new Float64Array(K.MAXCH * MAXV), subPh = new Float64Array(K.MAXCH), subLp = new Float64Array(K.MAXCH), drPh = new Float64Array(MAXV)
    const rnd = K.seeded(io.seed)
    for (let i = 0; i < ph.length; i++) ph[i] = rnd()
    for (let v = 0; v < MAXV; v++) drPh[v] = rnd()
    const X = io.ix, DRIFT = [0, 2, 5, 9, 16]
    return (io2: any, n: number) => {
      const p = io2.p, vo = io2.ins[0], vcv = io2.ins[1], out = io2.outs[0]
      const ch = io2.con[0] ? vo.n : 1
      out.n = ch; out.st = true
      const bl = X.aa !== undefined && Math.round(p[X.aa]) ? K.blep4 : K.blep // 'aa' 1 = 4차 B-spline · 0 = 예전 2차
      const width = p[X.width], blend = p[X.blend], sub = p[X.sub], det = p[X.detune], drift = DRIFT[Math.round(p[X.drift])] || 0
      const extra = io2.con[1] ? Math.round(K.clamp(vcv.L[0][0], 0, 10) * 1.5) : 0 // 10V가 15개 더함
      const nv = K.clamp(Math.round(p[X.voices]) + extra, 1, MAXV)
      const mid = (nv - 1) / 2
      // 보이스별 디튠(센트, 균등 분포 — 추정)·팬·이득. 가운데(홀수일 때 한가운데) 대 옆 = blend
      const norm = 1 / Math.sqrt(nv) // 1..16 보이스 레벨을 3dB 안으로
      for (let c = 0; c < ch; c++) {
        const L = out.L[c], R = out.R[c], vl = vo.L[vo.n === 1 ? 0 : Math.min(c, vo.n - 1)]
        for (let i = 0; i < n; i++) {
          const base = 261.6256 * Math.pow(2, p[X.tune] / 12 + (io2.con[0] ? vl[i] : 0))
          let l = 0, r = 0
          for (let v = 0; v < nv; v++) {
            const off = nv === 1 ? 0 : (v - mid) / mid // −1..1
            let cents = off * det
            if (drift) { drPh[v] += (0.07 + v * 0.013) / K.SR; cents += drift * Math.sin(K.TAU * drPh[v]) }
            const f = Math.min(base * Math.pow(2, cents / 1200), K.SR * 0.45), dt = f / K.SR, k = c * MAXV + v
            let t = ph[k] + dt; if (t >= 1) t -= 1; ph[k] = t
            const y = 2 * t - 1 - bl(t, dt)
            const centre = nv % 2 === 1 && v === mid
            const g = centre ? 1 - blend * 0.5 : 0.5 + blend * 0.5
            const pan = off * width // −1..1
            l += y * g * Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2
            r += y * g * Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2
          }
          let s = 0
          if (sub > 0) { const dt = Math.min(base / 2, K.SR * 0.45) / K.SR; let t = subPh[c] + dt; if (t >= 1) t -= 1; subPh[c] = t; const raw = 2 * t - 1 - bl(t, dt); subLp[c] += (raw - subLp[c]) * Math.min(1, dt * 8); s = subLp[c] * sub * 1.4 } // 둥근 톱니(저역 통과) 모노
          L[i] = 5 * Math.tanh((l * norm + s) * 0.9); R[i] = 5 * Math.tanh((r * norm + s) * 0.9)
        }
      }
    }
  }
}
