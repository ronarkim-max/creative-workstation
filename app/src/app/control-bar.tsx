/** CW-805 끌기 조작기 표시줄: 무엇에 묶였는지 보이고, 가로·세로에 묶을 값을 바꾸거나 끈다(노브·숫자 입력은 그대로). */
import type { Project } from '../model/types.ts'
import type { GestureControl } from '../loop/gesture-control.ts'

export function ControlBar({ control, project, onChange, onOff }: { control: GestureControl; project: Project; onChange: (c: GestureControl) => void; onOff: () => void }) {
  const n = project.composition.nodes[control.nodeId]
  const opts = n?.params ?? []
  const axis = (k: 'x' | 'y', label: string) => <label>{label}<select aria-label={`끌기 ${label}`} value={control[k] ?? ''} onChange={(e) => onChange({ ...control, [k]: e.target.value || null })}><option value="">없음</option>{opts.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}</select></label>
  return <aside className="control-bar" aria-label="끌기 조작기" onContextMenu={(e) => e.stopPropagation()}>
    <strong>끌기 조작기 · {n?.label ?? '노드 없음(다른 작품이면 끌 때 다시 묶어요)'}</strong>
    {axis('x', '가로')}{axis('y', '세로')}
    <label>세기<select aria-label="끌기 세기" value={control.gain} onChange={(e) => onChange({ ...control, gain: Number(e.target.value) })}>{[0.25, 0.5, 1, 2].map((g) => <option key={g} value={g}>×{g}</option>)}</select></label>
    <button onClick={onOff}>끄기(고르기로)</button>
  </aside>
}
