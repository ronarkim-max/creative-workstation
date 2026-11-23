// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — coupe(여덟 헤드 샘플러). 바깥을 가져오지 않음. 근거: 매뉴얼 coupe 절 · defs src.
 * 목소리 9개: 헤드 1..8(각자 트리거 → 자기 출력 h k) + 체인(아홉째 — 켜진 헤드를 차례로, 출력 chain). 버퍼 하나(io.sample, 스테레오 ±1 → ±5V).
 * 헤드: start·end(0..1, end < start면 둘을 바꿔 읽음) · speed(0 = 멈춤) · dir(rev = 끝에서 시작으로) · tone · level · pan(동일 출력) · repeats(17 = ∞).
 * 전역: pitch(반음)·tone(헤드 tone에 더해 −1..1)·res·lvl·pan(헤드 팬에 더함)·xf(ms — 헤드 시작/끝/바뀜에서 디클릭 페이드, 0 = 끔)·choke(on: 체인이 시작하면 헤드 목소리를 멈춤).
 * 추정: 헤드 트리거 단자(tr k)·헤드 출력은 매뉴얼에 단자 이름이 없음 · 체인은 gate가 꺼지면 멈춤 · clk 상승 = 다음 헤드로 바로 · pitch 입력(1V/oct)은 체인 속도에만 곱함(key poly·key mono 모드는 미구현) ·
 * 체인 7모드 중 앞으로만 · 페이드는 끝에서 xf만큼 미리 줄임(구간이 짧으면 구간 반) · tone: 가운데 아래 LP 20kHz→40Hz(로그), 위 HP 20Hz→8kHz(로그), TPT SVF.
 */
