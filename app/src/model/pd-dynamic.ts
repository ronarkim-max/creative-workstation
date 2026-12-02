/**
 * D1 3차 검토 N1′ — 정직한 표시: 패치 글이 짓는 맨 위 상자 수. 엔진이 실제로 가진 상자가 더 많으면 그 차이는 패치가 실행 중에 지은
 * **동적 상자**(Pd 동적 패칭 — 허락하는 창작 기법 · 사용자 캔버스 안이라 보이고 다시 지으면 사라짐)라고 구조 칸이 말한다.
 *  - 평평한 글: 상자 머리말(obj·msg·floatatom·symbolatom·listbox·text) 문장 수 · clear는 0부터
 *  - 판 2 실행 글(__pdx 1 … 0): 깊이 0의 `#X 상자` + 하위 캔버스를 닫는 `#X restore`(부모에 상자 하나)
 */
import { fudiStatements } from './music-pd.ts'

const BOX = new Set(['obj', 'msg', 'floatatom', 'symbolatom', 'listbox', 'text'])

export function pdRootBoxCount(patch: string): number {
  let n = 0, depth = 0, pdx = false
  for (const st of fudiStatements(patch)) {
    const w = st.trim().split(/\s+/)
    if (w[0] === '__pdx') { pdx = w[1] === '1'; depth = 0; continue }
    if (pdx && w[0] === '#N' && w[1] === 'canvas') { depth++; continue }
    if (pdx && w[0] === '#X') {
      if (w[1] === 'restore') { depth = Math.max(0, depth - 1); if (depth === 0) n++; continue }
      if (depth === 0 && BOX.has(w[1] ?? '')) n++
      continue
    }
    if (w[0] === 'clear') { n = 0; continue }
    if (BOX.has(w[0] ?? '')) n++
  }
  return n
}

/** 엔진 상자 수 − 글이 짓는 상자 수(0 이하면 0) — **맨 위 캔버스 기준 순 증가**(지었다 지운 것은 서로 빠짐 · 하위 패치 안 동적 상자는 안 셈 — 검토 4차 D1-4-4) */
export const pdDynamicBoxes = (patch: string, engineBoxes: number) => Math.max(0, engineBoxes - pdRootBoxCount(patch))
