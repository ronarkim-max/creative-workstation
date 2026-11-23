// CW-300 UCR typed 작품 계약: TYPE-01(단위·형태 강제, 태그 열림) · STATE-01(상태 슬롯) · effect 선언 → 계산된 다시 돌리기 보증.
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from './commands.ts'
import { analyzeExecution } from './execution.ts'
import { inheritableSlots, replayOf } from './replay.ts'
import { createSeedProject } from './seed.ts'
import { parseProject, serializeProject } from './session.ts'
import type { GraphNode, Project } from './types.ts'
import { unitRelation } from './units.ts'
import { plan } from '../loop/plan.ts'
import benchA from '../../fixtures/benchmarks/A-wind-mapper-fm.v3.json?raw'

const apply = (p: Project, ops: Op[]) => executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops })
const node = (id: string, outUnit?: string, inUnit?: string, extra: Partial<GraphNode> = {}): GraphNode => ({
  id, kind: 'mapper', label: id, mock: false, params: [],
  ports: [{ id: 'in', label: 'In', direction: 'in', domain: 'control', accepts: 'single', ...(inUnit ? { unit: inUnit } : {}) }, { id: 'out', label: 'Out', direction: 'out', domain: 'control', ...(outUnit ? { unit: outUnit } : {}) }],
  ...extra,
})
const chain = (a: GraphNode, b: GraphNode) => apply(createSeedProject(), [
  { type: 'node.add', args: { node: a, position: { x: 0, y: 0 } } }, { type: 'node.add', args: { node: b, position: { x: 1, y: 0 } } },
  { type: 'edge.connect', args: { edge: { id: 'e-ab', source: { nodeId: a.id, portId: 'out' }, target: { nodeId: b.id, portId: 'in' } } } },
])
const edgeReasons = (p: Project) => { const r = analyzeExecution(p.composition); return r.ok ? r.edges.find((e) => e.edgeId === 'e-ab')!.reasons : ['structure'] }

describe('CW-300 TYPE-01 단위·형태', () => {
  it('같은 차원은 변환 배율, 다른 차원은 mismatch, 모르는 이름·빈 칸은 unknown(막지 않음)', () => {
    expect(unitRelation('ms', 's')).toEqual({ kind: 'convert', factor: 0.001 })
    expect(unitRelation('Hz', 'Hz')).toEqual({ kind: 'same' })
    expect(unitRelation('Hz', 'm')).toEqual({ kind: 'mismatch', from: 'frequency', to: 'length' })
    expect(unitRelation('Hz', undefined).kind).toBe('unknown')
    expect(unitRelation('constructor', 'Hz').kind).toBe('unknown') // 표에 없는 이름(객체 안 숨은 이름 포함)
    expect(unitRelation('dB', 'ratio').kind).toBe('mismatch') // 비선형은 배율로 몰래 바꾸지 않음 — Mapping
  })
  it('Hz → m 연결: 저장은 되지만 실행은 막히고 이유가 있다 · ms → s는 실행됨', () => {
    const bad = chain(node('a', 'Hz'), node('b', undefined, 'm'))
    expect(bad.ok).toBe(true) // 저장·편집은 막지 않음
    if (bad.ok) { expect(edgeReasons(bad.state.document)).toContain('unit-mismatch'); expect(parseProject(serializeProject(bad.state.document)).ok).toBe(true) }
    const ok = chain(node('a', 'ms'), node('b', undefined, 's'))
    if (ok.ok) expect(edgeReasons(ok.state.document)).toEqual([])
  })
  it('값 형태가 다르면 실행 막힘(scalar → color)', () => {
    const a = node('a'), b = node('b'); (a.ports[1] as { shape?: string }).shape = 'scalar'; (b.ports[0] as { shape?: string }).shape = 'color'
    const r = chain(a, b)
    if (r.ok) expect(edgeReasons(r.state.document)).toContain('shape-mismatch')
  })
  it('의미 태그는 아무 말이나(열림) — 검사하지 않고 저장·다시 열기 그대로', () => {
    const r = chain(node('a', undefined, undefined, { tags: ['바람의 망설임', 'my-own-concept'] }), node('b'))
    expect(r.ok).toBe(true)
    if (r.ok) { const again = parseProject(serializeProject(r.state.document)); expect(again.ok && again.document.composition.nodes['a']!.tags).toEqual(['바람의 망설임', 'my-own-concept']) }
  })
})

