import type { CommandState } from '../model/commands.ts'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { knowledgeFor } from './ai-knowledge.ts'
import { applyAI } from '../loop/lane-touch.ts'
import { evidenceLines, type EvidenceBundle } from '../loop/evidence-observer.ts' // PK-12: 고치기 반복에 실행 계약 근거 + 실제 증거 묶음
import { aiEvidence } from './ai-evidence.ts'
import { localAIError } from './local-ai-error.ts'
import { structureStores } from '../loop/td-structure.ts'
import { FreePanel } from './free-panel.tsx'
import { validateAIAnswer } from './connections.ts'
import type { DocumentStore } from '../model/history.ts'
import { resourceKey } from '../model/commands.ts'
import { createProposal, dryRun, forkExperiment, proposalFromExperiment, type Experiment, type Proposal } from '../model/session.ts'
import { LATE_LABEL, scheduleAt, type ApplyWhen } from './shadow-apply.ts'
import { readSampleSched, scheduleOnAudio, schedEngine, writeSampleSched } from './sched-audio.ts'
import type { LatePolicy } from '../loop/shadow.ts'
import { timingOf } from '../loop/scene.ts'
import { transaction } from './editing.ts'
import { resolveAIGroup, type AIGroupId } from './ai-groups.ts'
import { routeContext, routeProposal } from './ai-routes.ts'
import { AI_APPLY_SETTINGS, aiApplyMode, type AIApplySetting } from '../loop/ai-apply-policy.ts'
import { planWithRepair, repairSummary, type PlanOutcome } from '../loop/ai-plan.ts'
import { RetryOfferBar } from './ai-retry-offer.tsx'
import { retryOfferFor, type RetryCli, type RetryOffer } from './ai-retry.ts'
import { buildRequest, worldNow } from '../loop/ai-build.ts'
import { CHAT_MAX_LINE, chatParse } from '../loop/ai-chat-sends.ts'
import { fitLine } from '../loop/ai-graph-fit.ts'
import { webglCompiler } from './webgl-compile.ts' // ① AI 짓기: 바깥 세계·코드 관찰·Live 읽기/보내기 제안
import { firstPassingSignatures, planGroups, subsetProposal } from '../loop/ai-invent.ts'
import { AIPlanGroups, type PlanParts } from './ai-plan-groups.tsx'
import { candidateNeeds, candidatePrint } from '../loop/adopt-candidate.ts'
import { aiRuns, attemptRows, type AIBoundary } from '../loop/ai-run-log.ts'
import { AIPlanCard, AIRunLog } from './ai-plan-card.tsx'
import { appNotice } from './app-notice.ts'
import { aiName, ga, setAIModel, useAIName } from './ai-name.ts'
import { aiBuild } from './ai-build-progress.ts'
import { appsField, precheckApps, type AppKey } from './ai-apps.tsx' // AI-BUILD-SHOW-01: 첫 짓기 진행·멈추기·바로 띄우기
import { AIBuildOverlay } from './ai-build-overlay.tsx'
import { buildAILabel, firstBuildApply, firstBuildEnd } from './ai-first-build.ts'
import { keepAiScene } from './ai-blend-keep.ts'
import { firstBuildGraph, intentInstruction } from '../loop/ai-intent.ts'
import { xReadyNow } from './ai-xbuild-run.ts'
import { ensureFirstScene, placeFirstScene } from './ai-first-scene.ts'
import { beginLiveWork, liveFirstRequest } from './ai-live-work.ts'
import { attachments } from './ai-attach.ts'
import { aiChat, ChatBox, chatInstruction, readChatAnswer, ResultChat } from './ai-chat.tsx'
import { AIRouterPanel } from './ai-router-panel.tsx'
import { buildBudget } from './ai-time-budget.ts'
import { partsAp, partsDone, partsFinish, partsReady, partsStart } from './ai-parallel-build.ts'
import { AIModelsPanel } from './ai-models-panel.tsx'
import { AICollabHost } from './ai-collab-host.tsx' // AI-COLLAB-01: 어디서든 같은 "AI와 함께" 창(문맥만 다름)

