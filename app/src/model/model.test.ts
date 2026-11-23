import { describe, expect, it } from 'vitest'
import { createSeedProject } from './seed.ts'
import type { Edge, GraphNode, Port, Project, WorkspaceState } from './types.ts'
import { assertValidProject, validateProject, validateStructure, type IssueCode } from './validate.ts'

function codes(project: Project): IssueCode[] {
  return validateProject(project).map((i) => i.code)
}

function node(p: Project, id: string): GraphNode {
  const n = p.composition.nodes[id]
  if (!n) throw new Error(`no node ${id}`)
  return n
}

function edge(p: Project, id: string): Edge {
  const e = p.composition.edges[id]
  if (!e) throw new Error(`no edge ${id}`)
  return e
}

function dropEdge(p: Project, id: string): void {
  delete p.composition.edges[id]
  p.composition.edgeOrder = p.composition.edgeOrder.filter((e) => e !== id)
}

function addEdge(p: Project, e: Edge): void {
  p.composition.edges[e.id] = e
  p.composition.edgeOrder.push(e.id)
}

type Has<T, K extends string> = K extends keyof T ? true : false

describe('seed 작품 (UI-001-T02, T03-1)', () => {
  it('무결성 검사를 통과한다', () => {
    expect(validateProject(createSeedProject())).toEqual([])
  })

  it('요구된 5개 노드와 5개 연결을 가진다', () => {
    const p = createSeedProject()
    expect(p.composition.nodeOrder.map((id) => node(p, id).label)).toEqual([
      'Sensor/Noise',
      'Mapper',
      'Audio FM',
      'Particle Motion',
      'Result',
    ])
    expect(p.composition.edgeOrder).toHaveLength(5)
    expect(Object.keys(p.composition.edges)).toHaveLength(5)
  })

  it('하나의 제어값(Mapper)이 오디오와 파티클 두 매체로 연결된다(출력 fan-out 허용)', () => {
    const p = createSeedProject()
    const fromMapper = Object.values(p.composition.edges)
      .filter((e) => e.source.nodeId === 'node-mapper')
      .map((e) => e.target.nodeId)
    expect(fromMapper.sort()).toEqual(['node-audio-fm', 'node-particle-motion'])
    expect(validateProject(p)).toEqual([])
  })

  it('MOCK-REMOVE-01: 어떤 노드도 mock으로 표시되지 않는다(모두 연결대로 실제 계산)', () => {
    expect(Object.values(createSeedProject().composition.nodes).some((n) => n.mock)).toBe(false)
  })

  it('ID가 안정적이다: 재생성·JSON 왕복 후에도 동일', () => {
    const ids = (p: Project) => ({ nodes: p.composition.nodeOrder, edges: p.composition.edgeOrder })
    const a = createSeedProject()
    const b = createSeedProject()
    const roundTrip = JSON.parse(JSON.stringify(a)) as Project
    expect(ids(b)).toEqual(ids(a))
    expect(roundTrip).toEqual(a)
    expect(validateProject(roundTrip)).toEqual([])
    expect(ids(roundTrip)).toEqual(ids(a))
    expect(ids(a).nodes).toEqual([
      'node-sensor-noise',
      'node-mapper',
      'node-audio-fm',
      'node-particle-motion',
      'node-result',
    ])
    expect(ids(a).edges).toEqual([
      'edge-sensor-mapper',
      'edge-mapper-audio',
      'edge-mapper-particle',
      'edge-audio-result',
      'edge-particle-result',
    ])
  })

  it('호출마다 독립된 객체를 반환한다(변경이 공유되지 않음)', () => {
    const a = createSeedProject()
    const b = createSeedProject()
    node(a, 'node-sensor-noise').params[0]!.base = 0.99
    a.layout.nodes['node-mapper']!.x = 1
    a.composition.nodeOrder.pop()
    expect(node(b, 'node-sensor-noise').params[0]!.base).toBe(0.5)
    expect(b.layout.nodes['node-mapper']!.x).toBe(260)
    expect(b.composition.nodeOrder).toHaveLength(5)
  })

  it('좌표·도메인·정책·feedthrough가 계약대로 유지된다', () => {
    const p = createSeedProject()
    expect(p.layout.nodes).toEqual({
      'node-sensor-noise': { x: 0, y: 120 },
      'node-mapper': { x: 260, y: 120 },
      'node-audio-fm': { x: 540, y: 20 },
      'node-particle-motion': { x: 540, y: 220 },
      'node-result': { x: 820, y: 120 },
    })
    const inputs = Object.values(p.composition.nodes).flatMap((n) => n.ports.filter((pt) => pt.direction === 'in'))
    // 꽂는 자리(motion) + 결과의 소리 입력(AUDIO-MIX-Q 승인 2026-11-05)만 여러 개 + 명시 결합(MODEL-20261031-001: multi 입력 명시 결합 정책). 나머지는 single.
    const resultAudio = node(p, 'node-result').ports.find((pt) => pt.id === 'audio')!
    expect([resultAudio.accepts, resultAudio.combine]).toEqual(['multi', 'audio-sum'])
    expect(inputs.filter((pt) => pt.id !== 'motion' && pt !== resultAudio).every((pt) => pt.accepts === 'single')).toBe(true)
    expect(inputs.filter((pt) => pt.id === 'motion').map((pt) => [pt.accepts, pt.combine, pt.domain])).toEqual([['multi', 'control-sum', 'control'], ['multi', 'control-sum', 'control']])
    expect(node(p, 'node-result').ports.map((pt) => pt.domain)).toEqual(['audio', 'image'])
    expect(node(p, 'node-mapper').feedthrough).toEqual([['in', 'out']])
    expect(node(p, 'node-particle-motion').feedthrough).toEqual([['force', 'out'], ['motion', 'out']])
    expect(node(p, 'node-sensor-noise').feedthrough).toEqual([])
    expect(node(p, 'node-result').feedthrough).toEqual([])
    expect(node(p, 'node-mapper').params[0]).not.toHaveProperty('value')
  })
})

