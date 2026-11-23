/**
 * AI-CHAT-01(사용자 2026-11-21 08:53 "그 아이언맨에 나오는 자비스처럼 우리 이 프로그램 안에 그냥 아예 클로드가 들어가 있는 거야.
 * 클로드랑 채팅하고 대화하면서 작품 만드는 거지" · 권장안 답 "그 칸의 기본 메인 설정 자체를 AI랑 채팅하고 대화하는 걸로 해놓자.
 * 그리고 그 대화하는 창도 그 우리 결과창에서 띄워가지고 소통하면서 수정하고 이런 식으로 할 수 있게"):
 *  - 'AI 요청' 칸의 맨 위 기본 = 이 대화(예전 요청 방식들은 그 아래 '다른 요청 방식'에 그대로 — 줄인 것 없음)
 *  - 결과 화면에서도 같은 대화를 떠 있는 창으로(오른쪽 아래 '대화' 단추)
 *  - 한 번 말하면: Claude가 지금 작품(구조·값)을 보고 답 글 + 바꿀 것(없으면 말만). 바꿀 것은 구조 제안과 **같은 길**
 *    (앱 검사·고쳐 묻기·돌려 보기 → 작은 변경은 바로·큰 변경은 먼저 보여 주고 물음 — 'AI 적용' 설정 · 실행 취소 한 칸)
 *  - 구독 CLI만(종량제 없음) · 열린 Blender·TD·Max·Pd는 MCP로 Claude가 직접 다룸(앱이 붙여 주는 MCP 그대로)
 * 대화 기록은 이 창 동안만(작품 데이터 아님). AI에게는 최근 대화만 보냄(길이 상한).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import './ai-chat.css'
import { AppsPick } from './ai-apps.tsx'

export type ChatRole = 'me' | 'ai' | 'note'
export interface ChatMsg { id: number; role: ChatRole; text: string; at: number; pending?: boolean }
export interface ChatActions { apply: () => void; reject: () => void }

const MAX_HISTORY_CHARS = 5000
let seq = 0
let msgs: ChatMsg[] = []
let busy = false
let handler: ((text: string) => Promise<void>) | null = null
let actions: ChatActions | null = null
const subs = new Set<() => void>()
let snap = { msgs, busy, canReview: false }
const emit = () => { snap = { msgs, busy, canReview: !!actions }; subs.forEach((f) => f()) }

export const aiChat = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  get: () => snap,
  push(role: ChatRole, text: string, extra: Partial<ChatMsg> = {}): number { const m = { id: ++seq, role, text, at: Date.now(), ...extra }; msgs = [...msgs, m].slice(-200); emit(); return m.id },
  patch(id: number, p: Partial<ChatMsg>) { msgs = msgs.map((m) => (m.id === id ? { ...m, ...p } : m)); emit() },
  clear() { msgs = []; emit() },
  // 화면 바퀴마다 부르는 값이라 화면에 알리지 않음(보이는 것이 안 바뀜 — 알리면 바퀴마다 대화 칸이 다시 그려져 결과 계산이 느려짐 · Q-23 시험)
  setHandler(h: typeof handler) { handler = h },
  /** 검토로 간 제안을 대화 안에서 적용·거부(작업 칸이 연결해 줌) — 없으면 null */
  setReview(a: ChatActions | null) { const changed = !!a !== !!actions; actions = a; if (changed) emit() }, // 단추가 생기고 없어질 때만 알림(같은 이유)
  review: () => actions,
  ready: () => !!handler,
  async send(text: string): Promise<void> {
    const t = text.trim(); if (!t || busy) return
    if (!handler) { aiChat.push('note', '이 실행본에서는 AI 대화를 쓸 수 없어요(데스크톱 앱에서 Claude 구독 CLI로)'); return }
    busy = true; emit()
    try { await handler(t) } catch (e) { aiChat.push('note', e instanceof Error ? e.message : String(e)) } finally { busy = false; emit() }
  },
  /** 시험용: 상태 비우기 */
  reset() { msgs = []; busy = false; seq = 0; emit() },
}

