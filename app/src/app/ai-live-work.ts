/**
 * LIVE-BUILD-01 (사용자 2026-11-21 09:17 "아니 그냥 그 만드는 과정 자체가 내 프로그램에 뜨게 오잖아 … 만드는 도중에 계속 뭔가 조작을 하면은
 * 내 프로그램 위에서 뭔가 생기고" · 09:20 "둘 다 하는 걸로 하자 … 높은 퀄리티를 만들려면 시간이 오래 걸리는 건 어쩔 수 없는 거지"):
 * 첫 짓기 동안 AI(Claude Code)가 MCP 도구 app_apply_steps로 앱 안 노드를 **조금씩 바로** 넣는다(데스크톱 app-work-main.cjs가 여기 묻는다).
 * - 같은 단계 말·같은 검사(planFromAI — 지어낸 id·없는 포트·식 오류는 거절, 이유와 고칠 길을 Claude에게 돌려줌).
 * - 통과한 한 번 = 실행 취소 한 칸(origin 'ai'). 첫 짓기의 '실행 취소(빈 작품으로)'는 시작 작품까지 모두 되돌린다(undoFirstBuild).
 * - 첫 짓기에만 열림(대화·AI 요청 칸의 '큰 변경은 먼저 보여 줌' 규칙을 건너뛰지 않게) — 짓는 중이 아니면 'ready'에 아니라고 답해 도구가 붙지 않음.
 * - 최종 답이 남은 단계 없이 오면(모두 바로 넣었음), 바로 넣은 것 전체를 시작 판에서 다시 돌려 같은 검사·돌려 보기·요청 대응표에 건다(liveOutcome).
 * 3D 장면: 첫 짓기가 연 장면을 시작 때 작품에 넣고(ai-first-scene placeFirstScene), 짓는 동안 사이드카에서 다시 읽고 평가해(blendSync.refresh) 결과 화면이 따라온다.
 */
import { setLiveRest } from '../loop/ai-xbuild-plan.ts'
import type { DocumentStore } from '../model/history.ts'
import { executeTransaction, type CommandState, type Op } from '../model/commands.ts'
import { createProposal } from '../model/session.ts'
import { describeGraph, planFromAI, type Observe, type PlanOutcome } from '../loop/ai-plan.ts'
import { intentObserver, intentParse, readIntent, type IntentRow } from '../loop/ai-intent.ts'
import type { NodeId } from '../model/types.ts'
import { aiBuild } from './ai-build-progress.ts'
import { blendSync } from './blend-client.ts'
import { recipeSteps, type RecipeParams } from '../loop/ai-recipes.ts'
import { worldLoop } from '../model/world-loop.ts'
import { applyMusicOps, describeMusic } from '../loop/ai-music-ops.ts'
import { newMusicId } from './music-shared.ts'
import { answerCm, isCmOp, type CmAsk } from './cm-work.ts'

type Ok = Extract<PlanOutcome, { ok: true }>
export type LiveOutcome = Ok & { live: true }
export const isLiveOutcome = (o: unknown): o is LiveOutcome => !!o && (o as { live?: unknown }).live === true

interface Session { store: DocumentStore; start: CommandState; ops: Op[]; calls: number; scene: NodeId | null; poll: ReturnType<typeof setInterval> | null }
let session: Session | null = null
/** 끝난 첫 짓기가 바로 넣은 것(KEEP-BUILT-01 — 끝난 뒤에도 '지은 것이 있나'를 읽게 · 다음 첫 짓기 시작 때 지움) */
let ended: { calls: number; ops: Op[] } = { calls: 0, ops: [] }

export const liveWork = {
  active: () => session !== null,
  /** 바로 넣은 단계 묶음 수(통과한 부름) */
  applied: () => session?.calls ?? ended.calls,
  ops: (): readonly Op[] => session?.ops ?? ended.ops,
}

/** 첫 짓기 시작(장면을 작품에 넣은 뒤) — 끝낼 함수를 돌려줌. scene: 결과 화면이 따라올 장면 노드 */
export function beginLiveWork(store: DocumentStore, scene: NodeId | null, pollMs = 4000): () => void {
  endLiveWork(); ended = { calls: 0, ops: [] }
  const s: Session = { store, start: store.getCommittedState(), ops: [], calls: 0, scene, poll: null }
  // 짓는 동안 Claude가 Blender MCP로 장면을 고침 — 앱은 그 사본을 다시 읽고 평가해 결과 화면을 따라오게(돌고 있으면 건너뜀: 줄을 세우지 않음)
  if (scene) s.poll = setInterval(() => { blendSync.refresh(scene) }, pollMs)
  session = s
  return () => { if (session === s) endLiveWork() }
}
export function endLiveWork(): void { if (session?.poll) clearInterval(session.poll); if (session) ended = { calls: session.calls, ops: session.ops }; session = null }

