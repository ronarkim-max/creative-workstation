// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — fracas(네 FM 북). 바깥을 가져오지 않음(처리기에 글로 실림). 근거: 매뉴얼 fracas 절 · defs src.
 * 라우터 대상 번호(rt k): 0 = 없음 · 1..48 = 보이스 v(1..4)의 값 j(0..11, 순서 w·b·tm·m·fb·hz·aa·ad·fa·fd·ix·lv) → (v−1)·12 + j + 1.
 * 라우터 이동: 대상 값의 범위(로그 값은 로그 눈금)에서 정규화 위치 + (cv/5V)·ra. 두 칸이 같은 대상이면 더함(매뉴얼).
 * 추정: bend 최대 폭 ±3옥타브(위쪽도 같은 폭) · 피드백 음수 = 되먹임 신호의 부호를 뒤집음 · mix = 네 보이스 합 /2 후 tanh(5V) 자름.
 */
/* eslint-disable */
// oxlint-disable
export function fracasImpl(K: any) {
  return (io: any) => {
    const NAMES = ['w', 'b', 'tm', 'm', 'fb', 'hz', 'aa', 'ad', 'fa', 'fd', 'ix', 'lv']
    const PI: number[] = [] // [v*12+j] → 값 번호
    for (let v = 1; v <= 4; v++) for (let j = 0; j < 12; j++) PI.push(io.ix[NAMES[j] + v])
    const RA = [io.ix.ra1, io.ix.ra2, io.ix.ra3, io.ix.ra4], RT = [io.ix.rt1, io.ix.rt2, io.ix.rt3, io.ix.rt4]
    // 값 범위(정의 순서와 같음 — 라우터 정규화용). log: 1이면 로그 눈금
    const LO = [0, -1, 0.001, 0.125, -1, 20, 0.0005, 0.005, 0.0005, 0.002, 0, 0], HI = [3, 1, 2, 16, 1, 4000, 0.5, 4, 0.5, 4, 12, 2], LG = [0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0]
    const MC = K.MAXCH
    // 보이스 v · 채널 c 상태: [v*MC + c]
    const N = 4 * MC
    const pc = new Float64Array(N), pm = new Float64Array(N), fbm = new Float64Array(N), fbm2 = new Float64Array(N)
    const ampE = new Float64Array(N), ampS = new Int8Array(N), fmE = new Float64Array(N), fmS = new Int8Array(N), bendT = new Float64Array(N), armed = new Uint8Array(N).fill(1)
    const eff = new Float64Array(48) // 이 구간의 실효 값
    const routeAdd = new Float64Array(48)
    const wave = (t: number, k: number) => (k === 0 ? Math.sin(K.TAU * t) : k === 1 ? (t < 0.5 ? 4 * t - 1 : 3 - 4 * t) : k === 2 ? (t < 0.5 ? 1 : -1) : 2 * t - 1)
    // 파형 morph: 0 사인 → 1 삼각 → 2 사각 → 3 톱니(이웃끼리 섞음 — 띠 제한 없음, 추정)
    const morph = (t: number, w: number) => { const a = w < 0 ? 0 : w > 3 ? 3 : w, i = a >= 3 ? 2 : Math.floor(a), f = a - i; return wave(t, i) * (1 - f) + wave(t, i + 1) * f }
    return (io2: any, n: number) => {
      const p = io2.p, ins = io2.ins, outs = io2.outs, mix = outs[8]
      // 라우터: 구간 처음 값으로(블록 rate — 추정)
      routeAdd.fill(0)
      for (let k = 0; k < 4; k++) { const t = Math.round(p[RT[k]]); if (t < 1 || t > 48 || !io2.con[8 + k]) continue; const cv = ins[8 + k].L[0][0]; routeAdd[t - 1] += (K.clamp(cv, -5, 5) / 5) * p[RA[k]] }
      for (let q = 0; q < 48; q++) {
        const j = q % 12, x = p[PI[q]], lo = LO[j], hi = HI[j]
        if (routeAdd[q] === 0) { eff[q] = x; continue }
        let u = LG[j] ? Math.log(x / lo) / Math.log(hi / lo) : (x - lo) / (hi - lo)
        u = K.clamp(u + routeAdd[q], 0, 1)
        eff[q] = LG[j] ? lo * Math.pow(hi / lo, u) : lo + u * (hi - lo)
      }
      let mixCh = 1
      for (let v = 0; v < 4; v++) {
        const tin = ins[v * 2], pin = ins[v * 2 + 1], o = outs[v * 2], to = outs[v * 2 + 1]
        const ch = Math.max(1, io2.con[v * 2] ? tin.n : 1)
        o.n = ch; o.st = false; to.n = ch; to.st = false
        if (ch > mixCh) mixCh = ch
        const b = v * 12
        const w = eff[b], bend = eff[b + 1], tm = eff[b + 2], mult = eff[b + 3], fb = eff[b + 4], hz = eff[b + 5]
        const aa = 1 / Math.max(1, eff[b + 6] * K.SR), adk = Math.exp(-1 / Math.max(1, eff[b + 7] * K.SR * 0.3))
        const fa = 1 / Math.max(1, eff[b + 8] * K.SR), fdk = Math.exp(-1 / Math.max(1, eff[b + 9] * K.SR * 0.3)), ix = eff[b + 10], lv = eff[b + 11]
        const bk = Math.exp(-1 / Math.max(1, tm * K.SR))
        for (let c = 0; c < ch; c++) {
          const s = v * MC + c, tl = tin.L[tin.n === 1 ? 0 : c], pl = pin.L[pin.n === 1 ? 0 : Math.min(c, pin.n - 1)], ol = o.L[c], tol = to.L[c]
          const hasP = io2.con[v * 2 + 1]
          for (let i = 0; i < n; i++) {
            const tv = io2.con[v * 2] ? tl[i] : 0
            tol[i] = tv
            if (armed[s] && tv > 1) { armed[s] = 0; ampS[s] = 1; fmS[s] = 1; bendT[s] = 1; pc[s] = 0; pm[s] = 0; fbm[s] = 0; fbm2[s] = 0 }
            else if (!armed[s] && tv < 0.1) armed[s] = 1
            // 엔벨로프: 어택(선형) → 디케이(지수)
            if (ampS[s] === 1) { ampE[s] += aa; if (ampE[s] >= 1) { ampE[s] = 1; ampS[s] = 2 } } else if (ampS[s] === 2) { ampE[s] *= adk; if (ampE[s] < 1e-6) { ampE[s] = 0; ampS[s] = 0 } }
            if (fmS[s] === 1) { fmE[s] += fa; if (fmE[s] >= 1) { fmE[s] = 1; fmS[s] = 2 } } else if (fmS[s] === 2) { fmE[s] *= fdk; if (fmE[s] < 1e-6) { fmE[s] = 0; fmS[s] = 0 } }
            if (ampS[s] === 0) { ol[i] = 0; continue }
            bendT[s] *= bk
            const oct = bend * 3 * bendT[s] // + 위에서 내려옴 · − 아래에서 올라옴
            const f = K.clamp(hz * Math.pow(2, oct + (hasP ? pl[i] : 0)), 1, K.SR * 0.45)
            const fmF = K.clamp(f * mult, 0.1, K.SR * 0.45)
            // 모듈레이터(사인 + 자기 되먹임): 두 표본 평균(떨림 방지), 음수 = 부호 뒤집음(추정)
            const fbv = (fbm[s] + fbm2[s]) * 0.5 * fb * Math.PI
            const mod = Math.sin(K.TAU * pm[s] + fbv)
            fbm2[s] = fbm[s]; fbm[s] = mod
            pm[s] += fmF / K.SR; if (pm[s] >= 1) pm[s] -= Math.floor(pm[s])
            let t = pc[s] + (mod * ix * fmE[s]) / K.TAU; t -= Math.floor(t)
            ol[i] = morph(t, w) * ampE[s] * lv * 5
            pc[s] += f / K.SR; if (pc[s] >= 1) pc[s] -= Math.floor(pc[s])
          }
          o.R[c].set(ol.subarray(0, n)); to.R[c].set(tol.subarray(0, n))
        }
      }
      mix.n = mixCh; mix.st = false
      for (let c = 0; c < mixCh; c++) {
        const ml = mix.L[c]
        for (let i = 0; i < n; i++) { let sum = 0; for (let v = 0; v < 4; v++) { const o = outs[v * 2]; if (o.n === 1 || c < o.n) sum += o.L[o.n === 1 ? 0 : c][i] } ml[i] = 5 * Math.tanh(sum / 2 / 5) }
        mix.R[c].set(ml.subarray(0, n))
      }
    }
  }
}