describe('작품/배치/작업공간 분리 (T03-1)', () => {
  it('schemaVersion 3(UCR-FORMAT-Q)이며 GraphNode에 position, Project에 selection이 없다', () => {
    const p = createSeedProject()
    const noPosition: Has<GraphNode, 'position'> = false
    const noSelection: Has<Project, 'selection'> = false
    const ws: WorkspaceState = { selection: { nodeIds: ['node-mapper'] } }
    expect(p.schemaVersion).toBe(3)
    expect(noPosition).toBe(false)
    expect(noSelection).toBe(false)
    expect(Object.values(p.composition.nodes).some((n) => 'position' in n)).toBe(false)
    expect('selection' in p).toBe(false)
    expect(ws.selection.nodeIds).toEqual(['node-mapper'])
  })

  it('잘못된 schemaVersion을 거부한다', () => {
    const legacy = Object.assign(createSeedProject(), { schemaVersion: 1 })
    expect(codes(legacy)).toContain('invalid-schema-version')
  })

  it('validateStructure는 그래프만, validateProject는 레이아웃까지 검사한다', () => {
    const p = createSeedProject()
    delete p.layout.nodes['node-result']
    expect(validateStructure(p.composition)).toEqual([])
    expect(codes(p)).toContain('layout-missing-node')
  })
})

describe('무결성 검사: 잘못된 작품을 거부한다 (음성 테스트)', () => {
  it('존재하지 않는 노드를 참조하는 엣지', () => {
    const p = createSeedProject()
    edge(p, 'edge-sensor-mapper').target.nodeId = 'node-ghost'
    expect(codes(p)).toContain('unknown-node')
  })

  it('존재하지 않는 포트를 참조하는 엣지', () => {
    const p = createSeedProject()
    edge(p, 'edge-sensor-mapper').source.portId = 'nope'
    expect(codes(p)).toContain('unknown-port')
  })

  it('방향이 틀린 연결(입력 포트를 source로 사용)', () => {
    const p = createSeedProject()
    edge(p, 'edge-sensor-mapper').source = { nodeId: 'node-mapper', portId: 'in' }
    expect(codes(p)).toContain('wrong-direction')
  })

  it('중복 노드 ID(다른 레코드 키 아래 같은 id)', () => {
    const p = createSeedProject()
    p.composition.nodes['node-extra'] = { ...structuredClone(node(p, 'node-mapper')), id: 'node-sensor-noise' }
    expect(codes(p)).toContain('duplicate-node-id')
  })

  it('중복 엣지 ID와 같은 포트 쌍의 중복 연결', () => {
    const p = createSeedProject()
    const first = edge(p, 'edge-sensor-mapper')
    p.composition.edges['edge-copy'] = { ...structuredClone(first), id: first.id }
    expect(codes(p)).toEqual(expect.arrayContaining(['duplicate-edge-id', 'duplicate-edge']))
  })

  it('노드 내 중복 포트/파라미터 ID', () => {
    const p = createSeedProject()
    const mapper = node(p, 'node-mapper')
    mapper.ports.push({ id: 'in', label: 'dup', direction: 'in', domain: 'control', accepts: 'single' })
    mapper.params.push({ id: 'amount', label: 'dup', base: 0, min: 0, max: 1 })
    expect(codes(p)).toEqual(expect.arrayContaining(['duplicate-port-id', 'duplicate-param-id']))
  })

  it('범위 밖 파라미터 값, 뒤집힌 범위', () => {
    const p = createSeedProject()
    node(p, 'node-mapper').params[0]!.base = 5
    expect(codes(p)).toContain('param-out-of-range')
    const q = createSeedProject()
    node(q, 'node-mapper').params[0]!.min = 2
    expect(codes(q)).toContain('invalid-param-range')
  })

  it('assertValidProject는 문제 코드를 담은 오류를 던진다', () => {
    const p = createSeedProject()
    edge(p, 'edge-sensor-mapper').target.nodeId = 'node-ghost'
    expect(() => assertValidProject(p)).toThrow(/unknown-node/)
    expect(() => assertValidProject(createSeedProject())).not.toThrow()
  })

  it('순환(피드백) 연결은 거부하지 않는다(ASSUMPTION: 창작 기법 보호)', () => {
    const p = createSeedProject()
    dropEdge(p, 'edge-sensor-mapper') // 기존 단일 입력 엣지를 제거해 순환 유효성만 검사
    addEdge(p, {
      id: 'edge-feedback',
      source: { nodeId: 'node-mapper', portId: 'out' },
      target: { nodeId: 'node-mapper', portId: 'in' },
    })
    expect(validateProject(p)).toEqual([])
  })
})

