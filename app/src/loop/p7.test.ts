// P7 CW-702·703·704. AI는 가짜(정해 둔 답) — 실제 모델 호출 없음. 등급 unit.
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { executeTransaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { createSeedProject } from '../model/seed.ts'
import { evalExpr, parseExpr, runExpr } from '../model/expr.ts'
import { controlAt } from './control-graph.ts'
import { fmVoices } from './fm.ts'
import { exprNode } from './templates.ts'
import { planFromAI, planWithRepair } from './ai-plan.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { plan } from './plan.ts'

const ev = (s: string, x = 0, t = 0) => { const p = parseExpr(s); if (!p.ok) throw new Error(p.error); return evalExpr(p.ast, x, t) }

describe('CW-703 식 언어(자바스크립트 아님)', () => {
  it('사칙·우선순위·거듭제곱(오른쪽부터)·단항 마이너스·조건·함수', () => {
    expect(ev('1 + 2 * 3')).toBe(7); expect(ev('2 ^ 3 ^ 2')).toBe(512); expect(ev('-x ^ 2', 3)).toBe(-9)
    expect(ev('x > 0.5 ? 1 : 0', 0.7)).toBe(1); expect(ev('clamp(x * 4, 0, 1)', 0.1)).toBeCloseTo(0.4)
    expect(ev('sin(t * pi)', 0, 0.5)).toBeCloseTo(1); expect(ev('mix(0, 10, 0.25)')).toBe(2.5); expect(ev('step(0.5, x)', 0.6)).toBe(1)
  })
  it('나쁜 식은 거절 — 모르는 이름·바깥 접근 시도·남은 글·빈 식·너무 긴 식·인자 수 · 실행 결과 NaN은 0 + 표시', () => {
    for (const bad of ['window.close()', 'constructor', 'x = 1', 'alert(1)', 'sin()', 'max(1)', '1 +', '', '(1', '1 2', 'x;1', '"a"', 'x'.repeat(2001)]) expect(parseExpr(bad).ok, bad).toBe(false)
    expect(parseExpr('process(1)')).toMatchObject({ ok: false, error: expect.stringContaining('모르는 이름') })
    expect(runExpr('log(x)', -1, 0)).toEqual({ value: 0, finite: false })
    expect(parseExpr('x * t')).toMatchObject({ ok: true, usesTime: true, usesInput: true })
  })
  it('큰 식도 상한이 있어 멈춘다(노드 400개)', () => {
    expect(parseExpr(Array.from({ length: 300 }, () => 'x').join('+')).ok).toBe(false)
  })
})

describe('CW-703 식 노드 → 실제 소리 조절', () => {
  const withExpr = (source: string) => {
    const p = createSeedProject()
    const r = executeTransaction({ document: p, revision: 0 }, { id: 'a', label: 'a', origin: 'user', ops: [
      { type: 'node.add', args: { node: exprNode('e1', source), position: { x: 0, y: 400 } } },
      { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-audio' } },
      { type: 'edge.connect', args: { edge: { id: 'e-m-e1', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'e1', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-e1-fm', source: { nodeId: 'e1', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } } } }] })
    if (!r.ok) throw new Error(r.error.message)
    return r.state.document
  }
  it('식을 한 줄 바꾸면 실제 소리 엔진이 받는 변조 지수가 바뀐다 · 식 x는 원래(Mapper 그대로)와 같다 · 실행 취소로 원래 식', () => {
    const a = withExpr('x'), store = createDocumentStore(a)
    const idx = (p: typeof a, t: number) => fmVoices(p, t, () => 1).voices.get('node-audio-fm')!.index
    const mapperOut = (t: number) => controlAt(createSeedProject(), 'node-audio-fm', 'mod', t)
    for (const t of [0.5, 2, 4]) expect(controlAt(a, 'node-audio-fm', 'mod', t)).toBeCloseTo(mapperOut(t), 12)
    expect(store.dispatch({ id: 'c', label: '식', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: 'e1', source: 'x * (1 + sin(t * 9))' } }] }).ok).toBe(true)
    const b = store.getSnapshot().document
    expect([0.5, 2, 4].map((t) => idx(b, t))).not.toEqual([0.5, 2, 4].map((t) => idx(a, t)))
    expect(b.composition.nodes.e1!.effects).toEqual(['reads-time']) // t를 쓰면 effect 다시 계산
    expect(plan(b).nodes.find((n) => n.id === 'e1')!.executors).toContain('web-audio')
    store.undo(); expect(store.getSnapshot().document.composition.nodes.e1!.code!.source).toBe('x')
  })
  it('틀린 식은 명령이 거절(작품 그대로) · 식 노드가 있는 작품은 저장 → 다시 열기 그대로', () => {
    const a = withExpr('x * 2'), store = createDocumentStore(a)
    const r = store.dispatch({ id: 'c', label: '식', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: 'e1', source: 'eval("1")' } }] })
    expect(r.ok).toBe(false)
    expect(store.getSnapshot().document.composition.nodes.e1!.code!.source).toBe('x * 2')
    const again = parseProject(serializeProject(a))
    expect(again.ok && again.document.composition.nodes.e1!.code).toEqual({ lang: 'expr', source: 'x * 2' })
  })
})

describe('CW-702 AI 구조 제안(가짜 답)', () => {
  const base = () => ({ document: simExampleProject(), revision: 3 })
  let n = 0; const id = () => `gen-${++n}`
  it('한 답으로 새 토폴로지: 식 노드를 더해 입자 정렬도 → 식 → 입자 force(되먹임) · 앱이 ID를 만듦 · 한 제안(origin ai, base 판)', () => {
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'expr', as: 'fb' }, { connect: { from: `${SIM}.coherence`, to: '$fb.in' } }, { connect: { from: '$fb.out', to: `${SIM}.force` } }, { set: { node: SIM, param: 'noise', value: 0.3 } }] }), base(), id)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.proposal.transaction.origin).toBe('ai'); expect(r.proposal.baseRevision).toBe(3)
    expect(r.summary).toContain('노드 1개 더함 · 연결 2개 · 값 1개')
    expect(r.ops.some((o) => o.type === 'node.add' && o.args.node.id.startsWith('gen-'))).toBe(true)
    expect(r.blockedEdges).toBe(0) // 상태(입자)를 거친 되먹임은 막히지 않음
  })
  it('지어낸 노드·포트·연결, 목록에 없는 종류, 모르는 단계, 범위 밖 값은 거짓 성공 없이 거절(무엇이 틀렸는지 전부)', () => {
    const r = planFromAI(JSON.stringify({ steps: [{ add: 'reverb', as: 'r' }, { connect: { from: 'node-ghost.out', to: `${SIM}.nope` } }, { disconnect: 'edge-x' }, { compile: 'shader' }] }), base(), id)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.problems.join('\n')).toMatch(/목록에 없는 종류[\s\S]*없는 노드: node-ghost[\s\S]*nope 포트가 없어요[\s\S]*없는 연결[\s\S]*지원 안 하는 단계 compile/)
    expect(planFromAI(JSON.stringify({ steps: [{ set: { node: SIM, param: 'noise', value: 7 } }] }), base(), id)).toMatchObject({ ok: false, problems: [expect.stringContaining('명령 검사에서 거절')] })
    expect(planFromAI('not json', base(), id)).toEqual({ ok: false, problems: ['답이 JSON이 아니에요'], failures: [{ code: 'not-json', text: '답이 JSON이 아니에요' }] }) // PK-12: 같은 글 + 실패 종류
  })
})

