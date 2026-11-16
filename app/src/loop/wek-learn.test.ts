// WEK-01 배운 대응(Wekinator식) — 학습·실행·고치기·문서·명령·실행 취소·결과 바퀴 계산. 등급: unit(실제 계산 — 가짜 답 없음)
import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore } from '../model/history.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { wekProblem, type WekSpec } from '../model/wek.ts'
import type { Op } from '../model/commands.ts'
import { controlAt } from './control-graph.ts'
import { exprNode } from './templates.ts'
import { wekDefault, wekEdit, wekNode, wekRecord, wekRemove, wekRun, wekSetModel, wekSettings, wekTable, wekTrain, wekTrained } from './wek-learn.ts'
import { pointerConnectOps, pointerInputs } from './pointer-input.ts'
import { externalValueFor } from './external-inputs.ts'

const ok = (r: { ok: true; spec: WekSpec } | { ok: false; why: string }): WekSpec => { if (!r.ok) throw new Error(r.why); return r.spec }
const withExamples = (algo: WekSpec['algo'], ex: [number[], number][], extra: Partial<WekSpec> = {}): WekSpec => {
  let s: WekSpec = { ...wekDefault(), algo, inputs: ex[0]![0].length, ...extra }
  for (const [x, y] of ex) s = ok(wekRecord(s, x, y))
  return ok(wekTrained(s))
}
const corners: [number[], number][] = [[[0, 0], 0], [[1, 0], 1], [[0, 1], 1], [[1, 1], 0]] // XOR — 선형으로는 못 배움

describe('학습 방식 셋 — 실제로 배우고, 같은 예 = 같은 결과', () => {
  it('kNN: 예 자리에서는 그 예의 값, 사이에서는 가까운 쪽으로 · k=1이면 가장 가까운 예', () => {
    const s = withExamples('knn', [[[0.1, 0.1], 0.2], [[0.9, 0.1], 0.8], [[0.5, 0.9], 0.5]])
    expect(wekRun(s, [0.1, 0.1])).toBeCloseTo(0.2, 6)
    expect(wekRun(s, [0.9, 0.1])).toBeCloseTo(0.8, 6)
    const mid = wekRun(s, [0.8, 0.15]); expect(mid).toBeGreaterThan(0.5); expect(mid).toBeLessThan(0.8)
    const one = ok(wekTrained(ok(wekSettings(s, { k: 1 }))))
    expect(wekRun(one, [0.8, 0.15])).toBeCloseTo(0.8, 6)
  })
  it('선형 회귀: y = 0.3 + 0.5·x1 − 0.2·x2를 정확히 다시 찾음(문서에 남는 가중치로)', () => {
    const f = (a: number, b: number) => 0.3 + 0.5 * a - 0.2 * b
    const pts: [number[], number][] = [[[0, 0], f(0, 0)], [[1, 0], f(1, 0)], [[0, 1], f(0, 1)], [[1, 1], f(1, 1)], [[0.5, 0.25], f(0.5, 0.25)]]
    const s = withExamples('linear', pts)
    for (const [a, b] of [[0.2, 0.7], [0.9, 0.4]]) expect(wekRun(s, [a!, b!])).toBeCloseTo(f(a!, b!), 4)
    expect(s.model!.w!.length).toBe(2)
  })
  it('작은 MLP: 선형이 못 배우는 XOR을 배움 · 같은 시드 = 같은 가중치 · 다른 시드 = 다른 가중치', () => {
    const lin = withExamples('linear', corners), mlp = withExamples('mlp', corners, { hidden: 6, seed: 3 })
    const err = (s: WekSpec) => Math.max(...corners.map(([x, y]) => Math.abs(wekRun(s, x) - y)))
    expect(err(lin)).toBeGreaterThan(0.4)
    expect(err(mlp)).toBeLessThan(0.2)
    expect(wekTrain(mlp)).toEqual(mlp.model) // 다시 학습해도 같음(결정적)
    expect(withExamples('mlp', corners, { hidden: 6, seed: 4 }).model!.w1).not.toEqual(mlp.model!.w1)
  })
})

describe('고치기 고리 — 예를 바꾸면 학습 결과는 빠지고(0을 냄), 다시 학습하면 새 대응', () => {
  it('예 기록·지우기·고치기 뒤에는 학습 안 됨(0) · 다시 학습하면 지운 예가 빠진 대응', () => {
    const s = withExamples('knn', [[[0, 0], 0], [[1, 1], 1], [[1, 0], 5]], { k: 1 })
    expect(wekRun(s, [1, 0])).toBeCloseTo(5, 6)
    const removed = ok(wekRemove(s, 2))
    expect(removed.model).toBeUndefined(); expect(wekRun(removed, [1, 0])).toBe(0)
    const again = ok(wekTrained(removed))
    expect(wekRun(again, [1, 0])).not.toBeCloseTo(5, 3)
    const edited = ok(wekTrained(ok(wekEdit(again, 1, { y: 0.25 }))))
    expect(wekRun(edited, [1, 1])).toBeCloseTo(0.25, 6)
    expect(ok(wekRecord(again, [0.5, 0.5], 0.7)).model).toBeUndefined()
  })
  it('가중치 직접 고치기: 선형 치우침을 바꾸면 그대로 실행 · 모양이 틀리면 거절', () => {
    const s = withExamples('linear', [[[0, 0], 0], [[1, 0], 1], [[0, 1], 0]])
    const m = { ...s.model!, b: 0.5 }
    expect(wekRun(ok(wekSetModel(s, m)), [0, 0])).toBeCloseTo(0.5, 6)
    const bad = wekSetModel(s, { ...s.model!, w: [1] })
    expect(bad.ok).toBe(false)
  })
  it('대응 표: 입력 범위를 나눈 값(보기용) · 학습 안 됐으면 없음', () => {
    const s = withExamples('linear', [[[0, 0], 0], [[1, 0], 1], [[0, 1], 0], [[1, 1], 1]])
    const t = wekTable(s, 3)!
    expect(t.v[0]).toEqual([expect.closeTo(0, 4), expect.closeTo(0.5, 4), expect.closeTo(1, 4)])
    expect(wekTable(ok(wekRemove(s, 0)), 3)).toBeNull()
  })
  it('검사: 모르는 칸·틀린 입력 수·낡은 학습 결과는 거절', () => {
    expect(wekProblem(wekDefault())).toBeNull()
    expect(wekProblem({ ...wekDefault(), extra: 1 })).toMatch(/모르는 칸/)
    expect(wekProblem({ ...wekDefault(), examples: [{ x: [1], y: 0 }] })).toMatch(/입력 2개/)
    const s = withExamples('knn', [[[0, 0], 0], [[1, 1], 1]])
    expect(wekProblem({ ...s, examples: s.examples.slice(0, 1) })).toMatch(/다시 학습/)
  })
})