const APPLY_KEY = 'cw.ai-apply.v1'
const readApplySetting = (): AIApplySetting => { try { const v = localStorage.getItem(APPLY_KEY); return v === 'always-review' || v === 'always-apply' ? v : 'situational' } catch { return 'situational' } }
const writeApplySetting = (v: AIApplySetting) => { try { localStorage.setItem(APPLY_KEY, v) } catch { /* 기억 못 해도 이번 실행엔 그대로 */ } }
export interface AIContextRequest { id: number; groupId: AIGroupId }
interface Props {
  store: DocumentStore; original: DocumentStore; experiment: Experiment | null; selectedId: string | null
  onExperiment: (value: Experiment) => void; onError: (message: string) => void
  aiRequest?: AIContextRequest | null; onCloseAI?: () => void
  /** CW-802: 법칙이 다른 후보 버전 만들기 */
  onLawVariants?: () => void
  /** 빈 작품에서 AI가 짓기 — 한 번만 쓰고 onAutoPlanTaken */
  autoPlan?: { id: number; text: string; /** 사람이 쓴 글(화면에 보임) */ request?: string } | null; onAutoPlanTaken?: () => void
}
export function WorkPanels({ store, original, experiment, selectedId, onExperiment, onError, aiRequest = null, onCloseAI, onLawVariants, autoPlan = null, onAutoPlanTaken }: Props) {
  const [pending, setPending] = useState<{ proposal: Proposal; target: DocumentStore; description: string; runId?: string | null; parts?: PlanParts; taken?: number[]; adopted?: number[] } | null>(null)
  // D6: 일부만 채택한 AI 후보의 남은 것(원본 후보 그대로 · 지금 작품 기준으로 다시 열어 더 채택)
  const [held, setHeld] = useState<{ parts: PlanParts; adopted: number[]; description: string; runId?: string | null; target: DocumentStore; base: CommandState } | null>(null)
  /** 31번: 샘플 정확 예약이 기다리는 동안만 — 예약 취소 단추 */
  const [waiting, setWaiting] = useState<{ id: string; cancel: () => void } | null>(null)
  const [checked, setChecked] = useState<string[]>([]), [notice, setNotice] = useState('')
  const [instruction, setInstruction] = useState('Mapper의 Amount를 0.8로 바꿔 줘'), [aiBusy, setAiBusy] = useState(false)
  const [applySetting, setApplySetting] = useState<AIApplySetting>(readApplySetting)
  // Scope is snapshotted when the dialog opens; it never follows later selection changes.
  const [context, setContext] = useState<NonNullable<ReturnType<typeof resolveAIGroup>> | null>(null)
  const [contextInstruction, setContextInstruction] = useState('')
  const mounted = useRef(true), busyRef = useRef(false), handledRequest = useRef<number | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    if (!aiRequest || handledRequest.current === aiRequest.id) return
    handledRequest.current = aiRequest.id
    if (aiBusy || busyRef.current || pending) { onError('진행 중인 AI 요청이나 변경 검토를 먼저 끝내 주세요.'); onCloseAI?.(); return }
    const group = resolveAIGroup(store.getCommittedState().document, aiRequest.groupId)
    if (!group) { onError('이 기능 묶음의 조절 대상을 찾을 수 없습니다.'); onCloseAI?.(); return }
    setContext(group)
    setContextInstruction('')
  }, [aiRequest, aiBusy, pending, store, onError, onCloseAI])
  useEffect(() => {
    const dialog = dialogRef.current
    // jsdom lacks showModal; skip there instead of throwing.
    if (context && dialog && typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal()
  }, [context])
  // Closing never touches pending or an in-flight request; review simply returns to the global panel.
  const closeContext = () => {
    const dialog = dialogRef.current
    if (dialog?.open && typeof dialog.close === 'function') dialog.close()
    setContext(null); onCloseAI?.()
  }
  const currentInstruction = context ? contextInstruction : instruction
  // PK-12: AI가 볼 증거(고른 소리·그림·최근 소리) — 사람에게도 보이고, 끌 수 있음
  useSyncExternalStore(aiEvidence.subscribe, aiEvidence.getVersion)
  const [sendEvidence, setSendEvidence] = useState(true)
  const who = useAIName()
  const proposeReal = async () => {
    const bridge = window.creativeConnections, scope = context, text = scope ? contextInstruction : instruction
    if (!bridge || aiBusy || busyRef.current || pending || !text.trim()) return
    // Capture the base BEFORE awaiting AI. Later edits must be reviewed as conflicts.
    const base = store.getCommittedState()
    const parameters = base.document.composition.nodeOrder.flatMap(nodeId => {
      const node = base.document.composition.nodes[nodeId]
      return node?.params.filter(p => !scope || scope.targets.some(t => t.nodeId === nodeId && t.paramId === p.id))
        .map(p => ({ nodeId, paramId: p.id, label: `${node.label} / ${p.label}`, base: p.base, min: p.min, max: p.max })) ?? []
    })
    if (!parameters.length) { onError('AI가 바꿀 수 있는 매개변수가 없습니다.'); return }
    if (parameters.length > 32) { onError(`현재 ${aiName()}는 32개 이하의 매개변수 작품을 지원합니다.`); return }
    busyRef.current = true
    setAiBusy(true); setNotice(`${ga(aiName())} 변경 제안을 만들고 있습니다. 작품은 아직 바뀌지 않습니다.`)
    try {
      const answer = await bridge.askLocalAI({ instruction: text, parameters })
      if (!mounted.current) return
      validateAIAnswer(answer, parameters)
      const tx = { ...transaction(answer.changes.map(c => ({ type: 'param.set', args: { nodeId: c.nodeId, paramId: c.paramId, base: c.value } })), `${aiName()} 제안`), origin: 'ai' as const }
      const result = createProposal(base, tx, {
        readKeys: parameters.map(p => resourceKey(['param.value', p.nodeId, p.paramId])),
        scope: answer.changes.map(c => resourceKey(['param.value', c.nodeId, c.paramId])),
      })
      if (!result.ok) { onError(result.error.message); return }
      const changes = answer.changes.map(c => {
        const p = parameters.find(p => p.nodeId === c.nodeId && p.paramId === c.paramId)!
        return `${p.label}: ${p.base} → ${c.value}`
      }).join('\n')
      decide(result.proposal, `${answer.summary}\n${changes}`)
    } catch (error) { if (mounted.current) { const message = localAIError(error); setNotice(message); onError(message) } }
    finally { busyRef.current = false; if (mounted.current) setAiBusy(false) }
  }
  /** 인터뷰 7라운드: 작은 변경은 바로 · 구조는 검토 · 실험 중엔 바로 · 설정. 바로도 같은 제안 경로(기준 판·충돌 검사) + 실행 취소 한 칸 */
  const decide = (proposal: Proposal, description: string, runId?: string | null, parts?: PlanParts): { applied: boolean; why: string } => {
    const m = aiApplyMode(proposal.transaction.ops, { inExperiment: store !== original, setting: applySetting })
    if (m.mode === 'review') { setPending({ proposal, target: store, description: `${description}\n(${m.why})`, runId, parts }); setNotice(''); aiRuns.mark(runId, 'in-review', `검토로(${m.why})`); return { applied: false, why: m.why } }
    const r = applyAI(store, proposal)
    if (r.status === 'applied') { aiRuns.mark(runId, 'applied-direct', `바로 적용(${m.why})`);  setNotice(`바로 적용했어요 — ${m.why}. 실행 취소 한 번으로 되돌려요.\n${description}`); appNotice(`AI 제안을 바로 적용했어요(${m.why}) — 실행 취소로 되돌려요`); return { applied: true, why: m.why } }
    const why = r.status === 'failed' ? r.error.message : r.message
    setPending({ proposal, target: store, description: `${description}\n(바로 적용하려 했지만 ${why} — 검토해 주세요)`, runId }); aiRuns.mark(runId, 'in-review', '바로 적용이 막혀 검토로'); return { applied: false, why }
  }
  // CW-702: 구조 제안(노드 더하기·잇기·값). 답은 믿지 않는 입력 — ai-plan.ts가 검사·ID 생성, 틀리면 문제를 다시 주고 한 번 더(상한 2)
  const [retry, setRetry] = useState<RetryOffer | null>(null)
  const proposePlan = async (override?: string, retryWith?: RetryCli, retryOf?: string, first?: { request: string }) => {
    const bridge = window.creativeConnections, text = override ?? (context ? contextInstruction : instruction)
    if (!bridge?.askLocalAIPlan || aiBusy || busyRef.current || pending || !text.trim()) return
    busyRef.current = true
    // AI-BUILD-SHOW-01(11-18 21:58): 첫 짓기 — 화면 한가운데 진행 · 멈추기 · 검사 통과한 답은 바로 띄움
    let stopped = false, lastOk: Extract<PlanOutcome, { ok: true }> | null = null, tries = 0
    const t1 = Date.now()
    if (first) {
      aiBuild.set({ status: 'running', ai: buildAILabel(null), attempt: 1, phase: 'scene', startedAt: t1, request: first.request, stopping: false })
      aiBuild.markStart(store.getCommittedState().document)
      aiBuild.onStop(() => { stopped = true; void bridge.cancelLocalAI?.().catch(() => undefined) })
      void bridge.aiModels?.().then((st) => { if ('roles' in st) aiBuild.step({ ai: buildAILabel(st.roles.plan.model) }) }, () => undefined)
    }
    let endLive: (() => void) | null = null
    setAiBusy(true); setNotice(first ? `${ga(aiName())} 작품을 짓고 있어요 — 다 되면 바로 화면에 띄워요.` : `${ga(aiName())} 구조 제안을 만들고 있습니다. 작품은 아직 바뀌지 않습니다.`)
    try {
      const base = store.getCommittedState()
      // PK-12: 실제 증거 묶음(PCM·그림·상태·포트 힌트). 묶음을 못 만들어도 요청은 예전처럼(증거 없이) — 이유를 알림
      let evidence: EvidenceBundle | null = null, evidenceNote = ''
      if (sendEvidence) { try { evidence = aiEvidence.bundle(base.document, base.revision) } catch (e) { evidenceNote = `\n(증거 묶음을 못 만들어 빼고 보냄: ${e instanceof Error ? e.message : String(e)})` } }
      const focus = [...new Set([...(selectedId ? [selectedId] : []), ...(context ? context.targets.map((x) => x.nodeId) : [])])]
      // AI-FIRST-SCENE-01: 부르기 전에 빈 장면을 엶 · SPEED-PAR-01: 프로그램별 부름을 함께(ai-parallel-build.ts)
      // AI-ATTACH-01: 붙인 파일 준비가 끝난 뒤 부름
      const att = first ? attachments.forBuild() : []
      if (first && att.length) { aiBuild.step({ phase: 'attach' }); await attachments.settle() }
      // LIVE-BUILD-01(11-21 09:20): 장면을 먼저 작품에 넣고(끊겨도 남음) 짓는 동안 AI가 앱 노드를 바로 넣음 — 검사는 지금 판에
      let ap: { apps?: AppKey[] } | null = {} // PICK-APPS-01(ai-apps.tsx)
      if (first) { const fs = await ensureFirstScene(); aiBuild.setScene(fs.text); ap = await precheckApps(bridge); if (!ap) { stopped = true; throw new Error('AI 부르기를 사람이 멈췄어요') } endLive = beginLiveWork(store, placeFirstScene(store)); partsStart(text, ap, t1); aiBuild.step({ phase: 'asking' }) }
      const mk = (b: typeof base) => buildRequest(b, evidence, worldNow(), webglCompiler(), focus, first ? partsReady(xReadyNow()) : undefined, first?.request)
      const lv = first ? liveFirstRequest(store, mk, (rows) => aiBuild.setRows(rows)) : null, req = lv ? lv.first : mk(base), fitNote = fitLine(req.fit)
      // AI-INTENT-01(사용자 11-18 22:57): 첫 짓기 — 요청 부분 → 노드 대응표를 돌려 보고 확인
      const kn = knowledgeFor(text), graph = first ? firstBuildGraph(req.graph) : req.graph, ask = (first ? `${text}\n${intentInstruction()}${req.must ? `\n${req.must}` : ''}${att.length ? `\n${attachments.line()}` : ''}` : text) + (kn ? `\n${kn}` : '')
      const parse = lv ? lv.parse : req.parse, observe = lv ? lv.observe : req.observe
      if (fitNote) evidenceNote += `\n(${fitNote})`
      let model: string | null = null, boundary: AIBoundary | null = null
      const t0 = Date.now()
      const bud = first ? buildBudget(t1) : null
      const r = await planWithRepair(async (feedback) => {
        if (stopped) throw new Error('AI 부르기를 사람이 멈췄어요')
        const late = bud?.early(feedback); if (late) return late // AI-TIME-5MIN-01
        tries++; if (first) aiBuild.step({ attempt: tries, phase: feedback ? 'repairing' : 'asking' })
        // AI-DEEP-01 · AI-TIME-5MIN-01: 첫 짓기 생각 깊이·시간(cli-run.cjs)
        const a = await bridge.askLocalAIPlan!({ instruction: ask, graph: lv ? firstBuildGraph(lv.graph()) : graph, feedback, ...(retryWith ? { retryWith } : {}), ...(first && bud ? { deep: true as const, deepMs: bud.ms() } : {}), ...(att.length ? { attachments: att } : {}), ...partsAp(ap) }); model = a.model; boundary = a.boundary ?? null
        if (lv) lv.noteMcp((await bridge.aiMcpLast?.().catch(() => null))?.writes) // AI-XBUILD-MUST-01
        if (first) aiBuild.step({ ai: buildAILabel(a.model), phase: 'checking' })
        if (stopped) throw new Error('AI 부르기를 사람이 멈췄어요')
        return bud ? bud.keep(a.content) : a.content
      }, base, 3, undefined, first ? (o) => { lastOk = o; aiBuild.step({ phase: 'observing' }); return observe(o) } : observe, localAIError, parse)
      endLive?.(); endLive = null // 짓기 단계가 장면 세대를 앞지르지 않게 끝냄
      // CW-706 run manifest: 한 요청 = 한 줄
      const runId = aiRuns.add({ at: t0, kind: 'plan', instruction: text, model, boundary, calls: r.calls, attempts: attemptRows(r.attempts), stop: r.stop, ms: Date.now() - t0, baseRevision: base.revision, writeKeys: r.outcome.ok ? r.outcome.proposal.writeKeys.length : 0, fate: r.outcome.ok ? 'in-review' : 'no-proposal', ...(retryOf ? { retryOf } : {}) })
      if (!mounted.current) return
      if (first) { await partsDone(); aiBuild.onStop(null); firstBuildApply({ store, r, lastOk, stopped, model, ms: Date.now() - t1, runId, setNotice }); partsFinish(); return }
      setRetry(r.outcome.ok ? null : retryOfferFor(r.stop, model, text, runId))
      const report = repairSummary(r)
      if (!r.outcome.ok) { const m = `AI 구조 제안을 쓸 수 없어요(${r.calls}번 시도): ${r.outcome.problems.slice(0, 4).join(' · ')}\n${report.join('\n')}${evidenceNote}`; setNotice(m); onError(m.split('\n')[0]!); return }
      const last = r.attempts[r.attempts.length - 1], seen = last?.observations?.length ? `\n돌려 본 결과(근사): ${last.observations.slice(0, 4).join(' · ')}` : '', left = last?.problems.length ? `\n남은 문제: ${last.problems.join(' · ')}` : ''
      const extra = report.slice(1).filter((x) => /^AI가/.test(x)), sent = evidence ? `\nAI가 본 증거: ${evidenceLines(evidence).join(' · ')}` : ''
      decide(r.outcome.proposal, `AI 구조 제안 · ${r.outcome.summary}${r.calls > 1 ? ` (고쳐서 ${r.calls}번째에 됨)` : ''}${seen}${left}${extra.length ? `\n${extra.join('\n')}` : ''}${sent}${evidenceNote}`, runId, { base, outcome: r.outcome, groups: planGroups(r.outcome, base, r.calls > 1 ? firstPassingSignatures(r.attempts, base) : null), sends: 'sends' in r.outcome ? (r.outcome.sends as PlanParts['sends']) : [] })
    } catch (error) {
      const message = localAIError(error)
      if (first) { await partsDone(); aiBuild.onStop(null); await firstBuildEnd({ store, message, model: null, calls: tries, ms: Date.now() - t1, stopped }); partsFinish() } // KEEP-BUILT-01
      if (mounted.current) { setNotice(message); onError(message) }
    }
    finally { endLive?.(); busyRef.current = false; if (mounted.current) setAiBusy(false); if (!first) void keepAiScene(store) } // AI-BLEND-KEEP-01
  }
  // AI-CHAT-01(11-21 08:53): 대화 한 번 = 답 글 + 바꿀 것(구조 제안과 같은 검사·적용·실행 취소) — ai-chat.tsx
  const chatTurn = async (text: string) => {
    const bridge = window.creativeConnections
    if (!bridge?.askLocalAIPlan) { aiChat.push('note', '이 실행본에서는 AI 대화를 쓸 수 없어요(데스크톱 앱에서 Claude 구독 CLI로)'); return }
    if (busyRef.current || pending) { aiChat.push('note', '진행 중인 AI 요청이나 먼저 보여 드린 변경을 끝내 주세요(적용 또는 거부)'); return }
    const history = aiChat.get().msgs
    aiChat.push('me', text)
    const wait = aiChat.push('ai', '생각 중', { pending: true })
    busyRef.current = true; setAiBusy(true)
    try {
      const base = store.getCommittedState(), t0 = Date.now(), world = worldNow()
      const req = buildRequest(base, null, world, webglCompiler(), selectedId ? [selectedId] : [])
      const kn = knowledgeFor(text), ask = chatInstruction(history, text, [...(world.max ? [CHAT_MAX_LINE] : []), ...(kn ? [kn] : [])])
      let model: string | null = null, boundary: AIBoundary | null = null
      const call = async (feedback: string | null) => { const a = await bridge.askLocalAIPlan!({ instruction: ask, graph: req.graph, feedback, chat: true, ...appsField() }); model = a.model; boundary = a.boundary ?? null; return a.content }
      const firstRaw = await call(null)
      const said = readChatAnswer(firstRaw)
      if (!said) { aiChat.patch(wait, { role: 'note', text: '답 모양이 틀려서 못 읽었어요 — 한 번 더 말해 주세요', pending: false }); return }
      aiChat.patch(wait, { text: said.reply || '(말 없이 바꿀 것만 보냈어요)', pending: false })
      if (!said.steps) return
      let used = false
      const r = await planWithRepair(async (feedback) => { if (!used) { used = true; return firstRaw } return call(feedback) }, base, 3, undefined, req.observe, localAIError, chatParse(worldNow))
      const runId = aiRuns.add({ at: t0, kind: 'plan', instruction: text, model, boundary, calls: r.calls, attempts: attemptRows(r.attempts), stop: r.stop, ms: Date.now() - t0, baseRevision: base.revision, writeKeys: r.outcome.ok ? r.outcome.proposal.writeKeys.length : 0, fate: r.outcome.ok ? 'in-review' : 'no-proposal' })
      if (!mounted.current) return
      if (!r.outcome.ok) { aiChat.push('note', `말한 변경을 앱 검사가 받지 못했어요(${r.calls}번 시도) — 작품은 그대로예요: ${r.outcome.problems.slice(0, 3).join(' · ')}`); return }
      const d = decide(r.outcome.proposal, `AI 대화 · ${r.outcome.summary}`, runId)
      aiChat.push('note', d.applied ? `바꿨어요 — ${r.outcome.summary} · 실행 취소 한 번으로 되돌려요` : `바꿀 것이 커서 먼저 보여 드려요(${d.why}) — 아래 적용·거부`)
    } catch (error) { aiChat.patch(wait, { role: 'note', text: localAIError(error), pending: false }) }
    finally { busyRef.current = false; if (mounted.current) setAiBusy(false); void keepAiScene(store) }
  }
  useEffect(() => { aiChat.setHandler(chatTurn); return () => aiChat.setHandler(null) })
  useEffect(() => { aiChat.setReview(pending?.description.startsWith('AI 대화 ·') ? { apply: () => apply(), reject: () => { aiRuns.mark(pending.runId, 'discarded', '거부(대화)'); setPending(null); setNotice('제안을 거부했습니다. 문서는 바뀌지 않았습니다.'); aiChat.push('note', '거부했어요 — 작품은 그대로예요') } } : null); return () => aiChat.setReview(null) })
  // 빈 작품에서 AI가 짓기(App의 시작 카드) — 새 작품으로 바뀐 뒤 한 번만. 같은 구조 제안 경로(검사·돌려 봄·검토)
  const tookPlan = useRef<number | null>(null)
  useEffect(() => {
    if (!autoPlan || tookPlan.current === autoPlan.id) return
    tookPlan.current = autoPlan.id; onAutoPlanTaken?.()
    void proposePlan(autoPlan.text, undefined, undefined, { request: autoPlan.request ?? autoPlan.text })
  })
  // COMBINE-01: 로컬 AI가 TD 채널 → Blender 값 잇기를 제안(번호로만 답함, 검토 후 적용·실행 취소)
  useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const routeCtx = routeContext()
  const canRoute = !!window.creativeConnections?.askLocalAIRoutes && routeCtx.channels.length > 0 && routeCtx.targets.length > 0
  const proposeRoutes = async () => {
    const bridge = window.creativeConnections, text = context ? contextInstruction : instruction
    if (!bridge?.askLocalAIRoutes || aiBusy || busyRef.current || pending || !text.trim()) return
    busyRef.current = true
    setAiBusy(true); setNotice(`${ga(aiName())} 잇기 제안을 만들고 있습니다. 작품은 아직 바뀌지 않습니다.`)
    try {
      const answer = await bridge.askLocalAIRoutes({ instruction: text, ...routeContext() })
      if (!mounted.current) return
      const r = routeProposal(store, answer)
      if ('error' in r) { setNotice(r.error); onError(r.error); return }
      setPending({ proposal: r.proposal, target: store, description: r.description }); setNotice('')
    } catch (error) { if (mounted.current) { const message = localAIError(error); setNotice(message); onError(message) } }
    finally { busyRef.current = false; if (mounted.current) setAiBusy(false) }
  }
  const review = pending ? dryRun(pending.target, pending.proposal) : null
  const propose = () => {
    const base = store.getCommittedState(), id = selectedId ?? base.document.composition.nodeOrder.find((n) => n === 'node-mapper') ?? base.document.composition.nodeOrder.find((n) => base.document.composition.nodes[n]?.params.length) ?? '', node = base.document.composition.nodes[id], param = node?.params[0]
    if (!param) { onError('선택한 대상에는 제안할 수 있는 기본값이 없습니다.'); return }
    const step = (param.max - param.min) / 10, next = param.base + step > param.max ? param.base - step : param.base + step
    const key = resourceKey(['param.value', id, param.id])
    const result = createProposal(base, transaction([{ type: 'param.set', args: { nodeId: id, paramId: param.id, base: next } }], `${param.label} 모의 제안`), { readKeys: [key], scope: [key] })
    if (!result.ok) { onError(result.error.message); return }
    setPending({ proposal: result.proposal, target: store, description: `${node.label} / ${param.label}: ${param.base.toFixed(3)} → ${next.toFixed(3)}` }); setNotice('')
  }
  const adopt = () => {
    if (!experiment) return
    const targets = checked.map(key => { const [nodeId, paramId] = key.split('/'); return { nodeId: nodeId!, paramId: paramId! } })
    const result = proposalFromExperiment(experiment, targets)
    if (!result.ok) { onError(result.error.message); return }
    setPending({ proposal: result.proposal, target: original, description: `${targets.length}개 매개변수를 A 원본에 채택` })
  }
  const apply = (confirmRevision?: number) => {
    if (!pending) return
    const r = applyAI(pending.target, pending.proposal, confirmRevision === undefined ? {} : { confirmRevision })
    if (r.status === 'applied') {
      aiRuns.mark(pending.runId, 'applied', confirmRevision === undefined ? '검토 후 적용' : '충돌 확인 후 적용'); setPending(null); setNotice('적용했습니다. 대상 문서에서 실행 취소할 수 있습니다.')
      const adopted = [...new Set([...(pending.adopted ?? []), ...(pending.taken ?? [])])], total = pending.parts?.outcome.ops.length ?? 0
      if (pending.parts && pending.taken) setHeld(adopted.length < total ? { parts: pending.parts, adopted, description: pending.description.split('\n')[0]!, runId: pending.runId, target: pending.target, base: pending.target.getCommittedState() } : null) // 다른 제안을 적용해도 남은 후보는 그대로 둠 · 기준 = 채택 바로 뒤(그 뒤 사람 편집은 다시 열어도 충돌로 보임)
    }
    else if (r.status === 'failed') onError(r.error.message)
    else onError(r.message)
  }
  const changed = experiment ? experiment.store.getCommittedState().document.composition.nodeOrder.flatMap(nodeId => {
    const node = experiment.store.getCommittedState().document.composition.nodes[nodeId]
    return node?.params.flatMap(param => {
      const before = experiment.base.document.composition.nodes[nodeId]?.params.find(p => p.id === param.id)
      return before && before.base !== param.base ? [{ key: `${nodeId}/${param.id}`, label: `${node.label} · ${param.label}`, before: before.base, after: param.base }] : []
    }) ?? []
  }) : []
  const aiControls = <>
    {context && <p className="context-target">대상: {context.label}</p>}
    <label className="ai-instruction">원하는 변경<input aria-label="AI에게 요청할 변경" maxLength={2000} value={currentInstruction} onChange={e => context ? setContextInstruction(e.target.value) : setInstruction(e.target.value)} /></label>
    <button disabled={!window.creativeConnections || aiBusy || !currentInstruction.trim() || !!pending} onClick={() => { void proposeReal() }}>{aiBusy ? `${who} 응답 중…` : `${who}에게 제안 받기`}</button>
    {canRoute && !context && <button disabled={aiBusy || !currentInstruction.trim() || !!pending} onClick={() => { void proposeRoutes() }} title="TD의 움직이는 값으로 Blender를 움직이는 잇기를 제안받아요(적용 전 검토)">{who}에게 잇기 제안 받기 · TD → Blender</button>}
    {retry && !pending && <RetryOfferBar offer={retry} busy={aiBusy} onRetry={(c) => { const o = retry; setRetry(null); void proposePlan(o.text, c, o.runId) }} onDismiss={() => setRetry(null)} />}
    {!context && <button disabled={!window.creativeConnections?.askLocalAIPlan || aiBusy || !currentInstruction.trim() || !!pending} onClick={() => { void proposePlan() }} title="노드를 더하고 잇는 구조 제안 — 지어낸 노드·포트는 앱이 거절해요">{who}에게 구조 제안 받기</button>}
    {!context && <AIRouterPanel store={store} instruction={currentInstruction} canRoute={canRoute} busy={aiBusy || !!pending} onError={onError}
      onLLM={(t) => { if (t === 'llm-params') void proposeReal(); else if (t === 'llm-plan') void proposePlan(); else void proposeRoutes() }}
      onProposal={(proposal, description) => { setPending({ proposal, target: store, description }); setNotice('') }} />}
    {!context && aiEvidence.has() && <EvidencePreview send={sendEvidence} onSend={setSendEvidence} project={store.getCommittedState().document} />}
    <label className="ai-apply-setting">AI 적용<select aria-label="AI 적용 방식" value={applySetting} onChange={(e) => { const v = e.target.value as AIApplySetting; setApplySetting(v); writeApplySetting(v) }}>{Object.entries(AI_APPLY_SETTINGS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
    {!window.creativeConnections && <p className="muted">실제 AI 연결은 독립 실행 프로그램에서 사용합니다.</p>}
  </>
  const reopen = () => {
    if (!held) return
    const now = held.base, rest = held.parts.outcome.ops.map((_, i) => i).filter((i) => !held.adopted.includes(i))
    const units = rest.map((i) => ({ id: String(i), title: String(i), ops: [i], invented: false, corrected: false, kinds: [] }))
    // 다시 비교: 통째로 안 되면 그 기준 위에서 (기대는 것과 함께) 혼자 서는 것만 골라 둠 — 나머지는 이유와 함께 남김
    const fits = (take: number[]) => subsetProposal(now, held.parts.outcome, units, new Set(take.map(String)))
    let take = rest, r = fits(rest)
    if (!r.ok) { take = rest.filter((i) => fits([i, ...candidateNeeds(now, held.parts.outcome.ops, new Set([i])).need]).ok); r = take.length ? fits(take) : r }
    if (!r.ok) { onError(`남은 후보를 지금 작품에 넣을 수 있는 것이 없어요(그사이 바뀜): ${r.why}`); return }
    const off = rest.length - take.length
    setPending({ proposal: r.proposal, target: held.target, runId: held.runId, description: `${held.description}\n남은 후보 ${rest.length}개 — 앞 채택 뒤 기준으로 다시 비교(그 뒤 바뀐 곳은 충돌로 물음)${off ? ` · ${off}개는 지금 기준으로 못 넣어 고르지 않음` : ''}`, parts: { ...held.parts, base: now, groups: [] }, adopted: held.adopted, taken: take })
  }
  const reviewBody = !pending ? <><p>{notice || 'AI 제안이 여기 떠요'}</p>{held && <p data-testid="ai-held">남은 AI 후보 {held.parts.outcome.ops.length - held.adopted.length}개(원본 그대로 · 지문 {candidatePrint(held.parts.outcome.ops)}) <button onClick={reopen}>다시 보기</button> <button onClick={() => setHeld(null)}>버리기</button></p>}{waiting && <button onClick={() => waiting.cancel()}>예약 취소</button>}<AIRunLog /></> : <>
    <p>{pending.description}</p><small>기준 수정 {pending.proposal.baseRevision} · 쓰기 범위 {pending.proposal.scope.length}개</small>
    <AIPlanCard proposal={pending.proposal} target={pending.target} runId={pending.runId} />
    {pending.parts && <AIPlanGroups key={pending.proposal.transaction.id} parts={pending.parts} adopted={pending.adopted} onError={onError} onPick={(proposal, note, taken) => setPending({ ...pending, proposal, taken, parts: { ...pending.parts!, groups: [] }, description: `${pending.description}\n${note}` })} />}
    {review?.status === 'ready' && <button onClick={() => apply()}>적용</button>}
    {review?.status === 'ready' && <ScheduleApply pending={pending} onScheduled={(text, w) => { aiRuns.mark(pending.runId, 'scheduled', '박자에 맞춰 적용 예약'); setPending(null); setNotice(text); setWaiting(w ?? null) }} onDone={(text, id) => { setWaiting((x) => (x && x.id === id ? null : x)); setNotice(text); appNotice(text) }} onError={onError} />}
    {review?.status === 'needs-confirmation' && <><p className="conflict">현재 문서와 충돌하거나 새 실행 차단이 생겼습니다.</p><pre>{[...review.conflicts, ...review.newBlocked].join('\n')}</pre><button onClick={() => apply(review.revision)}>현재 변경을 확인하고 적용</button></>}
    {review?.status === 'failed' && <p className="conflict">{review.error.message}</p>}
    {review?.status === 'deferred' && <p>조절이 끝난 뒤 적용할 수 있습니다.</p>}
    <button onClick={() => { aiRuns.mark(pending.runId, 'discarded', '거부'); setPending(null); setNotice('제안을 거부했습니다. 문서는 바뀌지 않았습니다.') }}>거부</button><AIRunLog /></>
  return <section className="work-panels" aria-label="모의 AI와 실험"><AICollabHost store={store} /><AIBuildOverlay store={store} />
    <ResultChat who={who} />
    <FreePanel id="ai" title="AI 요청"><div><h2>AI 대화</h2><ChatBox who={who} /><h3 className="ai-other-head">다른 요청 방식</h3><LocalModelPicker /><AIModelsPanel />
      {context ? <p className="muted">문맥 AI 대화상자가 열려 있습니다. 요청과 검토는 대화상자에서 진행합니다.</p> : aiControls}
      <details><summary>모의 제안 시험</summary><button disabled={aiBusy || !!pending} onClick={propose}>선택 대상에 제안 만들기</button><p className="muted">실제 AI 아님 · 선택이 없으면 Mapper를 사용합니다.</p></details></div></FreePanel>
    <FreePanel id="experiment" title="실험 비교"><div><h2>실험 · 선택적 채택</h2><button disabled={!!experiment} onClick={() => onExperiment(forkExperiment(original))}>원본 보호 실험 만들기</button>
      {onLawVariants && <button onClick={onLawVariants} title="값만 흔든 후보 1개 + 계산 법칙이 다른 후보 3개를 원래 작품의 복사본(버전)으로 — 점수로 거르지 않고, 안 되는 후보도 이유와 남겨요">법칙이 다른 후보 만들기</button>}
      {experiment && <><p className="muted">B에서 바꾼 값만 선택해 A에 가져옵니다. 배치는 제외됩니다.</p>
        {changed.length ? changed.map(item => <label className="experiment-change" key={item.key}><input type="checkbox" checked={checked.includes(item.key)} onChange={e => setChecked(e.target.checked ? [...checked, item.key] : checked.filter(k => k !== item.key))} /><span>{item.label}: {item.before} → {item.after}</span></label>) : <p>아직 바뀐 매개변수가 없습니다.</p>}
        <button disabled={aiBusy || !!pending || !checked.some(key => changed.some(c => c.key === key))} onClick={adopt}>선택한 값 채택 검토</button></>}
    </div>
    </FreePanel><FreePanel id="review" title="변경 검토"><div className="proposal-review"><h2>변경 검토</h2>{context ? <p className="muted">문맥 AI 대화상자에서 검토합니다.</p> : reviewBody}</div></FreePanel>
    <dialog ref={dialogRef} className="context-ai-dialog" aria-label="문맥 AI 제안" onCancel={e => { e.preventDefault(); closeContext() }}>
      {context && <><h2>문맥 AI 제안</h2>{aiControls}
        <div className="proposal-review"><h3>변경 검토</h3>{reviewBody}</div>
        <button type="button" onClick={closeContext}>닫기</button></>}
    </dialog>
  </section>
}

/** PK-12: AI 구조 제안에 함께 보낼 증거(사람이 열어 볼 때만 계산 — 숨은 계산 없음) */
function EvidencePreview({ send, onSend, project }: { send: boolean; onSend: (v: boolean) => void; project: import('../model/types.ts').Project }) {
  const [lines, setLines] = useState<string[] | null>(null)
  return <details className="ai-evidence" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) { try { setLines(evidenceLines(aiEvidence.bundle(project))) } catch (err) { setLines([`증거를 못 만듦: ${err instanceof Error ? err.message : String(err)}`]) } } }}>
    <summary><label onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label="AI에게 증거 함께 보내기" checked={send} onChange={(e) => onSend(e.target.checked)} /> 고른 것·실제 소리 증거 함께 보내기</label></summary>
    {lines && <ul aria-label="AI가 볼 증거">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
    <p className="muted">잰 값·근거 등급만(취향 점수 없음) · 구조 제안에만 · 바뀌는 것은 검토 뒤</p>
  </details>
}

