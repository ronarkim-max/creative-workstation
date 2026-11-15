// @ts-nocheck — 처리기에 글로 실리는 계산 함수(색인 접근이 많음). 형식 대신 단위 시험(loop/music-rack*.test.ts)이 지킴
/**
 * 랙 모듈 구현 — liasse(묶음 조종). 값 바꾸기(fire·walk·bypass)는 실시간 밖의 편집 명령(model/music-rack.ts liasseFire·liasseWalk·liasseBypass).
 * 여기서는 rnd·step 입력의 상승 모서리(1V 위 · 0.1V 아래 다시 무장)마다 pas 출력에 트리거(10V, 1ms)를 낸다 — rnd = 멤버 수만큼(1ms 간격, 추정), step = 하나.
 * 멤버 수는 정의에 없으므로 io.members(실행기가 안 줌 — 0이면 1개로 셈, 추정).
 */
/* eslint-disable */
// oxlint-disable
export function liasseImpl(K: any) {
  return (io: any) => {
    const arm = [true, true]
    let left = 0, gap = 0, hold = 0
    const ms = Math.max(1, Math.round(K.SR * 0.001))
    return (io2: any, n: number) => {
      const r = io2.ins[0], st = io2.ins[1], out = io2.outs[0]
      out.n = 1; out.st = false
      const members = Math.max(1, io2.members | 0)
      const L = out.L[0]
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < 2; j++) {
          if (!io2.con[j]) continue
          const x = (j ? st : r).L[0][i]
          if (arm[j] && x > 1) { arm[j] = false; left += j ? 1 : members } else if (!arm[j] && x < 0.1) arm[j] = true
        }
        // 트리거 차례: 높음 ms → 낮음 ms → 다음
        if (hold > 0) { L[i] = 10; if (--hold === 0) gap = ms }
        else if (gap > 0) { L[i] = 0; gap-- }
        else if (left > 0) { left--; L[i] = 10; hold = ms - 1; if (hold === 0) gap = ms }
        else L[i] = 0
      }
      out.R[0].set(L.subarray(0, n))
    }
  }
}
