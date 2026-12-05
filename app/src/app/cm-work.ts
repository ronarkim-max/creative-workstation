/**
 * CODE-MODE-HYBRID-01 CM-03 — 화면 쪽 Code Mode 쓰기 답(데스크톱 cm-run-tx.cjs가 app-work 질문 'cm-*'로 묻는다).
 * 작품의 정본은 화면 문서 저장소 — 데스크톱은 작품을 갖지 않는다(LIVE-BUILD-01과 같은 꼴). 새 그래프·새 Undo를 만들지 않는다:
 *  - cm-revision: 작품 committed revision(run baseline · 쓰기 전 stale 검사)
 *  - cm-read:     작품 그래프 그대로(describeGraph) + 시퀀서 + 이 run 후보 단계
 *  CMO-CAND(사용자 11-26 06:0x "코드로"): 후보 = 단계 말({add}·{set}·{connect}… + {recipe}) · 시퀀서 연산(music) · 앱 안 Pd 트랙 후보 글(pd) —
 *    셋 다 작품 문서 안이라 미리 보기·채택이 같은 작품 명령 하나(cm-candidates.ts — 직접 길과 같은 함수·같은 검사)
 *  - cm-preview:  후보 단계를 같은 검사(planFromAI)로 지금 작품 위에 **돌려 보기만**(작품 그대로) → 요약 + 값 바꾸기 전/후(diff)
 *  - cm-commit:   revision이 baseline 그대로일 때만(사람이 그새 고쳤으면 stale — 덮지 않음) planFromAI → 작품 명령 한 칸(origin 'ai')
 *                 + Blender 걸음('cm-blender', cm-blender-port.ts)을 runGrouped 묶음 하나 = **실행 취소 한 칸**(Ctrl+Z 한 번에 둘 다).
 * 첫 짓기 세션(ai-live-work)과 따로 — Code Mode는 대화·요청 어디서든 그 작품(setCmStore)에.
 */
import type { DocumentStore } from '../model/history.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { describeGraph, planFromAI } from '../loop/ai-plan.ts'
import { musicOrEmpty } from '../model/timeline.ts'
import { describeMusic } from '../loop/ai-music-ops.ts'
import { musicBeatsPerBar } from '../model/timeline.ts' // FX-10: AI 읽기 요약도 작품 박자
import { readRange, readWorkText } from '../loop/ai-read-fit.ts'
import { expandRecipes, musicTxOps, withPdCandidate, type CmPd } from './cm-candidates.ts'
import type { GroupStep } from '../loop/external-group.ts'
import { runGrouped } from './undo-group.ts'
import { seqLinkMusic } from './ai-seq-link.ts' // CM-SEQ-LINK-01

let store: DocumentStore | null = null
/**
 * CM-STACK-01(PC 12-04: Claude가 한 작품을 여러 후보(앱 노드 한 조각 · 시퀀서 한 조각)로 나눠 남김 → 하나를 넣으면 판이 바뀌어 나머지가 모두 stale로 막힘):
 * 판이 바뀐 까닭이 **Code Mode 채택뿐**이면(사람 편집·실행 취소·다른 명령 없음) 그 위에 이어 넣음 — 넣을 때 지금 작품에 같은 검사(planFromAI·시퀀서 편집·dry-run)를 다시 거침.
 * 채택 한 번 = 이전 판 → 새 판 고리 하나. base에서 고리를 따라 지금 판에 닿을 때만 허용. 다른 무엇이든 판을 바꾸면 고리가 끊겨 예전처럼 거절.
 */
const chains = new WeakMap<DocumentStore, Map<string, string>>() // 작품(store)마다 따로 — 판 번호는 작품마다 0부터라 섞이면 안 됨
const chainOf = (s: DocumentStore): Map<string, string> => { let c = chains.get(s); if (!c) { c = new Map(); chains.set(s, c) } return c }
function onlyCmSince(base: string, now: string): boolean {
  if (!store) return false
  const cmChain = chainOf(store)
  let at = base
  for (let i = 0; i < 64 && cmChain.has(at); i++) { at = cmChain.get(at)!; if (at === now) return true }
  return false
}
/** Code Mode가 쓸 작품(AI 부름을 시작한 쪽이 넣음 · null = 끔) */
export function setCmStore(s: DocumentStore | null): void { store = s }

