/**
 * CW-805 사용자 조작 행동에서 컨트롤 만들기 — "결과 화면에서 끄는 손짓"을 노드의 실제 값(param.set)에 묶는 조작기.
 * 노브·숫자 입력은 그대로(이것은 하나 더). 묶음은 명령·실행 취소 경로 그대로: 끌기 한 번 = 실행 취소 한 칸(gesture).
 * 다른 작품으로 옮기면 같은 종류·같은 값 id를 가진 노드에 다시 묶는다(없으면 그렇다고 말하고 묶음을 고칠 수 있음). AI가 몰래 화면을 바꾸지 않음.
 */
import type { NodeId, Project } from '../model/types.ts'

export interface GestureControl { id: string; name: string; nodeKind: string; nodeId: NodeId; x: string | null; y: string | null; /** 화면 너비만큼 끌면 값 범위의 몇 배 */ gain: number }
export const MAX_CONTROLS = 20

/** 끈 거리(화면 비율, 오른쪽·위가 +)에서 새 값 — 범위 안으로 */
export function controlValue(p: Project, c: GestureControl, axis: 'x' | 'y', start: number, d: number): number | null {
  const id = axis === 'x' ? c.x : c.y
  const q = id ? p.composition.nodes[c.nodeId]?.params.find((x) => x.id === id) : undefined
  if (!q || !Number.isFinite(d)) return null
  const v = start + d * c.gain * (q.max - q.min)
  return Math.round(Math.min(q.max, Math.max(q.min, v)) * 10000) / 10000
}

/** 다른 작품에서: 같은 노드가 있으면 그것, 없으면 같은 종류이면서 그 값 id들을 가진 첫 노드 */
export function rebind(p: Project, c: GestureControl): { ok: true; control: GestureControl } | { ok: false; why: string } {
  const has = (id: NodeId) => { const n = p.composition.nodes[id]; return !!n && n.kind === c.nodeKind && [c.x, c.y].every((k) => k === null || n.params.some((q) => q.id === k)) }
  if (has(c.nodeId)) return { ok: true, control: c }
  const other = p.composition.nodeOrder.find(has)
  return other ? { ok: true, control: { ...c, nodeId: other } } : { ok: false, why: `이 작품에 ${c.nodeKind} 노드 중 ${[c.x, c.y].filter(Boolean).join('·')} 값을 가진 것이 없어요 — 묶을 값을 바꿔 주세요` }
}
