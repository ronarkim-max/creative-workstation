/**
 * FX-17(E-07 값 바꾸기): 같은 작품(저장소가 준 바뀌지 않는 판)의 plan을 화면 여러 곳(구조 화면 · 속성 Reach · 결과 범위)이 따로 셈 → 한 번만.
 * 작품 객체가 열쇠(WeakMap — 판이 버려지면 같이 사라짐). 저장소 판처럼 **고쳐 쓰지 않는 작품**에만 쓴다(제자리에서 고치는 작품은 plan()을 직접).
 */
import type { Project } from '../model/types.ts'
import { plan, type Plan } from '../loop/plan.ts'

const memo = new WeakMap<Project, Plan>()
export function planOf(p: Project): Plan {
  let r = memo.get(p)
  if (!r) { r = plan(p); memo.set(p, r) }
  return r
}
