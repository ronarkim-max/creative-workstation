/**
 * PD-08 매체 사이 **관계 잇기**(값 복사가 아니라 상태의 구조): 입자 무리의 실제 이웃 그래프 → 결합 발진기의 결합 그래프,
 * 발진기 위상들 → 입자 방향 끌림(한 바퀴 늦음). 등급: unit(실제 계산 — 결과 바퀴와 같은 SimLive.step).
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject, FIRST_ARTWORK_OSC as OSC } from './artwork.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { SimLive } from './sim-live.ts'
import { plan } from './plan.ts'
import { observeChange } from './ai-observe.ts'
import w3Json from '../../fixtures/benchmarks/W3-ai-chaos-voice.v3.json?raw'
import w4Json from '../../fixtures/benchmarks/W4-relation-loop.v3.json?raw'

const edge = (id: string, s: string, sp: string, t: string, tp: string): Op => ({ type: 'edge.connect', args: { edge: { id, source: { nodeId: s, portId: sp }, target: { nodeId: t, portId: tp } } } })
function apply(p: Project, ops: Op[]): Project { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: '관계 잇기', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const withTopology = (p = firstArtworkProject()) => apply(p, [edge('rel-topo', SIM, 'neighbors', OSC, 'topology')])
const both = (p = firstArtworkProject()) => apply(p, [edge('rel-topo', SIM, 'neighbors', OSC, 'topology'), edge('rel-steer', OSC, 'phases', SIM, 'steer')])
const setParam = (p: Project, nodeId: string, paramId: string, value: number) => apply(p, [{ type: 'param.set', args: { nodeId, paramId, base: value } }])

function run(p: Project, seconds = 4) {
  const book = new SimLive(), order: number[] = [], coh: number[] = [], deg: number[] = []
  let t = 0
  for (let k = 0; k < seconds * 30; k++) { t += 1 / 30; const live = book.step(p, t, 1 / 30); order.push(live.get(`${OSC}:order`) ?? 0); coh.push(live.get(SIM) ?? 0); deg.push(book.relations.get(OSC)?.meanDegree ?? -1) }
  return { book, order, coh, deg }
}
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
const differ = (a: number[], b: number[]) => a.some((v, i) => Math.abs(v - b[i]!) > 1e-6)

describe('관계 잇기는 연결(구조) — 숨은 고리가 아님', () => {
  it('입자 이웃 → 발진기 결합, 발진기 위상 → 입자 끌림: 서로 잇는 고리도 실행 판정 통과(상태를 거침) · plan이 관계를 말함', () => {
    const p = both()
    const ex = analyzeExecution(p.composition)
    expect(ex.ok && ex.executable).toBe(true)
    const why = plan(p).nodes.find((n) => n.id === SIM)!.why.join(' ')
    expect(why).toMatch(/관계 잇기/)
  })
  it('저장하고 다시 열어도 관계 연결이 그대로(v3 · domain state)', () => {
    const p = both(), back = parseProject(serializeProject(p))
    if (!back.ok) throw new Error(back.error.message)
    expect(back.document.composition.edges['rel-topo']).toBeDefined()
    expect(back.document.composition.edges['rel-steer']).toBeDefined()
  })
  it('다른 분야(그림·조절)와는 못 잇는다', () => {
    const r = executeTransaction({ document: firstArtworkProject(), revision: 0 }, { id: 'bad', label: '잘못', origin: 'user', ops: [edge('bad', SIM, 'coherence', OSC, 'topology')] })
    const ex = r.ok ? analyzeExecution(r.state.document.composition) : null, ok = !!ex && ex.ok && ex.executable
    expect(ok).toBe(false)
  })
})

describe('값 복사가 아니라 관계(구조)가 옮겨진다', () => {
  it('발진기가 실제로 쓴 결합 그래프 = 그 순간 입자의 이웃 그래프(같은 이웃 규칙)', () => {
    const p = withTopology(), { book } = run(p, 1)
    const sim = book.entries.get(SIM)!.sim, n = book.oscs.get(OSC)!.osc.count
    const g = sim.neighbourGraph(Array.from({ length: n }, (_, i) => Math.floor((i * sim.count) / n)), 1)
    // 마지막 바퀴에 발진기가 쓴 평균 이웃 수와 같은 입자 상태로 다시 만든 그래프가 같다(입자가 먼저 돌고 발진기가 그 자리를 읽음)
    expect(book.relations.get(OSC)!.meanDegree).toBeCloseTo(g.list.length / n, 9)
  })
  it('같은 작품에서 (가) 모두와 결합 (나) 입자 정렬도 값을 결합 세기로 복사 (다) 입자 이웃 그래프를 결합 구조로 — 셋 다 다른 동기화', () => {
    const all = run(firstArtworkProject()).order
    const copy = run(apply(firstArtworkProject(), [edge('copy', SIM, 'coherence', OSC, 'coupling')])).order
    const rel = run(withTopology()).order
    expect(differ(all, rel)).toBe(true)
    expect(differ(copy, rel)).toBe(true)
  })
  it('관계는 입자의 구조를 따른다: 입자 이웃 반경(Radius) 1 → 3이면 발진기 평균 이웃 수가 늘고 질서도가 오른다', () => {
    const near = run(withTopology(), 4), far = run(withTopology(setParam(firstArtworkProject(), SIM, 'radius', 3)), 4)
    expect(mean(far.deg)).toBeGreaterThan(mean(near.deg) * 3)
    expect(mean(far.order.slice(60))).toBeGreaterThan(mean(near.order.slice(60)))
  })
  it('입자를 잠깐 꺼 보면(작품은 그대로) 발진기는 이웃이 없어 제 빠르기로만 돈다', () => {
    const p = withTopology(), book = new SimLive()
    let t = 0
    for (let k = 0; k < 30; k++) { t += 1 / 30; book.step(p, t, 1 / 30, new Set([SIM])) }
    expect(book.relations.get(OSC)).toMatchObject({ meanDegree: 0, isolated: book.oscs.get(OSC)!.osc.count })
  })
})

describe('양방향: 발진기 위상이 입자 상태를 바꾸고, 그 입자 구조가 다시 발진기를 바꾼다', () => {
  it('끌림을 이으면 입자 정렬도가 달라지고, Entrain 0이면 안 이은 것과 비트까지 같다(관계 세기 = 사람이 고치는 값)', () => {
    const topo = run(withTopology()), loop = run(both()), zero = run(both(setParam(firstArtworkProject(), SIM, 'entrain', 0)))
    expect(differ(topo.coh, loop.coh)).toBe(true)
    expect(differ(topo.coh, zero.coh)).toBe(false)
    expect(loop.book.relations.get(SIM)).toMatchObject({ steerFrom: OSC })
  })
  it('관찰(AI·사람 공통)에 발진기 질서도와 관계 사실이 나온다', () => {
    const seen = observeChange(firstArtworkProject(), both(), 3)
    const text = seen.facts.join('\n')
    expect(text).toMatch(/발진기 질서도/)
    expect(text).toMatch(/관계 잇기: .*이웃 그래프.*평균 이웃 [\d.]+/)
    expect(seen.problems).toEqual([])
  })
})

describe('옛 작품(관계 단자가 생기기 전)에서도', () => {
  it('W3(옛 노드)를 열기만 하면 그대로 · 관계 단자에 이을 때 그 연결 명령이 단자를 함께 더하고 실행 취소 한 칸으로 단자까지 빠진다', async () => {
    const { createDocumentStore } = await import('../model/history.ts')
    const r = parseProject(w3Json); if (!r.ok) throw new Error(r.error.message)
    expect(r.document.composition.nodes[SIM]!.ports.some((q) => q.id === 'neighbors')).toBe(false)
    expect(serializeProject(r.document)).toBe(w3Json)
    const store = createDocumentStore(r.document)
    const res = store.dispatch({ id: 't', label: '관계 잇기', origin: 'user', ops: [edge('rel-topo', SIM, 'neighbors', OSC, 'topology')] })
    expect(res.ok).toBe(true)
    expect(store.getSnapshot().document.composition.nodes[OSC]!.ports.some((q) => q.id === 'topology')).toBe(true)
    store.undo()
    expect(serializeProject(store.getSnapshot().document)).toBe(w3Json)
  })
  it('W4 = W3 + 관계 고리 두 줄: AI가 쓴 혼돈 소리의 x(표면 에너지)까지 관계가 바꾼다', () => {
    const w4 = parseProject(w4Json), w3 = parseProject(w3Json)
    if (!w4.ok || !w3.ok) throw new Error('parse')
    const energy = (p: Project) => { const book = new SimLive(), xs: number[] = []; let t = 0; for (let k = 0; k < 120; k++) { t += 1 / 30; xs.push(book.step(p, t, 1 / 30).get('node-form3d:energy') ?? 0) } return xs }
    expect(differ(energy(w3.document), energy(w4.document))).toBe(true)
    expect(w4.document.composition.edgeOrder.length).toBe(w3.document.composition.edgeOrder.length + 2)
  })
})
