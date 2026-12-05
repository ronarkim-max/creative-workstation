/**
 * AI-BUILD-SHOW-01(사용자 2026-11-18 21:58 "내가 명령을 하면은 맨 처음에는 그냥 무조건 화면에 띄워 … 변경 검토 칸에서 허용을 하고 이런 게 아니라"):
 * 시작 화면 '만들게 하기'의 첫 짓기만 — 검사(ai-plan.ts)를 통과한 답은 검토 없이 작품에 넣어 화면에 띄운다.
 * - 빈 작품에서 시작하므로 덮을 사람 작업이 없다. 같은 제안 길(applyProposal: 기준 판·충돌 검사)이고 실행 취소 한 칸으로 빈 작품에 돌아간다.
 * - 검사를 통과 못 한 답은 넣지 않고 이유를 보인다. 사람이 멈추면 그때까지 검사를 통과한 마지막 답을 넣는다(없으면 그대로).
 * - 그 밖의 AI 제안(AI 요청 칸 등)은 지금처럼 검토를 거친다 — 노션 'AI 변경 전에 계획 표시'의 예외는 이 첫 짓기 하나(사용자 결정).
 */
import type { DocumentStore } from '../model/history.ts'
import type { Op } from '../model/commands.ts'
import { applyProposal } from '../model/session.ts'
import type { PlanOutcome, RepairResult } from '../loop/ai-plan.ts'
import { aiRuns } from '../loop/ai-run-log.ts'
import { aiBuild } from './ai-build-progress.ts'
import { appNotice } from './app-notice.ts'
import type { XPlanOutcome } from '../loop/ai-xbuild-plan.ts'
import { blenderOps, buildOutside, dispatchWithBlender, firstSceneOps, mcpLine, withPdOps } from './ai-xbuild-run.ts'
import { dropFirstScene, scenePlaced } from './ai-first-scene.ts'
import { isLiveOutcome, liveWork } from './ai-live-work.ts'
import { cmAdopt } from './cm-adopt.ts'
import { partsBuilt, partsSummary } from './ai-parallel-build.ts'
import { closeOpenedScene } from './blend-client.ts'
import { musicOrEmpty } from '../model/timeline.ts'
import { XAPP_NAMES } from '../loop/ai-xbuild.ts'
import { aiApps } from './ai-apps.tsx'
import type { AppBuilt } from './ai-build-progress.ts'
import { keepAfterFirstBuild } from './ai-blend-keep.ts'
import { linkSeqAfterBuild } from './ai-seq-link.ts'

/** 시작 화면 '만들게 하기'가 AI에게 보내는 글(App.tsx에서 옮김 — 크기 상한) */
export const firstBuildText = (request: string) => `빈 작품이에요(Result 노드만 있음). 노드 목록에서 골라 실제 소리와 그림(3D 형태·입자)이 나오는 작품을 처음부터 지어 주세요 — 노드를 더하고, 이어서 node-result의 audio·image에 닿게 하고, 필요하면 식으로 법칙을 쓰세요. 요청: ${request}`

/** AI-FIRST-SCENE-01(PC 실측 11-19 22:25): 카드의 '실행 취소(빈 작품으로)' 뒤 시작 카드를 다시 보임 — App이 듣는다(결과 보기 + 시작 카드) */
const startAgain = new Set<() => void>()
export function onStartAgain(f: () => void): () => void { startAgain.add(f); return () => { startAgain.delete(f) } }
export function showStartAgain(): void { startAgain.forEach((f) => f()) }

/**
 * 카드의 '실행 취소(빈 작품으로)'(11-19 PC: 짓는 동안 앱 안 Pd MCP가 따로 낸 칸이 남아 빈 작품이 아니었음): 첫 짓기를 시작한 작품(같은 참조)까지
 * 그 뒤 생긴 칸만 되돌린다(시작 시각 뒤의 칸만 · 시작 작품을 못 찾으면 예전처럼 한 칸). 돌려줌: 되돌린 칸 수.
 */
