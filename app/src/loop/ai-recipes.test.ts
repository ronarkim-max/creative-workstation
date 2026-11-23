/** SPEED-SLIM-01 시작 조각: 빈 작품에서 앱 검사(planFromAI)를 그대로 통과하고 Result의 소리·그림 둘 다에 닿는다. 등급: unit. */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from './templates.ts'
import { planFromAI } from './ai-plan.ts'
import { RECIPE_NAMES, recipeSteps } from './ai-recipes.ts'

describe('SPEED-SLIM-01 시작 조각(app_recipe)', () => {
  for (const name of RECIPE_NAMES) it(`${name}: 검사 통과 · Result.audio·image에 닿음`, () => {
    const s = createDocumentStore(aiCanvasProject())
    const o = planFromAI(JSON.stringify({ summary: name, steps: recipeSteps(name) }), s.getCommittedState())
    expect(o.ok, o.ok ? '' : o.problems.join(' / ')).toBe(true)
    if (!o.ok) return
    const targets = o.ops.filter((x) => x.type === 'edge.connect').map((x) => { const t = (x.args as { edge: { target: { nodeId: string; portId: string } } }).edge.target; return `${t.nodeId}.${t.portId}` })
    expect(targets).toContain('node-result.audio'); expect(targets).toContain('node-result.image')
    expect(s.dispatch(o.proposal.transaction).ok).toBe(true)
  })
  it('사람·AI가 준 식으로 바꿀 수 있고, 모르는 이름은 없음', () => {
    const st = recipeSteps('picture-voice', { picture: 'u * v' }) as { code?: string }[]
    expect(st.some((x) => x.code === 'u * v')).toBe(true)
    expect(recipeSteps('nope')).toBeNull()
  })
})

import appTools from '../../../desktop/ai-mcp-app.cjs?raw'
import { answerWork, beginLiveWork, endLiveWork } from '../app/ai-live-work.ts'
describe('SPEED-SLIM-01 시작 조각 — 데스크톱 도구와 화면이 같은 이름 · 화면이 한 칸으로 넣음', () => {
  it('데스크톱 app_recipe의 이름 목록 = 화면의 이름 목록', () => {
    const m = /const RECIPES = Object\.freeze\((\[[^\]]*\])\)/.exec(appTools)
    expect(m).not.toBeNull(); expect(JSON.parse(m![1]!.replace(/'/g, '"'))).toEqual(RECIPE_NAMES)
  })
  it('answerWork recipe → 같은 검사로 넣고 실행 취소 한 칸 · 모르는 이름은 작품 그대로', () => {
    const s = createDocumentStore(aiCanvasProject()), n0 = s.getSnapshot().document.composition.nodeOrder.length
    beginLiveWork(s, null)
    expect(answerWork({ op: 'recipe', name: 'nope' })).toMatchObject({ ok: false })
    const r = answerWork({ op: 'recipe', name: 'form-breath', params: { law: '0.5 + 0.5 * sin(t)' } })
    expect(r.ok, r.error).toBe(true); expect(r.text).toMatch(/새 노드 id/)
    expect(s.getSnapshot().document.composition.nodeOrder.length).toBe(n0 + 4)
    s.undo(); expect(s.getSnapshot().document.composition.nodeOrder.length).toBe(n0)
    endLiveWork()
  })
})
