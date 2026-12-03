/**
 * D9-2 구조 칸 아래: 바깥에서 바뀐 것을 관측 묶음으로(받은 구조 순간 사이 차이 · 우리 echo 뺌 — loop/ext-observe.ts).
 * 바깥 프로그램 자체 실행 취소도 여기 같은 묶음으로 보임. 앱 실행 취소 기록에는 넣지 않음(사람이 그 프로그램에서 한 일 — 되돌리기는 그 프로그램에서).
 */
import { useSyncExternalStore } from 'react'
import { structureStores, type StructureSource } from '../loop/td-structure.ts'
import { isEmpty, observeDiff } from '../loop/ext-observe.ts'
import { externalHistory } from './external-edits.ts'

const SHOW = 5
export function ExtObserved({ source }: { source: StructureSource }) {
  const st = structureStores[source]
  const moments = useSyncExternalStore(st.subscribe, st.moments)
  const sent = new Map<string, unknown>()
  for (const c of externalHistory.entries()) if (c.kind === 'set' && c.source === (source === 'ableton' ? 'ableton' : source)) sent.set(`${c.path}.${c.par}`, c.after)
  const groups = []
  for (let i = moments.length - 1; i > 0 && groups.length < SHOW; i--) {
    const d = observeDiff(moments[i - 1]!.structure, moments[i]!.structure, sent)
    if (!isEmpty(d)) groups.push({ at: moments[i]!.at, d })
  }
  if (!groups.length) return null
  const line = (k: string, xs: string[]) => (xs.length ? <li key={k}>{k} {xs.length}: {xs.slice(0, 6).join(', ')}{xs.length > 6 ? ' …' : ''}</li> : null)
  return <details className="ext-observed" data-testid={`ext-observed-${source}`}><summary>바깥에서 바뀜 {groups.length}묶음(구조를 받을 때마다 본 결과 — 하나하나 무엇을 눌렀는지는 몰라요 · 우리가 보낸 것은 뺌)</summary>
    <ol>{groups.map((g) => <li key={g.at}><time>{new Date(g.at).toLocaleTimeString()}</time><ul>{line('더함', g.d.added)}{line('지움', g.d.removed)}{line('선 바뀜', g.d.rewired)}{line('값', g.d.values)}</ul></li>)}</ol>
  </details>
}
