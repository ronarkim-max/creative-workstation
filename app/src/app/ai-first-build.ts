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
import type { XPlanOutcome } from '../loop/ai-xbuild-plan.ts'
import { blenderOps, buildOutside, dispatchWithBlender, mcpLine, withPdOps } from './ai-xbuild-run.ts'
import { musicOrEmpty } from '../model/timeline.ts'
import { XAPP_NAMES } from '../loop/ai-xbuild.ts'
import type { AppBuilt } from './ai-build-progress.ts'

/** 화면에 보일 AI 이름 — 모르는 동안은 'AI' */
export function buildAILabel(model: string | null | undefined): string {
  if (!model) return 'AI'
  if (model === 'cli:claude') return 'Claude'
  if (model === 'cli:codex') return 'GPT'
  return `로컬 AI(${model})`
}

type Ok = Extract<PlanOutcome, { ok: true }>
type FirstArgs = { store: DocumentStore; r: RepairResult; lastOk: Ok | null; stopped: boolean; model: string | null; ms: number; runId: string | null; setNotice: (t: string) => void }
export function firstBuildApply(args: FirstArgs): void {
  const x0 = args, { store, r, stopped } = args, ai = buildAILabel(args.model)
  const pick: Ok | null = r.outcome.ok ? r.outcome : stopped ? x0.lastOk : null
  if (!pick) {
    const reason = r.outcome.ok ? '' : r.outcome.problems.slice(0, 4).join(' · ') || '답을 받지 못했어요'
    aiBuild.set({ status: 'failed', ai, calls: r.calls, ms: x0.ms, reason, stopped })
    x0.setNotice(`${ai}의 답을 화면에 띄우지 못했어요(${r.calls}번 시도): ${reason}`)
    return
  }
  const x = pick as XPlanOutcome & Ok
  if (x.xbuild || x.xskipped?.length) { void applyCross(x, { ...x0, ai }); return }
  const res = applyProposal(store, pick.proposal)
  if (res.status !== 'applied') {
    const why = res.status === 'failed' ? res.error.message : res.message
    aiBuild.set({ status: 'failed', ai, calls: r.calls, ms: x0.ms, reason: `넣으려 했지만 막혔어요: ${why}`, stopped })
    return
  }
  const last = r.attempts[r.attempts.length - 1], problems = r.outcome.ok ? last?.problems ?? [] : ['멈춘 때까지의 답(다음 검사는 하지 않음)']
  aiRuns.mark(x0.runId, 'applied-direct', `첫 짓기: 화면에 바로 띄움(사용자 결정 11-18 21:58)${stopped ? ' · 멈춘 때까지의 답' : ''}`)
  aiBuild.set({ status: 'applied', ai, calls: r.calls, ms: x0.ms, summary: pick.summary, revision: store.getSnapshot().committedRevision, problems, stopped })
  x0.setNotice(`${ai}가 지은 작품을 화면에 띄웠어요 — 실행 취소 한 번으로 빈 작품으로 돌아가요.\n${pick.summary}`)
  appNotice(`${ai}가 지은 작품을 화면에 띄웠어요 — 실행 취소로 되돌려요`)
}

/**
 * AI-XBUILD-01: 세 프로그램 짓기가 든 첫 짓기 — 앱 안 Blender 명령 + 앱 안 노드를 한 칸에 넣고(Blender가 안 되면 앱 안 노드만 넣고 이유),
 * 그다음 TD·Max(MCP)와 신호를 짓고, 앱마다 무엇을 지었는지 카드에. 검사·돌려 봄은 이미 지났음(같은 답).
 */
async function applyCross(pick: XPlanOutcome & Ok, a: FirstArgs & { ai: string }): Promise<void> {
  const { store, r, stopped, ai } = a, apps: AppBuilt[] = []
  aiBuild.set({ status: 'running', ai, attempt: r.calls, phase: 'building', startedAt: Date.now() - a.ms, request: '', stopping: false })
  for (const sk of pick.xskipped ?? []) apps.push({ app: XAPP_NAMES[sk.app], status: 'skipped', text: sk.text })
  let blend: Awaited<ReturnType<typeof blenderOps>> | null = null
  if (pick.xbuild?.blender) blend = await blenderOps(pick.xbuild.blender).catch((e: unknown) => ({ ok: false as const, why: e instanceof Error ? e.message : String(e) }))
  // PD-LITE-01: 앱 안 Pd 트랙은 Blender 명령(있으면)과 앱 안 노드와 같은 한 칸에
  const pdSpec = pick.xbuild?.pd ?? null
  const pd = pdSpec ? withPdOps(blend?.ok ? blend.ops : [], pdSpec, musicOrEmpty(store.getSnapshot().document)) : null
  const inApp = pd?.ok ? pd.ops : blend?.ok ? blend.ops : null
  const label = `${ai}가 지은 작품(앱 안 ${[blend?.ok ? 'Blender' : '', pd?.ok ? 'Pd' : ''].filter(Boolean).join('·')} 포함)`
  let res = inApp ? dispatchWithBlender(store, inApp, pick.ops, label) : null
  if (blend?.ok && res?.ok) apps.unshift({ app: XAPP_NAMES.blender, status: 'built', text: blend.text })
  else if (pick.xbuild?.blender) apps.unshift({ app: XAPP_NAMES.blender, status: 'failed', text: blend && !blend.ok ? blend.why : res && !res.ok ? res.error.message : '못 지었어요' })
  if (pdSpec) apps.push(pd?.ok && res?.ok ? { app: XAPP_NAMES.pd, status: 'built', text: pd.text } : { app: XAPP_NAMES.pd, status: 'failed', text: pd && !pd.ok ? pd.why : res && !res.ok ? res.error.message : '못 지었어요' })
  if (!res?.ok) {
    const plain = applyProposal(store, pick.proposal)
    if (plain.status !== 'applied') { aiBuild.set({ status: 'failed', ai, calls: r.calls, ms: a.ms, reason: `넣으려 했지만 막혔어요: ${plain.status === 'failed' ? plain.error.message : plain.message}`, stopped }); return }
  }
  const revision = store.getSnapshot().committedRevision
  const out = pick.xbuild ? await buildOutside(pick.xbuild) : { apps: [] as AppBuilt[] }
  apps.push(...out.apps)
  const mcp = await mcpLine()
  aiRuns.mark(a.runId, 'applied-direct', `첫 짓기(세 프로그램): ${apps.map((x) => `${x.app} ${x.status}`).join(' · ')}`)
  const last = r.attempts[r.attempts.length - 1]
  aiBuild.set({ status: 'applied', ai, calls: r.calls, ms: a.ms, summary: pick.summary, revision, problems: r.outcome.ok ? last?.problems ?? [] : ['멈춘 때까지의 답'], stopped, apps, mcp, ...(out.undo ? { undoOutside: out.undo } : {}) })
  a.setNotice(`${ai}가 지은 작품을 화면에 띄웠어요 — ${apps.map((x) => `${x.app}: ${x.text}`).join(' / ')}`)
  appNotice(`${ai}가 지은 작품을 띄웠어요 — ${apps.filter((x) => x.status === 'built').map((x) => x.app).join('·') || '앱 안'}`)
}
