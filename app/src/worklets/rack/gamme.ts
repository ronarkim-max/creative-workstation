// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — gamme(여덟 양자화). 바깥을 가져오지 않음. 근거: 매뉴얼 gamme 절 · defs src.
 * 반음 s = 입력(1V/옥, 0V = C4)×12×atn + off → 뿌리 기준 스케일에 든 가장 가까운 반음(같은 거리면 아래 — 입력이 32비트 소수라 1e-5 안은 같은 거리로 봄) → + oct×12 → 1V/옥.
 * trig 입력이 꽂혔으면 그 상승 모서리에서만 새로 잡음(아니면 연속). slw > 0.5ms면 한 극 미끄럼.
 * 스케일 = 뿌리에서의 반음 비트(0 = 뿌리). custom = mask 값. 추정: 프리셋 이름·순서 · 같은 거리면 아래 음.
 */
/* eslint-disable */
// oxlint-disable
export function gammeImpl(K: any) {
  return (io: any) => {
    const SC = [[0,1,2,3,4,5,6,7,8,9,10,11],[0,2,4,5,7,9,11],[0,2,3,5,7,9,10],[0,1,3,5,7,8,10],[0,2,4,6,7,9,11],[0,2,4,5,7,9,10],[0,2,3,5,7,8,10],[0,1,3,5,6,8,10],[0,2,3,5,7,8,11],[0,2,3,5,7,9,11],[0,2,4,7,9],[0,3,5,7,10],[0,3,5,6,7,10],[0,2,4,6,8,10],[0,2,3,5,6,8,9,11]].map((a) => a.reduce((m, x) => m | (1 << x), 0))
    const C = K.MAXCH
    const tgt = new Float64Array(8 * C), cur = new Float64Array(8 * C), arm = new Uint8Array(8 * C).fill(1), init = new Uint8Array(8 * C)
    const q = (s: number, mask: number, root: number) => { // 만드는 범위에 둠(블록마다 클로저를 만들지 않음)
      if (!mask) return Math.round(s)
      const r0 = Math.round(s)
      let best = r0, bd = 1e9
      for (let d = -12; d <= 12; d++) { const k = r0 + d; if ((mask >> ((((k - root) % 12) + 12) % 12)) & 1) { const dist = Math.abs(k - s); if (dist < bd - 1e-5 || (Math.abs(dist - bd) <= 1e-5 && k < best)) { bd = dist; best = k } } }
      return best
    }
    const IX_an = Array.from({ length: 8 }, (_, i) => io.ix['an' + (i + 1)]), IX_of = Array.from({ length: 8 }, (_, i) => io.ix['of' + (i + 1)]), IX_oc = Array.from({ length: 8 }, (_, i) => io.ix['oc' + (i + 1)]), IX_sl = Array.from({ length: 8 }, (_, i) => io.ix['sl' + (i + 1)]) // 이름 → 번호를 미리(블록마다 글을 잇지 않음)
    return (io2: any, n: number) => {
      const p = io2.p, root = Math.round(p[io.ix.root]), sc = Math.round(p[io.ix.sc]), mask = sc >= 15 ? Math.round(p[io.ix.mask]) & 4095 : SC[sc]
      for (let l = 0; l < 8; l++) {
        const inp = io2.ins[l * 2], trg = io2.ins[l * 2 + 1], hasT = io2.con[l * 2 + 1], o = io2.outs[l]
        const atn = p[IX_an[l]], off = p[IX_of[l]], oct = Math.round(p[IX_oc[l]]), slw = p[IX_sl[l]]
        const kS = slw > 0.0005 ? 1 - Math.exp(-1 / (slw * K.SR)) : 1
        o.n = inp.n; o.st = false
        for (let c = 0; c < inp.n; c++) {
          const s = l * C + c, il = inp.L[c], tl = trg.L[Math.min(c, trg.n - 1)], ol = o.L[c]
          for (let i = 0; i < n; i++) {
            let take = !hasT
            if (hasT) { const x = tl[i]; if (arm[s] && x > 1) { arm[s] = 0; take = true } else if (!arm[s] && x < 0.1) arm[s] = 1 }
            if (take) tgt[s] = (q(il[i] * 12 * atn + off, mask, root) + oct * 12) / 12
            if (!init[s]) { cur[s] = tgt[s]; init[s] = 1 }
            cur[s] += (tgt[s] - cur[s]) * kS
            ol[i] = cur[s]
          }
          o.R[c].set(ol.subarray(0, n))
        }
      }
    }
  }
}
