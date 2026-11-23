// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — tresse(방 믹서). 바깥을 가져오지 않음. 근거: 매뉴얼 tresse 절 · defs src.
 * 채널 k 레벨 = 페이더 f k × 거리 g(d) = 1/(1+(d/35)²)(35px에서 반 — 매뉴얼) × 뮤트/솔로(하나라도 솔로면 솔로만). 모든 레벨 변화 12ms 스무딩.
 * 팬 = clamp((x − 듣는 x)/100, −1, 1), 동일 출력 법칙(추정). 듣는 사람 = lx·ly + 입력 lxcv·lycv(±5V → ±100px, 추정). 한계기: 천장 4.83V · 순간 어택 · 놓기 100ms.
 * 폴리 입력은 채널을 합쳐 한 스테레오로(출력은 스테레오 1채널).
 */
/* eslint-disable */
// oxlint-disable
export function tresseImpl(K: any) {
  return (io: any) => {
    const X: number[] = [], Y: number[] = [], F: number[] = [], MU: number[] = [], SO: number[] = []
    for (let k = 1; k <= 8; k++) { X.push(io.ix['x' + k]); Y.push(io.ix['y' + k]); F.push(io.ix['f' + k]); MU.push(io.ix['mu' + k]); SO.push(io.ix['so' + k]) }
    const LX = io.ix.lx, LY = io.ix.ly, LIM = io.ix.lim, iLX = io.inIx.lxcv, iLY = io.inIx.lycv
    const gL = new Float64Array(8), gR = new Float64Array(8), tL = new Float64Array(8), tR = new Float64Array(8)
    let first = true, env = 1
    const sm = 1 - Math.exp(-1 / (0.012 * K.SR / 3)) // 12ms 안에 ~95%
    const rel = Math.exp(-1 / (0.1 * K.SR))
    const CEIL = 4.83
    return (io2: any, n: number) => {
      const p = io2.p, ins = io2.ins, out = io2.outs[0]
      out.n = 1; out.st = true
      const ol = out.L[0], orr = out.R[0]
      let solo = false; for (let k = 0; k < 8; k++) if (p[SO[k]] > 0.5) solo = true
      for (let i = 0; i < n; i++) {
        // 듣는 사람 위치는 표본마다(CV가 소리 속도로 움직여도 따라감)
        const lx = p[LX] + (io2.con[iLX] ? ins[iLX].L[0][i] * 20 : 0), ly = p[LY] + (io2.con[iLY] ? ins[iLY].L[0][i] * 20 : 0)
        let l = 0, r = 0
        for (let k = 0; k < 8; k++) {
          if (i === 0 || (i & 15) === 0) {
            const dx = p[X[k]] - lx, dy = p[Y[k]] - ly, d2 = dx * dx + dy * dy
            const on = p[MU[k]] < 0.5 && (!solo || p[SO[k]] > 0.5)
            const g = on ? p[F[k]] / (1 + d2 / (35 * 35)) : 0
            const pan = K.clamp(dx / 100, -1, 1), th = (pan + 1) * Math.PI / 4
            tL[k] = g * Math.cos(th) * Math.SQRT2; tR[k] = g * Math.sin(th) * Math.SQRT2
            if (first) { gL[k] = tL[k]; gR[k] = tR[k] }
          }
          gL[k] += (tL[k] - gL[k]) * sm; gR[k] += (tR[k] - gR[k]) * sm
          if (!io2.con[k]) continue
          const s = ins[k]
          let a = 0, b = 0; for (let c = 0; c < s.n; c++) { a += s.L[c][i]; b += s.R[c][i] }
          l += a * gL[k]; r += b * gR[k]
        }
        first = false
        if (p[LIM] > 0.5) {
          const pk = Math.max(Math.abs(l), Math.abs(r))
          const need = pk > CEIL ? CEIL / pk : 1
          const up = 1 - (1 - env) * rel; env = need < up ? need : up // 어택 순간(천장을 넘지 않음) · 놓기 100ms
          l *= env; r *= env
        }
        ol[i] = l; orr[i] = r
      }
    }
  }
}
