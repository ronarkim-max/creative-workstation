// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — qmod+(열여섯 조절기+, 혼자 쓸 때). 바깥을 가져오지 않음. 근거: 매뉴얼 qmod+ 절 · qmod 방식 · defs src.
 * 칸 i(a1..a8 = 0..7, b1..b8 = 8..15) 속도 = stagger면 rate/(1+spread)^i(앞 칸보다 느림, 추정 식) · 아니면 rate. 방식·파형은 열마다, 범위는 열마다(추정).
 * 방식은 qmod와 같음(smo·lfo·s+h·trg 1ms 0/5V·gat 반 주기 0/5V·tsh). trig 입력 상승 = 모든 칸 위상 0. 랜덤 = io.seed 시드.
 * 미구현: qmod와 붙었을 때 행 배율·공유 제어.
 */
/* eslint-disable */
// oxlint-disable
export function qmodpImpl(K: any) {
  return (io: any) => {
    const ix = io.ix, rnd = K.seeded(io.seed)
    const ph = new Float64Array(16), prev = new Float64Array(16), next = new Float64Array(16), held = new Float64Array(16)
    for (let s = 0; s < 16; s++) { prev[s] = rnd(); next[s] = rnd(); held[s] = rnd() }
    let arm = 1
    const wave = (t: number, w: number) => w === 0 ? 0.5 + 0.5 * Math.sin(K.TAU * t) : w === 1 ? (t < 0.5 ? 2 * t : 2 - 2 * t) : w === 2 ? (t < 0.5 ? 1 : 0) : w === 3 ? t : w === 4 ? 1 - t : w === 5 ? Math.abs(Math.sin(Math.PI * t)) : 1 - Math.abs(Math.sin(Math.PI * t))
    return (io2: any, n: number) => {
      const p = io2.p, outs = io2.outs, tin = io2.ins[0], hasT = io2.con[0]
      for (const o of outs) { o.n = 1; o.st = false }
      const g = p[ix.rate], stg = p[ix.stg] > 0.5, spr = p[ix.spr]
      for (let i = 0; i < n; i++) {
        let tsh = false
        if (hasT) { const x = tin.L[0][i]; if (arm && x > 1) { arm = 0; tsh = true; ph.fill(0) } else if (!arm && x < 0.1) arm = 1 }
        for (let s = 0; s < 16; s++) {
          const col = s >= 8 ? 1 : 0, mode = Math.round(p[col ? ix.mb : ix.ma]), w = Math.round(p[col ? ix.wb : ix.wa])
          const dt = (stg ? g / Math.pow(1 + spr, s) : g) / K.SR
          let t = ph[s] + dt, wr = false
          if (t >= 1) { t -= Math.floor(t); wr = true }
          ph[s] = t
          if (wr) { prev[s] = next[s]; next[s] = rnd(); if (mode !== 5) held[s] = rnd() }
          if (mode === 5 && tsh) held[s] = rnd()
          const lo = p[col ? ix.blo : ix.alo], hi = p[col ? ix.bhi : ix.ahi]
          let y
          if (mode === 0) { const u = 0.5 - 0.5 * Math.cos(Math.PI * t); y = lo + (prev[s] + (next[s] - prev[s]) * u) * (hi - lo) }
          else if (mode === 1) y = lo + wave(t, w) * (hi - lo)
          else if (mode === 2 || mode === 5) y = lo + held[s] * (hi - lo)
          else if (mode === 3) y = t / Math.max(dt, 1e-12) < 0.001 * K.SR ? 5 : 0
          else y = t < 0.5 ? 5 : 0
          outs[s].L[0][i] = y
        }
      }
      for (const o of outs) o.R[0].set(o.L[0].subarray(0, n))
    }
  }
}
