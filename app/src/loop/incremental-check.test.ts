/**
 * Q-PERF-1~3(11-25 '코드로') 차등 시험: 새로 넣은 기억(얼린 구성의 노드별 검사·연결 검사·실행 분석 재사용 · 읽기 덩어리 안 색인/0-지연 판정 · plan의 소리 입력 집합)이
 * **기억 없이 처음부터 계산한 답과 같다**. 기준 = 같은 작품의 얼지 않은 깊은 사본(structuredClone — 기억을 타지 않는 원래 길).
 * 거래를 무작위로 이어 가며(값 바꾸기·끌기·연결 끊기/잇기·노드 지우기·이름 바꾸기) + immer로 직접 만든 문제 있는 판(범위 밖 값·없는 포트로 가는 연결)도 본다.
 */
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { produce } from 'immer'
import { bigGraphProject } from '../test/big-graph.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject, validateStructure } from '../model/validate.ts'
import { analyzeExecution } from '../model/execution.ts'
import type { Project } from '../model/types.ts'
import { plan } from './plan.ts'
import { SimLive } from './sim-live.ts'
import { controlAt, zeroDelayCycleEdges } from './control-graph.ts'
import { withGraphScope } from '../model/graph-index.ts'

const raw = (p: Project): Project => structuredClone(p) as Project // 얼지 않음 → 기억 없는 길
function sameAll(p: Project) {
  const q = raw(p)
  expect(validateStructure(p.composition)).toEqual(validateStructure(q.composition))
  expect(validateProject(p)).toEqual(validateProject(q))
  expect(JSON.parse(JSON.stringify(analyzeExecution(p.composition)))).toEqual(JSON.parse(JSON.stringify(analyzeExecution(q.composition))))
  expect(plan(p)).toEqual(plan(q))
  expect([...zeroDelayCycleEdges(p.composition)].sort()).toEqual([...zeroDelayCycleEdges(q.composition)].sort())
}
let tx = 0
const T = (ops: unknown[]) => ({ id: `inc-${++tx}`, label: 'inc', origin: 'user' as const, ops }) as never

