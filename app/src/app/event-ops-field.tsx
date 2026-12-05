/**
 * D4(FC-12) Pd 받기 노드의 사건 연산 칸 — Inspector 안 한 줄(새 패널 없음). 글을 직접 고쳐 정밀하게: 예 `route go | counter` · `filter symbol | state` · `delay 50 | pulse 100`.
 * 적용 = 기존 노드 바꾸기 명령(replaceNodeOps) 한 거래 → 실행 취소 한 칸. 비우면 예전 동작(마지막 수 값). 읽히지 않는 글은 넣지 않고 이유를 보임.
 */
import { useState } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { GraphNode } from '../model/types.ts'
import { parseEventOps } from '../model/event-ops.ts'
import { isMeshRead } from '../loop/mesh.ts'
import { replaceNodeOps } from '../loop/mesh-gate.ts'
import { eventOpGens, eventOpMissed } from '../loop/event-ops-live.ts'
import { transaction } from './editing.ts'

export function EventOpsField({ node, store, onError }: { node: GraphNode; store: DocumentStore; onError: (m: string) => void }) {
  const b = isMeshRead(node) && node.external.program === 'pd' ? node.external : null
  const cur = b && 'events' in b ? b.events ?? '' : ''
  const [draft, setDraft] = useState<{ base: string; text: string } | null>(null)
  if (!b) return null
  const text = draft && draft.base === cur ? draft.text : cur
  const parsed = text.trim() ? parseEventOps(text) : null, bad = parsed && 'error' in parsed ? parsed.error : ''
  const apply = () => {
    if (bad) return
    const ext = { ...b } as typeof b & { events?: string }
    if (text.trim()) ext.events = text.trim(); else delete ext.events
    const ops = replaceNodeOps(store.getSnapshot().document, { ...node, external: ext })
    if (!ops) return
    const r = store.dispatch(transaction(ops, text.trim() ? `사건 연산: ${text.trim()}` : '사건 연산 끔(마지막 수 값)'))
    if (!r.ok) onError(r.error.message); else setDraft(null)
  }
  return <div className="event-ops" role="group" aria-label="사건 연산">
    <label>사건 연산(Pd 사건 — bang·symbol·list·수를 잃지 않고) <input aria-label="사건 연산 글" spellCheck={false} value={text} placeholder="비우면 마지막 수 값 · 예: route go | counter"
      onChange={(e) => setDraft({ base: cur, text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') apply() }} /></label>
    <button disabled={!!bad || text.trim() === cur} onClick={apply}>적용(실행 취소 한 칸)</button>
    {bad && <small className="music-warn" role="note">{bad}{text === cur ? ' — 이 노드의 사건 연산은 꺼져 있어요(작품에 적힌 글은 그대로 둠 · 고치거나 비우면 다시 켜짐)' : ''}</small>}
    <small className="muted"> 앞: filter 선택자|낱말 · route 낱말 · delay ms / 끝: counter · sh · pulse ms · trigger · state · 처리기 보고(약 85 ms) 단위로 갱신{eventOpMissed(node.id) ? ` · 보관이 밀려 못 받은 사건 ${eventOpMissed(node.id)}` : ''}{eventOpGens(node.id) ? ` · 처리기 다시 시작 ${eventOpGens(node.id)}번(새 세대 첫 사건 앞은 셈하지 않음)` : ''}</small>
  </div>
}
