/**
 * CODE-MODE-HYBRID-01 CM-06 — Code Mode 후보를 **기존 AI 카드**(ai-build-card 꼴 · 같은 자리)에 보이고 사람이 고른다: 채택 · 부분 채택 · 되돌리기.
 * 새 패널이 아니다 — AI 짓기 카드와 같은 떠 있는 카드 하나(닫으면 사라짐). 보여 주는 것: 실제 diff(물체 전/후 · 작품 값 전/후 · Pd 구조 수) · 쓴 곳 ·
 * journal · 실패 사유와 되돌림 readback · 프로그램이 계산한 값(추정 표시) · 실험 후보(seed · 기술 유효성 · 실패 이유 · lineage).
 * 채택은 데스크톱 run 상태 기계가 화면에 'cm-commit'을 물어 runGrouped(실행 취소 한 칸)로 넣음 — 이 파일은 누름만 보냄.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { cmAdopt, cmWhy, listenCmRuns, PART_TEXT, type CmEntry, type CmJob } from './cm-adopt.ts'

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

/** CM-CARD-BRIEF-01(PC 12-04 사용자: "카드가 겹치는 게 문제고 너무 내용이 많아 … 채택을 했더니 아무것도 안 돼"):
 * 한 줄 요약 + 채택·버리기만 앞에 · diff·쓴 곳·journal·계산 값·되돌림은 '자세히' 안에(글은 그대로 — 사람이 열면 다 봄).
 * superseded = 같은 짓기의 다른 후보를 이미 넣음 → CM-STACK-01: 그 위에 '이것도 넣기'(판이 Code Mode 채택으로만 바뀌었으면 화면이 받음) · '버리기'. */
