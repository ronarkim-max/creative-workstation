/**
 * AI-MODELS-02 화면: 'AI 모델' — 이 컴퓨터에서 찾은 AI(Ollama 모델·구독 CLI·Laya)와 앱 안 AI(규칙 라우터·MAP-Elites·DDSP)·재료 모델(설치 전)을 카드로 보이고,
 * 역할마다(구조 계획·식/코드·설명·작업 유형 고르기·분류) 무엇을 쓸지 고른다. 기본은 자동 — 지금 무엇이·왜 쓰이는지 보임.
 * 고른 것은 앱 설정(데스크톱 userData) — 작품 데이터·실행 취소 대상 아님. 찾기는 이 칸을 열 때만(127.0.0.1).
 * 데스크톱이 아니면(브라우저) 찾을 수 없음을 그대로 말함 — 지어낸 '설치됨' 없음.
 */
import { useCallback, useState } from 'react'
import './ai-models.css'
import { BY_LABEL, choicesFor, modelCards, ROLE_LABEL, ROLE_ORDER, type AiModelsStatus, type AiRole } from '../loop/ai-models.ts'

const STATE_LABEL = { installed: '설치됨', builtin: '앱 안', 'not-installed': '설치 전', off: '꺼짐' } as const
const KIND_LABEL = { structure: '구조', route: '고르기만', result: '결과만(구조 없음)' } as const

export function AIModelsPanel() {
  const c = window.creativeConnections
  const [status, setStatus] = useState<AiModelsStatus | null>(null)
  const [note, setNote] = useState('')
  const [open, setOpen] = useState(false) // 닫힌 칸 안쪽은 그리지 않음 — 닫힌 details 안의 또 다른 summary가 보이지 않는 채 자리만 차지하던 것(PK-19 '닿을 수 없음')
  const load = useCallback((fresh: boolean) => {
    if (!c?.aiModels) return
    setNote(fresh ? '다시 찾는 중…' : '')
    c.aiModels({ fresh }).then((r) => { if (r.status === 'ok') { setStatus(r); setNote('') } else setNote(`AI 모델을 못 읽음: ${r.detail}`) }, (e: unknown) => setNote(`AI 모델을 못 읽음: ${e instanceof Error ? e.message : String(e)}`))
  }, [c])
  const cards = modelCards(status)
  const pick = (role: AiRole, model: string) => {
    void c?.setAiModelRole?.({ role, model }).then((r) => {
      if ('status' in r) { setNote(r.detail); return }
      setStatus((s) => (s ? { ...s, roles: { ...s.roles, [role]: { pick: r.pick, model: r.model, by: r.by, why: r.why } } } : s))
    }, (e: unknown) => setNote(e instanceof Error ? e.message : String(e)))
  }
  return <details className="ai-models" aria-label="AI 모델" onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setOpen(o); if (o && !status) load(false) }}>
    <summary>AI 모델 · 역할마다 무엇을 쓰나</summary>
    {open && <>
    {!c?.aiModels && <p className="muted">데스크톱 앱에서만 이 컴퓨터의 AI를 찾을 수 있어요(브라우저에서는 앱 안 AI만).</p>}
    {c?.aiModels && <>
      <p className="muted">Ollama {status ? (status.ollama.status === 'ok' ? '켜짐' : `꺼짐 — ${status.ollama.note}`) : '…'} · Laya {status ? (status.laya.status === 'ok' ? `켜짐(${status.laya.model})` : '꺼짐 → 규칙 라우터') : '…'} · 종량제 API 안 씀
        <button onClick={() => load(true)}>다시 찾기</button></p>
      {status && <ul className="ai-roles" aria-label="역할별 모델">{ROLE_ORDER.map((role) => {
        const r = status.roles[role]
        return <li key={role}><label>{ROLE_LABEL[role]}
          <select aria-label={`${ROLE_LABEL[role]} 모델`} value={r.pick} onChange={(e) => pick(role, e.target.value)}>
            {choicesFor(role, cards).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            {r.pick !== 'auto' && !choicesFor(role, cards).some((o) => o.value === r.pick) && <option value={r.pick}>{r.pick} (지금 없음)</option>}
          </select></label>
          <span role="status" aria-label={`${ROLE_LABEL[role]} 지금 쓰는 것`}>{r.model ?? '없음'} · <span className="muted">{BY_LABEL[r.by]} — {r.why}</span></span></li>
      })}</ul>}
    </>}
    <details className="ai-model-cards-box"><summary>모델 카드 {cards.length}개 · 설치됨 {cards.filter((m) => m.state === 'installed').length}</summary>
    <ul className="ai-model-cards" aria-label="모델 카드">{cards.map((m) => <li key={m.id} data-state={m.state}>
      <b>{m.label}</b> · {STATE_LABEL[m.state]} · {KIND_LABEL[m.kind]}{m.roles.length ? ` · ${m.roles.map((r) => ROLE_LABEL[r]).join(', ')}` : ''}
      <span className="muted"> · {m.size} · {m.license} · {m.note}</span></li>)}</ul></details>
    {note && <p role="status">{note}</p>}</>}
  </details>
}
