/**
 * CODE-MODE-HYBRID-01 CM-03 — 화면 쪽 Code Mode 쓰기 답(데스크톱 cm-run-tx.cjs가 app-work 질문 'cm-*'로 묻는다).
 * 작품의 정본은 화면 문서 저장소 — 데스크톱은 작품을 갖지 않는다(LIVE-BUILD-01과 같은 꼴). 새 그래프·새 Undo를 만들지 않는다:
 *  - cm-revision: 작품 committed revision(run baseline · 쓰기 전 stale 검사)
 *  - cm-read:     작품 그래프 그대로(describeGraph) + 이 run 후보 단계
 *  - cm-preview:  후보 단계를 같은 검사(planFromAI)로 지금 작품 위에 **돌려 보기만**(작품 그대로) → 요약 + 값 바꾸기 전/후(diff)
 *  - cm-commit:   revision이 baseline 그대로일 때만(사람이 그새 고쳤으면 stale — 덮지 않음) planFromAI → 작품 명령 한 칸(origin 'ai')
 *                 + Blender 걸음('cm-blender', cm-blender-port.ts)을 runGrouped 묶음 하나 = **실행 취소 한 칸**(Ctrl+Z 한 번에 둘 다).
 * 첫 짓기 세션(ai-live-work)과 따로 — Code Mode는 대화·요청 어디서든 그 작품(setCmStore)에.
 */
import type { DocumentStore } from '../model/history.ts'
import type { Op } from '../model/commands.ts'
import { describeGraph, planFromAI } from '../loop/ai-plan.ts'
import type { GroupStep } from '../loop/external-group.ts'
import { runGrouped } from './undo-group.ts'

let store: DocumentStore | null = null
/** Code Mode가 쓸 작품(AI 부름을 시작한 쪽이 넣음 · null = 끔) */
export function setCmStore(s: DocumentStore | null): void { store = s }

export interface CmAsk { op: string; steps?: unknown[]; baseRevision?: string | null; label?: string; runId?: string; blender?: { entry: number; before: string; after: string; /** CMO-BTX: run 체크포인트(있으면 Ctrl+Z가 이것으로 run 시작 장면에) */ pin?: number } | null; /** CMO-CAPS: 이 run이 Max·TD에 더한 것(채택하면 Ctrl+Z 한 칸 — 화면은 runId만 보냄) */ ext?: { runId: string; max: string[]; td: string[] } | null }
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

export async function answerCm(q: CmAsk): Promise<Answer> {
  if (!store) return { ok: false, error: 'Code Mode가 쓸 작품이 없어요' }
  const now = store.getCommittedState()
  if (q.op === 'cm-revision') return { ok: true, text: JSON.stringify({ revision: String(now.revision) }) }
  const steps = Array.isArray(q.steps) ? q.steps.slice(0, 64) : []
  if (q.op === 'cm-read') return { ok: true, text: JSON.stringify({ ...describeGraph(now.document), revision: String(now.revision), staged: steps }).slice(0, 150_000) }
  if (q.op === 'cm-preview') {
    if (!steps.length) return { ok: false, error: 'steps가 비었어요' }
    const o = plan(steps)
    if (!o.ok) return { ok: false, error: fail(o) }
    return { ok: true, text: JSON.stringify({ summary: o.summary, ops: brief(o.ops), revision: String(now.revision) }) }
  }
  if (q.op === 'cm-commit') {
    if (q.baseRevision != null && String(now.revision) !== String(q.baseRevision)) return { ok: false, error: `stale-revision: 작품이 이 run이 본 뒤에 바뀌었어요(${q.baseRevision} → ${now.revision}) — 덮지 않음` }
    const label = (q.label || 'Code Mode').slice(0, 120)
    let doc
    if (steps.length) {
      const o = plan(steps)
      if (!o.ok) return { ok: false, error: `안 넣었어요(작품 그대로): ${fail(o)}` }
      doc = { ...structuredClone(o.proposal.transaction), label: `${label} · ${o.summary}`, origin: 'ai' as const }
    }
    const extStep: GroupStep[] = q.ext && typeof q.ext.runId === 'string' ? [{ id: 'cm-ext', engine: 'cm-ext', label: `Max·TD(Code Mode) ${[...(q.ext.max || []), ...(q.ext.td || [])].length}개`, where: { runId: q.ext.runId }, before: 'absent', after: 'present' }] : []
    const extra: GroupStep[] = [...extStep, ...(q.blender ? [{ id: 'cm-blender', engine: 'cm-blender' as const, label: '앱 안 Blender(Code Mode)', where: { entry: q.blender.entry, ...(Number.isInteger(q.blender.pin) ? { pin: q.blender.pin } : {}) }, before: q.blender.before, after: q.blender.after }] : [])]
    if (!doc && !extra.length) return { ok: true, text: '채택할 것이 없어요' }
    const r = await runGrouped(store, { label, sets: [], extra, ...(doc ? { doc } : {}) })
    return r.ok ? { ok: true, text: r.text } : { ok: false, error: r.text }
  }
  return { ok: false, error: `모르는 Code Mode 질문: ${q.op}` }
}
