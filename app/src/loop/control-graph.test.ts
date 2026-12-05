import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import type { GraphNode, Port, Project } from '../model/types.ts'
import { CONTROL_TICK_S, controlAt, soundEffectOf, traceControl, zeroDelayCycleEdges } from './control-graph.ts'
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
    expect(ex['d1']).toEqual(['web-audio', 'orbit']) // MOCK-REMOVE-01: 같은 Mapper가 궤도 입자 force로도 이어짐(연결대로)
    expect(ex['m2']).toEqual(['web-audio', 'orbit'])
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

  it('Q-12 0-지연 순환: 구조 판정이 막은 연결은 소리도 읽지 않는다(값을 지어내지 않음), 나머지는 그대로', () => {
    const p = createSeedProject()
    const before = controlAt(p, FM_NODE, 'mod', 3)
    const fmIn = p.composition.nodes['node-mapper']!.ports.find((x) => x.id === 'in')!
    fmIn.accepts = 'multi'; fmIn.combine = 'control-sum'
    wire(p, 'loop', 'node-mapper', 'node-mapper') // Delay 없이 자기에게
    expect(zeroDelayCycleEdges(p.composition).has('loop')).toBe(true)
    expect(controlAt(p, FM_NODE, 'mod', 3)).toBeCloseTo(before, 12) // 막힌 고리는 0, 바람 쪽은 전과 같음
    expect(traceControl(p, FM_NODE, 'mod').nodes).toContain('node-sensor-noise')
    add(p, delay('d', 2)); wire(p, 'via-delay', 'node-mapper', 'd'); wire(p, 'back', 'd', 'node-mapper') // Delay를 지나는 고리는 계산
    expect(zeroDelayCycleEdges(p.composition).has('back')).toBe(false)
    expect(controlAt(p, FM_NODE, 'mod', 3)).toBeGreaterThan(before)
  })

  it('Q-12 갈라졌다 다시 만나는 그물·더하기 고리도 계산이 폭발하지 않는다(같은 노드·시각은 한 번)', () => {
    const p = createSeedProject()
    let prev = 'node-sensor-noise'
    for (let i = 0; i < 24; i++) { // 24단 사다리: 각 단이 앞 단을 두 번(두 길로) 읽음 — 메모 없으면 2^24번
      const a = mapper(`a${i}`, 0.9), b = mapper(`b${i}`, 0.9), m = mapper(`m${i}`, 0.5)
      m.ports[0] = { id: 'in', label: 'in', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }
      add(p, a); add(p, b); add(p, m)
      wire(p, `pa${i}`, prev, a.id); wire(p, `pb${i}`, prev, b.id); wire(p, `am${i}`, a.id, m.id); wire(p, `bm${i}`, b.id, m.id)
      prev = m.id
    }
    expect(p.composition.edges['edge-mapper-audio']).toBeTruthy()
    cut(p, 'edge-mapper-audio'); wire(p, 'to-fm', prev, FM_NODE, 'mod')
    expect(traceControl(p, FM_NODE, 'mod').nodes).toContain('a0') // 사다리가 정말 소리 조절에 이어짐
    const t0 = performance.now()
    const v = controlAt(p, FM_NODE, 'mod', 2)
    expect(v).toBeCloseTo(windAt(2, 7, 0.5) * 0.9 ** 24, 9) // 바람에서 바로 시작, 각 단: (0.9 + 0.9) × 0.5 — 메모 없으면 2^24번(실제로 60초 넘게 멈춤을 확인)
    expect(performance.now() - t0).toBeLessThan(200)
  })

  it('Q-20 하나씩 꺼 보기: 원인을 알고 만든 구조에서 계산이 원인을 정확히 가리킨다(추정 아님)', () => {
    const p = createSeedProject()
    // 소리 조절 = 바람 → Mapper(0.6) 그대로 + 두 번째 줄: 바람 → 세기 0인 Mapper "zero" (지금 값으로는 소리에 0)
    const fm = p.composition.nodes[FM_NODE]!.ports.find((x) => x.id === 'mod')!
    fm.accepts = 'multi'; fm.combine = 'control-sum'
    add(p, mapper('zero', 0)); wire(p, 'w-zero', 'node-sensor-noise', 'zero'); wire(p, 'zero-fm', 'zero', FM_NODE, 'mod')
    const voices = [FM_NODE]
    const mapperFx = soundEffectOf(p, 'node-mapper', voices), zeroFx = soundEffectOf(p, 'zero', voices), windFx = soundEffectOf(p, 'node-sensor-noise', voices)
    expect(mapperFx).toMatchObject({ reaches: true, silentWithout: true }) // zero 줄이 0이므로 Mapper를 빼면 변조가 0
    expect(mapperFx.change).toBeCloseTo(1, 9)
    expect(zeroFx).toMatchObject({ reaches: true, change: 0, silentWithout: false }) // 이어져 있지만 지금 값으론 원인 아님
    expect(windFx.silentWithout).toBe(true)
    expect(soundEffectOf(p, 'node-particle-motion', voices).reaches).toBe(false) // 소리 위쪽이 아님
    // 일부러 바꿈: zero의 세기를 올리면 이제 그것도 원인 — 비율은 실제 기여만큼(0.6×0.9 : 0.3)
    p.composition.nodes.zero!.params[0]!.base = 0.3
    const z2 = soundEffectOf(p, 'zero', voices), m2 = soundEffectOf(p, 'node-mapper', voices)
    expect(z2.change).toBeCloseTo(0.3 / (0.3 + 0.54), 6)
    expect(m2.change).toBeCloseTo(0.54 / (0.3 + 0.54), 6)
    // 끄기 = 그 노드의 연결을 뺀 것과 같은 값(지어내지 않음), 작품은 안 바뀜
    const before = JSON.stringify(p)
    const q = structuredClone(p); cut(q, 'zero-fm')
    expect(controlAt(p, FM_NODE, 'mod', 2, new Set(['zero']))).toBeCloseTo(controlAt(q, FM_NODE, 'mod', 2), 12)
    expect(JSON.stringify(p)).toBe(before)
  })
})