describe('Q-PERF-1~3 기억이 답을 바꾸지 않음(차등)', () => {
  it('무작위 거래 열(값·끌기·연결 끊기/다시 잇기·노드 지우기·이름) 뒤마다 검사·실행 분석·plan·0-지연 판정이 기억 없는 계산과 같다', () => {
    fc.assert(fc.property(fc.array(fc.tuple(fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 1e6 }), fc.double({ min: 0, max: 1, noNaN: true })), { minLength: 1, maxLength: 12 }), (steps) => {
      const store = createDocumentStore(bigGraphProject(60))
      const cut: { edge: unknown }[] = []
      for (const [kind, k, v] of steps) {
        const d = store.getSnapshot().document, c = d.composition
        const nid = c.nodeOrder[k % c.nodeOrder.length]!, n = c.nodes[nid]!
        const ops: unknown[] = []
        if (kind === 0 && n.params[0]) { const pr = n.params[0]; ops.push({ type: 'param.set', args: { nodeId: nid, paramId: pr.id, base: pr.min + (pr.max - pr.min) * v } }) }
        if (kind === 1) ops.push({ type: 'node.move', args: { nodeId: nid, x: v * 1000, y: k % 500 } })
        if (kind === 2 && c.edgeOrder.length) { const eid = c.edgeOrder[k % c.edgeOrder.length]!; cut.push({ edge: c.edges[eid] }); ops.push({ type: 'edge.disconnect', args: { edgeId: eid } }) }
        if (kind === 3 && cut.length) { const e = cut.pop()!.edge as { source: { nodeId: string }; target: { nodeId: string } }; if (c.nodes[e.source.nodeId] && c.nodes[e.target.nodeId]) ops.push({ type: 'edge.connect', args: { edge: e } }) }
        if (kind === 4 && n.kind !== 'output') ops.push({ type: 'node.remove', args: { nodeId: nid } })
        if (kind === 5) ops.push({ type: 'node.rename', args: { nodeId: nid, label: `n${k}` } })
        if (ops.length) store.dispatch(T(ops)) // 거절돼도 됨(그대로인 판도 같아야 함)
        sameAll(store.getSnapshot().document)
      }
    }), { numRuns: 40, seed: 1125 })
  }, 120_000)

  it('문제 있는 얼린 판(immer로 직접 — 범위 밖 값 · 없는 포트로 가는 연결 · 다시 고친 판)도 같은 문제·같은 순서', () => {
    const base = createDocumentStore(bigGraphProject(48)).getSnapshot().document
    const nid = base.composition.nodeOrder.find((id) => base.composition.nodes[id]!.params.length)!
    const bad = produce(base, (d) => { d.composition.nodes[nid]!.params[0]!.base = 1e9 })
    sameAll(base); sameAll(bad)
    expect(validateStructure(bad.composition).length).toBeGreaterThan(0)
    const eid = base.composition.edgeOrder[3]!
    const badEdge = produce(bad, (d) => { d.composition.edges[eid]!.target.portId = 'no-such-port' })
    sameAll(badEdge)
    const fixed = produce(badEdge, (d) => { d.composition.nodes[nid]!.params[0]!.base = d.composition.nodes[nid]!.params[0]!.min; d.composition.edges[eid] = base.composition.edges[eid]! })
    sameAll(fixed)
    expect(validateStructure(fixed.composition)).toEqual([])
    // 연결 기록은 같은 객체인데 노드의 포트만 바뀐 판(연결이 가리키는 포트를 뺌) → 연결 검사를 다시 해야 함
    const e3 = base.composition.edges[eid]!, tgt = e3.target.nodeId
    const noPort = produce(fixed, (d) => { const n = d.composition.nodes[tgt]!; n.ports = n.ports.filter((x) => x.id !== e3.target.portId) })
    expect(noPort.composition.edges).toBe(fixed.composition.edges)
    sameAll(noPort)
    expect(validateStructure(noPort.composition).some((x) => x.message.includes(eid))).toBe(true)
  })

  it('읽기 덩어리(결과 한 바퀴) 안의 기억: 얼린 작품과 얼지 않은 사본의 한 바퀴 값이 같고, 덩어리 밖 제자리 고침은 다음 바퀴에 바로 보인다', () => {
    const p = createDocumentStore(bigGraphProject(60)).getSnapshot().document, q = raw(p)
    const a = new SimLive(), b = new SimLive(); a.prepare(p); b.prepare(q)
    for (let i = 1; i <= 8; i++) expect([...b.step(q, i / 30, 1 / 30)]).toEqual([...a.step(p, i / 30, 1 / 30)])
    // 얼지 않은 사본을 제자리에서 고침(연결 하나 끊기) → 기억이 낡은 답을 주지 않음: 처음부터 계산한 것과 같음
    // 바람(잡음) → Mapper 'in' 연결: 값이 0이 아님
    const into = q.composition.edgeOrder.find((id) => { const e = q.composition.edges[id]!; return q.composition.nodes[e.target.nodeId]!.kind === 'mapper' && e.target.portId === 'in' && q.composition.nodes[e.source.nodeId]!.kind === 'source' })!
    const mapper = q.composition.edges[into]!.target.nodeId
    const before = withGraphScope(() => controlAt(q, mapper, 'in', 1.3))
    expect(before).not.toBe(0)
    delete q.composition.edges[into]; q.composition.edgeOrder.splice(q.composition.edgeOrder.indexOf(into), 1)
    expect(withGraphScope(() => controlAt(q, mapper, 'in', 1.3))).toBe(controlAt(raw(q), mapper, 'in', 1.3))
    expect(withGraphScope(() => controlAt(q, mapper, 'in', 1.3))).not.toBe(before)
  })
})
