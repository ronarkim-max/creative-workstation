/**
 * CW-701 "변경 전 계획" 카드 — 마스터 플랜 수용 조건: AI가 **실제 graph 변화, read/write key, base revision, 사용자 수정 보전,
 * 비용/권한 경계**를 제시하며 변경 전 계획을 볼 수 있다(사용자 11-16 "깃허브에 설계된대로").
 * 제안 검토 칸(panels.tsx)에 붙는다. 보여 주기만 — 값을 바꾸는 단추 없음(적용·예약·버림은 기존 단추).
 * 시도 기록(CW-704: 몇 번 불렀고 시도마다 무엇이 틀렸나)·경계는 AI 실행 기록(loop/ai-run-log.ts)과 같은 말.
 */
import { useSyncExternalStore } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { Proposal } from '../model/session.ts'
import { aiRuns, boundaryLines, type AIRun } from '../loop/ai-run-log.ts'
import { opLines } from '../loop/ai-op-lines.ts'
import { paramSets } from '../loop/lane-touch.ts'
import { holdingLane } from '../model/world-lanes.ts'

export function AIPlanCard({ proposal, target, runId }: { proposal: Proposal; target: DocumentStore; runId?: string | null }) {
  const runs = useSyncExternalStore(aiRuns.subscribe, aiRuns.get)
  const run: AIRun | undefined = runId ? runs.find((r) => r.id === runId) : undefined
  const now = target.getSnapshot()
  const nodes: Record<string, { label: string }> = { ...proposal.baseDocument.composition.nodes }
  for (const op of proposal.transaction.ops) if (op.type === 'node.add') nodes[op.args.node.id] = op.args.node // 이 제안이 더하는 노드도 이름으로
  const name = (id: string) => nodes[id]?.label ?? id
  const changes = opLines(proposal.transaction.ops, name)
  // WORLD-LANE-TOUCH(사용자 확정 11-23 08:12): 적용하면 타임라인이 잡은 값마다 그 자리에 점도 생김 — 계획에 보이지 않으면 '이 밖은 못 바꿈'이 틀린 말이 됨
  const tl = now.document.timeline
  const held = paramSets(proposal.transaction.ops).filter((s) => holdingLane(tl, s.nodeId, s.paramId)).map((s) => `${name(s.nodeId)} · ${s.paramId}`)
  const behind = now.committedRevision - proposal.baseRevision
  return <section className="ai-plan-card" aria-label="AI 변경 전 계획">
    <h4>변경 전 계획</h4>
    <ul className="ai-plan-changes" aria-label="작품 그래프 변화">{changes.map((c, i) => <li key={i}>{c}</li>)}
      {held.length > 0 && <li data-lane-touch={held.length}>타임라인: {held.join(', ')} — 타임라인이 잡은 값이라 적용하는 때의 재생 막대 자리에 점도 생겨요(같은 칸 · 레인이 값을 덮지 않게)</li>}</ul>
    <p className="ai-plan-rev">기준 수정 {proposal.baseRevision} · 지금 수정 {now.committedRevision}{behind > 0 ? ` — 그 뒤 ${behind}번 바뀜: 적용할 때 같은 곳을 사람이 고쳤는지 다시 검사(겹치면 덮어쓰지 않고 확인을 물음)` : ' — 그 뒤 바뀐 것 없음'}</p>
    <details className="ai-plan-keys"><summary>읽는 곳 {proposal.readKeys.length}개 · 쓰는 곳 {proposal.writeKeys.length}개</summary>
      <p>쓰는 곳(이 밖은 못 바꿈{held.length > 0 ? ' — 그 값의 타임라인 점은 따로 더함' : ''}):</p><ul aria-label="쓰는 곳">{proposal.writeKeys.map((k) => <li key={k}><code>{k}</code></li>)}</ul>
      <p>읽는 곳(적용 전 다시 대조):</p><ul aria-label="읽는 곳">{proposal.readKeys.slice(0, 40).map((k) => <li key={k}><code>{k}</code></li>)}{proposal.readKeys.length > 40 && <li>…외 {proposal.readKeys.length - 40}개</li>}</ul>
    </details>
    <ul className="ai-plan-boundary" aria-label="비용·권한 경계">{boundaryLines(run?.boundary ?? null).map((l) => <li key={l}>{l}</li>)}
      {run && <li>AI 부름 {run.calls}번 · {Math.round(run.ms)}ms · 토큰 수는 다리가 알려 주지 않음</li>}
      <li>실행 취소: 적용하면 한 칸으로 되돌림</li></ul>
    {run && run.attempts.length > 1 && <ol className="ai-plan-attempts" aria-label="시도 기록">{run.attempts.map((a) => <li key={a.n}>{a.n}번째: {a.failureCodes.length ? a.failureCodes.join(', ') : '문제 없음'}{a.observed ? ` · 돌려 본 사실 ${a.observed}개` : ''}</li>)}</ol>}
  </section>
}

/** CW-706 run manifest 화면 — 지금 세션의 AI 요청 기록과 내보내기 */
export function AIRunLog() {
  const runs = useSyncExternalStore(aiRuns.subscribe, aiRuns.get)
  if (!runs.length) return null
  const fate: Record<AIRun['fate'], string> = { 'no-proposal': '제안 없음', 'in-review': '검토 중', 'applied-direct': '바로 적용', applied: '적용', scheduled: '박자 예약', discarded: '버림', conflict: '충돌로 멈춤' }
  const save = () => {
    const url = URL.createObjectURL(new Blob([aiRuns.exportJson()], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = 'ai-runs.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <details className="ai-run-log"><summary>AI 실행 기록 {runs.length}개</summary>
    <table aria-label="AI 실행 기록"><thead><tr><th>요청</th><th>모델·길</th><th>부름</th><th>멈춘 이유</th><th>사람</th></tr></thead>
      <tbody>{runs.map((r) => <tr key={r.id}><td>{r.instruction.slice(0, 40)}{r.retryOf ? ` (다시 시도 ← ${runs.find((x) => x.id === r.retryOf)?.model ?? r.retryOf} ${runs.find((x) => x.id === r.retryOf)?.stop ?? ''})` : ''}</td><td>{r.model ?? '모름'}{r.boundary ? ` · ${r.boundary.route === 'subscription-cli' ? '구독' : '로컬'}` : ''}</td><td>{r.calls}</td><td>{r.stop}</td><td>{fate[r.fate]}</td></tr>)}</tbody></table>
    <button onClick={save}>기록 내보내기(JSON)</button>
  </details>
}