/** AI 모델 고르기(2026-11-07): 이 컴퓨터에 깔린 구독 CLI(Claude Code·Codex — 종량제 API 아님) + Ollama에 설치된 모델 · 고른 것은 이 컴퓨터에 기억 */
export function LocalModelPicker() {
  const c = window.creativeConnections
  const [list, setList] = useState<{ name: string; size: number | null; family: string | null }[] | null>(null)
  const [chosen, setChosen] = useState(''), [note, setNote] = useState('')
  useEffect(() => {
    if (!c?.localModels) return
    let alive = true
    c.localModels().then(async (r) => {
      if (!alive) return
      setList(r.models); setChosen(r.chosen); setAIModel(r.chosen); if (r.note) setNote(r.note)
      let want: string | null = null
      try { want = localStorage.getItem('cw.localModel') } catch { /* 저장소 없음 */ }
      if (want && want !== r.chosen && r.models.some((m) => m.name === want) && c.setLocalModel) { const s = await c.setLocalModel({ model: want }); if (alive) { setChosen(s.chosen); setAIModel(s.chosen) } }
    }).catch((e: unknown) => { if (alive) setNote(`AI 목록을 못 읽음: ${e instanceof Error ? e.message : String(e)}`) })
    return () => { alive = false }
  }, [c])
  if (!c?.localModels) return <p className="muted" title="로컬 qwen3:4b-instruct · 적용 전 검토 · 초기 연결 모델">qwen3:4b · 검토 후 적용</p>
  const gb = (n: number | null) => (n ? ` · ${(n / 1e9).toFixed(1)}GB` : '')
  return <p className="muted local-model">AI <select aria-label="로컬 AI 모델" value={chosen} onChange={(e) => {
    const model = e.target.value
    void c.setLocalModel?.({ model }).then((r) => { setChosen(r.chosen); setAIModel(r.chosen); setNote(''); try { localStorage.setItem('cw.localModel', r.chosen) } catch { /* 저장소 없음 */ } }, (err: unknown) => setNote(err instanceof Error ? err.message : String(err)))
  }}>{(list ?? []).some((m) => m.name === chosen) ? null : <option value={chosen}>{chosen} (설치 안 됨)</option>}{(list ?? []).map((m) => <option key={m.name} value={m.name}>{m.name.startsWith('cli:') ? m.family : `로컬 ${m.name}${m.family ? ` · ${m.family}` : ''}${gb(m.size)}`}</option>)}</select> · 적용 전 검토{note && <span role="status"> · {note}</span>}</p>
}