describe('CW-300 STATE-01 · effect 선언', () => {
  it('상태 슬롯·effect는 저장·다시 열기 그대로, 모르는 effect·잘못된 슬롯은 명령 단계에서 거절', () => {
    const sim = node('sim', undefined, undefined, { effects: ['stateful', 'reads-time'], state: [{ id: 'positions', label: '입자 위치', shape: 'buffer', version: 1 }, { id: 'rng', label: '내부', shape: 'opaque', version: 1 }] })
    const r = chain(sim, node('b'))
    expect(r.ok).toBe(true)
    if (r.ok) { const again = parseProject(serializeProject(r.state.document)); expect(again.ok && again.document.composition.nodes['sim']!.state).toEqual(sim.state) }
    expect(chain(node('x', undefined, undefined, { effects: ['magic' as never] }), node('b')).ok).toBe(false)
    expect(chain(node('y', undefined, undefined, { state: [{ id: 's', label: 's', shape: 'buffer', version: -1 }] }), node('b')).ok).toBe(false)
  })
  it('다시 돌리기 보증은 선언에서 계산: 없음=비결정일 수 있음 · 순수=결정적 · 상태=상태 필요 · 난수/바깥 입력=기록 필요 · 장치 출력은 바깥 효과', () => {
    expect(replayOf({}).grade).toBe('undeclared')
    expect(replayOf({ effects: ['pure'] }).grade).toBe('deterministic')
    expect(replayOf({ effects: ['reads-time', 'stateful'] }).grade).toBe('needs-state')
    expect(replayOf({ effects: ['external-read'] }).grade).toBe('needs-record')
    expect(replayOf({ effects: ['device-output'] })).toMatchObject({ grade: 'deterministic', outward: true })
    const p = plan(createSeedProject())
    expect(p.nodes.find((n) => n.id === 'node-mapper')!.replay!.grade).toBe('deterministic')
    expect(p.nodes.find((n) => n.id === 'node-result')!.replay!.outward).toBe(true)
  })
  it('알고리즘 교체: 같은 id·형태·판인 슬롯만 이어받고, 나머지는 이유와 함께 남김(몰래 끼우지 않음)', () => {
    const old = [{ id: 'pos', label: 'p', shape: 'buffer' as const, version: 1 }, { id: 'vel', label: 'v', shape: 'buffer' as const, version: 1 }, { id: 'blob', label: 'b', shape: 'opaque' as const, version: 1 }, { id: 'gone', label: 'g', shape: 'scalar' as const, version: 1 }]
    const neu = [{ id: 'pos', label: 'p', shape: 'buffer' as const, version: 1 }, { id: 'vel', label: 'v', shape: 'buffer' as const, version: 2 }, { id: 'blob', label: 'b', shape: 'opaque' as const, version: 1 }]
    const r = inheritableSlots(old, neu)
    expect(r.carried).toEqual(['pos'])
    expect(r.dropped.map((d) => d.id)).toEqual(['vel', 'blob', 'gone'])
  })
})

describe('CW-300 옛 파일', () => {
  it('새 칸이 없는 v3 파일(기준 작품 A)은 그대로 열리고 다시 저장해도 같은 글(몰래 채우지 않음)', () => {
    const r = parseProject(benchA)
    expect(r.ok).toBe(true)
    if (r.ok) expect(serializeProject(r.document) + '\n').toBe(benchA)
  })
})
