/**
 * AI-INTENT-01(사용자 11-18 22:57 "그냥 MOCK를 띄우잖아 … 빨리 수정해"): 첫 짓기는 시연용 노드를 못 쓰고,
 * 요청 부분 → 노드 대응표를 받아 실제로 돌려 봐서(같은 결과 바퀴 함수) 그렇게 움직이는지 확인한다. 안 맞으면 고쳐 묻는다.
 * 등급: unit(가짜 모델 답 · 실제 SimLive/식 소리 렌더로 관찰).
 */
import { describe, expect, it } from 'vitest'
import { aiCanvasProject } from './templates.ts'
import { createDocumentStore } from '../model/history.ts'
import { planFromAI, planWithRepair, describeGraph } from './ai-plan.ts'
import { observerFor } from './ai-observe.ts'
import { checkIntent, correlation, firstBuildGraph, intentObserver, intentParse, periodic, readIntent, varies, type IntentRow } from './ai-intent.ts'

const OUT = aiCanvasProject().composition.nodeOrder[0]!
const good = (intent: unknown = [
  { part: '느리게 숨 쉬는 3D 표면', by: ['$breath', '$skin'], behaves: 'periodic' },
  { part: '부풀 때마다 낮은 소리가 커지는', by: ['$voice'], behaves: 'follows', with: '$skin' },
]) => JSON.stringify({ summary: '숨 쉬는 표면 + 따라 커지는 낮은 소리', steps: [
  { add: 'expr', as: 'breath', label: '숨', code: '0.5 + 0.5 * sin(t * 1.6)' },
  { add: 'form3d', as: 'skin' }, { add: 'expr-voice', as: 'voice', code: 'x * sin(2 * pi * 70 * t)' },
  { connect: { from: '$breath.out', to: '$skin.pulse' } },
  { connect: { from: '$skin.out', to: `${OUT}.image` } },
  { connect: { from: '$breath.out', to: '$voice.in' } },
  { connect: { from: '$voice.out', to: `${OUT}.audio` } },
], intent })
// MOCK-REMOVE-01: 예전 시연용(MOCK) 궤도 입자 종류 'visual'은 목록에서 없어짐 → 쓰면 모르는 종류로 거절·고쳐 물음
const mocky = JSON.stringify({ summary: 'mock', steps: [
  { add: 'visual', as: 'dots' }, { add: 'form3d', as: 'skin' },
  { connect: { from: '$dots.out', to: `${OUT}.image` } },
], intent: [{ part: '3D 표면', by: ['$skin'], behaves: 'changes' }] })

describe('AI-INTENT-01 관찰 도구', () => {
  it('변함 · 주기 · 상관', () => {
    const sine = Array.from({ length: 48 }, (_, i) => Math.sin(i * 0.4)), flat = Array(48).fill(0.3), ramp = Array.from({ length: 48 }, (_, i) => i)
    expect(varies(flat)).toBe(false); expect(varies(sine)).toBe(true)
    expect(periodic(sine)).toBe(true); expect(periodic(ramp)).toBe(false); expect(periodic(flat)).toBe(false)
    expect(correlation(sine, sine.map((v) => 2 * v + 1))).toBeCloseTo(1, 5)
    expect(correlation(sine, sine.map((v) => -v))).toBeCloseTo(-1, 5)
  })
  it('반대로 따라가면 통과시키지 않고, 고쳐 물을 때 쓸 수 있게 "반대 방향"이라고 적음(PC 10판)', () => {
    const inv = good().replace("'x * sin(2 * pi * 70 * t)'".slice(1, -1), '(1 - x) * sin(2 * pi * 70 * t)')
    expect(inv).toContain('(1 - x)')
    const store = createDocumentStore(aiCanvasProject()); let n = 0
    const o = planFromAI(inv, store.getCommittedState(), () => `ai-${++n}`); if (!o.ok) throw new Error(o.problems.join(' / '))
    store.dispatch(o.proposal.transaction as never)
    const row = checkIntent(store.getSnapshot().document, readIntent(inv, o)!, 6)[1]!
    expect(row.ok).toBe(false); expect(row.why).toMatch(/반대 방향으로 따라가요/)
  })
  it('소리 높이만 따라 움직이는 사인파(세기는 그대로)도 따라 움직임으로 확인됨 — 세기만 보면 상관 0(PC 11판)', () => {
    const pitchy = good().replace("'x * sin(2 * pi * 70 * t)'".slice(1, -1), 'ph = (ph + (60 + 80 * x) * dt) % 1; sin(2 * pi * ph)')
    expect(pitchy).toContain('60 + 80 * x')
    const store = createDocumentStore(aiCanvasProject()); let n = 0
    const o = planFromAI(pitchy, store.getCommittedState(), () => `ai-${++n}`); if (!o.ok) throw new Error(o.problems.join(' / '))
    store.dispatch(o.proposal.transaction as never)
    const row = checkIntent(store.getSnapshot().document, readIntent(pitchy, o)!, 6)[1]!
    expect(row.ok).toBe(true); expect(row.why).toMatch(/상관/)
  })
  it('MOCK-REMOVE-01: AI 목록에 시연용(MOCK) 종류가 없고 MOCK 표시도 없음 · 잡음은 정해진 식(실제 계산)으로 남음', () => {
    const kinds = firstBuildGraph(describeGraph(aiCanvasProject())).kinds as { kind: string; label: string; mock?: string; markedMock?: boolean }[]
    expect(kinds.some((k) => k.kind === 'visual')).toBe(false) // 예전 Particle Motion(MOCK)
    expect(kinds.some((k) => k.mock !== undefined || k.markedMock !== undefined)).toBe(false)
    expect(kinds.find((k) => k.kind === 'source')?.label).toMatch(/정해진 식/)
    expect(kinds.some((k) => k.kind === 'audio')).toBe(true); expect(kinds.some((k) => k.kind === 'expr-voice')).toBe(true); expect(kinds.some((k) => k.kind === 'sim')).toBe(true)
    expect(JSON.stringify(kinds)).not.toMatch(/mock/i)
  })
})

