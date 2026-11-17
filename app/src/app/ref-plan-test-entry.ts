// 시험 전용 입구(REF-ATTACH-01 #111 갈래 C): 진짜 분석기 + 계획 경로를 rolldown IIFE로 묶어 진짜 Chromium에 싣는다 — 제품 화면에는 없음
import { analyzeRef } from '../loop/ref-analyze.ts'
import { parseDirectives, spansFor } from '../loop/ref-directives.ts'
import { refParse, refUseLines, labelsOf, type RefOutcome } from '../loop/ref-apply.ts'
import { fakePlanAnswerFor, pickUses, REF_PROMPT } from '../loop/ref-fixtures.ts'
import { planFromAI } from '../loop/ai-plan.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { applyProposal } from '../model/session.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import type { AnalyzedRef, RefAttachment } from '../loop/ref-evidence.ts'

type File = { b64: string; name: string; kind: RefAttachment['kind']; mime: string; format?: RefAttachment['format'] }
/** 같은 프롬프트로: 파일 → 진짜 분석 → 지시 → (가짜 AI가 근거 id만 고름) → 앱이 값·식을 넣은 초안 → 채택 → 편집 → Undo → 저장·다시 열기 */
async function draft(files: File[], prompt = REF_PROMPT) {
  const ord: Record<string, number> = {}
  const atts: RefAttachment[] = files.map((f) => ({ id: `${f.kind}-${(ord[f.kind] = (ord[f.kind] ?? 0) + 1)}`, kind: f.kind, name: f.name, bytes: 0, mime: f.mime, ordinal: ord[f.kind]!, ...(f.format ? { format: f.format } : {}) })).map((a, i) => ({ ...a, bytes: atob(files[i]!.b64).length }))
  const spans = spansFor(prompt, atts)
  const refs: AnalyzedRef[] = []
  for (const [i, f] of files.entries()) {
    const bytes = Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0)), a = atts[i]!
    refs.push({ attachment: a, status: await analyzeRef(new Blob([bytes], { type: f.mime }), a, new AbortController().signal, { spans: spans.get(a.id) ?? [] }) })
  }
  const directives = parseDirectives(prompt, atts)
  const uses = pickUses(refs, directives)
  const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState()
  let n = 0
  const out = refParse({ refs, directives }, planFromAI)(fakePlanAnswerFor(uses), base, () => `id${++n}`) as RefOutcome
  if (!out.ok) return { ok: false as const, problems: out.problems, uses, directives }
  const lines = refUseLines(out.refUses ?? [], refs, labelsOf(out.ops, base))
  const applied = applyProposal(store, out.proposal)
  const doc = store.getCommittedState().document
  const nodes = Object.values(doc.composition.nodes).map((x) => ({ id: x.id, label: x.label, params: Object.fromEntries(x.params.map((p) => [p.id, p.base])), code: x.code?.source ?? null, tags: x.tags ?? [] }))
  const edges = Object.values(doc.composition.edges).map((e) => `${e.source.nodeId}.${e.source.portId}->${e.target.nodeId}.${e.target.portId}`).sort()
  // 직접 편집 → Undo → 저장·다시 열기
  const sim = nodes.find((x) => 'hue' in x.params)!
  const before = sim.params.hue
  store.dispatch({ id: 'edit-hue', label: '사람이 색 고침', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: sim.id, paramId: 'hue', base: 123 } }] })
  const edited = store.getCommittedState().document.composition.nodes[sim.id]!.params.find((p) => p.id === 'hue')!.base
  store.undo()
  const undone = store.getCommittedState().document.composition.nodes[sim.id]!.params.find((p) => p.id === 'hue')!.base
  const reopened = parseProject(serializeProject(store.getCommittedState().document))
  const reNode = reopened.ok ? reopened.document.composition.nodes[sim.id] : null
  return { ok: true as const, applied: applied.status, lines, uses, nodes, edges, edit: { before, edited, undone, reopenedHue: (reNode?.params.find((q: { id: string }) => q.id === 'hue') as { base: number } | undefined)?.base ?? null, reopenedTags: reNode?.tags ?? [] }, refs: refs.map((r) => ({ id: r.attachment.id, state: r.status.state })), analyzed: refs }
}
;(globalThis as { __refPlan?: unknown }).__refPlan = { draft }
