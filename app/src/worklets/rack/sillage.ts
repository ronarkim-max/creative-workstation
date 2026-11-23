// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack-c.test.ts)이 지킴
/**
 * 랙 모듈 구현 — sillage(두 엔벨로프 팔로워). 바깥을 가져오지 않음. 근거: 매뉴얼 sillage 절 · defs src.
 * 검출: peak(|x|) 또는 rms(창 = rel). 엔벨로프: 오를 때 atk, 내릴 때 rel 시상수(지수). env 출력 = 그 세기(볼트 그대로 — 10V 입력 = 10V).
 * gate: env가 thr(dBFS, 0dBFS = 10V)을 넘으면 켬, thr − 히스테리시스 아래로 내려가면 끔. dc 끔: 5Hz 직류 막기 뒤 검출(오래 잡은 게이트도 0으로 내려감) · dc 켬: 그대로(게이트로 엔벨로프 생성기).
 * 폴리 입력은 채널을 더해 하나로. 추정: 직류 막기 5Hz · rms 창 = rel.
 */
/* eslint-disable */
// oxlint-disable
export function sillageImpl(K: any) {
  return (io: any) => {
    const L = ['a', 'b'].map((c) => ({ at: io.ix['at' + c], rl: io.ix['rl' + c], th: io.ix['th' + c], hy: io.ix['hy' + c], rm: io.ix['rm' + c], dc: io.ix['dc' + c] }))
    const s = [0, 1].map(() => ({ xp: 0, yp: 0, ms: 0, env: 0, g: false }))
    const R = Math.exp((-2 * Math.PI * 5) / K.SR)
    return (io2: any, n: number) => {
      const p = io2.p, outs = io2.outs
      for (let k = 0; k < 2; k++) {
        const q = L[k], st = s[k], inp = io2.ins[k], env = outs[k * 2], gate = outs[k * 2 + 1]
        env.n = gate.n = 1; env.st = gate.st = false
        const kA = 1 - Math.exp(-1 / Math.max(1, (p[q.at] / 1000) * K.SR)), kR = 1 - Math.exp(-1 / Math.max(1, (p[q.rl] / 1000) * K.SR))
        const thr = p[q.th], hy = p[q.hy], rms = p[q.rm] > 0.5, dc = p[q.dc] > 0.5
        for (let i = 0; i < n; i++) {
          let x = 0; for (let c = 0; c < inp.n; c++) x += inp.L[c][i]
          if (!dc) { const y = x - st.xp + R * st.yp; st.xp = x; st.yp = y; x = y }
          let lvl
          if (rms) { st.ms += (x * x - st.ms) * kR; lvl = Math.sqrt(st.ms) } else lvl = Math.abs(x)
          st.env += (lvl - st.env) * (lvl > st.env ? kA : kR)
          const db = 20 * Math.log10(Math.max(st.env, 1e-9) / 10)
          if (!st.g && db > thr) st.g = true; else if (st.g && db < thr - hy) st.g = false
          env.L[0][i] = st.env; gate.L[0][i] = st.g ? 10 : 0
        }
        env.R[0].set(env.L[0].subarray(0, n)); gate.R[0].set(gate.L[0].subarray(0, n))
      }
    }
  }
}
