import { useMemo, useState, useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { Version } from '../loop/branch.ts'
import { mergeNeeds, mergeOps, mergePlan, mergeTouches, type MergeItem } from '../loop/merge.ts'
import { runOutputs } from '../loop/ai-observe.ts'
import { executeTransaction } from '../model/commands.ts'
import { transaction } from './editing.ts'

const KIND: Record<MergeItem['kind'], string> = { param: '값', 'node-add': '노드 더함', 'node-remove': '노드 뺌', 'edge-add': '연결 더함', 'edge-remove': '연결 뺌', rename: '이름', link: '외부' }
const num = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(3))
const nodesOf = mergeTouches

/**
 * pull 병합 화면: 버전의 바뀐 것을 원래 작품으로. 자동(버전에서만 바뀜)은 체크된 채, 충돌(둘 다 바뀜)은 나란히 놓고 고름(기본 원래 유지).
 * 노드 보호를 켜면 그 노드에 닿는 것은 합치지 않음. 넣으면 원래 작품 실행 취소 1번.
 */
export function MergePanel({ version, original, onClose, onDone }: { version: Version; original: DocumentStore; onClose: () => void; onDone: (message: string) => void }) {
  const ours = useSyncExternalStore(original.subscribe, original.getCommittedState)
  const theirs = useSyncExternalStore(version.experiment.store.subscribe, version.experiment.store.getCommittedState)
  const items = useMemo(() => mergePlan(version.experiment.base.document, ours.document, theirs.document), [version, ours, theirs])
  const [chosen, setChosen] = useState<Record<string, boolean>>({})
  const [protect, setProtect] = useState<string[]>([])
  const [error, setError] = useState('')
  const take = new Set(items.filter((it) => chosen[it.key] ?? !it.conflict).map((it) => it.key))
  const involved = [...new Set(items.flatMap(nodesOf))].filter((id) => ours.document.composition.nodes[id])
  const conflicts = items.filter((it) => it.conflict).length
  const needs = mergeNeeds(ours.document, items, take)
  // 선택 영향(DL-063): 고른 것을 원래에 넣어 본 작품과 지금 원래를 같은 시계로 3초 돌려 바뀌는 출력(직접 바꾼 것이 아니어도 연결 때문에 바뀌는 것)
  const [impact, setImpact] = useState<string[] | null>(null)
  const measure = () => {
    const r = mergeOps(ours, theirs.document, items, take, new Set(protect))
    if (!r.ok) { setImpact([r.message]); return }
    const dry = executeTransaction(ours, { id: 'impact', label: 'impact', origin: 'user', ops: r.ops })
    if (!dry.ok) { setImpact([dry.error.message]); return }
    const a = runOutputs(ours.document, 3).outputs, b = runOutputs(dry.state.document, 3).outputs
    const lines = b.map((o) => { const was = a.find((x) => x.id === o.id && x.what === o.what), diff = !was || was.values.some((v, i) => Math.abs(v - (o.values[i] ?? 0)) > 1e-6); return `${o.label} · ${o.what}: ${diff ? '바뀜' : '그대로'}` })
    for (const o of a) if (!b.some((x) => x.id === o.id && x.what === o.what)) lines.push(`${o.label} · ${o.what}: 결과에서 빠짐`)
    setImpact(lines)
  }
  const apply = () => {
    if (original.getSnapshot().gesture) { setError('원래 작품에서 조절을 끝낸 뒤 합쳐 주세요.'); return }
    const r = mergeOps(ours, theirs.document, items, take, new Set(protect))
    if (!r.ok) { setError(r.message); return }
    const d = original.dispatch(transaction(r.ops, `합치기: ${version.name}`.slice(0, 120)))
    if (!d.ok) { setError(`합치지 못했어요: ${d.error.message}`); return }
    onDone(`원래 작품으로 합쳤어요 · ${take.size - r.skipped}개${r.skipped ? ` (보호한 노드라 ${r.skipped}개 뺌)` : ''} · "원래"로 가서 실행 취소하면 되돌려요`)
  }
  return <section className="merge-panel" role="dialog" aria-label="원래 작품으로 합치기">
    <header><strong>원래 작품으로 합치기 · {version.name}</strong><button onClick={onClose} aria-label="합치기 닫기">닫기</button></header>
    <p className="muted">갈라질 때 · 지금 원래 · 지금 버전을 비교했어요. 버전에서만 바뀐 것 {items.length - conflicts}개는 골라져 있고, 둘 다 바뀐 충돌 {conflicts}개는 원래를 그대로 두는 게 기본이에요.</p>
    {items.length === 0 ? <p>합칠 것이 없어요. 버전에서 바꾼 것이 이미 원래에도 같거나, 아직 바꾼 게 없어요.</p> : <ul className="merge-items">
      {items.map((it) => {
        const on = take.has(it.key), blocked = (it.kind === 'node-add' || (it.kind === 'link' && it.op.type === 'link.route.add')) && it.conflict, guarded = nodesOf(it).some((id) => protect.includes(id))
        return <li key={it.key} data-conflict={it.conflict || undefined} data-guarded={guarded || undefined}>
          {it.conflict && !blocked ? <fieldset aria-label={`충돌: ${it.label}`}>
            <legend>충돌 · {KIND[it.kind]} · {it.label}</legend>
            <label><input type="radio" name={it.key} checked={!on} onChange={() => setChosen({ ...chosen, [it.key]: false })} /> 원래 유지{it.kind === 'param' ? ` ${num(it.ours)}` : ''}</label>
            <label><input type="radio" name={it.key} checked={on} onChange={() => setChosen({ ...chosen, [it.key]: true })} /> 버전 것으로{it.kind === 'param' ? ` ${num(it.theirs)}` : ''}</label>
            {it.kind === 'param' && <small className="muted">갈라질 때 {num(it.base)}</small>}
            {'note' in it && it.note && <small className="muted">{it.note}</small>}
          </fieldset> : <label><input type="checkbox" disabled={blocked} checked={on && !blocked} onChange={(e) => setChosen({ ...chosen, [it.key]: e.target.checked })} />
            <span>{KIND[it.kind]} · {it.label}</span>{it.kind === 'param' && <small className="muted">{num(it.base)} → {num(it.theirs)}</small>}{'note' in it && it.note && <small className="muted">{it.note}</small>}</label>}
          {guarded && <small className="muted">보호한 노드라 합치지 않아요</small>}
        </li>
      })}
    </ul>}
    {involved.length > 0 && <details className="merge-protect"><summary>노드 보호 · 합치기에서 바꾸지 않을 노드</summary>
      {involved.map((id) => <label key={id}><input type="checkbox" checked={protect.includes(id)} onChange={(e) => setProtect((l) => e.target.checked ? [...l, id] : l.filter((x) => x !== id))} />{ours.document.composition.nodes[id]?.label ?? id}</label>)}
    </details>}
    {needs.length > 0 && <div className="merge-needs" role="note" aria-label="함께 와야 하는 것">
      {needs.map((n) => <p key={`${n.item.key}>${n.needs.key}`}>필수: {n.item.label} → {n.needs.label}(새로 생긴 노드) 없이는 넣을 수 없어요</p>)}
      <button onClick={() => setChosen({ ...chosen, ...Object.fromEntries(needs.map((n) => [n.needs.key, true])) })}>필요한 것 함께 고르기</button>
    </div>}
    <div className="merge-impact"><button onClick={measure} disabled={!take.size}>합치면 바뀌는 결과 보기(같은 시계 3초)</button>
      {impact && <ul aria-label="합치면 바뀌는 결과">{impact.map((l) => <li key={l}>{l}</li>)}</ul>}</div>
    {error && <p role="alert" className="muted">{error}</p>}
    <footer><button className="primary" disabled={!take.size} onClick={apply}>원래 작품으로 합치기 ({take.size}개)</button></footer>
  </section>
}