describe('AI-INTENT-01 첫 짓기 반복', () => {
  const run = async (answers: string[]) => {
    const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState()
    let n = 0, i = 0, rows: IntentRow[] = []
    const feedbacks: (string | null)[] = []
    const r = await planWithRepair(async (fb) => { feedbacks.push(fb); return answers[Math.min(i++, answers.length - 1)]! }, base, 3, () => `ai-${++n}`,
      intentObserver(base, observerFor(base), (x) => { rows = x }), undefined, intentParse(planFromAI))
    return { r, rows, feedbacks }
  }
  it('없어진 시연용 종류로 답 → 거절하고 고쳐 물음 → 맞는 답은 통과 + 대응표 모두 확인됨', async () => {
    const { r, rows, feedbacks } = await run([mocky, good()])
    expect(r.attempts[0]!.failures?.map((f) => f.code)).toContain('unknown-kind')
    expect(feedbacks[1]).toMatch(/unknown-kind/)
    expect(r.stop).toBe('accepted'); expect(r.calls).toBe(2)
    expect(rows.map((x) => [x.part, x.ok])).toEqual([['느리게 숨 쉬는 3D 표면', true], ['부풀 때마다 낮은 소리가 커지는', true]])
    expect(rows[1]!.why).toMatch(/상관/)
  })
  it('대응표가 없으면 고쳐 물음(intent-missing)', async () => {
    const { r } = await run([good([]), good()])
    expect(r.attempts[0]!.failures?.map((f) => f.code)).toContain('intent-missing')
    expect(r.stop).toBe('accepted')
  })
  it('대응표가 결과와 안 맞으면(숨 쉬지 않는 식) 고쳐 물음(intent-unmet)', async () => {
    const still = good().replace('0.5 + 0.5 * sin(t * 1.6)', '0.7')
    const { r, rows } = await run([still, good()])
    const f = r.attempts[0]!.failures!.filter((x) => x.code === 'intent-unmet')
    expect(f.length).toBeGreaterThan(0); expect(f[0]!.text).toMatch(/숨 쉬는/)
    expect(r.stop).toBe('accepted'); expect(rows.every((x) => x.ok)).toBe(true)
  })
  it('식 그림도 돌려 봄: 움직이는 그림은 변함·한 색 그림은 안 됨', () => {
    const pic = (code: string) => JSON.stringify({ steps: [{ add: 'expr-picture', as: 'pic', code }, { connect: { from: '$pic.out', to: `${OUT}.image`, replace: true } }], intent: [{ part: '움직이는 빛', by: ['$pic'], behaves: 'changes' }] })
    const rowOf = (code: string) => { const store = createDocumentStore(aiCanvasProject()); let n = 0; const o = planFromAI(pic(code), store.getCommittedState(), () => `ai-${++n}`); if (!o.ok) throw new Error(o.problems.join(' / ')); store.dispatch(o.proposal.transaction as never); return checkIntent(store.getSnapshot().document, readIntent(pic(code), o)!, 4)[0]! }
    expect(rowOf('sin(u * 10 + t * 2) * v').ok).toBe(true)
    expect(rowOf('0.5').ok).toBe(false)
  })
  it('readIntent: 별명이 더한 차례대로 새 노드 id에 붙음 · 없는 별명은 안 됨으로', () => {
    const store = createDocumentStore(aiCanvasProject()); let n = 0
    const o = planFromAI(good(), store.getCommittedState(), () => `ai-${++n}`)
    if (!o.ok) throw new Error(o.problems.join(' / '))
    const it2 = readIntent(good([{ part: '없는 것', by: ['$ghost'], behaves: 'changes' }]), o)!
    expect(it2.alias).toEqual({ $breath: 'ai-1', $skin: 'ai-2', $voice: 'ai-3' })
    store.dispatch(o.proposal.transaction as never)
    const rows = checkIntent(store.getSnapshot().document, it2, 6)
    expect(rows[0]!.ok).toBe(false); expect(rows[0]!.why).toMatch(/맡은 노드가 없어요/)
  })
})
