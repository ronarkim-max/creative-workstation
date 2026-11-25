/**
 * PERF-GRAPH-01 측정 틀(논리 쪽) — 노드 200·500·1000 작품(test/big-graph.ts · 여러 종류 · 실제 연결)에서
 * 값 바꾸기 한 번(store.dispatch param.set) · 끌기 한 걸음(updateGesture node.move) · 결과 계산 한 바퀴(SimLive.step) · 검사(validate) · 저장(serialize) 시간.
 * 표는 'PERF-GRAPH [...]' 한 줄로 찍음(측정 판: npx vitest run src/loop/perf-graph.test.ts | grep PERF-GRAPH). 판정은 VM 부하에 흔들리지 않게 넉넉한 상한 + 같은 실행 안의 상대 비교만.
 */
import { describe, expect, it } from 'vitest'
import { bigGraphProject } from '../test/big-graph.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { serializeProject } from '../model/format.ts'
import { analyzeExecution } from '../model/execution.ts'
import { SimLive } from './sim-live.ts'
import { plan } from './plan.ts'
import { controlAt } from './control-graph.ts'

const ms = (f: () => void, reps: number): number => {
  f() // 데우기
  const xs: number[] = []
  for (let i = 0; i < reps; i++) { const a = performance.now(); f(); xs.push(performance.now() - a) }
  xs.sort((a, b) => a - b)
  return Math.round(xs[Math.floor(xs.length / 2)]! * 100) / 100
}
let tx = 0
const T = (ops: unknown[]) => ({ id: `perf-${++tx}`, label: 'perf', origin: 'user' as const, ops }) as never

export function measureGraph(n: number) {
  const p = bigGraphProject(n), store = createDocumentStore(p)
  const ids = p.composition.nodeOrder, mapper = ids.find((id) => p.composition.nodes[id]!.kind === 'mapper')!
  let v = 0
  const param = ms(() => { v = (v + 0.01) % 1; const r = store.dispatch(T([{ type: 'param.set', args: { nodeId: mapper, paramId: 'amount', base: v } }])); if (!r.ok) throw new Error(r.error.message) }, 15)
  store.beginGesture('perf-move', 'move'); let x = 0
  const drag = ms(() => { x += 3; const r = store.updateGesture(T([{ type: 'node.move', args: { nodeId: mapper, x, y: 10 } }])); if (!r.ok) throw new Error(r.error.message) }, 15)
  store.commitGesture()
  const doc = store.getSnapshot().document
  const live = new SimLive(); live.prepare(doc); let t = 0
  const lap = ms(() => { t += 1 / 30; live.step(doc, t, 1 / 30) }, 10)
  const validate = ms(() => { validateProject(doc) }, 10)
  const save = ms(() => { serializeProject(doc) }, 5)
  const exec = ms(() => { analyzeExecution(doc.composition) }, 10)
  const planMs = ms(() => { plan(doc) }, 5)
  const audio = doc.composition.nodeOrder.find((id) => doc.composition.nodes[id]!.kind === 'audio')!
  const ctl = ms(() => { controlAt(doc, audio, 'mod', 1) }, 20)
  return { n, edges: doc.composition.edgeOrder.length, param, drag, lap, validate, save, exec, plan: planMs, controlAt: ctl }
}

describe('PERF-GRAPH-01 큰 작품 측정(논리)', () => {
  it('노드 200·500·1000: 작품이 유효·저장 가능하고 결과에 닿으며, 한 번 조작·한 바퀴가 넉넉한 상한 안', () => {
    const rows = [200, 500, 1000].map((n) => {
      const p = bigGraphProject(n)
      expect(p.composition.nodeOrder.length).toBe(n)
      expect(validateProject(p)).toEqual([])
      const ex = analyzeExecution(p.composition); expect(ex.ok && ex.executable).toBe(true)
      return measureGraph(n)
    })
    console.log(`PERF-GRAPH ${JSON.stringify(rows)}`)
    const big = rows[2]!
    // 넉넉한 상한(2코어 VM이 다른 검사와 같이 돌아도): 1000노드에서 값 바꾸기·끌기 한 번 80 ms · 결과 한 바퀴 250 ms
    expect(big.param).toBeLessThan(80)
    expect(big.drag).toBeLessThan(80)
    expect(big.lap).toBeLessThan(250)
  }, 120_000)
})
