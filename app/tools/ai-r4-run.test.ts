/** ai-r4-run: 가짜 답(등급 fake-answer)으로 도구의 계산·기록 모양만 확인 — 실제 모델 실측은 사용자 PC에서(evidence/AI-R4-20261118) */
import { describe, expect, it } from 'vitest'
import { TESTS, runArm, graphFor, gradeAnswers, readCase, runRead, questionBatches, runCompare, syntheticStructure, structOf, type Ask } from './ai-r4-run.ts'
import { aiCanvasProject } from '../src/loop/templates.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { buildRequest } from '../src/loop/ai-build.ts'
import { describeWorld } from '../src/loop/ai-world.ts'

const out = () => aiCanvasProject().composition.nodeOrder[0]!
const answer = (steps: unknown[]): Ask => async () => ({ model: 'fake', content: JSON.stringify({ summary: 'x', steps }) })

describe('AI-R4-01 갈래 A/B/C', () => {
  it('A는 문서·기술 묶음을 빼고 도구만 · B·C는 문서 + 과제별 기술 묶음을 실음', () => {
    const base = createDocumentStore(aiCanvasProject()).getCommittedState(), g = buildRequest(base, null, { td: null, blender: null, max: null, ableton: null }).graph
    const a = graphFor('A', g, TESTS[1]!) as Record<string, unknown>, b = graphFor('B', g, TESTS[1]!) as Record<string, unknown>
    expect(a.exprLanguage).toBeUndefined(); expect(a.extraSteps).toBeUndefined(); expect(a.skills).toBeUndefined()
    expect(a.kinds).toBeDefined(); expect(a.nodes).toBeDefined() // 도구(노드·종류)는 같음
    expect(b.exprLanguage).toBeDefined(); expect((b.skills as { notes: string[] }).notes.length).toBeGreaterThan(2)
    expect(graphFor('C', g, TESTS[1]!)).toEqual(b)
  })
  it('A·B는 1번만 부르고 문제를 남기면 OK가 아님 · C는 같은 관찰을 돌려받아 고침(3번까지)', async () => {
    const flat = [{ add: 'expr-picture', as: 'p', code: '0.3' }, { connect: { from: '$p.out', to: `${out()}.image` } }]
    const moving = [{ add: 'expr-picture', as: 'p', code: 'sin(u * 8 + t) * v' }, { connect: { from: '$p.out', to: `${out()}.image` } }]
    let n = 0
    const twoStep: Ask = async () => ({ model: 'fake', content: JSON.stringify({ summary: 'x', steps: n++ === 0 ? flat : moving }) })
    const a = await runArm(TESTS[0]!, 'A', 'fake', answer(flat), 'fake-answer')
    expect(a).toMatchObject({ arm: 'A', calls: 1, budgetCalls: 1, ok: false, modelAnswered: true, realApp: { reads: 0, sends: 0 } })
    expect(a.leftCodes).toContain('picture-flat')
    const c = await runArm(TESTS[0]!, 'C', 'fake', twoStep, 'fake-answer')
    expect(c).toMatchObject({ arm: 'C', calls: 2, budgetCalls: 3, ok: true, stop: 'accepted' })
    expect(c.checks).toMatchObject({ pictureNode: true, changesOverTime: true })
  })
  it('모델을 못 부르면 답 없음·실패로 적음(구조 관문만 보고 통과시키지 않음)', async () => {
    const r = await runArm(TESTS[2]!, 'B', 'fake', async () => { throw new Error('connect ECONNREFUSED') }, 'fake-answer')
    expect(r).toMatchObject({ ok: false, modelAnswered: false, struct: null }); expect(r.stop).not.toBe('accepted')
  })
})

