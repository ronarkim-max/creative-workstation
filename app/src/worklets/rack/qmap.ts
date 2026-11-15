// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — qmap(열여섯 매핑). 바깥을 가져오지 않음. 소리를 내지 않고, 슬롯마다 "대상 값 막대에 더할 몫"을 io.mapOut[0..15]에 쓴다 —
 * 실행기(rack-dsp.ts applyMaps)가 대상 모듈이 돌기 직전에 기준값 + 몫으로 바꿈. 구간 첫 표본만 읽음(블록 rate — 추정).
 * 단극: cv를 0..10V로 자르고 cv/10 · 양극: cv(−5..+5V)/10 → 몫 = (그 값) × 감쇠 + 오프셋. 꽂히지 않은 슬롯 = NaN(대상 그대로).
 */
/* eslint-disable */
// oxlint-disable
export function qmapImpl(K: any) {
  return (io: any) => {
    const AT: number[] = [], OF: number[] = [], PL: number[] = []
    for (let k = 1; k <= 16; k++) { AT.push(io.ix['at' + k]); OF.push(io.ix['of' + k]); PL.push(io.ix['pl' + k]) }
    io.mapOut = new Float64Array(16).fill(NaN)
    return (io2: any, _n: number) => {
      const p = io2.p, mo = io2.mapOut
      for (let s = 0; s < 16; s++) {
        if (!io2.con[s]) { mo[s] = NaN; continue }
        const cv = io2.ins[s].L[0][0]
        const v = p[PL[s]] > 0.5 ? K.clamp(cv, -5, 5) / 10 : K.clamp(cv, 0, 10) / 10
        mo[s] = v * p[AT[s]] + p[OF[s]]
      }
    }
  }
}