/** PD-12 CW-402·GAP-008: 검토한 변경을 다음 박·마디에 적용 예약(Shadow 준비→arm→commit). 늦으면 기본 = 다음 경계로(SHADOW-LATE-01) */
function ScheduleApply({ pending, onScheduled, onDone, onError }: { pending: { proposal: Proposal; target: DocumentStore }; onScheduled: (text: string, waiting?: { id: string; cancel: () => void }) => void; onDone: (text: string, id?: string) => void; onError: (m: string) => void }) {
  const [when, setWhen] = useState<ApplyWhen>('bar')
  const [late, setLate] = useState<LatePolicy>('defer')
  // 31번(11-15): 샘플 정확 스위치 — 기본 꺼짐 · Windows 실기기 확인(요청 표 32) 전 실험. 켜면 소리 목소리를 샘플 정확 처리기로 바꿈
  const [exact, setExact] = useState(() => schedEngine()?.getSampleSched() ?? readSampleSched())
  const timing = timingOf(pending.target.getSnapshot().document)
  const go = () => {
    const legacy = (prefix = '') => { const r = scheduleAt(pending.target, pending.proposal.transaction, when, timing, late, (_t, text) => onDone(text)); if (r.ok) onScheduled(prefix + r.text); else onError(r.reason) }
    if (!exact) return legacy()
    // 예약 취소 단추는 그 예약의 것 — 먼저 걸어 둔 다른 예약이 끝나도 이 예약의 단추를 지우지 않게(시험이 찾음)
    let id = ''
    const a = scheduleOnAudio(pending.target, pending.proposal.transaction, when, timing, late, (_t, text) => onDone(text, id))
    if (a.ok) { id = a.schedule.request.requestId; return onScheduled(a.schedule.text, { id, cancel: () => a.schedule.cancel() }) }
    legacy(`샘플 정확 길을 못 써서 지금 길(화면 바퀴)로 — ${a.reason} · `) // 몰래 바꾸지 않음: 왜 지금 길인지 알림에
  }
  return <div className="schedule-apply" role="group" aria-label="박자에 맞춰 적용">
    <select aria-label="적용 시점" value={when} onChange={(e) => setWhen(e.target.value as ApplyWhen)} disabled={!timing.on}>
      <option value="beat">다음 박에</option><option value="bar">다음 마디에</option>
    </select>
    <select aria-label="늦으면" value={late} onChange={(e) => setLate(e.target.value as LatePolicy)} disabled={!timing.on}>
      {(Object.keys(LATE_LABEL) as LatePolicy[]).map((k) => <option key={k} value={k}>{LATE_LABEL[k]}</option>)}
    </select>
    <label title="FM 변조 비·변조 지수 바꾸기를 오디오 시계의 샘플 번호로 예약해 그 샘플에서 한 번 바꿔요(AudioWorklet). Windows 실기기 확인 전 실험 — 끄면 지금 길(화면 바퀴)">
      <input type="checkbox" checked={exact} onChange={(e) => { const on = e.target.checked; setExact(on); writeSampleSched(on); schedEngine()?.setSampleSched(on) }} /> 샘플 정확(실험)</label>
    {!timing.on && <button onClick={() => { const r = pending.target.dispatch(transaction([{ type: 'timing.set', args: { timing: { ...timing, on: true } } }], `박자: ${timing.bpm} BPM · ${timing.beatsPerBar}박`)); if (!r.ok) onError(r.error.message) }}>박자 켜기({timing.bpm} BPM)</button>}
    <button disabled={!timing.on} title={timing.on ? `작품 박자 ${timing.bpm} BPM · ${timing.beatsPerBar}박(앱 안 시계)` : '작품의 박자를 켜면 쓸 수 있어요(결과 → 버전 막대 → 장면)'}
      onClick={go}>박자에 맞춰 적용</button>
  </div>
}
