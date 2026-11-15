// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-d.test.ts)이 지킴
/**
 * 랙 모듈 구현 — corde(파동 마당 신스). 바깥을 가져오지 않음. 근거: 매뉴얼 corde 절 · defs src(추정 표시).
 * 마당 2개: 칸 64개 복소 장 ψ = R + iI. 지형 V(x) = 지형 모양 × relief(+ warp 기울기 · 모션 · sidechain). 1초 240번 진화(매뉴얼):
 * Visscher 엇갈림 적분(R += dt·Hψ_I, I −= dt·Hψ_R, H = −½∇² + V — 안정 조건 dt·(2+Vmax) < 2). 추정: 진화 한 번 = 4소스텝 × (0.25 + 4·speed²).
 * 읽기 → 파형 표(칸 64): rectified = |ψ|², real = R, imag = I · smooth(이웃 평균) · pinch(가운데로 모음) → 평균 0 · 최대 1로 맞춤.
 * 표는 마당이 진화할 때마다 새로 뽑고(고정 표 아님), 보이스는 지난 표 → 새 표를 64샘플에 걸쳐 섞음(매뉴얼 "단계 없이 움직임").
 * 마당 2의 묶음은 throw × (1 + spread)로 시작(추정 — binaural 5모드 대신), couple = 두 마당 ψ를 서로 섞는 양.
 */
