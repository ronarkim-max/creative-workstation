// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — grille(XY 드럼 지도). 바깥을 가져오지 않음. 근거: 매뉴얼 grille 절 · defs src.
 * 패턴: 레인마다 네 모서리 16스텝 세기 표(**우리가 만든 것** — 상용 뱅크 아님)를 x·y로 쌍선형 섞음. 레인 위치 = 스텝 수 mod length(16칸 표를 되풀이).
 * 스텝: clk 상승(꽂혔으면) 또는 트랜스포트 16분. 씨앗: 마디(16스텝 창)마다 하나 — turing 확률로 앞 마디 씨앗을 다시 씀. 모든 결정 = 씨앗·레인·스텝·목적의 해시.
 * density: 세기 ≥ 1 − density면 침(최대 = 세기 있는 칸 전부, 0 = 최대 세기만). break: 마디마다 레인 확률로 지도를 벗어나 칸의 3/10을 다시 씀.
 * chaos: 칸을 chaos×0.2 확률로 뒤집음. fill: fill 게이트가 높거나(evry면 4마디째) 빈 칸을 amt 확률로 0.5 세기로. ratchet: <0.5면 친 칸 뒤 빈 칸을 rt×2 확률로 반 세기,
 * ≥0.5면 친 칸 반 스텝 뒤 3/4 세기 두 번째 타를 (rt−0.5)×2 확률로. 트리거 = 10V 1ms · vel = 마지막 타 세기×10V.
 * 추정: 표·모서리 배치 · 해시 식 · break 다시 쓰기 세기 · fill 세기 0.5 · 창 = 16스텝.
 */
