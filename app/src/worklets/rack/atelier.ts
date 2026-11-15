// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — atelier(논리 작업대). 바깥을 가져오지 않음. 근거: 매뉴얼 atelier 절 · defs src(동사 중 매뉴얼에 동작이 없는 것은 추정).
 * 셀: and min · or max · xor |a−b| · nnd/nor/xnr = 10V − and/or/xor · sum a+b · rng (a+5)×숫자 · cmp a > 숫자×20−10V면 b(없으면 10V) 아니면 0 · xfd a(1−숫자)+b·숫자 ·
 * cn% a 상승마다 숫자 확률로 이김 → a가 높은 동안 b(없으면 a) · s+h b 상승에 a(없으면 −5..+5V 잡음)를 잡음 · sft b 상승마다 1+숫자×7칸 밀기 레지스터 · r+f a 오름·내림마다 숫자×100ms(최소 1ms) 10V.
 * 숫자 = num + cv/10(0..1로 자름). 출력 −12..+12V. 상승 = 1V 위로 · 다시 무장 = 0.1V 아래.
 * 클록 줄: 기준 = clk 상승(꽂혔으면) 또는 트랜스포트 4분음표 박. 출력 위상 += 배율/주기, ×N은 기준 모서리마다 · ÷N은 N번째 모서리마다 위상 0으로 · 반 주기 게이트.
 */
/* eslint-disable */
// oxlint-disable
export function atelierImpl(K: any) {
  return (io: any) => {
    const VB = [], NM = [], DV = []
    for (let k = 1; k <= 8; k++) { VB.push(io.ix['vb' + k]); NM.push(io.ix['nm' + k]) }
    for (let k = 1; k <= 4; k++) DV.push(io.ix['dv' + k])
    const RAT = [4, 2, 1, 1 / 2, 1 / 3, 1 / 4, 1 / 6, 1 / 8, 1 / 16]
    const C = K.MAXCH
    const armA = new Uint8Array(8 * C).fill(1), armB = new Uint8Array(8 * C).fill(1), aHi = new Uint8Array(8 * C), win = new Uint8Array(8 * C), hold = new Float64Array(8 * C), left = new Int32Array(8 * C)
    const reg = new Float64Array(8 * C * 8)
    const rnd = K.seeded(io.seed)
    let armK = 1, since = 0, P = 0, edges = 0, lastBeat = -1e9
    const ph = new Float64Array(4)
    return (io2: any, n: number) => {
      const p = io2.p, ins = io2.ins, outs = io2.outs, tr = io2.bus
      for (let k = 0; k < 8; k++) {
        const a = ins[k * 3], b = ins[k * 3 + 1], cv = ins[k * 3 + 2], hasA = io2.con[k * 3], hasB = io2.con[k * 3 + 1], hasCv = io2.con[k * 3 + 2], o = outs[k]
        const verb = Math.round(p[VB[k]]), ch = Math.max(a.n, b.n)
        o.n = ch; o.st = false
        for (let c = 0; c < ch; c++) {
          const al = a.L[Math.min(c, a.n - 1)], bl = b.L[Math.min(c, b.n - 1)], cl = cv.L[Math.min(c, cv.n - 1)], ol = o.L[c], s = k * C + c
          for (let i = 0; i < n; i++) {
            const A = al[i], B = bl[i], num = K.clamp(p[NM[k]] + (hasCv ? cl[i] / 10 : 0), 0, 1)
            let riseA = false, fallA = false, riseB = false
            if (armA[s] && A > 1) { armA[s] = 0; riseA = true } else if (!armA[s] && A < 0.1) { armA[s] = 1; fallA = true }
            if (armB[s] && B > 1) { armB[s] = 0; riseB = true } else if (!armB[s] && B < 0.1) armB[s] = 1
            let y = 0
            switch (verb) {
              case 0: y = Math.min(A, B); break
              case 1: y = Math.max(A, B); break
              case 2: y = Math.abs(A - B); break
              case 3: y = 10 - Math.min(A, B); break
              case 4: y = 10 - Math.max(A, B); break
              case 5: y = 10 - Math.abs(A - B); break
              case 6: y = A + B; break
              case 7: y = (A + 5) * num; break
              case 8: y = A > num * 20 - 10 ? (hasB ? B : 10) : 0; break
              case 9: y = A * (1 - num) + B * num; break
              case 10: if (riseA) win[s] = rnd() < num ? 1 : 0; y = win[s] && !armA[s] ? (hasB ? B : A) : 0; break
              case 11: if (riseB) hold[s] = hasA ? A : rnd() * 10 - 5; y = hold[s]; break
              case 12: { const Lr = 1 + Math.round(num * 7), base = s * 8; if (riseB) { for (let j = 7; j > 0; j--) reg[base + j] = reg[base + j - 1]; reg[base] = A } y = reg[base + Lr - 1]; break }
              default: if (riseA || fallA) left[s] = Math.max(Math.round(0.001 * K.SR), Math.round(num * 0.1 * K.SR)); y = left[s] > 0 ? 10 : 0; if (left[s] > 0) left[s]--
            }
            ol[i] = y > 12 ? 12 : y < -12 ? -12 : y
          }
          o.R[c].set(ol.subarray(0, n))
        }
      }
      // 클록 줄
      const ck = ins[24], hasK = io2.con[24]
      for (let j = 0; j < 4; j++) { outs[8 + j].n = 1; outs[8 + j].st = false }
      for (let i = 0; i < n; i++) {
        let edge = false
        since++
        if (hasK) { const x = ck.L[0][i]; if (armK && x > 1) { armK = 0; edge = true; if (edges > 0) P = since; since = 0 } else if (!armK && x < 0.1) armK = 1 }
        else if (tr.dBeat > 0) { P = 1 / tr.dBeat; const bt = Math.floor(tr.beat0 + i * tr.dBeat + 1e-7); if (bt !== lastBeat) { lastBeat = bt; edge = true } }
        if (edge) edges++
        for (let j = 0; j < 4; j++) {
          const r = RAT[Math.round(p[DV[j]])]
          if (edge) { if (r >= 1) ph[j] = 0; else { const N = Math.round(1 / r); if ((edges - 1) % N === 0) ph[j] = 0 } }
          if (P > 0 && edges > 0) { outs[8 + j].L[0][i] = ph[j] - Math.floor(ph[j]) < 0.5 ? 10 : 0; ph[j] += r / P } else outs[8 + j].L[0][i] = 0
        }
      }
      for (let j = 0; j < 4; j++) outs[8 + j].R[0].set(outs[8 + j].L[0].subarray(0, n))
    }
  }
}
