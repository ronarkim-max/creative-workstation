/**
 * D9-2 바깥에서 바뀐 것(명세 D9 2절 "외부 창 직접 편집 → 관측 변경 반영 · 1초 관측으로 개별 행동을 모르면 관측 묶음"):
 * 받은 구조 순간 둘 사이 차이를 묶음 하나로. 우리가 보낸 것(앱 범위 이름 · 우리가 넣은 값)은 빼서 echo가 사람 편집처럼 보이지 않게(T04).
 * 바깥 프로그램 자체의 실행 취소(Ctrl+Z)도 여기서 같은 묶음으로 보임(T07 — 무엇을 눌렀는지는 모름, 바뀐 결과만).
 */
import type { TdOp, TdStructure } from './td-structure.ts'

export interface Observed { added: string[]; removed: string[]; rewired: string[]; values: string[] }
/** 앱 범위(우리가 짓는 이름): Max ai_·cwai_ 물체 · TD /cw_ 아래 */
export const isOurs = (path: string) => /(^|\/)(ai_|cwai_)/.test(path) || /^\/cw_/.test(path)
const wires = (o: TdOp) => JSON.stringify([o.inputs, o.at ?? null, o.refs])
const val = (v: unknown) => (typeof v === 'number' ? Number(v.toFixed(6)) : v)

/** sent(path·par → 우리가 넣은 값): 같은 값으로 바뀐 것은 우리 echo */
export function observeDiff(prev: TdStructure, next: TdStructure, sent: ReadonlyMap<string, unknown> = new Map()): Observed {
  const a = new Map(prev.ops.map((o) => [o.path, o])), b = new Map(next.ops.map((o) => [o.path, o]))
  const out: Observed = { added: [], removed: [], rewired: [], values: [] }
  for (const [p, o] of b) {
    if (isOurs(p)) continue
    const was = a.get(p)
    if (!was) { out.added.push(`${o.name} (${p})`); continue }
    if (wires(was) !== wires(o)) out.rewired.push(o.name)
    const pv = new Map(was.pars.map((x) => [x.name, x]))
    for (const x of o.pars) {
      const y = pv.get(x.name)
      if (!y || x.mode !== 'constant' || y.mode !== 'constant' || val(x.value) === val(y.value)) continue // 식이 정하는 값은 관측 변경이 아님
      if (sent.has(`${p}.${x.name}`) && val(sent.get(`${p}.${x.name}`)) === val(x.value)) continue
      out.values.push(`${o.name}.${x.label || x.name} ${String(val(y.value))} → ${String(val(x.value))}`)
    }
  }
  for (const [p, o] of a) if (!b.has(p) && !isOurs(p)) out.removed.push(`${o.name} (${p})`)
  return out
}
export const isEmpty = (o: Observed) => !o.added.length && !o.removed.length && !o.rewired.length && !o.values.length
