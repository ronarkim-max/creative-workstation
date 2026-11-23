// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — volet(여덟 게이트 링). 바깥을 가져오지 않음. 근거: 매뉴얼 volet 절 · defs src.
 * 시간: 트랜스포트 박(io2.bus.beat0 + i·dBeat). 채널 k 스텝 = floor(박 × 박당 스텝(res)) · 위치 = (스텝 − shift) mod 길이 · 패턴 비트가 켜졌으면 켠 스텝.
 * 엔벨로프(스텝 길이의 몫): 켠 스텝 안에서 att(그 스텝 시작 값에서 1로) → dec(sus로) → sus · 꺼진 스텝에서는 rel(스텝의 몫)로 0까지 · 0인 단계는 건너뜀 · att+dec>1이면 줄임.
 * 곡선: 지수(기본) / 직선. 레인 = env×10V×mix×amount(inv면 1−env) → slew(초, 한 극). 게이트 = 켠 스텝 10V(inv면 반대). 채널 출력 = 채널 입력 × 레인/10(audio gate).
 * 추정: amount 입력 = cv/10(0..1) · 지수 곡선 식 1−e^(−5x) 정규화.
 */
/* eslint-disable */
// oxlint-disable
export function voletImpl(K: any) {
  return (io: any) => {
    const ix = (n: string, k: number) => io.ix[n + k]
    const st = Array.from({ length: 8 }, () => ({ idx: -1e9, start: 0, e: 0, endLvl: 0, on: false, lane: 0 }))
    const SPB = [1, 2, 3, 4, 6, 8]
    const ex = (x: number, lin: boolean) => (lin ? x : (1 - Math.exp(-5 * x)) / (1 - Math.exp(-5)))
    return (io2: any, n: number) => {
      const p = io2.p, tr = io2.bus, outs = io2.outs, amtIn = io2.ins[8], hasAmt = io2.con[8]
      for (let k = 0; k < 8; k++) {
        const s = st[k], kk = k + 1
        const pat = p[ix('pt', kk)] >>> 0, len = Math.round(p[ix('ln', kk)]), spb = SPB[Math.round(p[ix('rs', kk)])], sh = Math.round(p[ix('sh', kk)])
        let a = p[ix('at', kk)], d = p[ix('dc', kk)]; const sus = p[ix('su', kk)], rel = p[ix('rl', kk)]
        if (a + d > 1) { const sc = 1 / (a + d); a *= sc; d *= sc }
        const mix = p[ix('mx', kk)], inv = p[ix('iv', kk)] > 0.5, lin = p[ix('cu', kk)] > 0.5, sw = p[ix('sw', kk)]
        const kS = sw > 0 ? 1 - Math.exp(-1 / (sw * K.SR)) : 1
        const lane = outs[k * 3], gate = outs[k * 3 + 1], out = outs[k * 3 + 2], inp = io2.ins[k]
        lane.n = gate.n = 1; lane.st = gate.st = false
        out.n = inp.n; out.st = true
        for (let i = 0; i < n; i++) {
          const raw = (tr.beat0 + i * tr.dBeat) * spb, idx = Math.floor(raw + 1e-7), u = Math.max(0, raw - idx) // 1e-7: 박 위치 소수 오차로 스텝이 한 표본 늦게 바뀌지 않게
          if (idx !== s.idx) {
            const pos = (((idx - sh) % len) + len) % len
            s.on = ((pat >>> pos) & 1) === 1
            s.start = s.e; s.endLvl = s.e; s.idx = idx
          }
          let e
          if (s.on) {
            if (a > 0 && u < a) e = s.start + (1 - s.start) * ex(u / a, lin)
            else if (d > 0 && u < a + d) e = 1 - (1 - sus) * ex((u - a) / d, lin)
            else e = a + d > 0 || sus < 1 ? sus : 1
            if (a === 0 && d === 0) e = sus
          } else e = rel > 0 && u < rel ? s.endLvl * (1 - ex(u / rel, lin)) : 0
          s.e = e
          const amt = hasAmt ? K.clamp(amtIn.L[0][i] / 10, 0, 1) : 1
          const target = (inv ? 1 - e : e) * 10 * mix * amt
          s.lane += (target - s.lane) * kS
          lane.L[0][i] = s.lane
          gate.L[0][i] = (s.on !== inv) ? 10 : 0
          const g = s.lane / 10
          for (let c = 0; c < inp.n; c++) { out.L[c][i] = inp.L[c][i] * g; out.R[c][i] = inp.R[c][i] * g }
        }
        lane.R[0].set(lane.L[0].subarray(0, n)); gate.R[0].set(gate.L[0].subarray(0, n))
      }
    }
  }
}