/* eslint-disable */
// oxlint-disable
export function grilleImpl(K: any) {
  return (io: any) => {
    const T = [
      [[1,0,0,0,.6,0,0,0,1,0,0,0,.6,0,0,0],[1,0,0,.4,0,0,1,0,0,0,1,0,0,0,0,.5],[1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0],[1,0,.5,0,0,.7,0,0,1,0,0,.5,0,.7,0,0]],
      [[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0],[0,0,0,0,1,0,0,.4,0,.5,0,0,1,0,.3,0],[0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0],[0,.3,0,0,1,0,.4,0,0,.6,0,.3,1,0,.5,.7]],
      [[.5,0,1,0,.5,0,1,0,.5,0,1,0,.5,0,1,0],[.9,.4,.9,.4,.9,.4,.9,.4,.9,.4,.9,.4,.9,.4,.9,.4],[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0],[.8,.3,.6,.9,.2,.7,.5,.4,.8,.3,.6,1,.2,.7,.5,.4]],
      [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,.6,0],[0,0,0,.5,0,0,0,0,0,0,0,.5,0,0,0,0],[0,0,0,0,0,0,.4,0,0,0,0,0,0,0,0,0],[.6,0,0,.6,0,0,.6,0,0,.6,0,0,.6,0,.6,0]],
    ]
    const mix32 = (h: number) => { h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0 }
    const H = (a: number, b: number, c: number, d: number) => mix32(mix32(mix32(mix32(a ^ 0x9e3779b9) ^ b) ^ (c + 0x632be5ab)) ^ (d * 2654435761)) / 4294967296
    const X = io.ix.x, Y = io.ix.y, CH = io.ix.chaos, FL = io.ix.fill, EV = io.ix.evry, TU = io.ix.turing
    let cnt = -1, lastIdx = -1e9, bar = -1, seed = 0, armC = 1, armR = 1, since = 0, period = 6000
    const trigLeft = new Int32Array(4), vel = new Float64Array(4), played = new Uint8Array(4), prevVel = new Float64Array(4), pend = new Int32Array(4).fill(-1), pendVel = new Float64Array(4)
    const IX_ln = Array.from({ length: 4 }, (_, i) => io.ix['ln' + (i + 1)]), IX_bk = Array.from({ length: 4 }, (_, i) => io.ix['bk' + (i + 1)]), IX_dn = Array.from({ length: 4 }, (_, i) => io.ix['dn' + (i + 1)]), IX_rt = Array.from({ length: 4 }, (_, i) => io.ix['rt' + (i + 1)]) // 이름 → 번호를 미리(블록마다 글을 잇지 않음)
    const step = (p: any, fillOn: boolean) => {
      cnt++
      const b = Math.floor(cnt / 16), sib = cnt - b * 16
      if (b !== bar) { seed = b > 0 && bar >= 0 && H(io.seed, b, 7, 0) < p[TU] ? seed : mix32(io.seed ^ Math.imul(b + 1, 0x27d4eb2d)); bar = b }
      const x = p[X], y = p[Y]
      for (let l = 0; l < 4; l++) {
        const len = Math.round(p[IX_ln[l]]), pos = cnt % len, c = pos % 16, t = T[l]
        let v = (t[0][c] * (1 - x) + t[1][c] * x) * (1 - y) + (t[2][c] * (1 - x) + t[3][c] * x) * y
        if (H(seed, l, 1, b) < p[IX_bk[l]] && H(seed, l, 2, sib) < 0.3) v = H(seed, l, 3, sib) < 0.5 ? 0.3 + 0.7 * H(seed, l, 4, sib) : 0
        if (H(seed, l, 5, sib) < p[CH] * 0.2) v = v > 0 ? 0 : 0.4 + 0.6 * H(seed, l, 6, sib)
        const fills = fillOn || (p[EV] > 0.5 && p[FL] > 0 && b % 4 === 3)
        if (fills && v === 0 && H(seed, l, 8, sib) < p[FL]) v = 0.5
        const dn = p[IX_dn[l]], rt = p[IX_rt[l]]
        let hit = v > 0 && v >= 1 - dn - 1e-9
        let hv = v
        if (!hit && rt > 0 && rt < 0.5 && played[l] && H(seed, l, 9, sib) < rt * 2) { hit = true; hv = prevVel[l] * 0.5 }
        if (hit) { trigLeft[l] = Math.round(0.001 * K.SR); vel[l] = hv; if (rt >= 0.5 && H(seed, l, 10, sib) < (rt - 0.5) * 2) { pend[l] = Math.round(period / 2); pendVel[l] = hv * 0.75 } }
        played[l] = hit ? 1 : 0; if (hit) prevVel[l] = hv
      }
    }
    return (io2: any, n: number) => {
      const p = io2.p, tr = io2.bus, outs = io2.outs, clk = io2.ins[0], fl = io2.ins[1], rs = io2.ins[2]
      for (const o of outs) { o.n = 1; o.st = false }
      for (let i = 0; i < n; i++) {
        if (io2.con[2]) { const r = rs.L[0][i]; if (armR && r > 1) { armR = 0; cnt = -1; bar = -1; lastIdx = -1e9 } else if (!armR && r < 0.1) armR = 1 }
        const fillOn = io2.con[1] && fl.L[0][i] > 1
        since++
        if (io2.con[0]) {
          const c = clk.L[0][i]
          if (armC && c > 1) { armC = 0; if (since > 1 && cnt >= 0) period = since; since = 0; step(p, fillOn) } else if (!armC && c < 0.1) armC = 1
        } else if (tr.dBeat > 0) {
          period = 1 / (4 * tr.dBeat)
          const idx = Math.floor((tr.beat0 + i * tr.dBeat) * 4 + 1e-7)
          if (idx !== lastIdx) { if (lastIdx === -1e9) cnt = idx - 1; lastIdx = idx; step(p, fillOn) }
        }
        for (let l = 0; l < 4; l++) {
          if (pend[l] >= 0 && pend[l]-- === 0) { trigLeft[l] = Math.round(0.001 * K.SR); vel[l] = pendVel[l] }
          outs[l * 2].L[0][i] = trigLeft[l] > 0 ? 10 : 0
          if (trigLeft[l] > 0) trigLeft[l]--
          outs[l * 2 + 1].L[0][i] = vel[l] * 10
        }
      }
      for (const o of outs) o.R[0].set(o.L[0].subarray(0, n))
    }
  }
}
