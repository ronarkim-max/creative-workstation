/**
 * PD-02: AI가 **새 계산 법칙**을 글로 써서 작품에 넣고, 앱이 실제로 돌려 본 관찰로 고치게 한다(observe → validate → revise).
 * 등급: unit(가짜 답 = 정해 둔 JSON). 실제 모델이 쓴 답과 그 기록은 docs/working/evidence/PD-02/(Claude Opus 5.5 — CLI로 같은 계약).
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { describeGraph, planFromAI, planWithRepair } from './ai-plan.ts'
import { observeChange, observerFor, runOutputs } from './ai-observe.ts'
import { firstArtworkProject } from './artwork.ts'
import { plan } from './plan.ts'
import w2Json from '../../fixtures/benchmarks/W2-ai-fire-law.v3.json?raw'
import answer3 from '../../../docs/working/evidence/PD-02/answer-3.json?raw'

const base = () => ({ document: firstArtworkProject(), revision: 0 })
let n = 0
const ids = () => `ai-${++n}`
const ok = <T extends { ok: boolean }>(r: T) => { if (!r.ok) throw new Error(JSON.stringify(r)); return r as Extract<T, { ok: true }> }

describe('AI가 쓰는 새 계산 법칙(code 단계)', () => {
  it('add expr + code + label → 한 트랜잭션에 노드·식·이름, 실행 판정 통과', () => {
    const r = ok(planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'law', label: '새 법칙', code: 'prev >= 1 ? 0 : prev + x * 0.1' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }] }), base(), ids))
    expect(r.ops.map((o) => o.type)).toEqual(['node.add', 'node.code.set', 'edge.connect'])
    const after = ok(executeTransaction(base(), r.proposal.transaction)).state.document
    const law = Object.values(after.composition.nodes).find((x) => x.label === '새 법칙')!
    expect(law.code?.source).toBe('prev >= 1 ? 0 : prev + x * 0.1')
    expect(r.summary).toContain('새로 쓴 계산 법칙(식) 1개')
  })
  it('틀린 식은 어디가 틀렸는지 그대로 돌려준다(고치기 재료) · 식 노드가 아닌 곳엔 code 못 씀 · 빈 이름 거절', () => {
    const bad = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'a', code: 'prev + foo(x)' }] }), base(), ids)
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.problems[0]).toMatch(/모르는 이름 "foo"/)
    const notExpr = planFromAI(JSON.stringify({ steps: [{ code: { node: 'node-mapper', source: 'x' } }] }), base(), ids)
    expect(notExpr.ok).toBe(false)
    if (!notExpr.ok) expect(notExpr.problems[0]).toMatch(/식 노드가 아니라/)
    const label = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'a', label: '' }] }), base(), ids)
    expect(label.ok).toBe(false)
  })
  it('AI에게 보여 주는 그래프에 지금 식과 식 언어(실제 함수 목록)가 들어 있다', () => {
    const g = describeGraph(firstArtworkProject())
    expect(g.exprLanguage.functions).toMatchObject({ sin: 1, clamp: 3, mix: 3 })
    expect(Object.keys(g.exprLanguage.variables)).toEqual(['x', 't', 'pi', 'prev', 'px', 'dt'])
    expect(g.nodes.find((x) => x.id === 'node-form3d')).toBeDefined()
  })
})

describe('관찰(돌려 보기) → 고치기 반복', () => {
  it('결과에 닿지 않는 새 노드는 문제로 돌려주고, 고친 답이 오면 관찰 사실과 함께 통과', async () => {
    const answers = [
      JSON.stringify({ steps: [{ add: 'expr', as: 'law', code: 'prev >= 1 ? 0 : prev * 0.97 + x * 0.05' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }] }),
      JSON.stringify({ steps: [{ add: 'expr', as: 'law', code: 'prev >= 1 ? 0 : prev * 0.97 + x * 0.05' }, { connect: { from: 'node-particles-sim.coherence', to: '$law.in' } }, { connect: { from: '$law.out', to: 'node-audio-fm.mod', replace: true } }] }),
    ]
    const feedbacks: (string | null)[] = []
    const b = base()
    const r = await planWithRepair(async (f) => { feedbacks.push(f); return answers[feedbacks.length - 1]! }, b, 3, ids, observerFor(b, 4))
    expect(r.calls).toBe(2)
    expect(r.attempts[0]!.problems.join()).toMatch(/결과\(소리·그림\)에 닿지 않아요/)
    expect(feedbacks[1]).toMatch(/실제로 돌려 본 결과의 문제/)
    expect(r.outcome.ok).toBe(true)
    expect(r.attempts[1]!.problems).toEqual([])
    expect(r.attempts[1]!.observations!.join()).toMatch(/소리 변조 지수: .* → /)
  })
  it('숫자를 깨뜨리는 식(끝없이 커짐)은 관찰이 잡는다', () => {
    const b = base()
    const r = ok(planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'boom', code: 'prev * 2 + 1' }, { connect: { from: 'node-particles-sim.coherence', to: '$boom.in' } }, { connect: { from: '$boom.out', to: 'node-form3d.pulse' } }] }), b, ids))
    const seen = observerFor(b, 3)(r)
    expect(seen.problems.join()).toMatch(/숫자를 깨뜨림/)
  })
  it('관찰은 취향 판단을 하지 않는다 — 문제는 닿지 않음·숫자 깨짐뿐(안 바뀜은 주의 사실)', () => {
    const p = firstArtworkProject(), q = structuredClone(p)
    const seen = observeChange(p, q, 2)
    expect(seen.problems).toEqual([])
    expect(seen.facts.every((f) => !/좋|나쁨|아름|점수/.test(f))).toBe(true)
  })
})

describe('실제 AI(Claude Opus 5.5)가 만든 작품 W2 — 이완 발화 법칙', () => {
  const doc = (): Project => { const r = parseProject(w2Json); if (!r.ok) throw new Error(r.error.message); return r.document }
  it('기록된 마지막 AI 답(answer-3)을 같은 계약으로 다시 적용하면 W2와 같은 구조(ID만 다름)', () => {
    const r = ok(planFromAI(answer3, base(), ids))
    const after = ok(executeTransaction(base(), r.proposal.transaction)).state.document
    const shape = (p: Project) => ({ labels: p.composition.nodeOrder.map((id) => p.composition.nodes[id]!.label), codes: Object.values(p.composition.nodes).map((x) => x.code?.source ?? null).sort(), edges: p.composition.edgeOrder.length })
    expect(shape(after)).toEqual(shape(doc()))
  })
  it('새 법칙이 소리(실제 Web Audio 경로)·3D 표면·상태 실행자에 모두 닿고, 소리 변조가 쌓였다 터지는(톱니) 모양', () => {
    const p = doc(), law = Object.values(p.composition.nodes).find((x) => x.code)!
    expect(plan(p).nodes.find((x) => x.id === law.id)!.executors).toEqual(expect.arrayContaining(['web-audio', 'form', 'state']))
    const fm = runOutputs(p, 6).outputs.find((o) => o.what === '소리 변조 지수')!.values
    const drops = fm.slice(1).filter((v, i) => fm[i]! - v > 0.8).length // 크게 떨어진 횟수 = 발화 후 리셋
    expect(drops).toBeGreaterThanOrEqual(2)
  })
  it('사람이 AI가 쓴 식 한 줄(새는 정도 0.97 → 0.9)을 직접 고치면 실제 소리 변조가 바뀌고, 원래 작품은 그대로', () => {
    const p = doc(), law = Object.values(p.composition.nodes).find((x) => x.code)!
    const edited = ok(executeTransaction({ document: p, revision: 0 }, { id: 'h', label: '사람이 식 고침', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: law.id, source: law.code!.source.replace('0.97', '0.9') } }] })).state.document
    const a = runOutputs(p, 4).outputs.find((o) => o.what === '소리 변조 지수')!.values, b = runOutputs(edited, 4).outputs.find((o) => o.what === '소리 변조 지수')!.values
    expect(a).not.toEqual(b)
    expect(serializeProject(p)).toBe(w2Json)
  })
})

describe('real-app 2026-11-07 실제 로컬 모델이 낸 모양', () => {
  it('이 답에서 더한 노드를 $ 없이 별명으로 부르면 그 노드로 · 선언 안 한 이름은 여전히 거절하고 $ 쓰라고 알려 줌', () => {
    const ok2 = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'law-coherence', code: 'x' }, { connect: { from: 'node-particles-sim.coherence', to: 'law-coherence.in' } }, { connect: { from: 'law-coherence.out', to: 'node-audio-fm.mod', replace: true } }] }), base(), ids)
    expect(ok2.ok).toBe(true)
    const bad = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'a', code: 'x' }, { connect: { from: 'ghost.out', to: 'node-audio-fm.mod' } }] }), base(), ids)
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.problems[0]).toMatch(/\$a처럼 \$를 붙여/)
  })
})

describe('real-app 2026-11-07: 출력이 0으로 굳는 제안', () => {
  it('입력 없는 새 법칙이 소리 변조를 대신하면(늘 0) 관찰이 문제로 잡는다', () => {
    const b = base()
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'acc', code: 'prev >= 1 ? 0 : prev * 0.97 + x * 0.05' }, { connect: { from: '$acc.out', to: 'node-audio-fm.mod', replace: true } }] }), b, ids)
    if (!r.ok) throw new Error(r.problems.join())
    expect(observerFor(b, 3)(r).problems.join()).toMatch(/늘 0이 됐어요/)
  })
})

describe('real-app 2026-11-07: 포트 방향', () => {
  it('출력 포트를 to에 쓰면 명령 전에 잡고 쓸 수 있는 입력 포트를 알려 준다', () => {
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'a', code: 'x' }, { connect: { from: '$a.out', to: 'node-form3d.energy' } }] }), base(), ids)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.problems[0]).toMatch(/energy는 출력 포트라 "to"에 못 써요 \(입력 포트: push, pulse, twist, field\)/)
  })
})
