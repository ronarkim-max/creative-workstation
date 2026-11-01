import { useEffect, useRef, useState } from 'react'
import { validateAIAnswer } from './connections.ts'
import type { DocumentStore } from '../model/history.ts'
import { resourceKey } from '../model/commands.ts'
import { createProposal, dryRun, applyProposal, forkExperiment, proposalFromExperiment, type Experiment, type Proposal } from '../model/session.ts'
import { transaction } from './editing.ts'
interface Props {
  store: DocumentStore; original: DocumentStore; experiment: Experiment | null; selectedId: string | null
  onExperiment: (value: Experiment) => void; onError: (message: string) => void
}
export function WorkPanels({ store, original, experiment, selectedId, onExperiment, onError }: Props) {
  const [pending, setPending] = useState<{ proposal: Proposal; target: DocumentStore; description: string } | null>(null)
  const [checked, setChecked] = useState<string[]>([]), [notice, setNotice] = useState('')
  const [instruction, setInstruction] = useState('Mapper의 Amount를 0.8로 바꿔 줘'), [aiBusy, setAiBusy] = useState(false)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const proposeReal = async () => {
    const bridge = window.creativeConnections
    if (!bridge || aiBusy || !instruction.trim()) return
    // Capture the base BEFORE awaiting AI. Later edits must be reviewed as conflicts.
    const base = store.getCommittedState()
    const parameters = base.document.composition.nodeOrder.flatMap(nodeId => {
      const node = base.document.composition.nodes[nodeId]
      return node?.params.map(p => ({ nodeId, paramId: p.id, label: `${node.label} / ${p.label}`, base: p.base, min: p.min, max: p.max })) ?? []
    })
    if (parameters.length > 32) { onError('현재 로컬 AI는 32개 이하의 매개변수 작품을 지원합니다.'); return }
    setAiBusy(true); setNotice('로컬 AI가 변경 제안을 만들고 있습니다. 작품은 아직 바뀌지 않습니다.')
    try {
      const answer = await bridge.askLocalAI({ instruction, parameters })
      if (!mounted.current) return
      validateAIAnswer(answer, parameters)
      const tx = { ...transaction(answer.changes.map(c => ({ type: 'param.set', args: { nodeId: c.nodeId, paramId: c.paramId, base: c.value } })), '로컬 AI 제안'), origin: 'ai' as const }
      const result = createProposal(base, tx, {
        readKeys: parameters.map(p => resourceKey(['param.value', p.nodeId, p.paramId])),
        scope: answer.changes.map(c => resourceKey(['param.value', c.nodeId, c.paramId])),
      })
      if (!result.ok) { onError(result.error.message); return }
      const changes = answer.changes.map(c => {
        const p = parameters.find(p => p.nodeId === c.nodeId && p.paramId === c.paramId)!
        return `${p.label}: ${p.base} → ${c.value}`
      }).join('\n')
      setPending({ proposal: result.proposal, target: store, description: `${answer.summary}\n${changes}` }); setNotice('')
    } catch (error) { if (mounted.current) onError(`로컬 AI: ${error instanceof Error ? error.message : '응답 실패'}`) }
    finally { if (mounted.current) setAiBusy(false) }
  }
  const review = pending ? dryRun(pending.target, pending.proposal) : null
  const propose = () => {
    const base = store.getCommittedState(), id = selectedId ?? 'node-mapper', node = base.document.composition.nodes[id], param = node?.params[0]
    if (!param) { onError('선택한 대상에는 제안할 수 있는 기본값이 없습니다.'); return }
    const step = (param.max - param.min) / 10, next = param.base + step > param.max ? param.base - step : param.base + step
    const key = resourceKey(['param.value', id, param.id])
    const result = createProposal(base, transaction([{ type: 'param.set', args: { nodeId: id, paramId: param.id, base: next } }], `${param.label} 모의 제안`), { readKeys: [key], scope: [key] })
    if (!result.ok) { onError(result.error.message); return }
    setPending({ proposal: result.proposal, target: store, description: `${node.label} / ${param.label}: ${param.base.toFixed(3)} → ${next.toFixed(3)}` }); setNotice('')
  }
  const adopt = () => {
    if (!experiment) return
    const targets = checked.map(key => { const [nodeId, paramId] = key.split('/'); return { nodeId: nodeId!, paramId: paramId! } })
    const result = proposalFromExperiment(experiment, targets)
    if (!result.ok) { onError(result.error.message); return }
    setPending({ proposal: result.proposal, target: original, description: `${targets.length}개 매개변수를 A 원본에 채택` })
  }
  const apply = (confirmRevision?: number) => {
    if (!pending) return
    const r = applyProposal(pending.target, pending.proposal, confirmRevision === undefined ? {} : { confirmRevision })
    if (r.status === 'applied') { setPending(null); setNotice('적용했습니다. 대상 문서에서 실행 취소할 수 있습니다.') }
    else if (r.status === 'failed') onError(r.error.message)
    else onError(r.message)
  }
  const changed = experiment ? experiment.store.getCommittedState().document.composition.nodeOrder.flatMap(nodeId => {
    const node = experiment.store.getCommittedState().document.composition.nodes[nodeId]
    return node?.params.flatMap(param => {
      const before = experiment.base.document.composition.nodes[nodeId]?.params.find(p => p.id === param.id)
      return before && before.base !== param.base ? [{ key: `${nodeId}/${param.id}`, label: `${node.label} · ${param.label}`, before: before.base, after: param.base }] : []
    }) ?? []
  }) : []
  return <section className="work-panels" aria-label="모의 AI와 실험">
    <div><h2>AI 제안</h2><p className="muted">로컬 qwen3:4b-instruct · 적용 전 검토 · 초기 연결 모델</p>
      <label className="ai-instruction">원하는 변경<input aria-label="AI에게 요청할 변경" maxLength={2000} value={instruction} onChange={e => setInstruction(e.target.value)} /></label>
      <button disabled={!window.creativeConnections || aiBusy || !instruction.trim() || !!pending} onClick={() => { void proposeReal() }}>{aiBusy ? '로컬 AI 응답 중…' : '로컬 AI에게 제안 받기'}</button>
      {!window.creativeConnections && <p className="muted">실제 AI 연결은 독립 실행 프로그램에서 사용합니다.</p>}
      <details><summary>모의 제안 시험</summary><button disabled={aiBusy || !!pending} onClick={propose}>선택 대상에 제안 만들기</button><p className="muted">실제 AI 아님 · 선택이 없으면 Mapper를 사용합니다.</p></details></div>
    <div><h2>실험 · 선택적 채택</h2><button disabled={!!experiment} onClick={() => onExperiment(forkExperiment(original))}>원본 보호 실험 만들기</button>
      {experiment && <><p className="muted">B에서 바꾼 값만 선택해 A에 가져옵니다. 배치는 제외됩니다.</p>
        {changed.length ? changed.map(item => <label className="experiment-change" key={item.key}><input type="checkbox" checked={checked.includes(item.key)} onChange={e => setChecked(e.target.checked ? [...checked, item.key] : checked.filter(k => k !== item.key))} /><span>{item.label}: {item.before} → {item.after}</span></label>) : <p>아직 바뀐 매개변수가 없습니다.</p>}
        <button disabled={aiBusy || !!pending || !checked.some(key => changed.some(c => c.key === key))} onClick={adopt}>선택한 값 채택 검토</button></>}
    </div>
    <div className="proposal-review"><h2>변경 검토</h2>{!pending ? <p>{notice || '제안을 만들면 변경 내용을 여기서 검토할 수 있습니다.'}</p> : <>
      <p>{pending.description}</p><small>기준 수정 {pending.proposal.baseRevision} · 쓰기 범위 {pending.proposal.scope.length}개</small>
      {review?.status === 'ready' && <button onClick={() => apply()}>적용</button>}
      {review?.status === 'needs-confirmation' && <><p className="conflict">현재 문서와 충돌하거나 새 실행 차단이 생겼습니다.</p><pre>{[...review.conflicts, ...review.newBlocked].join('\n')}</pre><button onClick={() => apply(review.revision)}>현재 변경을 확인하고 적용</button></>}
      {review?.status === 'failed' && <p className="conflict">{review.error.message}</p>}
      {review?.status === 'deferred' && <p>조절이 끝난 뒤 적용할 수 있습니다.</p>}
      <button onClick={() => { setPending(null); setNotice('제안을 거부했습니다. 문서는 바뀌지 않았습니다.') }}>거부</button></>}
    </div>
  </section>
}