export interface CmAsk { op: string; steps?: unknown[]; /** FX-03 범위 읽기(cm-read) */ focus?: unknown; hops?: unknown; /** CMO-CAND: 시퀀서 연산(app_music 말) */ music?: unknown[]; /** CMO-CAND: 앱 안 Pd 트랙 후보 글(데스크톱 patch-control 거래가 만든 것) */ pd?: CmPd | null; baseRevision?: string | null; label?: string; runId?: string; blender?: { entry: number; before: string; after: string; /** CMO-BTX: run 체크포인트(있으면 Ctrl+Z가 이것으로 run 시작 장면에) */ pin?: number } | null; /** CMO-CAPS: 이 run이 Max·TD에 더한 것(채택하면 Ctrl+Z 한 칸 — 화면은 runId만 보냄) */ ext?: { runId: string; max: string[]; td: string[] } | null }
type Answer = { ok: boolean; text?: string; error?: string }
export const isCmOp = (op: unknown): boolean => typeof op === 'string' && op.startsWith('cm-')

const plan = (steps: unknown[]) => planFromAI(JSON.stringify({ steps }), store!.getCommittedState())
function brief(ops: readonly Op[]) {
  const d = store!.getCommittedState().document.composition.nodes as Record<string, { params: { id: string; base: number }[] } | undefined>
  return ops.slice(0, 64).map((o) => {
    if (o.type === 'param.set') { const a = o.args; return { type: o.type, node: a.nodeId, param: a.paramId, before: d[a.nodeId]?.params.find((p) => p.id === a.paramId)?.base ?? null, after: a.base } }
    if (o.type === 'node.add') return { type: o.type, node: o.args.node.id, kind: o.args.node.kind }
    if (o.type === 'node.code.set') return { type: o.type, node: o.args.nodeId, source: String(o.args.source).slice(0, 300) } // CM-06: 사람이 카드에서 실제 식을 봄
    if (o.type === 'edge.connect') return { type: o.type, from: `${o.args.edge.source.nodeId}.${o.args.edge.source.portId}`, to: `${o.args.edge.target.nodeId}.${o.args.edge.target.portId}` }
    return { type: o.type }
  })
}
const fail = (o: { problems: string[] }) => o.problems.slice(0, 8).join(' · ')

type Built = { ok: true; tx: { id: string; label: string; origin: 'ai'; ops: Op[] }; summary: string; graphOps: Op[]; aliases: string[]; music: { summary: string; ops: number } | null; pd: { track: string; chars: number } | null } | { ok: false; error: string }
/** 후보 전부(단계·시퀀서·Pd) → 지금 작품 위 작품 명령 하나(돌려 보기까지 — 작품은 그대로). 틀리면 이유(아무것도 안 넣음) */
function build(q: CmAsk): Built {
  const now = store!.getCommittedState()
  const ex = expandRecipes(Array.isArray(q.steps) ? q.steps.slice(0, 64) : [])
  if ('error' in ex) return { ok: false, error: ex.error }
  const music = Array.isArray(q.music) ? q.music.slice(0, 256) : [], pd = q.pd && typeof q.pd === 'object' ? q.pd : null
  if (!ex.steps.length && !music.length && !pd) return { ok: false, error: '후보가 비었어요' }
  let graphOps: Op[] = [], base: { id: string; label: string; origin: 'ai'; ops: Op[] } = { id: `cm-${Date.now().toString(36)}`, label: 'Code Mode', origin: 'ai', ops: [] }
  const parts: string[] = []
  if (ex.steps.length) {
    const o = plan(ex.steps)
    if (!o.ok) return { ok: false, error: fail(o) }
    graphOps = o.ops; base = { ...structuredClone(o.proposal.transaction), origin: 'ai' }; parts.push(o.summary)
  }
  let extra: Op[] = [], mSum: { summary: string; ops: number } | null = null, pdOut: { track: string; chars: number } | null = null
  if (music.length || pd) {
    const d = now.document
    let m = d.music
    if (music.length) {
      // CM-SEQ-LINK-01: 빈 시퀀서에 트랙이 처음 들어올 때만 박·음·대역도 같은 한 칸에(seqLinkMusic — 첫 짓기 끝 잇기와 같은 함수 · 독립 검토: 이미 트랙이 있으면 사람이 끊은 연결을 되살리지 않게 잇지 않음)
      try { const r = musicTxOps(d, music); extra = r.ops; m = r.music; mSum = { summary: r.summary, ops: music.length }; parts.push(`시퀀서: ${r.summary}`); const l = d.music?.tracks.length ? null : seqLinkMusic(m); if (l) { m = l.music; extra = [{ type: 'music.set', args: { music: m } }, ...extra.slice(1)]; parts.push(`시퀀서 → ${[...new Set(l.added.map((a) => a.split(':')[0]))].join('·')} 잇기`) } } catch (e) { return { ok: false, error: `시퀀서 후보: ${e instanceof Error ? e.message : String(e)}` } }
    }
    if (pd) {
      const w = withPdCandidate(musicOrEmpty({ music: m, timeline: d.timeline }), pd)
      if ('error' in w) return { ok: false, error: w.error }
      const set: Op = { type: 'music.set', args: { music: w.music } }
      extra = extra.length ? [set, ...extra.slice(1)] : [set]
      pdOut = { track: w.track, chars: pd.patch.length }; parts.push(`앱 안 Pd 패치(${pd.patch.length}자)`)
    }
  }
  const tx = { ...base, ops: [...base.ops, ...extra] }
  if (extra.length) { const dry = executeTransaction(now, tx); if (!dry.ok) return { ok: false, error: `작품 명령이 거절(작품 그대로): ${dry.error.message}` } }
  return { ok: true, tx, summary: parts.join(' · '), graphOps, aliases: ex.aliases, music: mSum, pd: pdOut }
}

