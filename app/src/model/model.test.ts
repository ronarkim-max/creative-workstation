import { describe, expect, it } from 'vitest'
import { createSeedProject } from './seed.ts'
import type { Project } from './types.ts'
import { assertValidProject, validateProject, type IssueCode } from './validate.ts'

function codes(project: Project): IssueCode[] {
  return validateProject(project).map((i) => i.code)
}

describe('seed 작품 (UI-001-T02)', () => {
  it('무결성 검사를 통과한다', () => {
    expect(validateProject(createSeedProject())).toEqual([])
  })

  it('요구된 5개 노드와 5개 연결을 가진다', () => {
    const p = createSeedProject()
    expect(p.nodes.map((n) => n.label)).toEqual([
      'Sensor/Noise',
      'Mapper',
      'Audio FM (Mock)',
      'Particle Motion (Mock)',
      'Result',
    ])
    expect(p.edges).toHaveLength(5)
  })

  it('하나의 제어값(Mapper)이 오디오와 파티클 두 매체로 연결된다', () => {
    const p = createSeedProject()
    const fromMapper = p.edges.filter((e) => e.source.nodeId === 'node-mapper').map((e) => e.target.nodeId)
    expect(fromMapper.sort()).toEqual(['node-audio-fm', 'node-particle-motion'])
  })

  it('모든 노드가 mock으로 표시된다(실제 센서·DSP 없음)', () => {
    expect(createSeedProject().nodes.every((n) => n.mock)).toBe(true)
  })

  it('ID가 안정적이다: 재생성·JSON 왕복 후에도 동일', () => {
    const ids = (p: Project) => ({
      nodes: p.nodes.map((n) => n.id),
      edges: p.edges.map((e) => e.id),
    })
    const a = createSeedProject()
    const b = createSeedProject()
    const roundTrip = JSON.parse(JSON.stringify(a)) as Project
    expect(ids(b)).toEqual(ids(a))
    expect(roundTrip).toEqual(a)
    expect(ids(roundTrip)).toEqual(ids(a))
    expect(ids(a).nodes).toEqual([
      'node-sensor-noise',
      'node-mapper',
      'node-audio-fm',
      'node-particle-motion',
      'node-result',
    ])
  })

  it('호출마다 독립된 객체를 반환한다(변경이 공유되지 않음)', () => {
    const a = createSeedProject()
    const b = createSeedProject()
    a.nodes[0]!.params[0]!.value = 0.99
    expect(b.nodes[0]!.params[0]!.value).toBe(0.5)
  })
})

describe('무결성 검사: 잘못된 작품을 거부한다 (음성 테스트)', () => {
  it('존재하지 않는 노드를 참조하는 엣지', () => {
    const p = createSeedProject()
    p.edges[0]!.target.nodeId = 'node-ghost'
    expect(codes(p)).toContain('unknown-node')
  })

  it('존재하지 않는 포트를 참조하는 엣지', () => {
    const p = createSeedProject()
    p.edges[0]!.source.portId = 'nope'
    expect(codes(p)).toContain('unknown-port')
  })

  it('방향이 틀린 연결(입력 포트를 source로 사용)', () => {
    const p = createSeedProject()
    p.edges[0]!.source = { nodeId: 'node-mapper', portId: 'in' }
    expect(codes(p)).toContain('wrong-direction')
  })

  it('중복 노드 ID', () => {
    const p = createSeedProject()
    p.nodes[1]!.id = p.nodes[0]!.id
    expect(codes(p)).toContain('duplicate-node-id')
  })

  it('중복 엣지 ID와 같은 포트 쌍의 중복 연결', () => {
    const p = createSeedProject()
    p.edges.push({ ...structuredClone(p.edges[0]!) })
    expect(codes(p)).toEqual(expect.arrayContaining(['duplicate-edge-id', 'duplicate-edge']))
  })

  it('노드 내 중복 포트/파라미터 ID', () => {
    const p = createSeedProject()
    p.nodes[1]!.ports.push({ id: 'in', label: 'dup', direction: 'in' })
    p.nodes[1]!.params.push({ id: 'amount', label: 'dup', value: 0, min: 0, max: 1 })
    expect(codes(p)).toEqual(expect.arrayContaining(['duplicate-port-id', 'duplicate-param-id']))
  })

  it('범위 밖 파라미터 값, 뒤집힌 범위', () => {
    const p = createSeedProject()
    p.nodes[1]!.params[0]!.value = 5
    expect(codes(p)).toContain('param-out-of-range')
    const q = createSeedProject()
    q.nodes[1]!.params[0]!.min = 2
    expect(codes(q)).toContain('invalid-param-range')
  })

  it('assertValidProject는 문제 코드를 담은 오류를 던진다', () => {
    const p = createSeedProject()
    p.edges[0]!.target.nodeId = 'node-ghost'
    expect(() => assertValidProject(p)).toThrow(/unknown-node/)
    expect(() => assertValidProject(createSeedProject())).not.toThrow()
  })

  it('순환(피드백) 연결은 거부하지 않는다(ASSUMPTION: 창작 기법 보호)', () => {
    const p = createSeedProject()
    p.edges.push({
      id: 'edge-feedback',
      source: { nodeId: 'node-mapper', portId: 'out' },
      target: { nodeId: 'node-mapper', portId: 'in' },
    })
    expect(validateProject(p)).toEqual([])
  })
})
