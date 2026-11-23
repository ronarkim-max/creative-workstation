// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — envoi(공유 센드, 우리 랙의 독립 모듈). 바깥을 가져오지 않음. 근거: 매뉴얼 envoi 절 · defs src.
 * send 출력 = Σ 채널 입력 × 센드 양(12ms 디클릭) · out = Σ 채널 입력 + 리턴 입력 × 리턴 레벨×2(가운데 = 1, 위 = 2 ≈ +6dB, 12ms).
 * cv 입력: chnl로 고른 채널의 센드 양에 cv/10을 더함(0..1로 자름). 폴리 입력은 채널을 합침. tap(pre/post)은 값만(tresse 확장 미구현 — 소리 차이 없음).
 */
/* eslint-disable */
// oxlint-disable
export function envoiImpl(K: any) {
  return (io: any) => {
    const S = [], cur = new Float64Array(8)
    for (let k = 1; k <= 8; k++) S.push(io.ix['s' + k])
    let rcur = -1
    const kD = 1 - Math.exp(-1 / (0.012 * K.SR / 5)) // 12ms 안에 거의 다(시상수 = 12ms/5)
    return (io2: any, n: number) => {
      const p = io2.p, send = io2.outs[0], out = io2.outs[1], ret = io2.ins[8], cv = io2.ins[9], hasCv = io2.con[9]
      const sel = Math.round(p[io.ix.ch]) - 1, rtarget = p[io.ix.ret] * 2
      if (rcur < 0) rcur = rtarget
      send.n = out.n = 1; send.st = out.st = true
      for (let i = 0; i < n; i++) {
        let sl = 0, sr = 0, ol = 0, orr = 0
        for (let k = 0; k < 8; k++) {
          const t = K.clamp(p[S[k]] + (hasCv && k === sel ? cv.L[0][i] / 10 : 0), 0, 1)
          cur[k] += (t - cur[k]) * kD
          if (!io2.con[k]) continue
          const s = io2.ins[k]
          let l = 0, r = 0; for (let c = 0; c < s.n; c++) { l += s.L[c][i]; r += s.R[c][i] }
          sl += l * cur[k]; sr += r * cur[k]; ol += l; orr += r
        }
        rcur += (rtarget - rcur) * kD
        let rl = 0, rr = 0; for (let c = 0; c < ret.n; c++) { rl += ret.L[c][i]; rr += ret.R[c][i] }
        send.L[0][i] = sl; send.R[0][i] = sr
        out.L[0][i] = ol + rl * rcur; out.R[0][i] = orr + rr * rcur
      }
    }
  }
}
