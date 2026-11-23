// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — ruban(버킷 메아리). BBD 단수 N(추정 4096): 클록 = N / (2·지연), 대역 = 클록 / 4(추정) → 지연을 늘리면 클록이 느려져 어두워짐. 바깥을 가져오지 않음 */
/* eslint-disable */
// oxlint-disable
export function rubanImpl(K: any) {
  return (io: any) => {
    const len = Math.ceil(K.SR * 0.95) + 4, buf = [new Float32Array(len), new Float32Array(len)]
    let w = 0, cur = -1, clkPrev = 0, clkLast = -1, clkDelay = 0, t = 0
    const lp = new Float64Array(8)
    const X = io.ix, N = 4096
    const read = (b: Float32Array, d: number) => { const pos = w - d; const i0 = Math.floor(pos); const f = pos - i0; const a = b[(i0 + len * 4) % len], c = b[(i0 + 1 + len * 4) % len]; return a + (c - a) * f }
    const sat = (v: number, drive: number) => (drive > 0 ? 5 * Math.tanh(v * (1 + drive * 2) / 5) / (1 + drive * 2) * (1 + drive) : v) // 블록마다 클로저를 만들지 않음
    return (io2: any, n: number) => {
      const p = io2.p, x = io2.ins[0], clk = io2.ins[1], out = io2.outs[0]
      out.n = 1; out.st = true
      const fb = p[X.fb], spread = p[X.spread], width = p[X.width], mix = p[X.mix], pp = p[X.pp] > 0.5, inst = p[X.inst] > 0.5, drive = p[X.drive]
      for (let i = 0; i < n; i++) {
        t++
        // 클록 단자: 상승 모서리 사이 간격이 지연을 씀(매뉴얼 "writes the delay knob")
        if (io2.con[1]) { const v = clk.L[0][i]; if (v > 1 && clkPrev <= 1) { if (clkLast >= 0) clkDelay = Math.min(0.9, (t - clkLast) / K.SR); clkLast = t } clkPrev = v }
        const target = io2.con[1] && clkDelay > 0 ? clkDelay : p[X.delay] / 1000
        cur = cur < 0 ? target : cur + (target - cur) * 0.0005 // 지연이 바뀌면 테이프처럼 미끄러짐
        let d = cur
        if (inst) d *= 1 + 0.0015 * Math.sin(K.TAU * 0.5 * t / K.SR) + 0.0004 * Math.sin(K.TAU * 5.5 * t / K.SR)
        const dS = K.clamp(d * K.SR, 1, len - 3)
        const bw = Math.min(K.SR * 0.45, N / (2 * d) / 4)
        const k = 1 - Math.exp(-K.TAU * bw / K.SR)
        let xl = 0, xr = 0; for (let c = 0; c < x.n; c++) { xl += x.L[c][i]; xr += x.R[c][i] }
        // 머리 4개: spread 0 = 모두 끝(지연 그대로), 1 = d/4·d/2·3d/4·d(추정)
        let wl = 0, wr = 0
        for (let h = 0; h < 4; h++) {
          const frac = 1 - spread * (3 - h) / 4
          const hl = read(buf[0], dS * frac), hr = read(buf[1], dS * frac)
          const pan = (h / 3 * 2 - 1) * width
          const gl = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2, gr = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2
          wl += (hl * gl) / 4; wr += (hr * gr) / 4
        }
        // 대역 제한(BBD 앞 저역 통과 2단)은 줄에 들어갈 때 — 반복마다 다시 걸러 어두워짐
        const endL = read(buf[0], dS), endR = read(buf[1], dS)
        // 핑퐁: 입력은 (L+R)로 왼쪽 줄에 들어가고 되먹임이 좌우를 엇갈림(추정)
        const inL = (pp ? xl + xr : xl) + sat((pp ? endR : endL) * fb, drive), inR = (pp ? 0 : xr) + sat((pp ? endL : endR) * fb, drive)
        lp[0] += (inL - lp[0]) * k; lp[1] += (lp[0] - lp[1]) * k; lp[2] += (inR - lp[2]) * k; lp[3] += (lp[2] - lp[3]) * k
        buf[0][w] = lp[1]; buf[1][w] = lp[3]
        out.L[0][i] = xl * (1 - mix) + wl * mix; out.R[0][i] = xr * (1 - mix) + wr * mix
        w = (w + 1) % len
      }
    }
  }
}