const MAX_READ = 150_000
const failureText = (o: Extract<PlanOutcome, { ok: false }>) => (o.failures ?? o.problems.map((text) => ({ text, fix: undefined as string | undefined })))
  .slice(0, 12).map((f) => `${f.text}${f.fix ? ` (고칠 길: ${f.fix})` : ''}`).join('\n')

/** 데스크톱의 질문 하나에 답함(시험이 바로 부름) */
export function answerWork(q: { op: 'ready' | 'read' | 'apply' | 'recipe' | 'music'; steps?: unknown[]; ops?: unknown[]; name?: string; params?: RecipeParams }): { ok: boolean; text?: string; error?: string } {
  const s = session
  if (!s) return { ok: false, error: '앱이 지금 첫 짓기 중이 아니에요' }
  if (q.op === 'ready') return { ok: true, text: '첫 짓기 중' }
  const now = s.store.getCommittedState()
  if (q.op === 'read') return { ok: true, text: JSON.stringify({ ...describeGraph(now.document), sequencer: describeMusic(now.document.music) }).slice(0, MAX_READ) }
  // ARRANGE-2: 시퀀서(편곡)를 바로 지음 — 사람의 편집과 같은 함수 · music.set 한 번 = 실행 취소 한 칸 · 틀리면 아무것도 안 바뀜
  if (q.op === 'music') {
    let made: ReturnType<typeof applyMusicOps>
    // STIME-01: 되풀이 구간은 작품에 하나 — 타임라인에 사는 구간을 AI가 고치면 그 구간을 음악 쪽으로 옮겨 고침(같은 구간 · 사본 안 남김 — model/world-loop.ts)
    const d = now.document, loopOp = (q.ops ?? []).some((o) => (o as { op?: unknown } | null)?.op === 'loop'), lift = loopOp && !!d.timeline?.loop && !!d.music
    try { made = applyMusicOps(lift ? { ...d.music!, loop: worldLoop(d)! } : d.music, q.ops ?? [], newMusicId) } catch (e) { return { ok: false, error: `안 넣었어요(시퀀서 그대로): ${e instanceof Error ? e.message : String(e)}` } }
    const op: Op = { type: 'music.set', args: { music: made.music } }, ops: Op[] = [op, ...(lift ? [{ type: 'timeline.set', args: { timeline: { ...d.timeline!, loop: null } } } as Op] : [])]
    const r = s.store.dispatch({ id: `ai-music-${Date.now().toString(36)}-${s.calls}`, label: `AI가 짓는 중(시퀀서) · ${made.summary}`, origin: 'ai', ops })
    if (!r.ok) return { ok: false, error: `안 넣었어요(시퀀서 그대로): ${r.error.message}` }
    s.ops.push(...ops); s.calls++
    aiBuild.addLive(`시퀀서: ${made.summary}`)
    return { ok: true, text: `넣었어요(실행 취소 한 칸) · ${made.summary}${Object.keys(made.alias).length ? `\n새 id: ${JSON.stringify(made.alias)}` : ''}\n지금 시퀀서: ${JSON.stringify(describeMusic(made.music)).slice(0, 20000)}` }
  }
  // SPEED-SLIM-01: 시작 조각 = 이름 → 같은 단계 말(아래 apply와 같은 검사·실행 취소 한 칸)
  if (q.op === 'recipe') { const st = recipeSteps(q.name ?? '', q.params ?? {}); if (!st) return { ok: false, error: `모르는 시작 조각: ${q.name}` }; return answerWork({ op: 'apply', steps: st }) }
  if (!Array.isArray(q.steps) || !q.steps.length) return { ok: false, error: 'steps: 1~64개 배열이 필요해요' }
  const o = planFromAI(JSON.stringify({ steps: q.steps }), now)
  if (!o.ok) return { ok: false, error: `안 넣었어요(작품 그대로):\n${failureText(o)}` }
  const r = s.store.dispatch({ ...structuredClone(o.proposal.transaction), label: `AI가 짓는 중(바로 넣음) · ${o.summary}` })
  if (!r.ok) return { ok: false, error: `안 넣었어요(작품 그대로): ${r.error.message}` }
  s.ops.push(...o.ops); s.calls++
  // 이 부름의 "$별명" → 진짜 id(다음 부름·최종 답의 intent에서 씀)
  const added = o.ops.filter((x) => x.type === 'node.add').map((x) => (x.args as { node: { id: string } }).node.id)
  const alias: Record<string, string> = {}
  let k = 0
  for (const st of q.steps) if (st && typeof st === 'object' && 'add' in st) { const as = (st as { as?: unknown }).as, id = added[k++]; if (typeof as === 'string' && id) alias[`$${as}`] = id }
  aiBuild.addLive(`앱 안: ${o.summary}`)
  return { ok: true, text: `넣었어요(실행 취소 한 칸) · ${o.summary}${Object.keys(alias).length ? `\n새 노드 id: ${JSON.stringify(alias)}` : ''}` }
}