describe('구조 무결성 (T03-1)', () => {
  it('single 입력에 엣지 2개는 거부, multi로 바꾸면 구조상 허용', () => {
    const p = createSeedProject()
    addEdge(p, {
      id: 'edge-extra',
      source: { nodeId: 'node-audio-fm', portId: 'out' },
      target: { nodeId: 'node-mapper', portId: 'in' },
    })
    expect(codes(p)).toContain('single-input-occupied')
    const mapper = node(p, 'node-mapper')
    mapper.ports = mapper.ports.map((pt): Port => (pt.direction === 'in' ? { ...pt, accepts: 'multi' } : pt))
    expect(validateProject(p)).toEqual([])
  })

  it('레코드 키와 id 불일치', () => {
    const p = createSeedProject()
    node(p, 'node-mapper').id = 'other'
    expect(codes(p)).toContain('record-key-mismatch')
  })

  it('순서 목록의 누락·반복·미지 항목', () => {
    const missing = createSeedProject()
    missing.composition.nodeOrder.pop()
    expect(codes(missing)).toContain('order-missing')
    const repeated = createSeedProject()
    repeated.composition.edgeOrder.push('edge-mapper-audio')
    expect(codes(repeated)).toContain('order-duplicate')
    const unknown = createSeedProject()
    unknown.composition.nodeOrder.push('node-ghost')
    expect(codes(unknown)).toContain('order-unknown')
  })

  it('레이아웃의 누락·추가 노드', () => {
    const p = createSeedProject()
    delete p.layout.nodes['node-result']
    p.layout.nodes['node-ghost'] = { x: 0, y: 0 }
    expect(codes(p)).toEqual(expect.arrayContaining(['layout-missing-node', 'layout-extra-node']))
  })

  it('NaN/Infinity를 거부한다(base, 범위, 좌표)', () => {
    const a = createSeedProject()
    node(a, 'node-mapper').params[0]!.base = Number.NaN
    expect(codes(a)).toContain('non-finite-number')
    const b = createSeedProject()
    node(b, 'node-mapper').params[0]!.max = Number.POSITIVE_INFINITY
    expect(codes(b)).toContain('non-finite-number')
    const c = createSeedProject()
    c.layout.nodes['node-mapper']!.x = Number.POSITIVE_INFINITY
    expect(codes(c)).toContain('non-finite-number')
  })

  it('toString/constructor 같은 상속 이름을 실제 노드로 취급하지 않는다', () => {
    const p = createSeedProject()
    edge(p, 'edge-sensor-mapper').target.nodeId = 'toString'
    edge(p, 'edge-mapper-audio').source.nodeId = 'constructor'
    p.composition.nodeOrder.push('__proto__')
    p.layout.nodes['hasOwnProperty'] = { x: 0, y: 0 }
    const found = codes(p)
    expect(found).toContain('unknown-node')
    expect(found).toContain('order-unknown')
    expect(found).toContain('layout-extra-node')
  })

  it('feedthrough가 없는 포트/잘못된 방향을 거부한다', () => {
    const p = createSeedProject()
    node(p, 'node-mapper').feedthrough = [['out', 'in']]
    expect(codes(p)).toContain('invalid-feedthrough')
    const q = createSeedProject()
    node(q, 'node-mapper').feedthrough = [['in', 'ghost']]
    expect(codes(q)).toContain('invalid-feedthrough')
    const r = createSeedProject()
    delete node(r, 'node-mapper').feedthrough
    expect(validateProject(r)).toEqual([])
  })
})
