/**
 * CODE-MODE-HYBRID-01 CM-06 — Code Mode 후보를 **기존 AI 카드**(ai-build-card 꼴 · 같은 자리)에 보이고 사람이 고른다: 채택 · 부분 채택 · 되돌리기.
 * 새 패널이 아니다 — AI 짓기 카드와 같은 떠 있는 카드 하나(닫으면 사라짐). 보여 주는 것: 실제 diff(물체 전/후 · 작품 값 전/후 · Pd 구조 수) · 쓴 곳 ·
 * journal · 실패 사유와 되돌림 readback · 프로그램이 계산한 값(추정 표시) · 실험 후보(seed · 기술 유효성 · 실패 이유 · lineage).
 * 채택은 데스크톱 run 상태 기계가 화면에 'cm-commit'을 물어 runGrouped(실행 취소 한 칸)로 넣음 — 이 파일은 누름만 보냄.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { cmAdopt, listenCmRuns, PART_TEXT, type CmEntry, type CmJob } from './cm-adopt.ts'

const STATE_TEXT: Record<string, string> = { preview: '후보(아직 작품에 안 넣음)', committed: '채택함', 'rolled-back': '되돌림(readback 확인)', blocked: '멈춤 — 되돌림 확인 못 함(사람 확인)', running: '도는 중' }
const fmt = (v: unknown) => (Array.isArray(v) ? `[${v.join(', ')}]` : String(v))

function Diff({ e }: { e: CmEntry }) {
  const d = e.run.diff
  if (!d) return null
  const off = (p: string) => (e.adopted && !e.adopted.includes(p) ? <span className="muted"> — 안 채택(되돌림)</span> : null)
  const app = Array.isArray(d.app) ? (d.app as { type: string; node?: string; param?: string; before?: number | null; after?: number; kind?: string; from?: string; to?: string; source?: string }[]) : null
  return <ul className="ai-build-apps" aria-label="실제로 바뀌는 것(전/후)" data-testid="cm-diff">
    {d.blender?.map((b, i) => <li key={`b${i}`} data-part="blender"><b>Blender</b> {b.object} {b.change}{b.before ? ` ${fmt(b.before)} → ${fmt(b.after)}` : ''}{off('blender')}</li>)}
    {app?.map((o, i) => <li key={`a${i}`} data-part="app"><b>작품</b> {o.type === 'param.set' ? `${o.node}.${o.param} ${o.before ?? '?'} → ${o.after}` : o.type === 'node.add' ? `노드 더함 ${o.node}(${o.kind})` : o.type === 'edge.connect' ? `연결 ${o.from} → ${o.to}` : o.type === 'node.code.set' ? `식 ${o.node}: ${o.source}` : o.type}{off('app')}</li>)}
    {!!d.app && !app && <li data-part="app"><b>작품</b> 미리 보기 실패: {String((d.app as { error?: string }).error)}</li>}
    {!!d.pd?.changed && <li data-part="pd"><b>Pd 엔진</b> 쓰기 {d.pd.writes}번 · {String(JSON.stringify(d.pd.state)).slice(0, 120)}{off('pd')}</li>}
  </ul>
}

function RunCard({ e }: { e: CmEntry }) {
  const r = e.run
  const [parts, setParts] = useState<Set<string>>(() => new Set(r.parts))
  const busy = useSyncExternalStore(cmAdopt.subscribe, () => cmAdopt.get().busy, () => false)
  const preview = r.state === 'preview'
  const toggle = (p: string) => setParts((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n })
  return <div className="cm-adopt-run" data-testid="cm-run" data-state={r.state} data-run={r.runId}>
    <h2>AI 프로그램(Code Mode) — {STATE_TEXT[r.state] ?? r.state}</h2>
    {r.intent && <p className="muted">“{r.intent.length > 80 ? `${r.intent.slice(0, 80)}…` : r.intent}”{r.seed !== null ? ` · seed ${r.seed}` : ''}{e.candidate ? ` · 실험 후보 ${e.candidate.id}(부모 ${e.candidate.parents.join(', ')} · 재현 ${e.candidate.fidelity})` : ''}</p>}
    {r.reason && <p role="alert" data-testid="cm-reason">이유: {r.reason}</p>}
    <Diff e={e} />
    {r.diff?.appSummary && <p className="muted">작품 후보: {r.diff.appSummary}</p>}
    <p className="muted" data-testid="cm-wrote">쓴 곳: {r.wrote.length ? r.wrote.map((w) => `${w.capability}(${w.status})`).join(' · ') : '없음'} · 실제로 읽은 것: {r.read.join(', ') || '없음'}</p>
    <details className="ai-build-mcp muted"><summary>실행 기록(journal {r.journal.length}줄)</summary>
      <table><tbody>{r.journal.map((c) => <tr key={c.callId}><td>{c.capability}</td><td>{c.route}</td><td>{c.effect}</td><td>{c.status}{c.error ? ` · ${c.error}` : ''}</td></tr>)}</tbody></table>
    </details>
    {r.derived && <details className="ai-build-mcp muted"><summary>프로그램이 계산한 값 — 추정·재구성(실제 생성 구조 아님)</summary><code>{r.derived.value}</code></details>}
    {r.rolledBack && <p className="muted" data-testid="cm-back">되돌림: {JSON.stringify(r.rolledBack).slice(0, 300)}</p>}
    {e.note && <p data-testid="cm-note">{e.note}</p>}
    {e.procedure && <p className="muted" data-testid="cm-proc">절차 {e.procedure.id}: {e.procedure.status} — {e.procedure.checks.join(' · ')}</p>}
    {preview && r.parts.length > 1 && <fieldset className="cm-parts" aria-label="채택할 것 고르기">{r.parts.map((p) => <label key={p}><input type="checkbox" checked={parts.has(p)} onChange={() => toggle(p)} /> {PART_TEXT[p]}</label>)}</fieldset>}
    <div className="ai-build-actions">
      {preview && <button className="primary" disabled={busy} onClick={() => void cmAdopt.act({ action: 'commit', runId: r.runId, parts: r.parts })}>채택</button>}
      {preview && r.parts.length > 1 && <button disabled={busy || parts.size === 0 || parts.size === r.parts.length} onClick={() => void cmAdopt.act({ action: 'commit', runId: r.runId, parts: r.parts.filter((p) => parts.has(p)) })}>고른 것만 채택</button>}
      {preview && <button disabled={busy} onClick={() => void cmAdopt.act({ action: 'rollback', runId: r.runId })}>되돌리기</button>}
      {r.state === 'committed' && !e.procedure && <button disabled={busy} onClick={() => void cmAdopt.act({ action: 'procedure-save', runId: r.runId })}>절차 후보로 저장</button>}
      {e.procedure?.status === 'verified' && <button disabled={busy} onClick={() => void cmAdopt.act({ action: 'procedure-register', procedureId: e.procedure!.id })}>절차로 등록</button>}
      {!preview && <button onClick={() => cmAdopt.close(r.runId)}>닫기</button>}
    </div>
  </div>
}

function JobCard({ job }: { job: CmJob }) {
  const busy = useSyncExternalStore(cmAdopt.subscribe, () => cmAdopt.get().busy, () => false)
  return <div className="cm-adopt-job" data-testid="cm-job">
    <h2>실험 — 같은 프로그램, seed {job.seeds.length}개</h2>
    <p className="muted">{job.note} · 계획 {job.planRef}</p>
    <table className="ai-build-intent" data-testid="cm-candidates"><caption>후보(부모 → 후보 · 기술 유효성 · 이유)</caption><tbody>
      {job.candidates.map((c) => <tr key={c.id} data-status={c.status} data-seed={c.seed}>
        <th scope="row">seed {c.seed}</th><td>{c.status === 'validated' ? '실행 가능' : '실패'}</td><td className="muted">{c.parents.join(', ')} → {c.id}{c.reproducedAs ? ` ⇒ ${c.reproducedAs}` : ''}</td>
        <td>{c.reason ?? `재현 ${c.fidelity}`}</td>
        <td>{c.status === 'validated' && <button disabled={busy} onClick={() => void cmAdopt.act({ action: 'reproduce', jobId: job.jobId, candidateId: c.id })}>다시 돌려 보기</button>}</td>
      </tr>)}
    </tbody></table>
    <div className="ai-build-actions"><button onClick={() => cmAdopt.closeJob()}>닫기</button></div>
  </div>
}

/** AIBuildOverlay가 그림(같은 카드 자리) — 후보가 없으면 아무것도 안 그림 */
export function CmAdoptCard() {
  useEffect(() => listenCmRuns(), [])
  const s = useSyncExternalStore(cmAdopt.subscribe, cmAdopt.get, cmAdopt.get)
  if (!s.runs.length && !s.job) return null
  return createPortal(<section className="ai-build-card cm-adopt" role="region" aria-label="Code Mode 후보" aria-live="polite">
    {s.job && <JobCard job={s.job} />}
    {s.runs.slice(0, 3).map((e) => <RunCard key={e.run.runId} e={e} />)}
  </section>, document.body)
}
