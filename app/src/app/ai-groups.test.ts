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
  it('CW-700: 실제 입자 예제(MOCK 입자 없음)에서 파티클 묶음 = 결과에 이어진 실제 시뮬레이션의 결합·잡음', async () => {
    const { simExampleProject, SIM_NODE_TEMPLATE_ID } = await import('../loop/particles.ts')
    expect(resolveAIGroup(simExampleProject(), 'particle-behavior')?.targets).toEqual([{ nodeId: SIM_NODE_TEMPLATE_ID, paramId: 'coupling' }, { nodeId: SIM_NODE_TEMPLATE_ID, paramId: 'noise' }])
  })
})
