/**
 * FX-03(SURVEY_B_G D1 · 사용자 11-26 13:3x "모두 코드로"): 큰 작품에서 app_read_work(첫 짓기 'read')·Code Mode 'cm-read'가
 * 150,000자에서 표시 없이 잘린 JSON을 주던 것 — 이제 늘 온전한 JSON + 무엇을 뺐는지 표시(ai-graph-fit 둘레 규칙 재사용) · 범위 읽기(focus·hops).
 * 등급: unit(진짜 문서 저장소·진짜 describeGraph·진짜 answerWork/answerCm).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { answerWork, beginLiveWork, endLiveWork } from './ai-live-work.ts'
import { answerCm, setCmStore } from './cm-work.ts'
import { describeGraph } from '../loop/ai-plan.ts'

afterEach(() => { endLiveWork(); setCmStore(null) })

const LONG = Array.from({ length: 40 }, (_, i) => `0.001 * sin(${i + 1} * t)`).join(' + ')
/** 식이 긴 노드 수백 개(첫 것만 Result에 이음 — 사슬) */
function bigStore(n = 192) {
  const store = createDocumentStore(aiCanvasProject())
  beginLiveWork(store, null)
  for (let k = 0; k < n; k += 64) {
    const steps = Array.from({ length: Math.min(64, n - k) }, (_, i) => ({ add: 'expr-voice', as: `v${k + i}`, label: `긴 소리 ${k + i}`, code: LONG }))
    const r = answerWork({ op: 'apply', steps })
    expect(r.ok, r.error).toBe(true)
  }
  return store
}

describe('FX-03 큰 작품 읽기 — 깨진 JSON 없음 · 뺀 것을 말함', () => {
  it('첫 짓기 read: 150,000자를 넘는 작품도 JSON.parse가 되고 omitted 표시가 있음 · 결과 둘레는 전문', () => {
    const store = bigStore()
    const all = describeGraph(store.getCommittedState().document).nodes.length
    const r = answerWork({ op: 'read' })
    expect(r.ok).toBe(true)
    expect(r.text!.length).toBeLessThanOrEqual(150_000)
    const j = JSON.parse(r.text!)
    expect(j.omitted?.note).toMatch(/지어내지/)
    expect(j.nodes.length + j.omitted.nodes).toBe(all)
    expect(j.nodes.some((x: { kind: string }) => x.kind === 'output')).toBe(true)
    expect(j.sequencer === null || typeof j.sequencer === 'object').toBe(true)
    expect(j.partial?.how).toMatch(/focus/)
  })
  it('범위 읽기: focus(노드 id)+hops → 그 둘레만 전문 · 나머지는 이름·종류 · 작아도 범위대로', () => {
    const store = bigStore(64)
    const ids = store.getCommittedState().document.composition.nodeOrder
    const pick = ids[ids.length - 1]!
    const r = answerWork({ op: 'read', focus: [pick], hops: 0 })
    const j = JSON.parse(r.text!)
    expect(j.nodes.map((x: { id: string }) => x.id)).toEqual([pick])
    expect(j.nodes[0].code).toBe(LONG)
    expect(j.omitted.list.length).toBeGreaterThan(10)
    expect(j.omitted.note).toMatch(/범위/)
  })
  it('작은 작품은 그대로(전처럼 전부 · 표시 없음)', () => {
    const store = createDocumentStore(aiCanvasProject()); beginLiveWork(store, null)
    const j = JSON.parse(answerWork({ op: 'read' }).text!)
    expect(j.omitted).toBeUndefined(); expect(j.partial).toBeUndefined()
    expect(j.nodes.length).toBe(describeGraph(store.getCommittedState().document).nodes.length)
  })
  it('Code Mode cm-read: 같은 규칙 — 온전한 JSON · revision·staged는 늘 남음', async () => {
    const store = bigStore(); setCmStore(store)
    const a = await answerCm({ op: 'cm-read', steps: [{ add: 'expr', as: 'x', code: 't' }] })
    expect(a.ok).toBe(true)
    expect(a.text!.length).toBeLessThanOrEqual(150_000)
    const j = JSON.parse(a.text!)
    expect(j.revision).toBe(String(store.getCommittedState().revision))
    expect(j.staged).toHaveLength(1)
    expect(j.omitted?.note).toBeTruthy()
  })
})
