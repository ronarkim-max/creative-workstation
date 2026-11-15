// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-d.test.ts)이 지킴
/**
 * 랙 모듈 구현 — clavier(화음·아르페지오 건반). 바깥을 가져오지 않음. 근거: 매뉴얼 clavier 절 · defs src(추정 표시).
 * 들어온 노트 = 입력 채널마다 게이트 상승(1V 위)·하강(0.1V 아래) — 피치(v/o)·세기(vel, 10V = 1)는 상승 순간 값.
 * hold 켬: 하강을 미뤄 둠(arp가 계속) · 끄면 이미 손 뗀 노트를 모두 놓음.
 * 화음(arp 끔): 노트마다 형의 음(5개까지)을 보이스에 — 보이스 = 가장 오래 쉰 보이스(rotate) · 더한 음 i는 strum·i ms 뒤에 켜짐 · 세기 차(cvel·10V).
 *   spread(반음, 추정): 12 = 붙은 배치 · 더한 음 중 짝수 번째(2·4)는 round((spread−12)/12)옥 이동.
 * arp: 트랜스포트 박에서 rate 칸마다 한 스텝 · 스윙 > 0.5면 홀수 스텝이 (swing−0.5)·2 스텝만큼 늦게 시작 · 게이트 = 남은 스텝 길이 × gate ·
 *   음 목록 = 누른 노트(낮은 순, order는 누른 순) × octaves · 모드 9(up·down·up-dn·dn-up·random·order·converge·diverge·chord — 순서 식은 추정).
 * 출력 채널 수 = poly(1..8, 우리 상한). 줄이면 넘친 보이스는 바로 닫힘.
 */