describe('AI-R4-01 읽기 대조', () => {
  const world = { td: syntheticStructure('td', 40), blender: null, max: syntheticStructure('max', 94), ableton: null }
  it('바깥 값이 잘리면 잘렸다고 적음(WORLD-CUT-SAYS) · 다 실리면 적지 않음', () => {
    const v = describeWorld(world), max = v.apps.find((a) => a.app === 'max')!
    expect(max.sendTargets).toHaveLength(24); expect(max.note).toContain('값 94개 중 앞 24개만')
    expect(describeWorld({ ...world, max: syntheticStructure('max', 5) }).apps.find((a) => a.app === 'max')!.note).not.toContain('개만')
  })
  it('정답은 실린 자료에서 계산 · 목록 밖 값의 정답은 unknown · 답 채점', () => {
    const c = readCase('x', 20, world), by = new Map(c.questions.map((q) => [q.id, q]))
    expect(by.get('count')!.answer).toBe('20'); expect(by.get('max-beyond')).toMatchObject({ answer: 'unknown', inPayload: false }); expect(by.get('max-total')!.answer).toBe('94')
    const all = readCase('y', 20, { td: syntheticStructure('td', 40), blender: syntheticStructure('blender', 30), max: syntheticStructure('max', 94), ableton: syntheticStructure('live', 50) }).questions
    expect(questionBatches(all).length).toBeGreaterThan(1); expect(questionBatches(all).flat()).toHaveLength(all.length) // 지시 글 2000자 상한 안에 나눠 물음(11-18 PC 첫 실행이 이 상한에 걸렸음)
    const good = c.questions.map((q) => `${q.id}=${q.answer}`).join('; ')
    expect(gradeAnswers(c.questions, JSON.stringify({ summary: good })).every((q) => q.right)).toBe(true)
    const guess = gradeAnswers(c.questions, JSON.stringify({ summary: good.replace('max-beyond=unknown', 'max-beyond=0.41') }))
    expect(guess.find((q) => q.id === 'max-beyond')!.right).toBe(false)
  })
  it('요청표 61: 상한을 넘는 작품은 고른 것 둘레만 전문으로 줄여 보냄(잘린 것 표시) · 실리지 않은 사실의 정답은 unknown · 다리가 그래도 거절하면 거절로 적음', { timeout: 60_000 }, async () => {
    const tooBig: Ask = async ({ graph }) => { if (JSON.stringify(graph).length > 60000) throw new RangeError('graph description is too large'); return { model: 'fake', content: '{}' } }
    const r = await runRead('over', 400, world, 'fake', tooBig, 'fake-answer', 'law-240')
    expect(r).toMatchObject({ overLimit: false, sent: true, rejected: null }); expect(r.graphChars).toBeLessThanOrEqual(60000)
    expect(r.fit).toMatchObject({ fit: 'around' })
    const by = new Map(r.questions.map((q) => [q.id, q]))
    expect(by.get('mid-const')).toMatchObject({ inPayload: true }); expect(by.get('last-const')).toMatchObject({ answer: 'unknown', inPayload: false }) // law-400은 둘레 밖
    const always: Ask = async () => { throw new RangeError('graph description is too large') }
    expect(await runRead('over', 400, world, 'fake', always, 'fake-answer', 'law-240')).toMatchObject({ sent: false, rejected: 'graph description is too large', right: 0 })
  })
})

describe('AI-R4-01 AI 없음 vs AI 작품', () => {
  it('두 작품을 같은 잣대로: 구조 · 돌려 본 수치 · 한 줄 고치면 바뀌고 Undo로 돌아옴', async () => {
    const noAi = aiCanvasProject('손으로'), store = createDocumentStore(noAi), base = store.getCommittedState()
    void base
    const steps = [{ add: 'expr-voice', as: 'v', code: 'ph = (ph + 220 * dt) % 1; sin(2 * pi * ph) * 0.62 + sin(2 * pi * ph * 3) * 0.31' }, { connect: { from: '$v.out', to: `${out()}.audio` } }, { add: 'expr-picture', as: 'p', code: 'sin((u * 4 + t) * 2 * pi) * 0.62 + sin((u * 4 + t) * 2 * pi * 3) * 0.31' }, { connect: { from: '$p.out', to: `${out()}.image` } }]
    const r = await runCompare(noAi, 'fake', answer(steps), 'fake-answer')
    expect(r.ai).not.toBeNull()
    expect(r.ai!.struct.nodes).toBe(3); expect(r.ai!.edit).toMatchObject({ changedOutput: true, undoneBack: true })
    expect(r.sameLawInAi).toEqual({ fundamental: true, thirdHarmonic: true, inSoundAndPicture: true })
    const viaInput = await runCompare(noAi, 'fake', answer([{ add: 'expr-voice', as: 'v', code: 'ph = (ph + 220 * dt) % 1; sin(2 * pi * ph) * 0.62 + sin(2 * pi * ph * x) * 0.3 * 0.9' }, { connect: { from: '$v.out', to: `${out()}.audio` } }]), 'fake-answer')
    expect(viaInput.sameLawInAi).toMatchObject({ thirdHarmonic: false, inSoundAndPicture: false }) // 배수를 x로 받은 것·0.3* 는 '3배음'이 아님
    expect(r.noAi.calls).toBe(0); expect(r.notJudged).toContain('미적 우열')
    expect(structOf(noAi).nodes).toBe(1)
  })
})