/* eslint-disable */
// oxlint-disable
export function coupeImpl(K: any) {
  return (io: any) => {
    const H = 8
    const PI = (nm: string) => io.ix[nm]
    const ON: number[] = [], S: number[] = [], E: number[] = [], SP: number[] = [], DR: number[] = [], TN: number[] = [], LV: number[] = [], PN: number[] = [], RP: number[] = []
    for (let k = 1; k <= H; k++) { ON.push(PI('on' + k)); S.push(PI('s' + k)); E.push(PI('e' + k)); SP.push(PI('sp' + k)); DR.push(PI('dr' + k)); TN.push(PI('tn' + k)); LV.push(PI('lv' + k)); PN.push(PI('pn' + k)); RP.push(PI('rp' + k)) }
    const GP = PI('pitch'), GT = PI('tone'), GR = PI('res'), GL = PI('lvl'), GPN = PI('pan'), XF = PI('xf'), CH = PI('choke')
    const iGate = io.inIx.gate, iClk = io.inIx.clk, iPitch = io.inIx.pitch, iTr = [] as number[]
    for (let k = 1; k <= H; k++) iTr.push(io.inIx['tr' + k])
    const oChain = io.outIx.chain, oMix = io.outIx.mix, oH = [] as number[]
    for (let k = 1; k <= H; k++) oH.push(io.outIx['h' + k])
    // 목소리 상태: 0..7 헤드, 8 체인
    const V = 9
    const play = new Uint8Array(V), head = new Int32Array(V), pos = new Float64Array(V), left = new Int32Array(V), fade = new Float64Array(V)
    const z = new Float64Array(V * 4) // SVF 상태(왼 s1 s2 · 오 s1 s2)
    const armTr = new Uint8Array(H).fill(1)
    let armGate = 1, armClk = 1
    const startHead = (v: number, h: number, p: any, len: number) => {
      play[v] = 1; head[v] = h; left[v] = Math.round(p[RP[h]]); fade[v] = 0
      let a = p[S[h]], b = p[E[h]]; if (b < a) { const t = a; a = b; b = t }
      pos[v] = p[DR[h]] > 0.5 ? b * len - 1 : a * len
    }
    const nextOn = (from: number, p: any) => { for (let j = 1; j <= H; j++) { const h = (from + j) % H; if (p[ON[h]] > 0.5) return h } return -1 }
    const firstOn = (p: any) => { for (let h = 0; h < H; h++) if (p[ON[h]] > 0.5) return h; return -1 }
    return (io2: any, n: number) => {
      const p = io2.p, ins = io2.ins, outs = io2.outs, smp = io2.sample
      for (const o of outs) { o.n = 1; o.st = true; o.L[0].fill(0, 0, n); o.R[0].fill(0, 0, n) }
      if (!smp || !smp.len) return
      const len = smp.len, sL = smp.ch[0], sR = smp.ch[1] || smp.ch[0], rateK = smp.rate / K.SR
      const xfN = p[XF] > 0 ? Math.max(1, (p[XF] / 1000) * K.SR) : 0
      const gate = ins[iGate], clk = ins[iClk], pin = ins[iPitch]
      for (let i = 0; i < n; i++) {
        // 트리거·게이트(1V 위 상승 · 0.1V 아래 다시 무장)
        for (let h = 0; h < H; h++) { if (!io2.con[iTr[h]]) continue; const x = ins[iTr[h]].L[0][i]; if (armTr[h] && x > 1) { armTr[h] = 0; startHead(h, h, p, len) /* 헤드 트리거는 on과 상관없이(on은 체인 차례) — 추정 */ } else if (!armTr[h] && x < 0.1) armTr[h] = 1 }
        if (io2.con[iGate]) {
          let g = 0; for (let c = 0; c < gate.n; c++) if (gate.L[c][i] > g) g = gate.L[c][i] // 폴리 게이트: 아무 채널이든
          if (armGate && g > 1) { armGate = 0; const h = firstOn(p); if (h >= 0) { startHead(8, h, p, len); if (p[CH] > 0.5) for (let v = 0; v < H; v++) play[v] = 0 } }
          else if (!armGate && g < 0.1) { armGate = 1; play[8] = 0 }
        }
        if (io2.con[iClk]) { const x = clk.L[0][i]; if (armClk && x > 1) { armClk = 0; if (play[8]) { const h = nextOn(head[8], p); if (h >= 0) startHead(8, h, p, len) } } else if (!armClk && x < 0.1) armClk = 1 }
        const pv = io2.con[iPitch] ? pin.L[0][i] : 0
        for (let v = 0; v < V; v++) {
          if (!play[v]) continue
          const h = head[v]
          let a = p[S[h]], b = p[E[h]]; if (b < a) { const t = a; a = b; b = t }
          const A = Math.floor(a * len), B = Math.max(A + 1, Math.floor(b * len))
          const rev = p[DR[h]] > 0.5
          const inc = p[SP[h]] * rateK * Math.pow(2, p[GP] / 12 + (v === 8 ? pv : 0))
          let x = pos[v]
          // 읽기(선형 보간)
          const i0 = Math.floor(x), fr = x - i0, i1 = Math.min(B - 1, i0 + 1), j0 = K.clamp(i0, 0, len - 1), j1 = K.clamp(i1, 0, len - 1)
          let l = sL[j0] + (sL[j1] - sL[j0]) * fr, r = sR[j0] + (sR[j1] - sR[j0]) * fr
          // 디클릭: 시작에서 오르고, 끝 xf 전부터 내림
          let g = 1
          if (xfN > 0) {
            const span = B - A, w = Math.min(xfN, span / 2)
            fade[v] = Math.min(1, fade[v] + 1 / w)
            const toEnd = rev ? x - A : B - x
            g = inc > 0 ? Math.min(fade[v], K.clamp(toEnd / inc / w, 0, 1)) : fade[v]
          }
          // 톤(헤드 + 전역): 아래 LP · 위 HP
          const tone = K.clamp(p[TN[h]] + p[GT], -1, 1), res = p[GR]
          if (tone !== 0) {
            const lp = tone < 0, u = Math.abs(tone)
            const f = lp ? 20000 * Math.pow(40 / 20000, u) : 20 * Math.pow(8000 / 20, u)
            const gg = Math.tan((Math.PI * Math.min(f, K.SR * 0.45)) / K.SR), kk = 2 - 2 * res, a1 = 1 / (1 + gg * (gg + kk)), a2 = gg * a1, a3 = gg * a2
            const zi = v * 4
            let s1 = z[zi], s2 = z[zi + 1], v3 = l - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3
            z[zi] = 2 * v1 - s1; z[zi + 1] = 2 * v2 - s2
            l = lp ? v2 : l - kk * v1 - v2
            s1 = z[zi + 2]; s2 = z[zi + 3]; v3 = r - s2; v1 = a1 * s1 + a2 * v3; v2 = s2 + a2 * s1 + a3 * v3
            z[zi + 2] = 2 * v1 - s1; z[zi + 3] = 2 * v2 - s2
            r = lp ? v2 : r - kk * v1 - v2
          }
          const pan = K.clamp(p[PN[h]] + p[GPN], -1, 1), th = (pan + 1) * Math.PI / 4
          const lev = p[LV[h]] * p[GL] * g * 5
          const ol = l * Math.cos(th) * Math.SQRT2 * lev, orr = r * Math.sin(th) * Math.SQRT2 * lev
          const out = v === 8 ? outs[oChain] : outs[oH[v]]
          out.L[0][i] += ol; out.R[0][i] += orr
          outs[oMix].L[0][i] += ol; outs[oMix].R[0][i] += orr
          // 다음 표본
          x += rev ? -inc : inc
          const done = rev ? x < A : x >= B
          if (inc === 0) { pos[v] = x; continue } // 속도 0 = 멈춤(제자리 소리)
          if (done) {
            const reps = Math.round(p[RP[h]])
            if (reps >= 17 || left[v] > 1) { if (reps < 17) left[v]--; x = rev ? B - 1 + (x - A) : A + (x - B); fade[v] = xfN > 0 ? 0 : 1 }
            else if (v === 8) { const nh = nextOn(h, p); if (nh >= 0) { startHead(8, nh, p, len); continue } play[v] = 0 }
            else play[v] = 0
          }
          pos[v] = x
        }
      }
    }
  }
}