/** AI에게 보낼 지시문: 대화 규칙 + 최근 대화(길이 상한, 오래된 것부터 뺌) + 새 말 */
export function chatInstruction(history: readonly ChatMsg[], text: string, extra: readonly string[] = []): string {
  const lines: string[] = []
  let used = 0
  for (const m of [...history].reverse()) {
    if (m.role === 'note' || m.pending) continue
    const l = `${m.role === 'me' ? '사람' : 'AI'}: ${m.text.replace(/\s+/g, ' ').slice(0, 800)}`
    if (used + l.length > MAX_HISTORY_CHARS) break
    lines.unshift(l); used += l.length
  }
  return [
    'CONVERSATION MODE — you are the AI that lives inside this creative app and makes the work together with the person by talking.',
    '- Answer in "reply" in the person\'s language (Korean), short and natural, like a collaborator. Say what you changed or what you suggest.',
    '- If the person asks for a change to the work, put the edits in "steps" (same rules as structure plans: only real node kinds/ports/params from graph). If they only talk or ask a question, "steps" is [].',
    '- If the change is big or ambiguous, propose it in steps anyway — the app shows big changes to the person before applying. Never claim a change you did not put in steps or did not actually make through the program tools.',
    '- The open programs (in-app Blender, TouchDesigner, Max, Pure Data) can be read and edited through your MCP tools when present; say in reply what you did there.',
    ...extra, // AI-MAX-LINK-01: 이어진 프로그램만의 줄(예: Max 값 잇기)
    ...(lines.length ? ['Conversation so far:', ...lines] : []),
    `사람(지금): ${text}`,
  ].join('\n')
}

/** 대화 답 읽기: {reply, steps} — steps가 비면 말만. 모양이 틀리면 null(구조 검사가 다시 말함) */
export function readChatAnswer(raw: string): { reply: string; steps: number } | null {
  try {
    const a = JSON.parse(raw) as { reply?: unknown; steps?: unknown }
    if (!a || typeof a !== 'object' || typeof a.reply !== 'string' || !Array.isArray(a.steps)) return null
    return { reply: a.reply.trim(), steps: a.steps.length }
  } catch { return null }
}

export function useChat() { return useSyncExternalStore(aiChat.subscribe, aiChat.get, aiChat.get) }

/** 대화 칸(작업 칸 · 결과 화면 떠 있는 창 공용) */
export function ChatBox({ who, compact = false }: { who: string; compact?: boolean }) {
  const { msgs: list, busy: b, canReview } = useChat()
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }) }, [list.length])
  const send = () => { const t = text; if (!t.trim() || b) return; setText(''); void aiChat.send(t) }
  return <div className={`ai-chat${compact ? ' compact' : ''}`} role="group" aria-label={`${who}와 대화`}>
    <div className="ai-chat-log" role="log" aria-live="polite" aria-label="대화 기록">
      {!list.length && <p className="muted">{who}에게 말로 시켜 보세요 — 예: "물결이 더 느리게 숨 쉬듯 움직이게" · "지금 작품이 뭘 하고 있어?"</p>}
      {list.map((m) => <p key={m.id} className={`ai-chat-msg ${m.role}`} data-role={m.role}><b>{m.role === 'me' ? '나' : m.role === 'ai' ? who : '앱'}</b> {m.text}{m.pending && ' …'}</p>)}
      <div ref={end} />
    </div>
    {canReview && <div className="ai-chat-review" role="group" aria-label="먼저 보여 드린 변경"><span>바꿀 것이 커서 먼저 보여 드렸어요(변경 검토 칸에 자세히)</span>
      <button onClick={() => aiChat.review()?.apply()}>적용</button><button onClick={() => aiChat.review()?.reject()}>거부</button></div>}
    {!compact && <AppsPick />}
    <form className="ai-chat-input" onSubmit={(e) => { e.preventDefault(); send() }}>
      <textarea aria-label={`${who}에게 말하기`} rows={compact ? 2 : 3} maxLength={4000} value={text} placeholder={b ? `${who}가 생각하는 중…` : '말하기 — Enter 보내기 · Shift+Enter 줄 바꿈'}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }} />
      <button type="submit" className="primary" disabled={b || !text.trim()}>{b ? '생각 중…' : '보내기'}</button>
    </form>
  </div>
}

/** 결과 화면 위 떠 있는 대화 창 — 결과 보기에서만 단추가 보임(main[data-view]) */
export function ResultChat({ who }: { who: string }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<string | null>(null)
  useEffect(() => {
    const main = document.querySelector('main.workstation'); if (!main) return
    const read = () => setView(main.getAttribute('data-view'))
    read(); const mo = new MutationObserver(read); mo.observe(main, { attributes: true, attributeFilter: ['data-view'] }); return () => mo.disconnect()
  }, [])
  if (view !== 'result') return null
  return createPortal(open
    ? <section className="result-chat" role="dialog" aria-label={`${who}와 대화(결과 화면)`}>
      <header><strong>{who}와 대화</strong><button aria-label="대화 창 닫기" onClick={() => setOpen(false)}>×</button></header>
      <ChatBox who={who} compact /></section>
    : <button className="result-chat-open" onClick={() => setOpen(true)} title={`${who}와 말로 작품 고치기`}>대화</button>, document.body)
}
