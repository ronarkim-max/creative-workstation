/**
 * AI-BUILD-SHOW-01(사용자 2026-11-18 21:58): '만들게 하기' 뒤 지금 보는 화면 한가운데 — 진행(어떤 AI · 몇 번째 · 무엇 · 지난 시간) · 멈추기 ·
 * 다 되면 화면에 띄웠다는 줄과 바로 고치는 길(구조에서 고치기 · 실행 취소). 다른 탭의 '변경 검토'를 찾아가지 않아도 된다.
 * 새 패널이 아니라 떠 있는 카드 하나 — 닫으면 사라지고, 작품·실행 취소 기록은 일반 편집과 같다.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { listenAppWork } from './ai-live-work.ts'
import { setCmStore } from './cm-work.ts'
import { CmAdoptCard } from './cm-adopt-card.tsx'
import { createPortal } from 'react-dom'
import type { DocumentStore } from '../model/history.ts'
import { aiBuild, PHASE_TEXT } from './ai-build-progress.ts'
import { limitText } from './ai-time-budget.ts'
import { AppsAsk } from './ai-apps.tsx'
import type { IntentRow } from '../loop/ai-intent.ts'
import { intentStatus } from './ai-intent-outside.ts'
import { AIMcpLine } from './ai-mcp-line.tsx'
import { undoMcpToo, undoOutsideNotice } from './ai-mcp-report.ts'
import { appNotice } from './app-notice.ts'
import { keepAfterFirstBuild } from './ai-blend-keep.ts'
import { showStartAgain, undoFirstBuild } from './ai-first-build.ts'
import { AIBuildRevert } from './ai-build-revert.tsx'
import './ai-build-overlay.css'

const secs = (ms: number) => `${Math.max(0, Math.round(ms / 1000))}초`
/** 구조 보기로 — App의 보기 단추를 그대로 누름(App에 새 길을 더하지 않음 · ASSUMPTION AI-BUILD-VIEW) */
const toStructure = () => document.querySelector<HTMLButtonElement>('nav[aria-label="보기 방식"] button[title^="구조 보기"]')?.click()

/** AI-INTENT-01: 요청 부분 → 만든 것 · 돌려 봐서 확인됨/안 됨 */
function IntentTable({ rows, ctx }: { rows: readonly IntentRow[]; ctx: Parameters<typeof intentStatus>[1] }) {
  if (!rows.length) return null
  return <table className="ai-build-intent" data-testid="ai-build-intent"><caption>요청한 것 → 만든 것(돌려 보고 확인)</caption><tbody>
    {rows.map((r, i) => { const st = intentStatus(r, ctx); return <tr key={i} data-ok={st.ok}><th scope="row">{r.part}</th><td>{r.labels.join(', ') || '없음'}</td><td>{st.text}</td><td className="muted">{r.why}</td></tr> })}
  </tbody></table>
}

