/**
 * D6 남은 AI 후보: 일부만 채택한 후보의 나머지를 원본 그대로 두고(후보마다 하나), 첫 채택 바로 뒤 기준으로 다시 열어 더 채택.
 * 기준을 "채택 바로 뒤"로 잡아 그 뒤 사람 편집은 다시 열어 적용할 때 충돌로 묻는다(session.ts applyProposal).
 * shortcut: 화면 상태라 박자 예약 적용·새로고침 때 사라짐, 작품 파일에 후보를 저장할 때 옮길 것.
 */
import { useState } from 'react'
import type { CommandState } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Proposal } from '../model/session.ts'
import { subsetProposal } from '../loop/ai-invent.ts'
import { candidateNeeds, candidatePrint } from '../loop/adopt-candidate.ts'
import type { PlanParts } from './ai-plan-groups.tsx'

export type Held = { parts: PlanParts; adopted: number[]; description: string; runId?: string | null; target: DocumentStore; base: CommandState }
export type Pending = { proposal: Proposal; target: DocumentStore; description: string; runId?: string | null; parts?: PlanParts; taken?: number[]; adopted?: number[] }

/** 적용한 뒤: 이 후보에서 고른 것을 채택으로 더하고, 남은 것이 있으면 그 후보 자리를 바꿈(다른 후보의 남은 것은 그대로) */
export function heldAfterApply(hs: readonly Held[], p: Pending): Held[] {
  if (!p.parts || !p.taken) return [...hs]
  const parts = p.parts, adopted = [...new Set([...(p.adopted ?? []), ...p.taken])]
  const keep = adopted.length < parts.outcome.ops.length ? [{ parts, adopted, description: p.description.split('\n')[0]!, runId: p.runId, target: p.target, base: p.target.getCommittedState() }] : []
  return [...hs.filter((h) => h.parts.outcome !== parts.outcome), ...keep]
}

/** 다시 비교: 통째로 안 되면 그 기준 위에서 (기대는 것과 함께) 혼자 서는 것만 골라 둠 — 고르지 않은 수를 알림 */
export function reopenHeld(held: Held): { ok: true; pending: Pending } | { ok: false; why: string } {
  const now = held.base, rest = held.parts.outcome.ops.map((_, i) => i).filter((i) => !held.adopted.includes(i))
  const units = rest.map((i) => ({ id: String(i), title: String(i), ops: [i], invented: false, corrected: false, kinds: [] }))
  const fits = (take: number[]) => subsetProposal(now, held.parts.outcome, units, new Set(take.map(String)))
  let take = rest, r = fits(rest)
  if (!r.ok) { take = rest.filter((i) => fits([i, ...candidateNeeds(now, held.parts.outcome.ops, new Set([i])).need]).ok); r = take.length ? fits(take) : r }
  if (!r.ok) return { ok: false, why: `남은 후보를 지금 작품에 넣을 수 있는 것이 없어요(그사이 바뀜): ${r.why}` }
  const off = rest.length - take.length
  return { ok: true, pending: { proposal: r.proposal, target: held.target, runId: held.runId, description: `${held.description}\n남은 후보 ${rest.length}개 — 앞 채택 뒤 기준으로 다시 비교(그 뒤 바뀐 곳은 충돌로 물음)${off ? ` · ${off}개는 지금 기준으로 못 넣어 고르지 않음` : ''}`, parts: { ...held.parts, base: now, groups: [] }, adopted: held.adopted, taken: take } }
}

export function AIHeldList({ held, onReopen, onDrop }: { held: readonly Held[]; onReopen: (h: Held) => void; onDrop: (h: Held) => void }) {
  return <>{held.map((h, k) => <p key={k} data-testid="ai-held">남은 AI 후보 {h.parts.outcome.ops.length - h.adopted.length}개 · {h.description}(원본 그대로 · 지문 {candidatePrint(h.parts.outcome.ops)}) <button onClick={() => onReopen(h)}>다시 보기</button> <button onClick={() => onDrop(h)}>버리기</button></p>)}</>
}

/** panels.tsx 몫을 작게: 남은 후보 상태 + 적용 뒤 기록 + 목록 화면 */
export function useHeld(onError: (m: string) => void, open: (p: Pending) => void) {
  const [held, setHeld] = useState<Held[]>([])
  const reopen = (h: Held) => { const r = reopenHeld(h); if (r.ok) open(r.pending); else onError(r.why) }
  return { record: (p: Pending) => setHeld((hs) => heldAfterApply(hs, p)), view: <AIHeldList held={held} onReopen={reopen} onDrop={(h) => setHeld((hs) => hs.filter((x) => x !== h))} /> }
}
