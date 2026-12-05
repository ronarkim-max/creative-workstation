import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { deriveOrbit, orbitSpeedAt, upstream } from './view.ts'

const setParam = (p: Project, nodeId: string, paramId: string, v: number): Project => {
  const prm = p.composition.nodes[nodeId]?.params.find((x) => x.id === paramId)
  if (!prm) throw new Error('missing param')
  prm.base = v
  return p
}

const removeNode = (p: Project, nodeId: string): Project => {
  delete p.composition.nodes[nodeId]
  p.composition.nodeOrder = p.composition.nodeOrder.filter((id) => id !== nodeId)
  return p
}

const cut = (p: Project, edgeId: string): Project => { delete p.composition.edges[edgeId]; p.composition.edgeOrder = p.composition.edgeOrder.filter((id) => id !== edgeId); return p }

describe('MOCK-REMOVE-01 deriveOrbit — 궤도 입자는 연결대로(force 입력)', () => {
  it('Mapper amount가 빠르기를 바꿈(Mapper → force로 이어져 있으니까)', () => {
    const lo = deriveOrbit(setParam(createSeedProject(), 'node-mapper', 'amount', 0.1))
    const hi = deriveOrbit(setParam(createSeedProject(), 'node-mapper', 'amount', 0.9))
    expect(hi.speed).toBeGreaterThan(lo.speed); expect(hi.amount).toBeGreaterThan(lo.amount)
  })
  it('offset·smoothing도 같은 Mapper 식으로', () => {
    const base = deriveOrbit(createSeedProject())
    expect(deriveOrbit(setParam(createSeedProject(), 'node-mapper', 'offset', 0.3)).speed).toBeGreaterThan(base.speed)
    expect(deriveOrbit(setParam(createSeedProject(), 'node-mapper', 'smoothing', 1)).speed).toBeLessThan(base.speed)
  })
  it('연결을 끊으면 그 값을 읽지 않음(전에는 이름으로 읽어 끊어도 같았음) · 결과에 안 이어지면 안 그림', () => {
    const off = deriveOrbit(cut(createSeedProject(), 'edge-mapper-particle'))
    expect(off.amount).toBe(0); expect(off.speed).toBeCloseTo(0.25, 5) // 기본 빠르기 1 × 0.25
    expect(off.on).toBe(true)
    expect(deriveOrbit(cut(createSeedProject(), 'edge-particle-result')).on).toBe(false)
    const hi = setParam(createSeedProject(), 'node-mapper', 'amount', 0.9)
    expect(orbitSpeedAt(hi, 2, 1)).toBeGreaterThan(orbitSpeedAt(cut(setParam(createSeedProject(), 'node-mapper', 'amount', 0.9), 'edge-mapper-particle'), 2, 1))
  })
  it('범위 안으로 · 노드가 없으면 안 그림', () => {
    const p = setParam(setParam(createSeedProject(), 'node-mapper', 'amount', 99), 'node-particle-motion', 'speed', 99)
    setParam(p, 'node-particle-motion', 'count', -5)
    const m = deriveOrbit(p)
    expect(m.speed).toBeLessThanOrEqual(5); expect(m.amount).toBeLessThanOrEqual(1); expect(m.count).toBe(10)
    expect(deriveOrbit(removeNode(createSeedProject(), 'node-particle-motion')).on).toBe(false)
  })
})

describe('upstream', () => {
  it('follows actual edges and excludes unrelated branch', () => {
    const u = upstream(createSeedProject(), 'node-particle-motion')
    expect(u.nodeIds).toEqual(['node-particle-motion', 'node-sensor-noise', 'node-mapper'])
    expect(u.edgeIds).toEqual(['edge-sensor-mapper', 'edge-mapper-particle'])
    expect(u.nodeIds).not.toContain('node-audio-fm')
  })

  it('reflects removed edges and unknown nodes', () => {
    const p = createSeedProject()
    delete p.composition.edges['edge-sensor-mapper']
    p.composition.edgeOrder = p.composition.edgeOrder.filter((id) => id !== 'edge-sensor-mapper')
    expect(upstream(p, 'node-audio-fm').nodeIds).toEqual(['node-audio-fm', 'node-mapper'])
    expect(upstream(p, 'nope')).toEqual({ nodeIds: [], edgeIds: [] })
  })

  it('terminates on cycles', () => {
    const p = createSeedProject()
    p.composition.edges['edge-cycle'] = {
      id: 'edge-cycle',
      source: { nodeId: 'node-particle-motion', portId: 'out' },
      target: { nodeId: 'node-mapper', portId: 'in' },
    }
    p.composition.edgeOrder.push('edge-cycle')
    const u = upstream(p, 'node-mapper')
    expect(u.nodeIds).toEqual(['node-mapper', 'node-sensor-noise', 'node-particle-motion'])
    expect(u.edgeIds).toContain('edge-cycle')
    expect(u.edgeIds).not.toContain('edge-mapper-audio')
  })
})
