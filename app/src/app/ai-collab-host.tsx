import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import './ai-collab.css'
import type { DocumentStore } from '../model/history.ts'
import { dryRun, type Proposal } from '../model/session.ts'
import { adoptItems, baseProposalFor, aiActivity, conflictsNow, editItem, itemsFromAnswer, SOURCE_LABEL, type AIContext, type AIItem } from '../loop/ai-collab.ts'
import { route, TASK_LABEL, TOOL_LABEL, type RouteDecision } from '../loop/ai-router.ts'
import { validateAIAnswer } from './connections.ts'
import { editExternalValue } from './external-edits.ts'
import { runGrouped } from './undo-group.ts'
import { localAIError } from './local-ai-error.ts'
import { aiName, ga, useAIName } from './ai-name.ts'
import { aiCollabBus, isAICollabKey } from './ai-collab-bus.ts'

/**
 * AI-COLLAB-01 "AI와 함께" — 어디서 불러도 같은 한 창(이름 붙은 기능마다 패널을 따로 만들지 않음).
 * 요청 → 라우터(규칙/Laya — 고른 도구를 보여 줄 뿐, 여기서는 값 제안) → 기존 AI 다리(askLocalAI) → 항목별 검토:
 * 사람이 고르고 값을 고친 뒤 채택(부분 채택). 적용은 **지금 문서 위에서** 다시 만들어(그 사이 사람이 고친 다른 것은 그대로)
 * 기존 제안 경로(createProposal → applyProposal, origin ai)로 한 번 — 실행 취소 한 칸. 같은 대상을 그 사이 사람이 바꿨으면 그 항목에 표시하고 묻는다.
 * 창은 모달이 아님: AI가 생각하는 동안에도 사람이 작품을 계속 고칠 수 있다(충돌은 위처럼 드러남).
 */
interface Pending { ctx: AIContext; items: AIItem[]; summary: string; baseProposal: Proposal | null; model: string }