describe('CW-704 제한된 고치기 반복', () => {
  const base = { document: simExampleProject(), revision: 0 }
  it('처음 실패 → 문제 목록을 주고 두 번째 성공 · 호출 2번 · 문제가 다음 요청에 들어감', async () => {
    const seen: (string | null)[] = []
    const answers = [JSON.stringify({ steps: [{ set: { node: 'node-ghost', param: 'x', value: 1 } }] }), JSON.stringify({ steps: [{ set: { node: SIM, param: 'coupling', value: 0.2 } }] })]
    const r = await planWithRepair(async (f) => { seen.push(f); return answers[seen.length - 1]! }, base)
    expect(r.outcome.ok).toBe(true); expect(r.calls).toBe(2)
    expect(seen[0]).toBeNull(); expect(seen[1]).toContain('없는 노드: node-ghost')
  })
  it('계속 실패하면 상한(2)에서 멈추고 작품은 그대로 · AI 부르기 오류도 멈춤', async () => {
    let calls = 0
    const r = await planWithRepair(async () => { calls++; return '{}' }, base)
    expect(r.outcome.ok).toBe(false); expect(calls).toBe(2)
    const e = await planWithRepair(async () => { throw new Error('Ollama 꺼짐') }, base)
    expect(e).toMatchObject({ calls: 1, outcome: { ok: false, problems: [expect.stringContaining('Ollama 꺼짐')] } })
    expect(base.document.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base).toBe(0.1)
  })
})

describe('AI 적용 방식(인터뷰 7라운드)', async () => {
  const { aiApplyMode } = await import('./ai-apply-policy.ts')
  const set = { type: 'param.set' as const, args: { nodeId: 'n', paramId: 'p', base: 1 } }
  const add = { type: 'edge.disconnect' as const, args: { edgeId: 'e' } }
  it('작은 값 변경은 바로 · 구조는 검토 · 실험 중엔 바로 · 설정이 우선', () => {
    expect(aiApplyMode([set, set], { inExperiment: false, setting: 'situational' }).mode).toBe('apply')
    expect(aiApplyMode([set, add], { inExperiment: false, setting: 'situational' })).toMatchObject({ mode: 'review', why: expect.stringContaining('구조') })
    expect(aiApplyMode(Array(9).fill(set), { inExperiment: false, setting: 'situational' }).mode).toBe('review')
    expect(aiApplyMode([add], { inExperiment: true, setting: 'situational' }).mode).toBe('apply')
    expect(aiApplyMode([set], { inExperiment: false, setting: 'always-review' }).mode).toBe('review')
    expect(aiApplyMode([add], { inExperiment: false, setting: 'always-apply' }).mode).toBe('apply')
  })
})
