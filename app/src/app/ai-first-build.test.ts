/** AI-BUILD-SHOW-01 첫 짓기 바로 띄우기 — 검사 통과한 답만 작품에(실행 취소 한 칸) · 멈추면 마지막 통과 답 · 없으면 그대로. 등급: unit. */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { planFromAI, type PlanOutcome, type RepairResult } from '../loop/ai-plan.ts'
import { aiBuild } from './ai-build-progress.ts'
import { buildAILabel, firstBuildApply } from './ai-first-build.ts'
import { answerWork, beginLiveWork, endLiveWork } from './ai-live-work.ts'

const ANSWER = JSON.stringify({ summary: 'x', steps: [{ add: 'expr-voice', as: 'hum', label: '숨', code: '0.2 * sin(2 * pi * 90 * t)' }, { connect: { from: '$hum.out', to: 'node-result.audio' } }] })
const nodes = (s: ReturnType<typeof createDocumentStore>) => s.getSnapshot().document.composition.nodeOrder.length
let n = 0
const ids = () => `id-${++n}`
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('AI-BUILD-SHOW-01 firstBuildApply', () => {
  it('AI 이름: Claude · GPT · 로컬(모델 이름) · 모르면 AI', () => {
    expect([buildAILabel('cli:claude'), buildAILabel('cli:codex'), buildAILabel('qwen3:4b-instruct'), buildAILabel(null)]).toEqual(['Claude', 'GPT', '로컬 AI(qwen3:4b-instruct)', 'AI'])
  })
  it('검사 통과한 답 → 검토 없이 작품에 · 실행 취소 한 번이면 처음(빈 작품)과 같음', () => {
    const store = createDocumentStore(aiCanvasProject()), before = JSON.stringify(store.getSnapshot().document)
    const o = planFromAI(ANSWER, store.getCommittedState(), ids)
    expect(o.ok).toBe(true)
    const r: RepairResult = { outcome: o, attempts: [{ n: 1, answer: ANSWER, problems: [], failures: [] }], calls: 1, stop: 'accepted' }
    firstBuildApply({ store, r, lastOk: null, stopped: false, model: 'cli:claude', ms: 10, runId: null, setNotice: () => undefined })
    const s = aiBuild.get()
    expect(s.status).toBe('applied'); expect(nodes(store)).toBeGreaterThan(1)
    if (s.status === 'applied') expect(s.revision).toBe(store.getSnapshot().committedRevision)
    store.undo()
    expect(JSON.stringify(store.getSnapshot().document)).toBe(before)
  })
  it('검사 실패 → 넣지 않고 이유 · 멈췄고 통과한 답이 있으면 그 답을 넣음', async () => {
    const store = createDocumentStore(aiCanvasProject()), count = nodes(store)
    const bad: PlanOutcome = { ok: false, problems: ['지어낸 포트'], failures: [] }
    firstBuildApply({ store, r: { outcome: bad, attempts: [], calls: 2, stop: 'no-progress' }, lastOk: null, stopped: false, model: null, ms: 1, runId: null, setNotice: () => undefined })
    await tick() // KEEP-BUILT-01: 지은 것이 있나 데스크톱 기록을 읽은 뒤 정함
    expect(aiBuild.get()).toMatchObject({ status: 'failed', reason: '지어낸 포트' }); expect(nodes(store)).toBe(count)
    const ok = planFromAI(ANSWER, store.getCommittedState(), ids)
    firstBuildApply({ store, r: { outcome: bad, attempts: [], calls: 2, stop: 'model-error' as RepairResult['stop'] }, lastOk: ok.ok ? ok : null, stopped: true, model: 'cli:claude', ms: 1, runId: null, setNotice: () => undefined })
    expect(aiBuild.get()).toMatchObject({ status: 'applied', stopped: true }); expect(nodes(store)).toBeGreaterThan(count)
  })
  it('KEEP-BUILT-01(사용자 11-21 14:30 "결과물이 나와야 된다고"): 시간 초과로 답이 없어도 짓는 동안 넣은 노드가 있으면 실패가 아니라 결과로 · 실행 취소로 되돌림', async () => {
    const store = createDocumentStore(aiCanvasProject()), count = nodes(store)
    const end = beginLiveWork(store, null)
    expect(answerWork({ op: 'apply', steps: JSON.parse(ANSWER).steps })).toMatchObject({ ok: true })
    end() // 짓기가 끝난 뒤(시간 초과)에 판단해도 지은 것을 앎
    const late: PlanOutcome = { ok: false, problems: ['Claude가 298초 안에 답하지 않았어요'], failures: [] }
    firstBuildApply({ store, r: { outcome: late, attempts: [], calls: 1, stop: 'model-error' as RepairResult['stop'] }, lastOk: null, stopped: false, model: 'cli:claude', ms: 300000, runId: null, setNotice: () => undefined })
    await tick()
    const s = aiBuild.get()
    expect(s).toMatchObject({ status: 'applied' })
    if (s.status === 'applied') { expect(s.summary).toContain('시간이 다 된 때까지 지은 것: 앱 안 노드 1개 · 연결 1개'); expect(s.problems[0]).toContain('298초') }
    expect(nodes(store)).toBe(count + 1)
    store.undo(); expect(nodes(store)).toBe(count)
    endLiveWork()
  })
  it('KEEP-BUILT-01: 아무것도 못 지었으면 그대로 실패', async () => {
    const store = createDocumentStore(aiCanvasProject())
    beginLiveWork(store, null)(); // 새 첫 짓기 — 지은 것 없음
    firstBuildApply({ store, r: { outcome: { ok: false, problems: ['시간 초과'], failures: [] }, attempts: [], calls: 1, stop: 'model-error' as RepairResult['stop'] }, lastOk: null, stopped: false, model: 'cli:claude', ms: 1, runId: null, setNotice: () => undefined })
    await tick()
    expect(aiBuild.get()).toMatchObject({ status: 'failed', reason: '시간 초과' })
  })
})
