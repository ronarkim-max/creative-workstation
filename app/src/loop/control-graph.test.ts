import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import type { GraphNode, Port, Project } from '../model/types.ts'
import { CONTROL_TICK_S, controlAt, traceControl } from './control-graph.ts'
import { FM_NODE } from './fm.ts'
import { plan } from './plan.ts'
import { windAt } from './signal.ts'

const port = (id: string, direction: 'in' | 'out') => ({ id, label: id, direction, domain: 'control', ...(direction === 'in' ? { accepts: 'single' } : {}) }) as Port
const add = (p: Project, node: GraphNode) => { p.composition.nodes[node.id] = node; p.composition.nodeOrder.push(node.id) }
const wire = (p: Project, id: string, from: string, to: string, toPort = 'in') => { p.composition.edges[id] = { id, source: { nodeId: from, portId: 'out' }, target: { nodeId: to, portId: toPort } }; p.composition.edgeOrder.push(id) }
const cut = (p: Project, id: string) => { delete p.composition.edges[id]; p.composition.edgeOrder = p.composition.edgeOrder.filter((x) => x !== id) }
const mapper = (id: string, amount: number): GraphNode => ({ id, kind: 'mapper', label: id, mock: true, ports: [port('in', 'in'), port('out', 'out')], params: [{ id: 'amount', label: 'Amount', base: amount, min: 0, max: 1 }], feedthrough: [['in', 'out']] })
const delay = (id: string, ticks: number): GraphNode => ({ id, kind: 'delay', label: id, mock: true, ports: [port('in', 'in'), port('out', 'out')], params: [], feedthrough: [], delay: { amount: ticks, unit: 'control-ticks' } })

describe('Q-06 실제 소리의 조절 입력을 연결대로 계산', () => {
  it('예제는 전과 똑같은 값(바람 × Mapper 세기)', () => {
    const p = createSeedProject()
    for (const t of [0, 0.5, 3.2, 17]) expect(controlAt(p, FM_NODE, 'mod', t)).toBeCloseTo(windAt(t, 7, 0.5) * 0.6 * 0.9, 12)
  })

  it('사이에 끼운 Mapper는 곱해지고 Delay는 그만큼 전 시각을 읽는다(랜덤 시작이 만드는 구조)', () => {
    const p = createSeedProject()
    cut(p, 'edge-sensor-mapper')
    add(p, mapper('m2', 0.5)); add(p, delay('d1', 6))
    wire(p, 'a', 'node-sensor-noise', 'd1'); wire(p, 'b', 'd1', 'm2'); wire(p, 'c', 'm2', 'node-mapper')
    const t = 2
    expect(controlAt(p, FM_NODE, 'mod', t)).toBeCloseTo(windAt(t - 6 * CONTROL_TICK_S, 7, 0.5) * 0.5 * 0.6 * 0.9, 12)
    expect(controlAt(p, FM_NODE, 'mod', 0.1)).toBe(0) // 지연이 시작 전 시각을 가리키면 0
    const tr = traceControl(p, FM_NODE, 'mod')
    expect(tr.nodes.sort()).toEqual(['d1', 'm2', 'node-mapper', 'node-sensor-noise'].sort())
    expect(tr.unsupported.size).toBe(0)
    // plan(구조 화면 표시)도 같은 규칙: 끼운 단계가 실제 소리에 반영됨
    const ex = Object.fromEntries(plan(p).nodes.map((n) => [n.id, n.executors]))
    expect(ex['d1']).toEqual(['web-audio'])
    expect(ex['m2']).toEqual(['web-audio'])
  })

  it('새로 붙인 센서는 자기 Seed·Rate의 바람, 계산 못 하는 종류는 지어내지 않고 0 + 이유', () => {
    const p = createSeedProject()
    const sensor2 = structuredClone(p.composition.nodes['node-sensor-noise']!)
    sensor2.id = 's2'; sensor2.params.find((x) => x.id === 'seed')!.base = 99
    add(p, sensor2)
    cut(p, 'edge-sensor-mapper'); wire(p, 'x', 's2', 'node-mapper')
    expect(controlAt(p, FM_NODE, 'mod', 1)).toBeCloseTo(windAt(1, 99, 0.5) * 0.6 * 0.9, 12)
    // 이벤트 같은 다른 종류를 mod에 바로
    add(p, { id: 'ev', kind: 'event', label: 'ev', mock: true, ports: [port('out', 'out')], params: [], feedthrough: [] } as unknown as GraphNode)
    cut(p, 'edge-mapper-audio'); wire(p, 'y', 'ev', FM_NODE, 'mod')
    expect(controlAt(p, FM_NODE, 'mod', 1)).toBe(0)
    expect(traceControl(p, FM_NODE, 'mod').unsupported.get('ev')).toContain('아직 계산 못 함')
    const ev = plan(p).nodes.find((n) => n.id === 'ev')!
    expect(ev.executors).toEqual([])
    expect(ev.why[0]).toContain('실제 소리 조절 입력에 이어져 있지만')
  })

  it('Delay를 지나는 되먹임은 끝없이 돌지 않는다', () => {
    const p = createSeedProject()
    add(p, delay('fb', 1))
    cut(p, 'edge-sensor-mapper'); wire(p, 'a', 'node-mapper', 'fb'); wire(p, 'b', 'fb', 'node-mapper')
    const v = controlAt(p, FM_NODE, 'mod', 5)
    expect(Number.isFinite(v)).toBe(true)
    expect(v).toBe(0) // 바람이 들어오는 곳이 없음
  })
})