/* eslint-disable */
// oxlint-disable
export function clavierImpl(K: any) {
  return (io: any) => {
    const X = io.ix, MAXN = 16
    const CH = [[0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 4, 7, 11], [0, 3, 7, 10], [0, 5, 7], [0, 7, 12]]
    const RATE = [4, 2, 4 / 3, 1, 2 / 3, 0.5, 1 / 3, 0.25, 1 / 6, 0.125, 1 / 12, 1 / 16, 0.75, 1.5, 8 / 3]
    const inG = new Uint8Array(K.MAXCH), inNote = new Int32Array(K.MAXCH).fill(-1)
    // 눌린 노트: 피치(V)·세기(V)·누른 순번·손 뗌(hold 중)
    const nP = new Float64Array(MAXN), nV = new Float64Array(MAXN), nOrd = new Float64Array(MAXN), nUp = new Uint8Array(MAXN), nOn = new Uint8Array(MAXN)
    // 보이스: 게이트 · 피치 · 세기 · 주인 노트 · 켜질 때까지 남은 샘플 · 쉰 시간
    const vG = new Uint8Array(K.MAXCH), vP = new Float64Array(K.MAXCH), vV = new Float64Array(K.MAXCH), vOwn = new Int32Array(K.MAXCH).fill(-1), vWait = new Float64Array(K.MAXCH), vIdle = new Float64Array(K.MAXCH)
    const list = new Float64Array(MAXN * 4), lv = new Float64Array(MAXN * 4), ord = new Int32Array(MAXN)
    let seq = 0, lastIdx = -1, arpPitch = 0, arpVel = 0, arpOn = false, prevArp = -1, prevHold = 0
    const rnd = K.seeded(io.seed)
    const pickVoice = (poly: number) => { let b = 0, best = -1; for (let c = 0; c < poly; c++) { const sc = (vG[c] || vWait[c] > 0 ? -1e9 : 0) + vIdle[c]; if (sc > best) { best = sc; b = c } } return b }
    const release = (k: number) => { for (let c = 0; c < K.MAXCH; c++) if (vOwn[c] === k) { vG[c] = 0; vWait[c] = 0; vOwn[c] = -1 } }
    return (io2: any, n: number) => {
      const p = io2.p, vo = io2.ins[0], g = io2.ins[1], vel = io2.ins[2], oG = io2.outs[0], oP = io2.outs[1], oV = io2.outs[2]
      const poly = Math.max(1, Math.min(K.MAXCH, Math.round(p[X.poly]))), arp = p[X.arp] > 0.5, hold = p[X.hold] > 0.5
      for (let c = poly; c < K.MAXCH; c++) { vG[c] = 0; vWait[c] = 0 }
      if (prevArp !== (arp ? 1 : 0)) { for (let c = 0; c < K.MAXCH; c++) { vG[c] = 0; vWait[c] = 0; vOwn[c] = -1 } prevArp = arp ? 1 : 0; lastIdx = -1 }
      if (prevHold && !hold) for (let k = 0; k < MAXN; k++) if (nOn[k] && nUp[k]) { nOn[k] = 0; release(k) }
      prevHold = hold ? 1 : 0
      const tones = CH[Math.round(p[X.chord])] || CH[2], sOct = Math.round((p[X.spread] - 12) / 12), strum = (p[X.strum] / 1000) * K.SR, cvel = p[X.cvel] * 10
      const stepB = RATE[Math.round(p[X.rate])] || 0.25, sw = Math.max(0, (p[X.swing] - 0.5) * 2), gl = p[X.agate], octs = Math.round(p[X.oct]), mode = Math.round(p[X.amode])
      oG.n = oP.n = oV.n = poly; oG.st = oP.st = oV.st = false
      const gn = io2.con[1] ? g.n : 0
      for (let i = 0; i < n; i++) {
        // 1) 들어온 노트
        for (let c = 0; c < gn; c++) {
          const gv = g.L[c][i]
          if (!inG[c] && gv > 1) {
            inG[c] = 1
            let k = 0; while (k < MAXN && nOn[k]) k++
            if (k >= MAXN) { let o = 0; for (let j = 1; j < MAXN; j++) if (nOrd[j] < nOrd[o]) o = j; k = o; release(k) }
            nOn[k] = 1; nUp[k] = 0; nOrd[k] = seq++; nP[k] = io2.con[0] ? vo.L[vo.n === 1 ? 0 : Math.min(c, vo.n - 1)][i] : 0; nV[k] = io2.con[2] ? vel.L[vel.n === 1 ? 0 : Math.min(c, vel.n - 1)][i] : 10
            inNote[c] = k
            if (!arp) for (let t = 0; t < tones.length && t < 5; t++) {
              const v = pickVoice(poly)
              vOwn[v] = k; vG[v] = 0; vWait[v] = t * strum + (t === 0 ? 0 : 0.5)
              vP[v] = nP[k] + (tones[t] + (t >= 2 && t % 2 === 0 ? sOct * 12 : 0)) / 12
              vV[v] = Math.max(0, Math.min(10, nV[k] + (t > 0 ? cvel : 0)))
              if (t === 0) { vG[v] = 1; vWait[v] = 0 }
            }
          } else if (inG[c] && gv < 0.1) {
            inG[c] = 0
            const k = inNote[c]
            if (k >= 0 && nOn[k]) { if (hold) nUp[k] = 1; else { nOn[k] = 0; release(k) } }
            inNote[c] = -1
          }
        }
        // 2) 화음: 미뤄 둔 음(strum)
        if (!arp) for (let c = 0; c < poly; c++) if (vWait[c] > 0) { vWait[c] -= 1; if (vWait[c] <= 0) { vWait[c] = 0; if (vOwn[c] >= 0) vG[c] = 1 } }
        // 3) arp
        if (arp) {
          let m = 0
          for (let k = 0; k < MAXN; k++) if (nOn[k]) ord[m++] = k
          if (mode !== 5) for (let a = 1; a < m; a++) { const t = ord[a]; let b = a - 1; while (b >= 0 && nP[ord[b]] > nP[t]) { ord[b + 1] = ord[b]; b-- } ord[b + 1] = t }
          else for (let a = 1; a < m; a++) { const t = ord[a]; let b = a - 1; while (b >= 0 && nOrd[ord[b]] > nOrd[t]) { ord[b + 1] = ord[b]; b-- } ord[b + 1] = t }
          let L = 0
          for (let o = 0; o < octs; o++) for (let a = 0; a < m; a++) { list[L] = nP[ord[a]] + o; lv[L] = nV[ord[a]]; L++ }
          const beat = io2.bus.beat0 + i * io2.bus.dBeat, b = beat / stepB + 1e-9, idx = Math.floor(b), fr = b - idx
          const off = idx % 2 === 1 ? sw : 0, open = L > 0 && fr >= off && fr < off + (1 - off) * gl
          if (idx !== lastIdx && L > 0) {
            lastIdx = idx
            let j = 0
            if (mode === 0 || mode === 5) j = idx % L
            else if (mode === 1) j = L - 1 - (idx % L)
            else if (mode === 2 || mode === 3) { const per = Math.max(1, 2 * L - 2), q = idx % per; j = q < L ? q : per - q; if (mode === 3) j = L - 1 - j }
            else if (mode === 4) j = Math.floor(rnd() * L) % L
            else if (mode === 6) { const q = idx % L, h = q >> 1; j = q % 2 === 0 ? h : L - 1 - h } // 바깥에서 안으로
            else if (mode === 7) { const q = idx % L, mid = (L - 1) >> 1, h = (q + 1) >> 1; j = Math.min(L - 1, Math.max(0, q % 2 === 1 ? mid + h : mid - h)) } // 가운데서 밖으로
            arpPitch = list[j]; arpVel = lv[j]
          }
          if (mode === 8) { // chord: 스텝마다 목록 전부(보이스 수까지)
            for (let c = 0; c < poly; c++) { vG[c] = open && c < L ? 1 : 0; if (c < L) { vP[c] = list[c]; vV[c] = lv[c] } }
          } else { vG[0] = open ? 1 : 0; vP[0] = arpPitch; vV[0] = arpVel; for (let c = 1; c < poly; c++) vG[c] = 0 }
          arpOn = open
        }
        for (let c = 0; c < poly; c++) {
          oG.L[c][i] = vG[c] ? 10 : 0; oP.L[c][i] = vP[c]; oV.L[c][i] = vV[c]
          if (vG[c]) vIdle[c] = 0; else vIdle[c] += 1
        }
      }
      for (let c = 0; c < poly; c++) { oG.R[c].set(oG.L[c].subarray(0, n)); oP.R[c].set(oP.L[c].subarray(0, n)); oV.R[c].set(oV.L[c].subarray(0, n)) }
      void arpOn
    }
  }
}