export function AICollabHost({ store }: { store: DocumentStore }) {
  const req = useSyncExternalStore(aiCollabBus.subscribe, aiCollabBus.request)
  const [ctx, setCtx] = useState<AIContext | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [decision, setDecision] = useState<(RouteDecision & { fallbackNote?: string }) | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [note, setNote] = useState('')
  const [confirmConflicts, setConfirmConflicts] = useState(false)
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useSyncExternalStore(store.subscribe, () => store.getSnapshot()) // 충돌 표시가 사람 편집을 바로 따라오게
  useSyncExternalStore(aiActivity.subscribe, aiActivity.getVersion)
  const who = useAIName()

  // 요청이 오면 그 순간 문서로 문맥을 한 번 만든다(뒤 선택 변화는 열린 대상에 영향 없음)
  useEffect(() => {
    if (!req) return
    aiCollabBus.take(req.id)
    if (busy) { setNote('AI가 답하는 중이에요 — 끝난 뒤 다시 불러 주세요'); return }
    const c = req.make(store.getCommittedState().document)
    if (!c) { setNote(`${req.where}: AI에게 맡길 수 있는 값이 없어요`); setCtx(null); return }
    setCtx(c); setPending(null); setDecision(null); setNote(''); setConfirmConflicts(false)
  }, [req, busy, store])
  // 단축키: 어디서든 Ctrl/⌘+I — 지금 고른 것으로
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (isAICollabKey(e)) { e.preventDefault(); if (!aiCollabBus.openFocus()) setNote('먼저 무언가(노드·스텝·모듈·결과 요소·외부 앱 단계)를 골라 주세요 — 그것이 AI가 볼 대상이에요') } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 사람이 작품에서 직접 한 일도 같은 기록에(AI 제안 적용은 origin ai로 따로 기록됨)
  const lastRev = useRef(store.getCommittedState().revision)
  useEffect(() => store.subscribe(() => {
    const rev = store.getCommittedState().revision
    if (rev <= lastRev.current) { lastRev.current = rev; return }
    lastRev.current = rev
    const e = store.getHistory().past.at(-1)
    if (e && e.revisionAfter === rev && e.origin === 'user') aiActivity.push({ who: 'human', source: 'node', target: '작품', what: e.label })
  }), [store])

  const close = () => { if (pending) aiActivity.push({ who: 'human', source: pending.ctx.source, target: pending.ctx.label, what: 'AI 제안을 닫음(안 씀)' }); setCtx(null); setPending(null); setDecision(null) }

  const ask = async () => {
    const bridge = window.creativeConnections
    if (!ctx || busy || !text.trim()) return
    if (!bridge) { setNote('AI 다리가 없어요(데스크톱 앱에서 로컬 AI·구독 CLI를 연결하면 쓸 수 있어요)'); return }
    setBusy(true); setNote(`${ga(aiName())} 생각 중 — 작품은 아직 바뀌지 않아요. 그동안 계속 고쳐도 돼요.`)
    const base = store.getCommittedState()
    try {
      const laya = bridge.layaClassify ? { classify: (i: Parameters<NonNullable<typeof bridge.layaClassify>>[0]) => bridge.layaClassify!(i) } : null
      const d = await route(text, { hasMusic: !!base.document.music?.tracks.length }, laya as never)
      if (!mounted.current) return
      setDecision(d)
      aiActivity.push({ who: 'human', source: ctx.source, target: ctx.label, what: `AI에게 부탁: ${text.slice(0, 120)}` })
      const parameters = ctx.targets.map(({ int: _i, ...t }) => t)
      const answer = await bridge.askLocalAI({ instruction: `${ctx.hint}\n${text}`, parameters })
      if (!mounted.current) return
      validateAIAnswer(answer, parameters)
      const items = itemsFromAnswer(ctx, answer.changes)
      // 충돌 검사의 기준 = 제안을 받은 판(기존 제안 경로: base 판 + 읽은 키)
      const baseProposal = baseProposalFor(base, ctx, items, `${answer.model} 제안 · ${ctx.label}`)
      setPending({ ctx, items, summary: answer.summary, baseProposal, model: answer.model })
      setNote(items.length ? '' : 'AI가 바꿀 것이 없다고 했어요')
      aiActivity.push({ who: 'ai', source: ctx.source, target: ctx.label, what: `제안 ${items.length}개 — ${answer.summary.slice(0, 120)}` })
    } catch (e) { if (mounted.current) { const m = localAIError(e); setNote(m); aiActivity.push({ who: 'ai', source: ctx.source, target: ctx.label, what: `제안 못 함: ${m.slice(0, 120)}` }) } }
    finally { if (mounted.current) setBusy(false) }
  }

  const doc = store.getCommittedState().document
  const conflicts = pending ? conflictsNow(pending.ctx, doc, pending.items) : new Map<string, number>()
  // 기존 경로의 판정(base 판 이후 읽은 키가 바뀌었나) — 항목별 표시와 함께 보여 줌
  const verdict = pending?.baseProposal ? dryRun(store, pending.baseProposal) : null
  const pickedConflicts = pending ? pending.items.filter((i) => i.pick && conflicts.has(i.key)) : []

  const setItem = (key: string, f: (i: AIItem) => AIItem) => setPending((p) => p && { ...p, items: p.items.map((i) => (i.key === key ? f(i) : i)) })

  const adopt = async () => {
    if (!pending) return
    const picked = pending.items.filter((i) => i.pick)
    if (!picked.length) { setNote('고른 항목이 없어요'); return }
    if (pickedConflicts.length && !confirmConflicts) { setNote(`${pickedConflicts.length}개는 그 사이 사람이 바꿨어요 — 그 항목을 빼거나 "그래도 적용"을 골라 주세요`); return }
    const edited = picked.filter((i) => i.value !== i.ai)
    const label = `${aiName()}와 함께 · ${pending.ctx.label}`
    if (pending.ctx.apply.kind === 'external') {
      const ext = pending.ctx.apply
      const sets = picked.map((i) => ({ source: ext.source, path: ext.path, par: i.key.split('/')[1]!, label: i.label, before: pending.ctx.read(doc, i.key) ?? i.before, after: i.value }))
      // UNDO-GROUP-01: AI 한 번의 여러 값 = 묶음 하나(하나라도 안 되면 앞서 보낸 값까지 원래대로 · 되면 실행 취소 한 번에 모두)
      if (sets.length > 1) { const g = await runGrouped(store, { label, sets }); if (g.ok) finish(pending, picked, edited, g.text); else setNote(g.text); return }
      let ok = 0
      for (const s of sets) { const r = await editExternalValue(ext.source, s); if (r.status === 'applied' || r.status === 'sent') ok++ }
      finish(pending, picked, edited, `${ok}/${picked.length}개 외부 앱에 보냄(외부 실행 취소로 되돌려요)`)
      return
    }
    const r = adoptItems(store, pending.ctx, picked, label)
    if (!r.ok) { setNote(`적용 못 함: ${r.message}`); return }
    finish(pending, picked, edited, '적용했어요 — 실행 취소 한 번으로 되돌려요')
  }
  const finish = (p: Pending, picked: AIItem[], edited: AIItem[], msg: string) => {
    for (const i of edited) aiActivity.push({ who: 'human', source: p.ctx.source, target: p.ctx.label, what: `고쳐서 채택: ${i.label} AI ${fmt(i.ai)} → ${fmt(i.value)}` })
    aiActivity.push({ who: 'ai', source: p.ctx.source, target: p.ctx.label, what: `적용 ${picked.length}/${p.items.length}개${edited.length ? `(사람이 고친 ${edited.length}개 포함)` : ''}` })
    setPending(null); setNote(msg); setConfirmConflicts(false)
  }
  const discard = () => { if (pending) aiActivity.push({ who: 'human', source: pending.ctx.source, target: pending.ctx.label, what: 'AI 제안 버림' }); setPending(null); setNote('버렸어요 — 작품은 그대로예요') }

  const log = aiActivity.list().slice(-8)
  // 어느 화면(결과·구조·음악 편집)이 앞에 있든 보이게 문서 맨 위에 그림(아래 칸이 숨어도)
  if (!ctx) return note ? createPortal(<p className="ai-collab-note" role="status">{note}<button aria-label="알림 닫기" onClick={() => setNote('')}>×</button></p>, document.body) : null
  return createPortal(<section className="ai-collab" role="dialog" aria-modal="false" aria-label="AI와 함께">
    <header><strong>{who}와 함께</strong> <span className="muted">{SOURCE_LABEL[ctx.source]} · {ctx.label} · 값 {ctx.targets.length}개</span><button aria-label="AI와 함께 닫기" onClick={close}>×</button></header>
    <label className="ai-instruction">무엇을 원해요?<input aria-label="AI와 함께 요청" maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void ask() }} placeholder="예: 더 어둡고 느슨하게 · 둘째 마디만 세게" /></label>
    <button disabled={busy || !text.trim() || !!pending} onClick={() => { void ask() }}>{busy ? `${who} 생각 중…` : `${who}에게 제안 받기`}</button>
    {decision && <p className="ai-collab-route" data-testid="ai-collab-route">{decision.router === 'laya' ? decision.reason : `규칙 라우터 · Laya 아님 — ${TASK_LABEL[decision.type]} → ${TOOL_LABEL[decision.tool]}`}{decision.tool !== 'llm-params' && ` (여기서는 값 제안만 해요 — 구조·탐색은 AI 칸에서)`}{decision.fallbackNote && ` · ${decision.fallbackNote}`}</p>}
    {pending && <div className="ai-collab-review">
      <p>{pending.model}: {pending.summary}</p>
      {verdict && verdict.status !== 'ready' && <p className="warn" data-testid="ai-collab-changed">제안을 받은 뒤 작품이 바뀌었어요 — 같은 대상이면 아래 항목에 표시돼요(다른 곳 편집은 그대로 남아요)</p>}
      <table aria-label="AI 제안 항목"><thead><tr><th>쓸까</th><th>대상</th><th>지금</th><th>AI</th><th>채택할 값</th></tr></thead><tbody>
        {pending.items.map((i) => { const c = conflicts.get(i.key); return <tr key={i.key} data-conflict={c !== undefined || undefined}>
          <td><input type="checkbox" aria-label={`${i.label} 쓰기`} checked={i.pick} onChange={(e) => setItem(i.key, (x) => ({ ...x, pick: e.target.checked }))} /></td>
          <th scope="row">{i.label}</th>
          <td>{fmt(i.before)}{c !== undefined && <em className="warn" data-testid="ai-collab-conflict"> → 사람이 {fmt(c)}로 바꿈</em>}</td>
          <td>{fmt(i.ai)}</td>
          <td><input type="number" step="any" aria-label={`${i.label} 채택할 값`} key={`${i.key}:${i.value}`} defaultValue={i.value} onBlur={(e) => { const r = editItem(pending.ctx, i, Number(e.target.value)); setItem(i.key, () => r.item); if (r.note) setNote(r.note) }} /></td>
        </tr> })}
      </tbody></table>
      {pickedConflicts.length > 0 && <label><input type="checkbox" checked={confirmConflicts} onChange={(e) => setConfirmConflicts(e.target.checked)} />그래도 적용(사람이 바꾼 {pickedConflicts.length}개를 채택할 값으로 덮어씀)</label>}
      <button onClick={() => { void adopt() }}>고른 것 적용</button> <button onClick={discard}>모두 버리기</button>
    </div>}
    {note && <p role="status" className="ai-collab-status">{note}</p>}
    <ol className="ai-collab-log" role="log" aria-label="AI·사람 활동 기록">{log.map((e, k) => <li key={`${e.at}-${k}`} data-who={e.who}><b>{e.who === 'ai' ? 'AI' : '사람'}</b> {e.target}: {e.what}</li>)}</ol>
  </section>, document.body)
}

const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(3))

/** 고른 것 근처 작은 단추 — 같은 입구(문맥만 다름) */
export function AskAIButton({ where, make, label = 'AI에게' }: { where: string; make: Parameters<typeof aiCollabBus.open>[1]; label?: string }) {
  return <button className="ask-ai" aria-label={`${where} AI에게`} title="AI에게 이것의 값을 제안받아요(Ctrl+I) — 검토한 뒤 고르고, 실행 취소로 되돌려요" onClick={() => aiCollabBus.open(where, make)}>{label}</button>
}