export function undoFirstBuild(store: DocumentStore, start: { doc: unknown; at: number } | null): number {
  const past = store.getHistory().past
  const i = start ? past.map((e) => e.beforeDocument as unknown).lastIndexOf(start.doc) : -1
  const n = start && i >= 0 && past.slice(i).every((e) => e.timestamp >= start.at - 1000) ? past.length - i : 1
  let k = 0
  for (; k < n && store.getSnapshot().canUndo; k++) if (!store.undo().ok) break
  return k
}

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
    // KEEP-BUILT-01: 답이 없어도(시간 초과 등) 짓는 동안 지은 것이 있으면 그것을 결과로 — 없을 때만 실패(그때 미리 연 사본도 닫음)
    const reason = r.outcome.ok ? '' : r.outcome.problems.slice(0, 4).join(' · ') || '답을 받지 못했어요'
    void firstBuildEnd({ store, message: reason, model: args.model, calls: r.calls, ms: x0.ms, stopped }).then(() => { if (aiBuild.get().status === 'failed') x0.setNotice(`${ai}의 답을 화면에 띄우지 못했어요(${r.calls}번 시도): ${reason}`) })
    return
  }
  const x = pick as XPlanOutcome & Ok
  // LIVE-BUILD-01: 답이 '짓는 동안 바로 넣은 것' 전체를 다시 확인한 것이면 작품에 다시 넣지 않음(이미 들어 있음) — 남은 바깥 앱·장면 단계만
  const live = isLiveOutcome(pick), aiOps = live ? [] : pick.ops
  const keep = () => { if (!scenePlaced()) void closeOpenedScene() } // 작품에 이미 넣은 장면은 닫지 않음
  if (x.xbuild || x.xskipped?.length || x.sentMax?.length || x.sendNotes?.length) { void applyCross(x, { ...x0, ai }, aiOps, keep); return }
  // AI-FIRST-SCENE-01: 미리 연 3D 장면이 있으면 앱 안 노드와 같은 한 칸에 '장면 노드'로 함께(실행 취소 한 번 = 빈 작품 · 사본 닫힘)
  const sc = firstSceneOps()
  if (sc) {
    sc.adopt()
    const d = dispatchWithBlender(store, sc.ops, aiOps, `${ai}가 지은 작품(3D 장면 포함)`)
    if (!d.ok) { keep(); aiBuild.set({ status: 'failed', ai, calls: r.calls, ms: x0.ms, reason: `넣으려 했지만 막혔어요: ${d.error.message}`, stopped }); return }
  } else if (!live) {
    const res = applyProposal(store, pick.proposal)
    if (res.status !== 'applied') {
      const why = res.status === 'failed' ? res.error.message : res.message
      aiBuild.set({ status: 'failed', ai, calls: r.calls, ms: x0.ms, reason: `넣으려 했지만 막혔어요: ${why}`, stopped })
      return
    }
  }
  const last = r.attempts[r.attempts.length - 1], problems = r.outcome.ok ? last?.problems ?? [] : ['멈춘 때까지의 답(다음 검사는 하지 않음)']
  aiRuns.mark(x0.runId, 'applied-direct', `첫 짓기: 화면에 바로 띄움(사용자 결정 11-18 21:58)${stopped ? ' · 멈춘 때까지의 답' : ''}`)
  aiBuild.set({ status: 'applied', ai, calls: r.calls, ms: x0.ms, summary: pick.summary, revision: store.getSnapshot().committedRevision, problems, stopped })
  x0.setNotice(`${ai}가 지은 작품을 화면에 띄웠어요 — 실행 취소 한 번으로 빈 작품으로 돌아가요.\n${pick.summary}`)
  appNotice(`${ai}가 지은 작품을 화면에 띄웠어요 — 실행 취소로 되돌려요`)
  void keepAfterFirstBuild(store).then(() => linkSeqAfterBuild(store)) // AI-BLEND-KEEP-01: MCP로 고친 장면을 작품에(다시 열어도 남게) · SEQ-LINK-01: 시퀀서 박·음을 고른 프로그램에
}

/**
 * AI-XBUILD-01: 세 프로그램 짓기가 든 첫 짓기 — 앱 안 Blender 명령 + 앱 안 노드를 한 칸에 넣고(Blender가 안 되면 앱 안 노드만 넣고 이유),
 * 그다음 TD·Max(MCP)와 신호를 짓고, 앱마다 무엇을 지었는지 카드에. 검사·돌려 봄은 이미 지났음(같은 답).
 */
