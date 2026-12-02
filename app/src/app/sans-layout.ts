/**
 * FX-17(E-07): 구조 끌기는 걸음마다 node.move를 넣는다 — 작품에서 바뀌는 것은 layout(노드 자리)뿐.
 * 자리와 상관없는 분석(plan·소리 영향·원리 지도)이 작품 객체 하나에 묶여 걸음마다 다시 돌던 것을 막는다:
 * layout 말고 모든 위 칸이 같은 객체면 앞 작품을 그대로 돌려준다(그 분석은 layout을 읽지 않음 — 자리를 그리는 곳에는 쓰지 말 것).
 */
import { useRef } from 'react'
import type { Project } from '../model/types.ts'

const sameButLayout = (a: Project, b: Project) => {
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => k === 'layout' || (a as unknown as Record<string, unknown>)[k] === (b as unknown as Record<string, unknown>)[k])
}
export function useSansLayout(p: Project): Project {
  const kept = useRef(p)
  if (kept.current !== p && !sameButLayout(kept.current, p)) kept.current = p
  return kept.current
}
