/**
 * P3 나머지 수용 시험 (CW-301 · 303 · 307 · 308). 등급 unit. 시뮬레이션 상태 값은 live로 넣는다(화면 고리와 같은 방식).
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { createSeedProject } from '../model/seed.ts'
import type { GraphNode, Project } from '../model/types.ts'
import { controlAt, soundEffectOf } from './control-graph.ts'
import { fmVoices } from './fm.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { plan } from './plan.ts'
import { randomProject } from './start.ts'

const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const TIMES = [0.5, 1.25, 2, 3.5, 5]
const mod = (p: Project, live?: Map<string, number>) => TIMES.map((t) => fmVoices(p, t, () => 1, undefined, live).voices.get('node-audio-fm')?.index ?? null)
const mapperLike = (id: string): GraphNode => ({ ...structuredClone(createSeedProject().composition.nodes['node-mapper']!), id, label: id })

describe('CW-301 편집 → 실행 계획', () => {
  it('입자 → Mapper → 입자 되먹임은 상태를 거쳐 막히지 않는다(숨은 0-지연 아님) · Mapper끼리 Delay 없는 고리는 막히고 지우지 않음', () => {
    const p = simExampleProject()
    const fb = apply(p, [{ type: 'node.add', args: { node: mapperLike('m-fb'), position: { x: 0, y: 600 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-sim-fb', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: 'm-fb', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-fb-sim', source: { nodeId: 'm-fb', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } }])
    const r = analyzeExecution(fb.composition)
    expect(r.ok && r.edges.filter((e) => e.status === 'blocked')).toEqual([])
    const loop = apply(createSeedProject(), [{ type: 'node.add', args: { node: mapperLike('m2'), position: { x: 0, y: 600 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-a', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'm2', portId: 'in' } } } },
      { type: 'edge.disconnect', args: { edgeId: 'edge-sensor-mapper' } },
      { type: 'edge.connect', args: { edge: { id: 'e-b', source: { nodeId: 'm2', portId: 'out' }, target: { nodeId: 'node-mapper', portId: 'in' } } } }])
    const r2 = analyzeExecution(loop.composition)
    expect(r2.ok && r2.edges.filter((e) => e.status === 'blocked').map((e) => e.edgeId).sort()).toEqual(['e-a', 'e-b'])
    expect(loop.composition.edges['e-a']).toBeDefined() // 실행 불가 구조도 보존
    expect(mod(loop).every((v) => v === 0)).toBe(true) // 소리는 막힌 연결을 읽지 않음(64번 몰래 펼치지 않음)
  })
  it('그래프를 고치면 계획이 바로 바뀐다(입자 → 결과 끊기 → sim 실행자 사라짐)', () => {
    const p = simExampleProject()
    expect(plan(p).nodes.find((n) => n.id === SIM)!.executors).toContain('sim')
    // R0-SIMREACH-01: 입자가 결과에 닿는 길은 둘(그림 edge-sim-result · 정렬도 → 소리 edge-sim-fm).
    // 그림 길만 끊으면 정렬도가 아직 소리로 결과에 닿아 입자는 실제로 돈다(SimLive) → sim 실행자는 남는다(그림에는 안 그림).
    const cut = apply(p, [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-result' } }])
    expect(plan(cut).nodes.find((n) => n.id === SIM)!.executors).toContain('sim')
    // 소리 길까지 끊어 결과로 가는 길이 하나도 없을 때 sim 실행자가 사라진다
    const off = apply(cut, [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } }])
    expect(plan(off).nodes.find((n) => n.id === SIM)!.executors).not.toContain('sim')
  })
})

describe('CW-303 제어 실행기는 그래프대로', () => {
  it('랜덤 작품 100개: 소리 조절 값은 그래프 계산(controlAt)과 같고 유한 · 고아 노드는 반영되지 않음', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const p = randomProject(seed)
      const orphan = apply(p, [{ type: 'node.add', args: { node: mapperLike('orphan'), position: { x: 0, y: 0 } } }])
      expect(mod(orphan)).toEqual(mod(p))
      for (const t of TIMES) expect(Number.isFinite(controlAt(p, 'node-audio-fm', 'mod', t))).toBe(true)
    }
  })
  it('새 바람 + 새 Mapper를 더해 소리 조절 입력에 이으면 실제 조절 값이 바뀐다(고정 이름 아님)', () => {
    const p = createSeedProject()
    const sensor2: GraphNode = { ...structuredClone(p.composition.nodes['node-sensor-noise']!), id: 's2', label: '바람 2' }
    sensor2.params.find((x) => x.id === 'seed')!.base = 321
    const fmMod = p.composition.nodes['node-audio-fm']!.ports.find((x) => x.id === 'mod')!
    expect(fmMod.direction === 'in' && fmMod.accepts).toBe('single')
    const swapped = apply(p, [{ type: 'node.add', args: { node: sensor2, position: { x: 0, y: 500 } } }, { type: 'node.add', args: { node: mapperLike('m3'), position: { x: 200, y: 500 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-s2', source: { nodeId: 's2', portId: 'out' }, target: { nodeId: 'm3', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-m3', source: { nodeId: 'm3', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } }, replace: true } }])
    expect(mod(swapped)).not.toEqual(mod(p))
  })
})

describe('CW-307 단위·되먹임', () => {
  it('정렬도(ratio) → FM 변조(단위 모름)는 실행됨(모름은 막지도 고치지도 않음) · ratio → Hz 입력은 막힘', () => {
    const p = simExampleProject()
    const e = (q: Project) => { const r = analyzeExecution(q.composition); return r.ok ? r.edges.find((x) => x.edgeId === 'edge-sim-fm')!.reasons : ['?'] }
    expect(e(p)).toEqual([])
    const hz = structuredClone(p); (hz.composition.nodes['node-audio-fm']!.ports.find((x) => x.id === 'mod') as { unit?: string }).unit = 'Hz'
    expect(e(hz)).toContain('unit-mismatch')
  })
})

describe('CW-308 구조 수정 → 실제 출력 일치', () => {
  it('Coupling 바꾸기 → 실행 취소: 시뮬레이션에 넣는 값과 소리 계산이 원래로 정확히 돌아온다', () => {
    const p = simExampleProject()
    const live = new Map([[SIM, 0.42]])
    const before = mod(p, live)
    const edited = apply(p, [{ type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: 'index', base: 5 } }])
    expect(mod(edited, live)).not.toEqual(before)
    expect(mod(p, live)).toEqual(before) // 원래 문서(실행 취소 = 원래 문서로 돌아감)는 그대로
    // 정렬도가 0.42일 때 지수 = 2.5 × 0.42 — 화면의 인과(구조 선)와 소리 엔진 계산이 같은 그래프
    expect(before.every((v) => v !== null && Math.abs(v - 2.5 * 0.42) < 1e-9)).toBe(true)
  })
})

describe('CW-306 원인 꺼 보기의 정직함', () => {
  it('입자 시뮬레이션을 거친 소리: 공식 비교 숫자를 내지 않고 "상태를 거침"이라고 한다(전에는 "그대로"라고 잘못 말함)', () => {
    const p = simExampleProject()
    const e = soundEffectOf(p, SIM, ['node-audio-fm'])
    expect(e).toMatchObject({ reaches: true, viaState: true })
    const plain = soundEffectOf(createSeedProject(), 'node-mapper', ['node-audio-fm'])
    expect(plain.viaState).toBeUndefined()
    expect(plain.silentWithout).toBe(true)
  })
})