function RunCard({ e, superseded = false }: { e: CmEntry; superseded?: boolean }) {
  const r = e.run
  const [parts, setParts] = useState<Set<string>>(() => new Set(r.parts))
  const busy = useSyncExternalStore(cmAdopt.subscribe, () => cmAdopt.get().busy, () => false)
  const preview = r.state === 'preview'
  const canAdopt = preview
  const toggle = (p: string) => setParts((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n })
  const what = r.diff?.appSummary || (r.intent ? (r.intent.length > 80 ? `${r.intent.slice(0, 80)}…` : r.intent) : '')
  return <div className="cm-adopt-run" data-testid="cm-run" data-state={r.state} data-run={r.runId} data-superseded={superseded || undefined}>
    <h2>AI 후보 — {superseded && preview ? '같은 짓기의 다른 조각' : STATE_TEXT[r.state] ?? r.state}</h2>
    {what && <p className="cm-adopt-what" data-testid="cm-what">{what}</p>}
    {superseded && preview && <p className="muted" data-testid="cm-superseded">넣은 후보 위에 이어 넣을 수 있어요(같은 검사를 다시 거침). 그사이 직접 고쳤거나 실행 취소했으면 덮지 않고 막혀요. 필요 없으면 버리세요.</p>}
    {r.reason && <p role="alert" data-testid="cm-reason">이유: {cmWhy(r.reason)}</p>}
    {e.note && <p data-testid="cm-note">{e.note}</p>}
    {e.procedure && <p className="muted" data-testid="cm-proc">절차 {e.procedure.id}: {e.procedure.status} — {e.procedure.checks.join(' · ')}</p>}
    {canAdopt && r.parts.length > 1 && <fieldset className="cm-parts" aria-label="채택할 것 고르기">{r.parts.map((p) => <label key={p}><input type="checkbox" checked={parts.has(p)} onChange={() => toggle(p)} /> {PART_TEXT[p]}</label>)}</fieldset>}
    <div className="ai-build-actions">
      {canAdopt && <button className="primary" disabled={busy} onClick={() => void cmAdopt.act({ action: 'commit', runId: r.runId, parts: r.parts })}>{superseded ? '이것도 넣기' : '채택'}</button>}
      {canAdopt && r.parts.length > 1 && <button disabled={busy || parts.size === 0 || parts.size === r.parts.length} onClick={() => void cmAdopt.act({ action: 'commit', runId: r.runId, parts: r.parts.filter((p) => parts.has(p)) })}>고른 것만 채택</button>}
      {preview && <button disabled={busy} onClick={() => void cmAdopt.act({ action: 'rollback', runId: r.runId })}>{superseded ? '버리기' : '되돌리기'}</button>}
      {r.state === 'committed' && !e.procedure && <button disabled={busy} onClick={() => void cmAdopt.act({ action: 'procedure-save', runId: r.runId })}>절차 후보로 저장</button>}
      {e.procedure?.status === 'verified' && <button disabled={busy} onClick={() => void cmAdopt.act({ action: 'procedure-register', procedureId: e.procedure!.id })}>절차로 등록</button>}
      {!preview && <button onClick={() => cmAdopt.close(r.runId)}>닫기</button>}
    </div>
    <details className="ai-build-mcp muted cm-adopt-more"><summary>자세히(바뀌는 것 · 쓴 곳 · 기록)</summary>
      {r.intent && <p className="muted">“{r.intent.length > 80 ? `${r.intent.slice(0, 80)}…` : r.intent}”{r.seed !== null ? ` · seed ${r.seed}` : ''}{e.candidate ? ` · 실험 후보 ${e.candidate.id}(부모 ${e.candidate.parents.join(', ')} · 재현 ${e.candidate.fidelity})` : ''}</p>}
      <Diff e={e} />
      {r.diff?.appSummary && <p className="muted">작품 후보: {r.diff.appSummary}</p>}
      <p className="muted" data-testid="cm-wrote">쓴 곳: {r.wrote.length ? r.wrote.map((w) => `${w.capability}(${w.status})`).join(' · ') : '없음'} · 실제로 읽은 것: {r.read.join(', ') || '없음'}</p>
      <table><caption>실행 기록(journal {r.journal.length}줄)</caption><tbody>{r.journal.map((c) => <tr key={c.callId}><td>{c.capability}</td><td>{c.route}</td><td>{c.effect}</td><td>{c.status}{c.error ? ` · ${c.error}` : ''}</td></tr>)}</tbody></table>
      {r.derived && <p>프로그램이 계산한 값 — 추정·재구성(실제 생성 구조 아님): <code>{r.derived.value}</code></p>}
      {r.rolledBack && <p className="muted" data-testid="cm-back">되돌림: {JSON.stringify(r.rolledBack).slice(0, 300)}</p>}
    </details>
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

/** AIBuildOverlay가 그림 — inline이면 AI 짓기 카드 **안**(따로 떠서 겹치지 않음) · 아니면 같은 카드 꼴로 혼자 · 후보가 없으면 아무것도 안 그림.
 * CM-CARD-BRIEF-01: 앞에는 최신 것 하나(넣은 게 있으면 넣은 것) · 나머지는 '다른 후보 N개' 안에 접음. 하나를 넣었으면 나머지 미리 보기는 superseded. */
/**
 * CM-CARD-MINI-01(P78 PC: 채택한 뒤 AI 카드를 닫으면 후보 카드가 결과 화면 아래를 크게 가렸음 — 사용자 17:53 "카드가 겹치는 게 문제"):
 * 따로 뜬(inline 아님) 카드는 정할 것이 없으면(넣었음·되돌림·실패만, 일 없음) 한 줄로 접힘 — '열기'로 다시 펼침 · '닫기'는 지금처럼 없앰(작품은 그대로).
 */
function settled(s: { runs: CmEntry[]; job: CmJob | null }): boolean {
  if (s.job) return false
  const committed = s.runs.some((e) => e.run.state === 'committed')
  return s.runs.every((e) => e.run.state !== 'preview' || committed)
}
export function CmAdoptCard({ inline = false }: { inline?: boolean }) {
  useEffect(() => listenCmRuns(), [])
  const s = useSyncExternalStore(cmAdopt.subscribe, cmAdopt.get, cmAdopt.get)
  // 이 카드에서 정할 것을 본 적이 있으면(여기서 채택 중) 펼친 채로 — 다른 곳(AI 짓기 카드 안)에서 다 정하고 넘어온 것만 접힘
  const [open, setOpen] = useState(() => !settled(cmAdopt.get()))
  const pending = !settled(s)
  useEffect(() => { if (pending) setOpen(true) }, [pending])
  if (!s.runs.length && !s.job) return null
  const committed = s.runs.find((e) => e.run.state === 'committed')
  const main = committed ?? s.runs[0]
  const rest = s.runs.filter((e) => e !== main)
  const sup = (e: CmEntry) => !!committed && e !== committed && e.run.state === 'preview'
  if (!inline && !open && settled(s)) {
    const more = s.runs.filter((e) => e.run.state === 'preview').length
    return createPortal(<div className="cm-adopt-mini" role="region" aria-label="Code Mode 후보" data-testid="cm-mini">
      <span>AI 후보 — {committed ? '작품에 넣었어요(Ctrl+Z로 되돌림)' : '정할 것 없음'}{more ? ` · 이어 넣을 수 있는 후보 ${more}개` : ''}</span>
      <button onClick={() => setOpen(true)}>열기</button>
      <button onClick={() => { for (const e of s.runs) cmAdopt.close(e.run.runId) }}>닫기</button>
    </div>, document.body)
  }
  const body = <section className={inline ? 'cm-adopt cm-adopt-inline' : 'ai-build-card cm-adopt'} role="region" aria-label="Code Mode 후보" aria-live="polite">
    {s.job && <JobCard job={s.job} />}
    {main && <RunCard key={main.run.runId} e={main} superseded={sup(main)} />}
    {rest.length > 0 && <details className="cm-adopt-rest" data-testid="cm-rest"><summary>다른 후보 {rest.length}개{committed ? ' — 넣은 것 위에 이어 넣을 수 있어요' : ' — 같은 짓기의 다른 조각일 수 있어요'}</summary>
      {rest.map((e) => <RunCard key={e.run.runId} e={e} superseded={sup(e)} />)}
    </details>}
  </section>
  return inline ? body : createPortal(body, document.body)
}
