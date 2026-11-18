/**
 * AI-BUILD-SHOW-01(사용자 2026-11-18 21:58 "내가 명령을 하면은 맨 처음에는 그냥 무조건 화면에 띄워 … 변경 검토 칸에서 허용을 하고 이런 게 아니라"):
 * 시작 화면 '만들게 하기'의 첫 짓기만 — 검사(ai-plan.ts)를 통과한 답은 검토 없이 작품에 넣어 화면에 띄운다.
 * - 빈 작품에서 시작하므로 덮을 사람 작업이 없다. 같은 제안 길(applyProposal: 기준 판·충돌 검사)이고 실행 취소 한 칸으로 빈 작품에 돌아간다.
 * - 검사를 통과 못 한 답은 넣지 않고 이유를 보인다. 사람이 멈추면 그때까지 검사를 통과한 마지막 답을 넣는다(없으면 그대로).
 * - 그 밖의 AI 제안(AI 요청 칸 등)은 지금처럼 검토를 거친다 — 노션 'AI 변경 전에 계획 표시'의 예외는 이 첫 짓기 하나(사용자 결정).
 */
import type { DocumentStore } from '../model/history.ts'
import { applyProposal } from '../model/session.ts'
import type { PlanOutcome, RepairResult } from '../loop/ai-plan.ts'
import { aiRuns } from '../loop/ai-run-log.ts'
import { aiBuild } from './ai-build-progress.ts'
import { appNotice } from './app-notice.ts'

/** 화면에 보일 AI 이름 — 모르는 동안은 'AI' */
export function buildAILabel(model: string | null | undefined): string {
  if (!model) return 'AI'
  if (model === 'cli:claude') return 'Claude'
  if (model === 'cli:codex') return 'GPT'
  return `로컬 AI(${model})`
}

type Ok = Extract<PlanOutcome, { ok: true }>
export function firstBuildApply(x: { store: DocumentStore; r: RepairResult; lastOk: Ok | null; stopped: boolean; model: string | null; ms: number; runId: string | null; setNotice: (t: string) => void }): void {
  const { store, r, stopped } = x, ai = buildAILabel(x.model)
  const pick: Ok | null = r.outcome.ok ? r.outcome : stopped ? x.lastOk : null
  if (!pick) {
    const reason = r.outcome.ok ? '' : r.outcome.problems.slice(0, 4).join(' · ') || '답을 받지 못했어요'
    aiBuild.set({ status: 'failed', ai, calls: r.calls, ms: x.ms, reason, stopped })
    x.setNotice(`${ai}의 답을 화면에 띄우지 못했어요(${r.calls}번 시도): ${reason}`)
    return
  }
  const res = applyProposal(store, pick.proposal)
  if (res.status !== 'applied') {
    const why = res.status === 'failed' ? res.error.message : res.message
    aiBuild.set({ status: 'failed', ai, calls: r.calls, ms: x.ms, reason: `넣으려 했지만 막혔어요: ${why}`, stopped })
    return
  }
  const last = r.attempts[r.attempts.length - 1], problems = r.outcome.ok ? last?.problems ?? [] : ['멈춘 때까지의 답(다음 검사는 하지 않음)']
  aiRuns.mark(x.runId, 'applied-direct', `첫 짓기: 화면에 바로 띄움(사용자 결정 11-18 21:58)${stopped ? ' · 멈춘 때까지의 답' : ''}`)
  aiBuild.set({ status: 'applied', ai, calls: r.calls, ms: x.ms, summary: pick.summary, revision: store.getSnapshot().committedRevision, problems, stopped })
  x.setNotice(`${ai}가 지은 작품을 화면에 띄웠어요 — 실행 취소 한 번으로 빈 작품으로 돌아가요.\n${pick.summary}`)
  appNotice(`${ai}가 지은 작품을 화면에 띄웠어요 — 실행 취소로 되돌려요`)
}