async function applyCross(pick: XPlanOutcome & Ok, a: FirstArgs & { ai: string }, aiOps: readonly Op[], keep: () => void): Promise<void> {
  const { store, r, stopped, ai } = a, apps: AppBuilt[] = []
  aiBuild.set({ status: 'running', ai, attempt: r.calls, phase: 'building', startedAt: Date.now() - a.ms, request: '', stopping: false })
  const picked = aiApps.picked(), shown = (a: string) => !picked || picked.includes(a as never) // PICK-APPS-01(11-21 14:31): 사람이 뺀 앱은 카드에 안 씀
  for (const sk of (pick.xskipped ?? []).filter((k) => shown(k.app))) apps.push({ app: XAPP_NAMES[sk.app], status: 'skipped', text: sk.text })
  // AI-XBUILD-MUST-01: Max로 보내기 — 승인 대기 없이 그물 보내기 노드로 작품 한 칸에 들어감('Max'와 다른 이름: Max 안에 지은 것이 아님 — 대응표가 짓기로 세지 않음)
  if (pick.sentMax?.length) apps.push({ app: 'Max 보내기', status: 'built', text: `${pick.sentMax.map((m) => `${m.from} → ${m.path}`).join(' · ')} — 그물로 계속 보냄(값이 계산될 때) · 실행 취소 한 칸에 함께 빠짐` })
  for (const n of shown('max') ? pick.sendNotes ?? [] : []) apps.push({ app: 'Max 보내기', status: 'skipped', text: n })
  let blend: Awaited<ReturnType<typeof blenderOps>> | null = null
  if (pick.xbuild?.blender) blend = await blenderOps(pick.xbuild.blender, liveWork.ops().some((o) => o.type === 'music.set') ? musicOrEmpty(store.getSnapshot().document) : undefined).catch((e: unknown) => ({ ok: false as const, why: e instanceof Error ? e.message : String(e) }))
  // AI-FIRST-SCENE-01: Blender 단계가 없거나 못 지었어도 미리 연 장면은 작품에 함께(그 장면을 AI가 MCP로 고쳤을 수 있음)
  const sc = blend?.ok ? null : firstSceneOps()
  const withScene = blend?.ok ? blend : sc
  if (withScene) withScene.adopt()
  // PD-LITE-01: 앱 안 Pd 트랙은 Blender 명령(있으면)·장면 노드·앱 안 노드와 같은 한 칸에
  const pdSpec = pick.xbuild?.pd ?? null
  const pd = pdSpec ? withPdOps(withScene ? withScene.ops : [], pdSpec, musicOrEmpty(store.getSnapshot().document)) : null
  const inApp = pd?.ok ? pd.ops : withScene ? withScene.ops : null
  const label = `${ai}가 지은 작품(앱 안 ${[blend?.ok ? 'Blender' : sc ? 'Blender 장면' : '', pd?.ok ? 'Pd' : ''].filter(Boolean).join('·')} 포함)`
  let res = inApp ? dispatchWithBlender(store, inApp, aiOps, label) : null
  if (blend?.ok && res?.ok) apps.unshift({ app: XAPP_NAMES.blender, status: 'built', text: blend.text })
  else if (pick.xbuild?.blender) apps.unshift({ app: XAPP_NAMES.blender, status: 'failed', text: blend && !blend.ok ? blend.why : res && !res.ok ? res.error.message : '못 지었어요' })
  if (pdSpec) apps.push(pd?.ok && res?.ok ? { app: XAPP_NAMES.pd, status: 'built', text: pd.text } : { app: XAPP_NAMES.pd, status: 'failed', text: pd && !pd.ok ? pd.why : res && !res.ok ? res.error.message : '못 지었어요' })
  if ((withScene && !res?.ok) || (blend && !blend.ok && !sc)) keep() // 연 장면을 작품에 못 넣었으면 닫음(이미 넣은 장면은 그대로)
  if (!res?.ok && !isLiveOutcome(pick)) {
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
  await keepAfterFirstBuild(store) // AI-BLEND-KEEP-01
  linkSeqAfterBuild(store) // SEQ-LINK-01
}

/**
 * KEEP-BUILT-01(사용자 11-21 14:30 "또 실패했대잖아 … 결과물이 나와야 된다고"): 첫 짓기가 시간 초과·오류로 끝나도, 그동안 **실제로 지은 것**이 있으면
 * 실패로 버리지 않고 결과로 띄운다 — 앱 안 노드(app_apply_steps로 바로 넣은 것) · Blender MCP로 고친 장면(이미 작품의 장면 노드).
 * 지은 것이 하나도 없을 때만 '실패'. 실행 취소 한 번 = 빈 작품(카드 단추 그대로).
 */
export async function firstBuildEnd(o: { store: DocumentStore; message: string; model: string | null; calls: number; ms: number; stopped: boolean }): Promise<void> {
  const ai = buildAILabel(o.model), live = liveWork.applied(), ops = liveWork.ops()
  const mcp = await window.creativeConnections?.aiMcpLast?.().catch(() => null)
  const w = (mcp?.writes ?? {}) as Record<string, number>
  const outside = Object.entries(w).filter(([k, n]) => k !== 'app' && n > 0)
  const sceneBuilt = scenePlaced() && (w.blender ?? 0) > 0
  // CM-FINAL-EMPTY-01(PC 12-04: Code Mode로 지은 것은 사람이 채택할 '후보'라 작품에 아직 없음 → Claude가 남은 단계 없이 답하면 '단계가 없어요'로 거절 →
  // 카드에 "마지막 정리 답을 못 보냈어요"): 채택 대기 후보가 있으면 실패·문제가 아니라 '후보에 있어요 — 채택하면 들어가요'(자동 채택은 안 함 — 채택은 사람)
  const cands = cmAdopt.get().runs.filter((e) => e.run.state === 'preview').length
  const candOnly = cands > 0 && /단계가 없어요/.test(o.message)
  if (!live && !sceneBuilt && !outside.length && !partsBuilt() && !cands) { // SPEED-PAR-01: 프로그램별 부름이 지은 것도 '지은 것'
    void dropFirstScene()
    aiBuild.set({ status: 'failed', ai, calls: o.calls, ms: o.ms, reason: o.message, stopped: o.stopped })
    return
  }
  const n = (t: Op['type']) => ops.filter((x) => x.type === t).length
  const parts = [partsSummary(), live ? `앱 안 노드 ${n('node.add')}개 · 연결 ${n('edge.connect')}개` : '', ...outside.map(([k, v]) => `${k === 'blender' ? 'Blender' : k === 'td' ? 'TouchDesigner' : k === 'pd' ? 'Pure Data' : k === 'max' ? 'Max' : k} ${v}번 고침`)].filter(Boolean)
  const summary = `${o.stopped ? '멈춘 때까지 ' : /안에 답하지/.test(o.message) ? '시간이 다 된 때까지 ' : ''}지은 것: ${parts.join(' · ')}`
    + (cands ? `${parts.length ? ' · ' : ''}작품에 넣을 후보 ${cands}개 — 아래 '채택'을 누르면 들어가요` : '') // 시간 초과가 아니면 '시간이 다 된'이라 하지 않음(PC 11-21 18:10)
  aiBuild.set({ status: 'applied', ai, calls: o.calls, ms: o.ms, summary, revision: o.store.getSnapshot().committedRevision, problems: candOnly ? [] : [`${ai}가 마지막 정리 답을 못 보냈어요 — 지은 것은 그대로 띄움(${o.message.slice(0, 120)})`], stopped: o.stopped, ...(mcp ? { mcp: '' } : {}) })
  await keepAfterFirstBuild(o.store) // AI-BLEND-KEEP-01
  linkSeqAfterBuild(o.store) // SEQ-LINK-01
}

/**
 * D7(2026-12-02 승인): 첫 짓기 뒤에 사람이 고친 것이 있어도 **AI가 지은 칸만** 되돌린다 — 과거 트랜잭션의 안전한 역변경을 새 칸 하나로
 * (store.revert · model/selective-revert.ts). 뒤 편집과 부딪히면 넣지 않고 이유·선택지(강제 없음 — UNDO-WHY-01 그대로).
 * 지은 칸 = 시작 작품(같은 참조) 뒤부터 첫 짓기가 끝난 판(buildRevision)까지의 칸.
 */
export function firstBuildEntries(store: DocumentStore, start: { doc: unknown } | null, buildRevision: number): string[] {
  const past = store.getHistory().past
  const i = start ? past.map((e) => e.beforeDocument as unknown).lastIndexOf(start.doc) : -1
  return i < 0 ? [] : past.slice(i).filter((e) => e.revisionAfter <= buildRevision && !e.reverts?.length).map((e) => e.transactionId)
}
export function revertFirstBuild(store: DocumentStore, ids: readonly string[], includeLater = false) {
  return store.revert(ids, { id: `revert-ai-${Date.now().toString(36)}`, label: includeLater ? 'AI 첫 짓기 + 그 뒤 부딪힌 편집 되돌림' : 'AI 첫 짓기 되돌림(뒤 편집 유지)', origin: 'user', includeLater })
}