export function AIBuildOverlay({ store }: { store: DocumentStore }) {
  const s = useSyncExternalStore(aiBuild.subscribe, aiBuild.get, aiBuild.get)
  const [now, setNow] = useState(() => Date.now())
  const running = s.status === 'running'
  useEffect(() => { if (!running) return; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id) }, [running])
  const rows = useSyncExternalStore(aiBuild.subscribe, aiBuild.rows, aiBuild.rows)
  const scene = useSyncExternalStore(aiBuild.subscribe, aiBuild.scene, aiBuild.scene)
  const live = useSyncExternalStore(aiBuild.subscribe, aiBuild.live, aiBuild.live)
  useEffect(() => listenAppWork(), []) // LIVE-BUILD-01: AI의 app_apply_steps가 이 작품에 바로 넣음(첫 짓기 중에만 답함)
  useEffect(() => { setCmStore(store); return () => setCmStore(null) }, [store]) // CM-03: Code Mode 쓰기 질문(cm-*)이 이 작품에 답함(데스크톱 플래그 꺼지면 묻지 않음)
  const revision = useSyncExternalStore(store.subscribe, () => store.getSnapshot().committedRevision, () => store.getSnapshot().committedRevision)
  if (s.status === 'idle') return <CmAdoptCard /> // CM-06: Code Mode 후보도 같은 카드 꼴(새 패널 아님 · 후보가 없으면 안 그림)
  const card = <section className="ai-build-card" role="region" aria-label="AI 짓기" aria-live="polite">
    {s.status === 'running' && <>
      <h2><span className="ai-build-spin" aria-hidden="true" />{s.ai}가 작품을 짓고 있어요</h2>
      <p className="ai-build-step" data-testid="ai-build-step">{s.attempt}번째 시도 · {s.stopping ? '멈추는 중…' : PHASE_TEXT[s.phase]}{s.phase === 'asking' ? `(${limitText()})` : ''} · {secs(now - s.startedAt)}</p>
      <p className="muted">“{s.request.length > 80 ? `${s.request.slice(0, 80)}…` : s.request}”</p>
      <AppsAsk />
      {scene && <p className="muted" data-testid="ai-build-scene">{scene}</p>}
      {live.length > 0 && <ul className="ai-build-live muted" data-testid="ai-build-live" aria-label="짓는 동안 바로 생긴 것">{live.map((l, i) => <li key={i}>{l}</li>)}</ul>}
      <p className="muted">다 되면 바로 화면에 띄워요. 짓는 동안 생기는 것(3D 장면·앱 노드)은 바로 보이고, 멈추거나 끊겨도 그때까지 들어간 것은 남아요(실행 취소로 되돌림).</p>
      <IntentTable rows={rows} ctx={{ pending: true }} />
      <CmAdoptCard inline />
      <div className="ai-build-actions"><button onClick={() => aiBuild.stop()} disabled={s.stopping}>멈추기</button></div>
    </>}
    {s.status === 'applied' && <>
      <h2>{s.ai}가 지은 작품을 화면에 띄웠어요{s.stopped ? ' (멈춘 때까지의 답)' : ''}</h2>
      <p>{s.summary}</p>
      <CmAdoptCard inline />
      {s.apps && s.apps.length > 0 && <ul className="ai-build-apps" aria-label="앱마다 지은 것">{s.apps.map((a) => <li key={a.app} data-status={a.status}><b>{a.app}</b> {a.status === 'built' ? '지었음' : a.status === 'partial' ? '일부 지음' : a.status === 'unmet' ? '설계대로 안 됨' : a.status === 'skipped' ? '못 지음' : a.status === 'unknown' ? '됐는지 모름' : '실패'} — {a.text}</li>)}</ul>}
      {scene && <p className="muted" data-testid="ai-build-scene">{scene}</p>}
      <p className="muted">{s.calls}번 물음 · {secs(s.ms)}{s.problems.length ? ` · 남은 문제: ${s.problems.slice(0, 3).join(' · ')}` : ''}</p>
      <IntentTable rows={rows} ctx={{ ...(s.apps ? { apps: s.apps } : {}), scene: !!scene }} />
      <AIMcpLine when={s.revision} onUndone={() => keepAfterFirstBuild(store, '3D: MCP로 지은 것을 되돌린 장면을 작품에 남김', 'AI가 Blender MCP로 지은 것을 되돌린 3D 장면을 작품에 남김')} />
      {s.mcp && <details className="ai-build-mcp muted"><summary>MCP 상태</summary>MCP: {s.mcp}</details>}
      <div className="ai-build-actions">
        <button className="primary" onClick={() => { toStructure(); aiBuild.close() }}>구조에서 고치기</button>
        {revision === s.revision && store.getSnapshot().canUndo && <button onClick={() => { undoFirstBuild(store, aiBuild.start()); const out = s.undoOutside; aiBuild.close(); if (out) void out(); void undoMcpToo().then((u) => { const t = undoOutsideNotice(u); if (t) appNotice(t) }); showStartAgain() }}>{s.undoOutside ? '실행 취소(빈 작품 · 바깥 앱에 지은 것도 지움)' : '실행 취소(빈 작품으로)'}</button>}
        {revision !== s.revision && <AIBuildRevert store={store} start={aiBuild.start()} buildRevision={s.revision} onDone={() => { const out = s.undoOutside; aiBuild.close(); if (out) void out(); void undoMcpToo().then((u) => { const t = undoOutsideNotice(u); if (t) appNotice(t) }) }} />}
        <button onClick={() => aiBuild.close()}>닫기</button>
      </div>
    </>}
    {s.status === 'failed' && <>
      <h2>{s.stopped ? '멈췄어요 — 띄울 답이 없어요' : `${s.ai}의 답을 띄우지 못했어요`}</h2>
      <p role="alert">{s.reason}</p>
      <p className="muted">{s.calls}번 물음 · {secs(s.ms)} · 작품은 그대로예요(빈 작품).</p>
      <IntentTable rows={rows} ctx={{ scene: !!scene }} />
      <AIMcpLine when={s.ms} />
      <CmAdoptCard inline />
      <div className="ai-build-actions"><button onClick={() => aiBuild.close()}>닫기</button></div>
    </>}
  </section>
  return createPortal(card, document.body) // CM-CARD-BRIEF-01: 후보는 이 카드 안(따로 떠서 겹치지 않음)
}