/* eslint-disable */
// oxlint-disable
export function cordeImpl(K: any) {
  return (io: any) => {
    const N = 64, X = io.ix
    const R = [new Float64Array(N), new Float64Array(N)], I = [new Float64Array(N), new Float64Array(N)], V = new Float64Array(N)
    const tab = [new Float32Array(N), new Float32Array(N)], old = [new Float32Array(N), new Float32Array(N)]
    const ph = new Float64Array(K.MAXCH), env = new Float64Array(K.MAXCH), gOn = new Uint8Array(K.MAXCH), fz = new Float64Array(K.MAXCH * 4)
    const rnd = K.seeded(io.seed)
    let tick = 0, mt = 0, xf = 1, reseedT = 0, lastEnergy = -1, anyGate = false, sideLv = 0
    const land = (k: number, x: number) => { // x 0..1 → 0..1 높이
      switch (k) {
        case 0: { const a = (x - 0.5) * 4; return Math.min(1, (a * a - 1) * (a * a - 1) / 9) } // double well
        case 1: return Math.min(1, ((x - 0.5) * 2) ** 2) // single well
        case 2: return x // ramp
        case 3: return 0.5 + 0.5 * Math.cos(x * Math.PI * 2 * 6) // comb
        case 4: return x < 0.6 ? 0 : 1 // cliff
        default: return Math.exp(-((x - 0.3) ** 2) / 0.004) + Math.exp(-((x - 0.7) ** 2) / 0.004) // twin peaks
      }
    }
    const seed = (p: any) => {
      const mode = Math.round(p[X.energy]), size = p[X.size], th = p[X.throw]
      for (let f = 0; f < 2; f++) {
        const k0 = th * (1 + (f ? p[X.spread] : 0)) * Math.PI * 0.8, w = Math.max(1.5, size * N * 0.5)
        for (let x = 0; x < N; x++) {
          let a = 0
          if (mode === 0) a = Math.exp(-(((x - N * 0.35) / w) ** 2))
          else if (mode === 1) a = Math.exp(-(((x - N * 0.3) / w) ** 2)) + Math.exp(-(((x - N * 0.7) / w) ** 2))
          else a = rnd() * 2 - 1
          R[f][x] = a * Math.cos(k0 * x); I[f][x] = a * Math.sin(k0 * x)
        }
      }
      lastEnergy = mode
    }
    const extract = (p: any) => {
      const read = Math.round(p[X.read]), sm = p[X.smooth], pin = p[X.pinch]
      for (let f = 0; f < 2; f++) {
        const t = tab[f], o = old[f]
        for (let x = 0; x < N; x++) o[x] = t[x]
        for (let x = 0; x < N; x++) {
          const xs = Math.round(0.5 * N + (x - 0.5 * N) * (1 - pin * 0.7)) // pinch: 가운데 칸으로 모아 읽음
          const j = Math.min(N - 1, Math.max(0, xs))
          t[x] = read === 0 ? R[f][j] * R[f][j] + I[f][j] * I[f][j] : read === 1 ? R[f][j] : I[f][j]
        }
        if (sm > 0) { const tmp = o; const a = sm * 0.5; for (let x = 0; x < N; x++) tmp[x] = t[x] * (1 - 2 * a) + a * (t[(x + N - 1) % N] + t[(x + 1) % N]); for (let x = 0; x < N; x++) { const v = tmp[x]; tmp[x] = t[x]; t[x] = v } }
        let mean = 0; for (let x = 0; x < N; x++) mean += t[x]; mean /= N
        let mx = 1e-9; for (let x = 0; x < N; x++) { t[x] -= mean; if (Math.abs(t[x]) > mx) mx = Math.abs(t[x]) }
        for (let x = 0; x < N; x++) t[x] /= mx
      }
      xf = 0
    }
    const evolve = (p: any, speed: number, depth: number) => {
      const relief = p[X.relief] * 1.6, warp = p[X.warp], mo = Math.round(p[X.motion]), lk = Math.round(p[X.land])
      mt += (0.25 + 4 * speed * speed) / 240
      const m = depth * (mo === 0 ? Math.sin(mt * 2.1) : mo === 1 ? Math.sin(mt * 1.3) : mo === 2 ? Math.sin(mt * 0.7) : mo === 3 ? Math.sin(mt * 5.3) * Math.sin(mt * 0.9) : mo === 4 ? (Math.sin(mt * 3) > 0.6 ? 1 : 0) : 0)
      for (let x = 0; x < N; x++) {
        const u = x / (N - 1)
        const tilt = mo === 2 || mo === 1 ? m * (u - 0.5) * 2 : 0
        let h = land(lk, mo === 1 ? Math.min(1, Math.max(0, u + m * 0.15)) : u) * relief * (mo === 0 || mo === 4 ? 1 + 0.6 * m : 1)
        h += warp * (u - 0.5) * 0.8 + tilt * 0.5 + sideLv * relief * Math.sin(u * Math.PI) // sidechain이 지형을 누름
        V[x] = Math.max(-0.5, Math.min(2, h))
      }
      const steps = Math.max(1, Math.round(4 * (0.25 + 4 * speed * speed))), dt = (p[X.dir] > 0.5 ? -1 : 1) * 0.12, cp = p[X.couple] * 0.02
      for (let s = 0; s < steps; s++) for (let f = 0; f < 2; f++) {
        const r = R[f], im = I[f]
        for (let x = 0; x < N; x++) { const l = im[(x + N - 1) % N], rr = im[(x + 1) % N]; r[x] += dt * (-0.5 * (l + rr - 2 * im[x]) + V[x] * im[x]) }
        for (let x = 0; x < N; x++) { const l = r[(x + N - 1) % N], rr = r[(x + 1) % N]; im[x] -= dt * (-0.5 * (l + rr - 2 * r[x]) + V[x] * r[x]) }
      }
      if (cp > 0) for (let x = 0; x < N; x++) { const a = R[0][x], b = R[1][x], c = I[0][x], d = I[1][x]; R[0][x] += cp * (b - a); R[1][x] += cp * (a - b); I[0][x] += cp * (d - c); I[1][x] += cp * (c - d) }
      // 보존 오차 보정(정규화) — 묶음이 커지거나 사라지지 않게
      for (let f = 0; f < 2; f++) { let e = 0; for (let x = 0; x < N; x++) e += R[f][x] * R[f][x] + I[f][x] * I[f][x]; const k = e > 1e-12 ? Math.sqrt((N * 0.2) / e) : 1; for (let x = 0; x < N; x++) { R[f][x] *= k; I[f][x] *= k } }
    }
    seed(io.p); extract(io.p); for (let f = 0; f < 2; f++) old[f].set(tab[f]); xf = 1
    const per = K.SR / 240
    return (io2: any, n: number) => {
      const p = io2.p, vo = io2.ins[0], g = io2.ins[1], side = io2.ins[2], mxc = io2.ins[3], myc = io2.ins[4]
      const ch = Math.max(io2.con[0] ? vo.n : 1, io2.con[1] ? g.n : 1)
      const oL = io2.outs[0], oR = io2.outs[1], oS = io2.outs[2]
      oL.n = oR.n = oS.n = ch; oL.st = oR.st = false; oS.st = true
      const speed = Math.min(1, Math.max(0, p[X.mx] + (io2.con[3] ? mxc.L[0][0] / 10 : 0))), depth = Math.min(1, Math.max(0, p[X.my] + (io2.con[4] ? myc.L[0][0] / 10 : 0)))
      if (io2.con[2]) { let s = 0; for (let i = 0; i < n; i++) s += Math.abs(side.L[0][i]); sideLv = sideLv * 0.8 + 0.2 * Math.min(1, s / n / 5) } else sideLv = 0
      if (Math.round(p[X.energy]) !== lastEnergy) seed(p)
      const kA = 1 / Math.max(1, p[X.atk] * K.SR), kR = Math.exp(-1 / Math.max(1, p[X.rel] * K.SR * 0.3))
      const clip = p[X.clip], ft = Math.round(p[X.ftype])
      const fc = Math.min(K.SR * 0.45, p[X.cut]), gC = Math.tan(Math.PI * fc / K.SR), kq = 2 - 2 * p[X.res], a1 = 1 / (1 + gC * (gC + kq)), a2 = gC * a1, a3 = gC * a2
      for (let i = 0; i < n; i++) {
        tick++
        if (tick >= per) {
          tick -= per
          // re-seed: 바닥 = 끔 · 위로 30초 → 1/60초(로그)
          if (p[X.reseed] > 0.001) { reseedT += 1 / 240; const period = 30 * Math.pow(1 / 1800, p[X.reseed]); if (reseedT >= period) { reseedT = 0; seed(p) } }
          evolve(p, speed, depth); extract(p)
        }
        if (xf < 1) xf = Math.min(1, xf + 1 / 64)
        for (let c = 0; c < ch; c++) {
          const v = io2.con[0] ? vo.L[vo.n === 1 ? 0 : Math.min(c, vo.n - 1)][i] : 0
          const gv = io2.con[1] ? g.L[g.n === 1 ? 0 : Math.min(c, g.n - 1)][i] : 10
          if (!gOn[c] && gv > 1) { gOn[c] = 1; if (p[X.gseed] > 0.5) seed(p) } else if (gOn[c] && gv < 0.1) gOn[c] = 0
          if (gOn[c]) { env[c] += kA; if (env[c] > 1) env[c] = 1 } else env[c] *= kR
          const f = Math.min(K.SR * 0.45, p[X.pitch] * Math.pow(2, v))
          let t = ph[c] + f / K.SR; t -= Math.floor(t); ph[c] = t
          const pos = t * N, j = Math.floor(pos), fr = pos - j, j2 = (j + 1) % N
          for (let s = 0; s < 2; s++) {
            const tb = tab[s], ob = old[s]
            const a = tb[j] + (tb[j2] - tb[j]) * fr, b = ob[j] + (ob[j2] - ob[j]) * fr
            let y = (b + (a - b) * xf) * env[c]
            if (ft > 0) { const zi = (c * 2 + s) * 2; let s1 = fz[zi], s2 = fz[zi + 1]; const v3 = y - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; fz[zi] = s1; fz[zi + 1] = s2; y = ft === 1 ? v2 : ft === 2 ? v1 : y - kq * v1 - v2 }
            y = Math.tanh(y * clip * 1.5) * 5 / Math.max(0.5, Math.tanh(1.5))
            if (s === 0) { oL.L[c][i] = y; oS.L[c][i] = y } else { oR.L[c][i] = y; oS.R[c][i] = y }
          }
        }
      }
      for (let c = 0; c < ch; c++) { oL.R[c].set(oL.L[c].subarray(0, n)); oR.R[c].set(oR.L[c].subarray(0, n)) }
      void anyGate
    }
  }
}
