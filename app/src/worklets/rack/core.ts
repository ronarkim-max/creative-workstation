// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — 경계·보조(keys · out · adsr · svf · mixer). 함수마다 **바깥을 가져오지 않음**(처리기에 글로 실림).
 * 모양: impl(K) → create(io) → process(io, n). io.ins/outs = 신호(채널 n · L/R), io.p = 값(정의 순서), io.ix[이름] = 값 번호,
 * io.inIx/outIx[단자] = 단자 번호, io.con[i] = 그 입력이 케이블·버스로 무엇을 받는지, io.bus = 트랜스포트, io.voices = 노트 버스 보이스.
 */
/* eslint-disable */
// oxlint-disable

export function keysImpl(K: any) {
  return (io: any) => (io2: any, n: number) => {
    const o = io2.outs, V = io2.voices, tr = io2.bus
    const gate = o[0], vo = o[1], vel = o[2], trig = o[3], clk = o[4], ph = o[5]
    const nv = io2.nv || 1
    gate.n = vo.n = vel.n = trig.n = nv; gate.st = vo.st = vel.st = trig.st = false
    for (let c = 0; c < nv; c++) {
      const v = V[c]
      gate.L[c].fill(v.gate ? 10 : 0, 0, n); vo.L[c].fill((v.pitch - 60) / 12, 0, n); vel.L[c].fill(v.vel * 10, 0, n)
      trig.L[c].fill(0, 0, n); if (v.trig) trig.L[c][0] = 10
      gate.R[c].set(gate.L[c].subarray(0, n)); vo.R[c].set(vo.L[c].subarray(0, n)); vel.R[c].set(vel.L[c].subarray(0, n)); trig.R[c].set(trig.L[c].subarray(0, n))
    }
    clk.n = ph.n = 1; clk.st = ph.st = false
    for (let i = 0; i < n; i++) { const b = tr.beat0 + i * tr.dBeat; const q = b * 4; clk.L[0][i] = q - Math.floor(q) < 0.5 ? 10 : 0; const bar = b / 4; ph.L[0][i] = (bar - Math.floor(bar)) * 10 }
    clk.R[0].set(clk.L[0].subarray(0, n)); ph.R[0].set(ph.L[0].subarray(0, n))
    void io
  }
}

export function outImpl(_K: any) { return (_io: any) => (_io2: any, _n: number) => { /* 실행기가 입력을 읽어 트랙으로 보냄 */ } }

export function adsrImpl(K: any) {
  return (io: any) => {
    const st = Array.from({ length: K.MAXCH }, () => ({ stage: 0, v: 0, on: false }))
    const A = io.ix.a, D = io.ix.d, S = io.ix.s, R = io.ix.r
    return (io2: any, n: number) => {
      const g = io2.ins[0], out = io2.outs[0], p = io2.p
      const a = 1 / Math.max(1, p[A] * K.SR), dk = Math.exp(-1 / Math.max(1, p[D] * K.SR * 0.3)), s = p[S], rk = Math.exp(-1 / Math.max(1, p[R] * K.SR * 0.3))
      out.n = g.n; out.st = false
      for (let c = 0; c < g.n; c++) {
        const e = st[c], gl = g.L[c], ol = out.L[c]
        for (let i = 0; i < n; i++) {
          const x = gl[i]
          // 게이트 1V 위 켬 · 0.1V 아래 끔 · 사이는 그대로(히스테리시스)
          if (!e.on && x > 1) { e.on = true; e.stage = 1 } else if (e.on && x < 0.1) { e.on = false; e.stage = 4 }
          if (e.stage === 1) { e.v += a; if (e.v >= 1) { e.v = 1; e.stage = 2 } }
          else if (e.stage === 2) { e.v = s + (e.v - s) * dk; if (Math.abs(e.v - s) < 1e-5) { e.v = s; e.stage = 3 } }
          else if (e.stage === 3) e.v = s
          else if (e.stage === 4) { e.v *= rk; if (e.v < 1e-6) { e.v = 0; e.stage = 0 } }
          ol[i] = e.v * 10
        }
        out.R[c].set(ol.subarray(0, n))
      }
    }
  }
}

export function svfImpl(K: any) {
  return (io: any) => {
    const z = new Float64Array(K.MAXCH * 4)
    const CUT = io.ix.cut, RES = io.ix.res, FM = io.ix.fm
    return (io2: any, n: number) => {
      const x = io2.ins[0], fm = io2.ins[1], lp = io2.outs[0], bp = io2.outs[1], hp = io2.outs[2], p = io2.p
      const ch = Math.max(x.n, io2.con[1] ? fm.n : 1)
      lp.n = bp.n = hp.n = ch; lp.st = bp.st = hp.st = true
      const k = 2 - 2 * p[RES]
      for (let c = 0; c < ch; c++) {
        const xc = x.n === 1 ? 0 : c, fc = fm.n === 1 ? 0 : c
        for (let side = 0; side < 2; side++) {
          const xi = side ? x.R[xc] : x.L[xc], fmi = fm.L[fc]
          const lo = side ? lp.R[c] : lp.L[c], bo = side ? bp.R[c] : bp.L[c], ho = side ? hp.R[c] : hp.L[c]
          const zi = (c * 2 + side) * 2
          let s1 = z[zi], s2 = z[zi + 1]
          let lastF = -1, g = 0, a1 = 0, a2 = 0, a3 = 0
          for (let i = 0; i < n; i++) {
            const f = K.clamp(p[CUT] * Math.pow(2, (io2.con[1] ? fmi[i] : 0) * p[FM]), 10, K.SR * 0.45)
            if (f !== lastF) { g = Math.tan((Math.PI * f) / K.SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; lastF = f }
            const v0 = xi[i], v3 = v0 - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
            s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
            lo[i] = v2; bo[i] = v1; ho[i] = v0 - k * v1 - v2
          }
          z[zi] = s1; z[zi + 1] = s2
        }
      }
    }
  }
}

export function mixerImpl(_K: any) {
  return (io: any) => {
    const G = [io.ix.g1, io.ix.g2, io.ix.g3, io.ix.g4]
    return (io2: any, n: number) => {
      const out = io2.outs[0], p = io2.p
      let ch = 1; for (let j = 0; j < 4; j++) if (io2.con[j] && io2.ins[j].n > ch) ch = io2.ins[j].n
      out.n = ch; out.st = true
      for (let c = 0; c < ch; c++) { out.L[c].fill(0, 0, n); out.R[c].fill(0, 0, n) }
      for (let j = 0; j < 4; j++) {
        if (!io2.con[j]) continue
        const s = io2.ins[j], g = p[G[j]]
        for (let c = 0; c < ch; c++) { const sc = s.n === 1 ? 0 : c; if (s.n > 1 && c >= s.n) continue; const sl = s.L[sc], sr = s.R[sc], ol = out.L[c], orr = out.R[c]; for (let i = 0; i < n; i++) { ol[i] += sl[i] * g; orr[i] += sr[i] * g } }
      }
    }
  }
}
