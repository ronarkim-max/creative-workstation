import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { deriveMock, resultProducer, upstream } from './view.ts'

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

describe('deriveMock', () => {
  it('Mapper amount changes both speed and audioLevel', () => {
    const lo = deriveMock(setParam(createSeedProject(), 'node-mapper', 'amount', 0.1))
    const hi = deriveMock(setParam(createSeedProject(), 'node-mapper', 'amount', 0.9))
    expect(hi.speed).toBeGreaterThan(lo.speed)
    expect(hi.audioLevel).toBeGreaterThan(lo.audioLevel)
  })

  it('offset and smoothing affect both outputs', () => {
    const base = deriveMock(createSeedProject())
    const off = deriveMock(setParam(createSeedProject(), 'node-mapper', 'offset', 0.3))
    expect(off.speed).toBeGreaterThan(base.speed)
    expect(off.audioLevel).toBeGreaterThan(base.audioLevel)
    const smooth = deriveMock(setParam(createSeedProject(), 'node-mapper', 'smoothing', 1))
    expect(smooth.speed).toBeLessThan(base.speed)
    expect(smooth.audioLevel).toBeLessThan(base.audioLevel)
  })

  it('clamps outputs to valid ranges', () => {
    const p = setParam(setParam(createSeedProject(), 'node-mapper', 'amount', 99), 'node-particle-motion', 'speed', 99)
    setParam(p, 'node-particle-motion', 'count', -5)
    const m = deriveMock(p)
    expect(m.audioLevel).toBeLessThanOrEqual(1)
    expect(m.speed).toBeLessThanOrEqual(5)
    expect(m.count).toBe(10)
  })

  it('handles deleted nodes gracefully', () => {
    const noMapper = deriveMock(removeNode(createSeedProject(), 'node-mapper'))
    expect(noMapper.audioLevel).toBe(0)
    expect(Number.isFinite(noMapper.speed)).toBe(true)
    const noParticles = deriveMock(removeNode(removeNode(createSeedProject(), 'node-particle-motion'), 'node-audio-fm'))
    expect(noParticles.count).toBe(400)
    expect(noParticles.carrier).toBe(220)
  })
})

describe('resultProducer', () => {
  it('maps to stable seed node IDs present in the seed', () => {
    const p = createSeedProject()
    expect(resultProducer('particles')).toBe('node-particle-motion')
    expect(resultProducer('audio')).toBe('node-audio-fm')
    expect(p.composition.nodes[resultProducer('particles')]).toBeDefined()
    expect(p.composition.nodes[resultProducer('audio')]).toBeDefined()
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
