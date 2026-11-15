// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — quatre(네 매크로 곡선). 바깥을 가져오지 않음. 근거: 매뉴얼 quatre 절 · defs src.
 * 곡선마다 50칸: 칸 가운데(c+0.5)/50 위치에서 점 8개를 직선으로 이은 값 → smooth 칸 수(1·3·5·7·9·11) 평균(가장자리는 끝 칸을 되풀이).
 * 매크로 위치 = m + cv/10(0..1로 자름, 추정) → 칸 = floor(위치×50)(마지막 칸까지) → 출력 0..10V 또는 ±5V.
 */
/* eslint-disable */
// oxlint-disable
export function quatreImpl(K: any) {
  return (io: any) => {
    const raw = new Float64Array(16 * 50), sm = new Float64Array(16 * 50)
    const PI = []
    for (let m = 1; m <= 4; m++) for (let l = 1; l <= 4; l++) for (let j = 1; j <= 8; j++) PI.push(io.ix['p' + m + l + '_' + j])
    const WS = [1, 3, 5, 7, 9, 11]
    const IX_m = Array.from({ length: 4 }, (_, i) => io.ix['m' + (i + 1)]) // 이름 → 번호를 미리(블록마다 글을 잇지 않음)
    return (io2: any, n: number) => {
      const p = io2.p, outs = io2.outs, w = WS[Math.round(p[io.ix.sm])], h = (w - 1) >> 1, bip = p[io.ix.rng] > 0.5
      for (let cv = 0; cv < 16; cv++) {
        for (let c = 0; c < 50; c++) { const x = ((c + 0.5) / 50) * 7, j = Math.min(6, Math.floor(x)), f = x - j; raw[cv * 50 + c] = p[PI[cv * 8 + j]] * (1 - f) + p[PI[cv * 8 + j + 1]] * f }
        for (let c = 0; c < 50; c++) { let s = 0; for (let d = -h; d <= h; d++) s += raw[cv * 50 + Math.max(0, Math.min(49, c + d))]; sm[cv * 50 + c] = s / w }
      }
      for (const o of outs) { o.n = 1; o.st = false }
      for (let m = 0; m < 4; m++) {
        const base = p[IX_m[m]], cvIn = io2.ins[m], has = io2.con[m]
        for (let i = 0; i < n; i++) {
          const pos = K.clamp(base + (has ? cvIn.L[0][i] / 10 : 0), 0, 1), cell = Math.min(49, Math.floor(pos * 50))
          for (let l = 0; l < 4; l++) { const v = sm[(m * 4 + l) * 50 + cell]; outs[m * 4 + l].L[0][i] = bip ? v * 10 - 5 : v * 10 }
        }
      }
      for (const o of outs) o.R[0].set(o.L[0].subarray(0, n))
    }
  }
}