export async function answerCm(q: CmAsk): Promise<Answer> {
  if (!store) return { ok: false, error: 'Code Mode가 쓸 작품이 없어요' }
  const now = store.getCommittedState()
  if (q.op === 'cm-revision') return { ok: true, text: JSON.stringify({ revision: String(now.revision) }) }
  const steps = Array.isArray(q.steps) ? q.steps.slice(0, 64) : []
  // FX-03: 큰 작품도 온전한 JSON(ai-read-fit — 첫 짓기 둘레 규칙) · revision·후보는 늘 실음 · focus·hops = 범위 읽기
  if (q.op === 'cm-read') return { ok: true, text: readWorkText(describeGraph(now.document), describeMusic(now.document.music, musicBeatsPerBar(now.document)), { revision: String(now.revision), staged: steps, ...(Array.isArray(q.music) && q.music.length ? { stagedMusic: q.music.length } : {}), ...(q.pd ? { stagedPd: { chars: q.pd.patch.length } } : {}) }, readRange(q)) }
  if (q.op === 'cm-preview') {
    const b = build(q)
    if (!b.ok) return { ok: false, error: b.error }
    return { ok: true, text: JSON.stringify({ summary: b.summary, ops: brief(b.graphOps), revision: String(now.revision), ...(b.aliases.length ? { aliases: b.aliases } : {}), ...(b.music ? { music: b.music } : {}), ...(b.pd ? { pd: b.pd } : {}) }) }
  }
  if (q.op === 'cm-commit') {
    if (q.baseRevision != null && String(now.revision) !== String(q.baseRevision) && !onlyCmSince(String(q.baseRevision), String(now.revision))) return { ok: false, error: `stale-revision: 작품이 이 run이 본 뒤에 바뀌었어요(${q.baseRevision} → ${now.revision}) — 덮지 않음` }
    const label = (q.label || 'Code Mode').slice(0, 120)
    let doc
    if (steps.length || (Array.isArray(q.music) && q.music.length) || q.pd) {
      const b = build(q)
      if (!b.ok) return { ok: false, error: `안 넣었어요(작품 그대로): ${b.error}` }
      doc = { ...b.tx, label: `${label} · ${b.summary}`.slice(0, 200), origin: 'ai' as const }
    }
    const extStep: GroupStep[] = q.ext && typeof q.ext.runId === 'string' ? [{ id: 'cm-ext', engine: 'cm-ext', label: `Max·TD(Code Mode) ${[...(q.ext.max || []), ...(q.ext.td || [])].length}개`, where: { runId: q.ext.runId }, before: 'absent', after: 'present' }] : []
    const extra: GroupStep[] = [...extStep, ...(q.blender ? [{ id: 'cm-blender', engine: 'cm-blender' as const, label: '앱 안 Blender(Code Mode)', where: { entry: q.blender.entry, ...(Number.isInteger(q.blender.pin) ? { pin: q.blender.pin } : {}) }, before: q.blender.before, after: q.blender.after }] : [])]
    if (!doc && !extra.length) return { ok: true, text: '채택할 것이 없어요' }
    const r = await runGrouped(store, { label, sets: [], extra, ...(doc ? { doc } : {}) })
    // 독립 검토(12-04): 고리는 작품 걸음이 **실제로 들어간 history 칸**의 전/후 판으로만 — 외부 걸음(Blender·Max/TD)을 기다리는 사이 사람 편집·다른 dispatch가 끼어도 그것을 고리에 넣지 않음
    const h = r.ok && doc ? store.getHistory().past.find((e) => e.transactionId === doc.id) : undefined
    if (h) { const c = chainOf(store); c.set(String(h.revisionBefore), String(h.revisionAfter)); if (c.size > 64) c.delete(c.keys().next().value!) }
    return r.ok ? { ok: true, text: r.text } : { ok: false, error: r.text }
  }
  return { ok: false, error: `모르는 Code Mode 질문: ${q.op}` }
}
