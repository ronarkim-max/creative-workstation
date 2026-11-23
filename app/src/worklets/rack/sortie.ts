// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — sortie(마스터 출력). 볼륨(dB) · 테이프 속도(두 헤드 교차 페이드 버퍼: 쓰기 1배, 읽기 speed배 — 음높이가 속도만큼 바뀜, 추정 50ms 창) ·
 * peak 출력(최고값, 1/4초 시간상수로 내려옴 · 5V 피크 = 10V). 녹음·파일 저장은 미구현.
 */
/* eslint-disable */
// oxlint-disable
export function sortieImpl(K: any) {
  return (io: any) => {
    const N = 1 << 15, MASK = N - 1, W = Math.round(K.SR * 0.05)
    const bl = new Float32Array(N), br = new Float32Array(N)
    let w = 0, ph = 0, pk = 0
    const VOL = io.ix.vol, SP = io.ix.speed
    const dec = Math.exp(-1 / (0.25 * K.SR))
    const rd = (d: number, b: Float32Array) => { const pos = w - 1 - d; const i0 = Math.floor(pos), f = pos - i0; return b[i0 & MASK] * (1 - f) + b[(i0 + 1) & MASK] * f }
    return (io2: any, n: number) => {
      const p = io2.p, l = io2.ins[0], r = io2.ins[1], out = io2.outs[0], po = io2.outs[1]
      out.n = 1; out.st = true; po.n = 1; po.st = false
      const g = p[VOL] <= -60 ? 0 : Math.pow(10, p[VOL] / 20), sp = p[SP]
      const rCon = io2.con[1]
      for (let i = 0; i < n; i++) {
        // 폴리 입력은 채널을 합침(출력 쪽 — tresse와 같은 약속)
        let xl = 0, xr = 0
        for (let c = 0; c < l.n; c++) xl += l.L[c][i]
        if (rCon) { for (let c = 0; c < r.n; c++) xr += r.L[c][i] } else xr = xl
        bl[w] = xl; br[w] = xr
        let yl, yr
        if (Math.abs(sp - 1) < 1e-9) { yl = xl; yr = xr; ph = 0 }
        else {
          // 두 헤드: 지연 d1 = 위상 × W, d2 = 반 창 어긋남 · 삼각 창으로 섞음
          ph += (1 - sp) / W; ph -= Math.floor(ph)
          const p1 = ph, p2 = ph + 0.5 - Math.floor(ph + 0.5)
          const g1 = 1 - Math.abs(2 * p1 - 1), g2 = 1 - Math.abs(2 * p2 - 1)
          yl = rd(p1 * W, bl) * g1 + rd(p2 * W, bl) * g2; yr = rd(p1 * W, br) * g1 + rd(p2 * W, br) * g2
        }
        w = (w + 1) & MASK
        yl *= g; yr *= g
        out.L[0][i] = yl; out.R[0][i] = yr
        const a = Math.max(Math.abs(yl), Math.abs(yr)); pk = a > pk ? a : pk * dec
        po.L[0][i] = pk * 2
      }
      po.R[0].set(po.L[0].subarray(0, n))
    }
  }
}