describe('작품 안 — 저장·다시 열기·명령·실행 취소·결과 바퀴', () => {
  const build = () => {
    const p = structuredClone(createSeedProject()) as ReturnType<typeof createSeedProject>
    const store = createDocumentStore(p)
    const tx = (ops: Op[], label = 't') => { const r = store.dispatch({ id: `tx-${Math.random().toString(36).slice(2)}`, label, origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message) }
    tx([{ type: 'node.add', args: { node: wekNode('node-wek'), position: { x: 0, y: 0 } } }, { type: 'node.add', args: { node: exprNode('node-probe'), position: { x: 300, y: 0 } } },
      { type: 'edge.connect', args: { edge: { id: 'edge-wek-probe', source: { nodeId: 'node-wek', portId: 'out' }, target: { nodeId: 'node-probe', portId: 'in' } } } }])
    tx(pointerConnectOps(store.getCommittedState().document, 'node-wek', { x: 'node-pad-x', y: 'node-pad-y' }, { x: -200, y: 0 }))
    return { store, tx, doc: () => store.getCommittedState().document }
  }
  it('패드 잇기는 한 번만(두 번째는 할 것 없음) · 배운 값이 결과 계산(controlAt)으로 흐름 · 실행 취소는 학습 전으로', () => {
    const { store, tx, doc } = build()
    expect(pointerConnectOps(doc(), 'node-wek', { x: 'node-pad-x2', y: 'node-pad-y2' }, { x: 0, y: 0 })).toEqual([])
    const spec = withExamples('knn', [[[0.1, 0.1], 0.2], [[0.9, 0.9], 0.8], [[0.9, 0.1], 0.6]], { k: 1 })
    tx([{ type: 'node.wek.set', args: { nodeId: 'node-wek', wek: spec } }])
    pointerInputs.set(0.9, 0.9)
    const live = new Map([['node-pad-x', externalValueFor(doc(), 'node-pad-x')!], ['node-pad-y', externalValueFor(doc(), 'node-pad-y')!]])
    expect(controlAt(doc(), 'node-probe', 'in', 1, undefined, live)).toBeCloseTo(0.8, 6)
    pointerInputs.set(0.1, 0.1)
    const live2 = new Map([['node-pad-x', externalValueFor(doc(), 'node-pad-x')!], ['node-pad-y', externalValueFor(doc(), 'node-pad-y')!]])
    expect(controlAt(doc(), 'node-probe', 'in', 1, undefined, live2)).toBeCloseTo(0.2, 6)
    expect(store.undo().ok).toBe(true)
    expect(doc().composition.nodes['node-wek']!.wek!.model).toBeUndefined()
    pointerInputs.clear()
  })
  it('저장 → 다시 열기: 예·가중치 그대로(같은 대응) · 틀린 배운 대응이 든 파일은 거절', () => {
    const { tx, doc } = build()
    const spec = withExamples('mlp', corners, { hidden: 5, seed: 9 })
    tx([{ type: 'node.wek.set', args: { nodeId: 'node-wek', wek: spec } }])
    const r = parseProject(serializeProject(doc()))
    expect(r.ok).toBe(true)
    const back = r.ok ? r.document.composition.nodes['node-wek']!.wek! : null
    expect(back).toEqual(spec)
    for (const [x] of corners) expect(wekRun(back!, x)).toBe(wekRun(spec, x))
    const broken = JSON.parse(serializeProject(doc())); broken.composition.nodes['node-wek'].wek.k = 0
    expect(parseProject(JSON.stringify(broken)).ok).toBe(false)
  })
  it('명령은 틀린 배운 대응을 거절(작품 그대로) · 배운 대응이 없는 노드에는 못 씀', () => {
    const { store, doc } = build()
    const before = serializeProject(doc())
    const r1 = store.dispatch({ id: 'tx-bad', label: 'x', origin: 'user', ops: [{ type: 'node.wek.set', args: { nodeId: 'node-wek', wek: { ...wekDefault(), inputs: 9 } } }] })
    expect(r1.ok).toBe(false)
    const r2 = store.dispatch({ id: 'tx-bad2', label: 'x', origin: 'user', ops: [{ type: 'node.wek.set', args: { nodeId: 'node-probe', wek: wekDefault() } }] })
    expect(r2.ok).toBe(false)
    expect(serializeProject(doc())).toBe(before)
  })
})
