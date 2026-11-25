import { useMemo, useState } from 'react'
import type { Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { transaction } from './editing.ts'
import { buildLawTransfer, lawTargets, type LawTransfer } from '../loop/law-transfer.ts'

/**
 * LAW-TRANSFER-01: Inspector의 식 노드 자리 안(새 패널 아님) — "이 규칙만 다른 매체에 쓰기".
 * 고름 → 미리 보기(원래와 무엇이 다른지 줄마다 실제/재구성/추정) → 사람이 누르면 한 트랜잭션(실행 취소 한 번). 자동으로 쓰지 않음.
 */
export function LawTransferSection({ project, store, nodeId, onError }: { project: Project; store: DocumentStore; nodeId: string; onError: (m: string) => void }) {
  const list = useMemo(() => lawTargets(project, nodeId), [project, nodeId])
  const [pick, setPick] = useState(''), [done, setDone] = useState<string | null>(null)
  const target = list.targets.find((t) => `${t.nodeId}.${t.portId}` === pick)
  const preview = useMemo((): LawTransfer | string | null => {
    if (!target) return null
    try { return buildLawTransfer(project, nodeId, target, 'preview') } catch (e) { return e instanceof Error ? e.message : '쓸 수 없어요' }
  }, [project, nodeId, target])
  if (!list.ok) return null
  const apply = () => {
    if (!target) return
    try {
      if (store.getSnapshot().gesture) throw Error('조절을 끝낸 뒤 써 주세요.')
      const tr = buildLawTransfer(store.getSnapshot().document, nodeId, target, crypto.randomUUID().slice(0, 8))
      const r = store.dispatch(transaction(tr.ops, `원리만 쓰기 → ${target.label}`.slice(0, 120)))
      if (!r.ok) throw Error(r.error.message)
      setDone(`규칙을 ${target.media}(${target.label})에 썼어요 · 새 식 노드${tr.mappingId ? ' + 범위 바꾸기 노드' : ''} · 구조에서 바로 고칠 수 있어요 (Ctrl+Z로 되돌리기)`); setPick('')
    } catch (e) { onError(e instanceof Error ? e.message : '쓸 수 없어요.') }
  }
  return <details className="law-transfer" data-testid="law-transfer">
    <summary>원리만 다른 매체에 쓰기</summary>
    <p className="muted">이 식의 규칙(글)만 다른 곳의 입력에 써요 — 지금 이 식은 {list.from.media.join('·') || '어디에도 안 이어짐'}을(를) 움직여요. 원래 식·연결은 그대로 둡니다.</p>
    <label>쓸 곳<select aria-label="원리를 쓸 곳" value={pick} onChange={(e) => { setPick(e.target.value); setDone(null) }}>
      <option value="">고르세요</option>
      {list.targets.map((t) => <option key={`${t.nodeId}.${t.portId}`} value={`${t.nodeId}.${t.portId}`}>{t.media} · {t.label}{t.otherMedia ? ' (다른 매체)' : ''}{t.replaces ? ` — ${t.replaces} 연결을 바꿈` : ''}</option>)}
    </select></label>
    {list.excluded.length > 0 && <details><summary className="muted">쓸 수 없는 곳 {list.excluded.length}</summary><ul>{list.excluded.map((x) => <li key={x.label} className="muted">{x.label} — {x.why}</li>)}</ul></details>}
    {typeof preview === 'string' && <p role="alert">{preview}</p>}
    {preview && typeof preview !== 'string' && <>
      <table aria-label="원래와 다른 점"><thead><tr><th>무엇</th><th>원래</th><th>옮긴 뒤</th><th>근거</th></tr></thead>
        <tbody>{preview.diffs.map((d) => <tr key={d.what} data-grade={d.grade}><td>{d.what}</td><td><code>{d.original}</code></td><td>{d.transferred}</td><td>{d.grade}</td></tr>)}</tbody></table>
      <p className="muted">잰 바퀴: {preview.grid} · 실제 = 그대로 옮김/앱 결과 바퀴로 잼 · 재구성 = 관찰 범위에서 정한 선형 맞춤 · 추정 = 근거가 모자라 정하지 않음</p>
      <button onClick={apply} title="실행 취소 한 번으로 되돌릴 수 있어요">이 규칙 쓰기</button>
    </>}
    {done && <p role="status">{done}</p>}
  </details>
}
