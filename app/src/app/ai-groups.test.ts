import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { resolveAIGroup, type AIGroupId } from './ai-groups.ts'

describe('functional AI scope', () => {
  it('groups related controls and excludes shared Mapper and other media', () => {
    const project = createSeedProject()
    expect(resolveAIGroup(project, 'audio-timbre')?.targets).toEqual([
      { nodeId: 'node-audio-fm', paramId: 'carrier' }, { nodeId: 'node-audio-fm', paramId: 'index' },
    ])
    expect(resolveAIGroup(project, 'particle-behavior')?.targets).toEqual([
      { nodeId: 'node-particle-motion', paramId: 'count' }, { nodeId: 'node-particle-motion', paramId: 'speed' },
    ])
  })
  it('fails closed when a target is removed instead of widening scope', () => {
    const project = createSeedProject()
    project.composition.nodes['node-audio-fm']!.params.pop()
    expect(resolveAIGroup(project, 'audio-timbre')).toBeNull()
    delete project.composition.nodes['node-particle-motion']
    expect(resolveAIGroup(project, 'particle-behavior')).toBeNull()
    expect(resolveAIGroup(project, '__proto__' as AIGroupId)).toBeNull()
  })
})
