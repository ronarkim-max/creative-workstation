/**
 * 오늘 프로토타입(사용자 2026-11-08 "실질적으로 결과물을 만들 수 있는 상태"): 빈 작품(Result만)에서 AI가 노드 목록으로 처음부터 짓기.
 * AI 답 모양 그대로 → 실제 실행되는 작품(소리·3D가 실제 출력) · 모든 결과가 그 구조에서 나옴 · 실행 취소 한 칸.
 */
import { describe, expect, it } from 'vitest'
import { aiCanvasProject, isCatalogKind } from './templates.ts'
import { planFromAI } from './ai-plan.ts'
import { validateProject } from '../model/validate.ts'
import { analyzeExecution } from '../model/execution.ts'
import { runOutputs } from './ai-observe.ts'
import { createDocumentStore } from '../model/history.ts'
import { serializeProject } from '../model/session.ts'
import { applyProposal } from '../model/session.ts'

describe('빈 작품에서 AI가 짓기', () => {
  it('빈 작품은 Result 하나 · 올바른 작품 · 3D 형태도 고를 수 있는 목록', () => {
    const p = aiCanvasProject()
    expect(p.composition.nodeOrder.map((id) => p.composition.nodes[id]!.kind)).toEqual(['output'])
    expect(validateProject(p)).toEqual([])
    expect(isCatalogKind('form3d')).toBe(true)
  })
  it('AI 답(바람 → 입자 → 3D, 입자 정렬도 → 식 소리) → 실행되는 작품 · 소리와 3D가 실제로 나옴 · 적용 실행 취소 한 칸', () => {
    const p = aiCanvasProject(), store = createDocumentStore(p), out = p.composition.nodeOrder[0]!
    let n = 0
    const answer = JSON.stringify({ summary: '모일수록 표면이 떨리고 소리가 낮아짐', steps: [
      { add: 'source', as: 'wind' }, { add: 'sim', as: 'swarm' }, { add: 'form3d', as: 'skin' },
      { add: 'expr', as: 'low', label: '모일수록 낮게', code: '220 - 120 * x' }, { add: 'expr-voice', as: 'voice' },
      { connect: { from: '$wind.out', to: '$swarm.force' } },
      { connect: { from: '$swarm.out', to: '$skin.field' } },
      { connect: { from: '$swarm.coherence', to: '$skin.pulse' } },
      { connect: { from: '$skin.out', to: `${out}.image` } },
      { connect: { from: '$swarm.coherence', to: '$low.in' } },
      { connect: { from: '$low.out', to: '$voice.in' } },
      { connect: { from: '$voice.out', to: `${out}.audio` } },
    ] })
    const r = planFromAI(answer, store.getCommittedState(), () => `ai-${++n}`)
    if (!r.ok) throw new Error(r.problems.join(' / '))
    expect(applyProposal(store, r.proposal).status).toBe('applied')
    const doc = store.getSnapshot().document
    const ex = analyzeExecution(doc.composition)
    expect(ex.ok && ex.executable).toBe(true)
    const o = runOutputs(doc, 3).outputs
    expect(o.length).toBeGreaterThan(0)
    expect(o.some((x) => x.values.some((v) => v !== o.find((y) => y === x)!.values[0]))).toBe(true) // 실제로 변함
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p))
  })
})