/** 데스크톱 질문을 듣기 시작(앱이 한 번) — 끄는 함수 */
export function listenAppWork(): () => void {
  const c = typeof window !== 'undefined' ? window.creativeConnections : undefined
  if (!c?.onAppWorkAsk || !c.appWorkAnswer) return () => {}
  return c.onAppWorkAsk((q) => {
    if (isCmOp(q.op)) { // CM-03: Code Mode 쓰기 질문(cm-work.ts — 첫 짓기와 따로)
      void answerCm(q as unknown as CmAsk).catch((e) => ({ ok: false, error: e instanceof Error ? e.message : String(e) })).then((a) => c.appWorkAnswer!({ id: q.id, ...a })).catch(() => undefined)
      return
    }
    let a: { ok: boolean; text?: string; error?: string }
    try { a = answerWork(q) } catch (e) { a = { ok: false, error: e instanceof Error ? e.message : String(e) } }
    void c.appWorkAnswer!({ id: q.id, ...a }).catch(() => undefined)
  })
}

/** 최종 답: 단계가 없고 바로 넣은 것이 있으면 — 바로 넣은 것 전체를 시작 판에서 다시 돌린 제안(검사·돌려 보기용 · 작품에 다시 넣지 않음) */
export function liveOutcome(raw: string): LiveOutcome | Extract<PlanOutcome, { ok: false }> | null {
  const s = session; if (!s || !s.ops.length) return null
  let a: unknown; try { a = JSON.parse(raw) } catch { return null }
  if (!a || typeof a !== 'object' || !Array.isArray((a as { steps?: unknown }).steps) || (a as { steps: unknown[] }).steps.length) return null
  const tx = { id: `ai-live-${Date.now().toString(36)}`, label: 'AI가 바로 넣은 것(다시 확인)', origin: 'ai' as const, ops: structuredClone(s.ops) }
  const dry = executeTransaction(s.start, tx)
  if (!dry.ok) return { ok: false, problems: [`바로 넣은 것을 다시 확인하지 못했어요: ${dry.error.message}`], failures: [{ code: 'command-rejected', text: `바로 넣은 것을 다시 확인하지 못했어요: ${dry.error.message}` }] }
  const made = createProposal(s.start, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
  if (!made.ok) return { ok: false, problems: [made.error.message], failures: [{ code: 'command-rejected', text: made.error.message }] }
  const n = (t: Op['type']) => s.ops.filter((o) => o.type === t).length
  return { ok: true, live: true, proposal: made.proposal, ops: s.ops.slice(), blockedEdges: 0, summary: `짓는 동안 바로 넣음(${s.calls}번): 노드 ${n('node.add')}개 · 연결 ${n('edge.connect')}개 · 값 ${n('param.set')}개${n('music.set') ? ` · 시퀀서 ${n('music.set')}번` : ''}` }
}

setLiveRest(liveOutcome)

/**
 * 첫 짓기의 검사·돌려 보기를 **지금 작품**에 맞춤 — AI가 짓는 동안 작품이 바뀌므로(바로 넣음·장면) 요청을 시작 때 판에 묶어 두면 남은 단계가 틀린 판에 걸린다.
 * make: 그 판의 요청(buildRequest) — 판이 바뀌면 다시 만들고, MCP로 지은 앱 기록(noteMcp)은 새 요청에도 옮긴다.
 */
export function liveFirstRequest<R extends { graph: { kinds: { kind: string; label: string }[] }; parse: (raw: string, b: CommandState, makeId?: () => string) => PlanOutcome; observe: Observe; noteMcp: (w: unknown) => void }>(store: DocumentStore, make: (b: CommandState) => R, onRows: (rows: IntentRow[]) => void) {
  let at = store.getCommittedState(), req = make(at)
  const noted: unknown[] = []
  const cur = () => { const now = store.getCommittedState(); if (now.revision !== at.revision || now.document !== at.document) { at = now; req = make(now); for (const w of noted) req.noteMcp(w) } return req }
  return {
    first: req,
    graph: (): R['graph'] => cur().graph,
    noteMcp: (w: unknown) => { noted.push(w); cur().noteMcp(w) },
    parse: (raw: string, _b: CommandState, makeId?: () => string): PlanOutcome => {
      const r = cur(), lo = liveOutcome(raw)
      if (lo) { if (!lo.ok) return lo; const intent = readIntent(raw, lo); return intent ? { ...lo, intent } as LiveOutcome : lo }
      return intentParse(r.parse)(raw, store.getCommittedState(), makeId)
    },
    observe: (o: Ok) => {
      const lo = isLiveOutcome(o), base = lo ? session?.start ?? store.getCommittedState() : store.getCommittedState()
      // 바로 넣은 것 전체는 시작 판의 요청으로 돌려 봄(그 판에 다시 넣어 보는 것) · 그 밖은 지금 판
      const inner = lo ? make(base) : cur()
      if (lo) for (const w of noted) inner.noteMcp(w)
      return intentObserver(base, inner.observe, onRows)(o)
    },
  }
}
