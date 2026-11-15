// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — qmod(열여섯 조절기). 바깥을 가져오지 않음. 근거: 매뉴얼 qmod 절 · defs src.
 * 행 k 속도 = 전역 rate × r k. 열 a·b마다 방식(ma·mb)·파형(wa·wb), 칸마다 범위 lo..hi.
 * 방식: smo 주기마다 새 목표로 코사인 보간 · lfo 파형 7개 · s+h 주기마다 새 값(계단) · trg 주기 시작에 1ms 0/5V · gat 반 주기 0/5V · tsh trig 입력 상승마다 새 값.
 * trig 입력 상승 모서리 = 모든 칸 위상 0(매뉴얼 "each edge restarts all slots"). 랜덤 = io.seed 시드(같은 작품 = 같은 출력).
 * 추정: 같은 행 b는 a보다 1/4주기 늦은 위상 · peaks = |sin|, valleys = 1−|sin| · trg·gat는 범위 대신 0/5V(매뉴얼 0..5V) · 칸 메뉴의 감쇠·오프셋·slew·smoothness는 미구현(케이블 조작으로).
 */
/* eslint-disable */
// oxlint-disable
export function qmodImpl(K: any) {
  return (io: any) => {
    const RATE = io.ix.rate, MA = io.ix.ma, MB = io.ix.mb, WA = io.ix.wa, WB = io.ix.wb
    const R: number[] = [], LO: number[] = [], HI: number[] = []
    for (let k = 1; k <= 8; k++) R.push(io.ix['r' + k])
    for (let col = 0; col < 2; col++) for (let k = 1; k <= 8; k++) { LO.push(io.ix[(col ? 'blo' : 'alo') + k]); HI.push(io.ix[(col ? 'bhi' : 'ahi') + k]) }
    const rnd = K.seeded(io.seed)
    // 칸 s = col*8 + row
    const ph = new Float64Array(16), prev = new Float64Array(16), next = new Float64Array(16), held = new Float64Array(16)
    for (let s = 0; s < 16; s++) { ph[s] = s >= 8 ? 0.75 : 0; prev[s] = rnd(); next[s] = rnd(); held[s] = rnd() }
    let armT = 1
    const wave = (t: number, w: number) => {
      switch (w) {
        case 0: return 0.5 + 0.5 * Math.sin(K.TAU * t)
        case 1: return t < 0.5 ? 2 * t : 2 - 2 * t
        case 2: return t < 0.5 ? 1 : 0
        case 3: return t
        case 4: return 1 - t
        case 5: return Math.abs(Math.sin(Math.PI * t))
        default: return 1 - Math.abs(Math.sin(Math.PI * t))
      }
    }
    return (io2: any, n: number) => {
      const p = io2.p, outs = io2.outs, tin = io2.ins[0], hasT = io2.con[0]
      for (let s = 0; s < 16; s++) { outs[s].n = 1; outs[s].st = false }
      const g = p[RATE]
      for (let i = 0; i < n; i++) {
        let tsh = false
        if (hasT) { const x = tin.L[0][i]; if (armT && x > 1) { armT = 0; tsh = true; for (let s = 0; s < 16; s++) ph[s] = s >= 8 ? 0.75 : 0 } else if (!armT && x < 0.1) armT = 1 }
        for (let s = 0; s < 16; s++) {
          const col = s >= 8 ? 1 : 0, row = s & 7
          const mode = Math.round(p[col ? MB : MA]), w = Math.round(p[col ? WB : WA])
          const dt = (g * p[R[row]]) / K.SR
          let t = ph[s] + dt, wrapped = false
          if (t >= 1) { t -= Math.floor(t); wrapped = true }
          ph[s] = t
          if (wrapped) { prev[s] = next[s]; next[s] = rnd(); if (mode !== 5) held[s] = rnd() }
          if (mode === 5 && tsh) held[s] = rnd()
          const lo = p[LO[s]], hi = p[HI[s]]
          let y = 0
          if (mode === 0) { const u = 0.5 - 0.5 * Math.cos(Math.PI * t); y = lo + (prev[s] + (next[s] - prev[s]) * u) * (hi - lo) }
          else if (mode === 1) y = lo + wave(t, w) * (hi - lo)
          else if (mode === 2 || mode === 5) y = lo + held[s] * (hi - lo)
          else if (mode === 3) y = t * (1 / Math.max(dt, 1e-12)) < 0.001 * K.SR ? 5 : 0 // 주기 시작 1ms
          else y = t < 0.5 ? 5 : 0
          outs[s].L[0][i] = y
        }
      }
      for (let s = 0; s < 16; s++) outs[s].R[0].set(outs[s].L[0].subarray(0, n))
    }
  }
}
