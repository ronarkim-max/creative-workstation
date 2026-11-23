// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-b.test.ts)이 지킴
/** 랙 모듈 구현 — frappe(두드림 공명). 2극 공진기 16개(모드). 형상마다 모드 주파수 비 표(타일링 7개는 막·판 공식으로 추정 · rod = 자유-자유 막대 · chime = 고정-자유 막대 비).
 *  칠 때(트리거 상승, 1V/0.1V) 음높이·감쇠·비가 잡히고(매뉴얼 "latched at the strike"), 오디오 입력은 공진기에 바로 들어가 울림(외부 신호 공진). 바깥을 가져오지 않음 */
/* eslint-disable */
// oxlint-disable
export function frappeImpl(K: any) {
  return (io: any) => {
    const X = io.ix, NM = 16, CH = K.MAXCH
    const mk = (f: (a: number, b: number) => number, mn: number) => { const v: number[] = []; for (let a = mn; a < 9; a++) for (let b = mn; b < 9; b++) v.push(f(a, b)); v.sort((x, y) => x - y); const u: number[] = []; for (const x of v) if (!u.length || x - u[u.length - 1] > 1e-6) u.push(x); return u.slice(0, NM).map((x) => x / u[0]) }
    const TABLE = [
      mk((m, n) => Math.sqrt(m * m + n * n), 1), // 정사각 막
      mk((m, n) => Math.sqrt(m * m + (n / 1.5) * (n / 1.5)), 1), // 직사각 막 1:1.5
      mk((m, n) => Math.sqrt(m * m + m * n + n * n), 1), // 정삼각(추정 공식)
      mk((m, n) => Math.sqrt(m * m + m * n + n * n + 0.5 * m), 0).slice(0), // 육각(추정)
      [1, 1.594, 2.136, 2.296, 2.653, 2.918, 3.156, 3.501, 3.6, 3.652, 4.06, 4.154, 4.231, 4.601, 4.832, 4.903], // 원형 막(베셀 영점 비)
      mk((m, n) => m * m + n * n, 1), // 정사각 판(굽힘 — 제곱 비)
      [1, 1.183, 1.506, 2, 2.514, 2.662, 3.011, 4.166, 5.433, 6.796, 8.215, 9.67, 11.15, 12.65, 14.17, 15.7], // 종(추정)
      [1, 2.756, 5.404, 8.933, 13.34, 18.64, 24.81, 31.87, 39.81, 48.63, 58.33, 68.92, 80.39, 92.75, 106, 120.1], // 막대 자유-자유
      [1, 6.267, 17.55, 34.39, 56.84, 84.91, 118.6, 157.9, 202.9, 253.5, 309.8, 371.7, 439.3, 512.5, 591.4, 675.9], // 막대 고정-자유(chime, 추정)
    ].map((t) => { while (t.length < NM) t.push(t[t.length - 1] * 1.1); return t })
    const y1 = new Float64Array(CH * NM), y2 = new Float64Array(CH * NM), cA = new Float64Array(CH * NM), cB = new Float64Array(CH * NM), cG = new Float64Array(CH * NM), baseW = new Float64Array(CH * NM)
    const armed = new Uint8Array(CH).fill(1), exT = new Float64Array(CH).fill(1e9), exLen = new Float64Array(CH), bendT = new Float64Array(CH).fill(1e9), latchF = new Float64Array(CH), latchBend = new Float64Array(CH), exKind = new Int32Array(CH), lvl = new Float64Array(CH)
    const rnd = K.seeded(io.seed), BOUNCE = [0, 0.4, 0.67]
    let lastBuild = new Float64Array(CH).fill(-1)
    // 칠 때: 이 채널의 모드 계수를 다시 지음(값 잡기)
    function strike(c: number, p: any, pitchV: number) {
      const tab = TABLE[Math.round(p[X.body])], disp = p[X.disp], aspt = p[X.aspt], matr = p[X.matr], dec = p[X.decay], pos = p[X.pos]
      latchF[c] = p[X.pitch] * Math.pow(2, pitchV); latchBend[c] = p[X.bend]; bendT[c] = 0
      for (let k = 0; k < NM; k++) {
        let r = Math.pow(tab[k], 1 + disp) // disp 0 = 형상 비 그대로 · 1 = 제곱 비
        if (aspt > 0 && k > 0) r *= 1 + (k % 2 ? 1 : -1) * aspt * 0.18
        const T = Math.max(0.004, dec * Math.pow(r, -matr * 1.5)) // 높은 모드가 더 빨리(모드마다 적어도 4ms)
        const i = c * NM + k
        baseW[i] = r
        cA[i] = Math.exp(-6.9 / (T * K.SR)) // 60dB 감쇠 시간 T
        cG[i] = Math.abs(Math.cos(pos * Math.PI * Math.min(r, 8) / 2)) / Math.sqrt(r)
      }
      exKind[c] = Math.round(p[X.exc]); exT[c] = 0
      const hit = p[X.hit]
      exLen[c] = exKind[c] === 1 ? hit * 8 : exKind[c] === 2 ? hit / 4 : exKind[c] === 3 ? 0.03 : exKind[c] === 4 ? hit * 3 : exKind[c] === 5 ? 0.08 : exKind[c] === 6 ? 0.12 : exKind[c] === 7 ? 0.25 : exKind[c] === 8 ? 0.5 : hit
      lastBuild[c] = 1
    }
    return (io2: any, n: number) => {
      const p = io2.p, tr = io2.ins[0], vo = io2.ins[1], ain = io2.ins[2], out = io2.outs[0]
      const ch = Math.min(CH, Math.max(io2.con[0] ? tr.n : 1, io2.con[2] ? ain.n : 1))
      out.n = ch; out.st = true
      const noiz = p[X.noiz], level = p[X.level]
      for (let c = 0; c < ch; c++) {
        const tl = tr.L[tr.n === 1 ? 0 : Math.min(c, tr.n - 1)], vl = vo.L[vo.n === 1 ? 0 : Math.min(c, vo.n - 1)], al = ain.L[ain.n === 1 ? 0 : Math.min(c, ain.n - 1)], ar = ain.R[ain.n === 1 ? 0 : Math.min(c, ain.n - 1)]
        if (lastBuild[c] < 0) strike(c, p, 0), exT[c] = 1e9 // 처음: 계수만(소리 없음)
        const L = out.L[c], R = out.R[c]
        for (let i = 0; i < n; i++) {
          const tv = io2.con[0] ? tl[i] : 0
          if (armed[c] && tv > 1) { armed[c] = 0; strike(c, p, io2.con[1] ? vl[i] : 0); lvl[c] = Math.min(1, tv / 10) } else if (!armed[c] && tv < 0.1) armed[c] = 1
          // 때림 신호(exciter)
          let e = 0
          const t = exT[c] / K.SR, len = exLen[c]
          if (t < len) {
            const k = exKind[c], ph = t / len
            const tone = Math.sin(Math.PI * ph)
            const nz = rnd() * 2 - 1
            if (k === 0 || k === 1 || k === 4) e = tone
            else if (k === 2) e = tone * 0.5 + nz * 0.5
            else if (k === 3 || k === 5) e = nz * (1 - ph) * 0.5
            else if (k === 6) { for (let j = 0; j < 3; j++) { const q = (ph - BOUNCE[j]) * 30; if (q >= 0 && q < 1) e += Math.sin(Math.PI * q) * (1 - j * 0.3) } }
            else if (k === 7) e = rnd() < 0.004 ? 1 : 0
            else e = nz * 0.15 // bow: 잡음 마찰(단순화)
            e = (e * (1 - noiz) + nz * noiz * (t < 0.003 ? 1 : 0)) * lvl[c]
            exT[c]++
          }
          const ext = io2.con[2] ? (al[i] + ar[i]) / 10 : 0 // 외부 오디오가 공진기를 울림
          const x = e + ext * 0.2
          // 벤드: 칠 때 bend 반음 위에서 내려옴(약 50ms)
          const bt = bendT[c] / K.SR; bendT[c]++
          const fm = Math.pow(2, (latchBend[c] / 12) * Math.exp(-bt / 0.05))
          const f0 = latchF[c] * fm
          let y = 0
          for (let k = 0; k < NM; k++) {
            const j = c * NM + k, f = f0 * baseW[j]
            if (f >= K.SR * 0.45) continue
            const w = K.TAU * f / K.SR, a = cA[j]
            const v = 2 * a * Math.cos(w) * y1[j] - a * a * y2[j] + x * cG[j] * Math.sin(w) * 4
            y2[j] = y1[j]; y1[j] = v; y += v
          }
          const v = 5 * Math.tanh(y * level * 0.5)
          L[i] = v; R[i] = v
        }
      }
    }
  }
}
