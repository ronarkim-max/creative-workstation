import { describe, expect, it } from 'vitest'
import { ESCALATE_BELOW, LAYA_LABELS, route, ruleRoute, TOOL_OF, USES_LLM, type LayaProvider, type TaskType } from './ai-router.ts'
import { ROUTER_TASKS } from './ai-router-tasks.ts'
import { MATERIAL_MODELS } from './ai-materials.ts'

const acc = (set: 'dev' | 'held') => { const t = ROUTER_TASKS.filter((x) => x.set === set); return t.filter((x) => ruleRoute(x.text, { canRoute: true }).type === x.want).length / t.length }

describe('AI-ROUTER-01 LLM 아닌 라우터(규칙 — Laya 아님)', () => {
  it('정해진 유형마다 도구가 하나 · 열린 창작은 LLM 구조·식 도구 · 비LLM 도구 둘(MAP-Elites·DDSP)', () => {
    expect(TOOL_OF.open).toBe('llm-plan')
    expect(USES_LLM[TOOL_OF.explore]).toBe(false); expect(USES_LLM[TOOL_OF.resynth]).toBe(false)
    expect(new Set(LAYA_LABELS.map((l) => l.id)).size).toBe(7)
  })

  it('결정적 · 답에 router: rules 가 붙음(화면에 "Laya 아님")', () => {
    const a = ruleRoute('베이스를 조금 더 어둡게'), b = ruleRoute('베이스를 조금 더 어둡게')
    expect(a).toEqual(b); expect(a.router).toBe('rules')
  })

  it('단서 없음·애매함 → 열린 창작(LLM)으로 넘김(고르지 못하면 라우터가 정하지 않음)', () => {
    const r = ruleRoute('음…')
    expect(r.type).toBe('open'); expect(r.escalated).toBe(true); expect(r.tool).toBe('llm-plan')
    expect(ESCALATE_BELOW).toBeGreaterThan(0)
  })

  it('TD·Blender가 없으면 잇기 대신 구조(앱 안)로', () => {
    expect(ruleRoute('TD 채널로 블렌더 크기 이어줘', { canRoute: true }).type).toBe('route')
    expect(ruleRoute('TD 채널로 블렌더 크기 이어줘', { canRoute: false }).type).not.toBe('route')
  })

  it('과제 묶음 정확도(dev·held 따로 — held는 규칙을 다 쓴 뒤 쓴 문장): 측정값을 문서에 · 바닥선 held ≥ 0.6', () => {
    const d = acc('dev'), h = acc('held')
    expect(d).toBeGreaterThanOrEqual(0.85) // 규칙을 보며 쓴 묶음이라 높아야 정상(과적합 위험 — 이 수로 성능을 주장하지 않음)
    expect(h).toBeGreaterThanOrEqual(0.6)
  })

  it('Laya가 있으면 Laya 답 · 꺼짐·목록 밖·오류면 규칙 라우터로 넘어가며 이유를 남김', async () => {
    const ok: LayaProvider = { classify: async () => ({ status: 'ok', id: 'explore', score: 0.9, model: 'laya-test' }) }
    const r1 = await route('아무 글', {}, ok)
    expect(r1.router).toBe('laya'); expect(r1.type).toBe('explore'); expect(r1.tool).toBe('map-elites')
    const low: LayaProvider = { classify: async () => ({ status: 'ok', id: 'tune', score: 0.2, model: 'laya-test' }) }
    expect((await route('x', {}, low)).type).toBe('open')
    const off: LayaProvider = { classify: async () => ({ status: 'off', note: 'not running' }) }
    const r2 = await route('더 밝게', {}, off)
    expect(r2.router).toBe('rules'); expect(r2.fallbackNote).toMatch(/Laya 꺼짐/)
    const weird: LayaProvider = { classify: async () => ({ status: 'ok', id: 'rm -rf', score: 1, model: 'x' }) }
    expect((await route('더 밝게', {}, weird)).fallbackNote).toMatch(/목록 밖/)
    const boom: LayaProvider = { classify: async () => { throw new Error('boom') } }
    expect((await route('더 밝게', {}, boom)).fallbackNote).toMatch(/Laya 오류/)
  })

  it('LAYA-HYBRID-01: 규칙이 확신하면 규칙(Laya는 나란히 alt) · 규칙이 애매할 때만 Laya가 고름', async () => {
    const lay: LayaProvider = { classify: async () => ({ status: 'ok', id: 'explore', score: 0.9, model: 'laya-test' }) }
    const sure = await route('더 밝게', {}, lay) // 규칙이 확신하는 글
    expect(ruleRoute('더 밝게').escalated).toBe(false)
    expect(sure.router).toBe('rules'); expect(sure.type).toBe('tune')
    expect(sure.alt).toMatchObject({ router: 'laya', type: 'explore', confidence: 0.9 })
    const vague = await route('아무 글', {}, lay) // 규칙 단서 없음
    expect(ruleRoute('아무 글').escalated).toBe(true)
    expect(vague.router).toBe('laya'); expect(vague.type).toBe('explore'); expect(vague.alt).toMatchObject({ router: 'rules', type: 'open' })
  })

  it('재료 모델은 모두 "설치 전 · 결과만" — 구조라고 하지 않음', () => {
    expect(MATERIAL_MODELS.map((m) => m.id).sort()).toEqual(['ace-step', 'audiosep', 'rave', 'sam3', 'vggt'])
    for (const m of MATERIAL_MODELS) { expect(m.status).toBe('not-installed'); expect(m.notStructure.length).toBeGreaterThan(5) }
    const t: TaskType = ruleRoute('ACE-Step으로 곡 생성').type
    expect(t).toBe('material')
  })
})
