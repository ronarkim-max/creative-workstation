import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { availableAIGroups, captureMedia, resolveAIGroup, type AIGroupId } from './ai-groups.ts'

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
  it('AI-GROUP-ANY(R3): 고른 노드 아무거나 묶음이 된다 — 그 노드의 값만, 없는 노드·값 없는 노드는 묶음이 아님', () => {
    const project = createSeedProject()
    expect(resolveAIGroup(project, 'node:node-mapper')?.targets.map((t) => t.nodeId)).toEqual(project.composition.nodes['node-mapper']!.params.map(() => 'node-mapper'))
    expect(resolveAIGroup(project, 'node:nope')).toBeNull()
    expect(resolveAIGroup(project, 'node:__proto__')).toBeNull()
    const empty = createSeedProject(); empty.composition.nodes['node-mapper']!.params = []
    expect(resolveAIGroup(empty, 'node:node-mapper')).toBeNull()
  })
  it('AI-GROUP-ANY(R3): 단추는 이 작품에 실제로 있는 묶음만 — 정해 둔 노드가 없으면 그 단추가 없고, 고른 노드는 한 번만', () => {
    const project = createSeedProject()
    expect(availableAIGroups(project, null).map((g) => g.id)).toEqual(['particle-behavior', 'audio-timbre'])
    expect(availableAIGroups(project, 'node-mapper').map((g) => g.button)).toEqual(['생성과 움직임 AI 조정', 'FM 음색 AI 조정', 'Mapper AI 조정'])
    expect(availableAIGroups(project, 'node-audio-fm').map((g) => g.id)).toEqual(['particle-behavior', 'audio-timbre']) // 같은 대상을 두 번 내지 않음
    delete project.composition.nodes['node-audio-fm']; delete project.composition.nodes['node-particle-motion']
    expect(availableAIGroups(project, null)).toEqual([])
    expect(availableAIGroups(project, 'node-mapper').map((g) => g.id)).toEqual(['node:node-mapper'])
  })
  it('MEDIA-ANY(R3): 포착의 매체 낱말은 노드 이름이 아니라 실제로 있는 것 — 실제 입자 예제·작품 1(3D)·소리 없는 작품', async () => {
    const { simExampleProject } = await import('../loop/particles.ts')
    const { firstArtworkProject } = await import('../loop/artwork.ts')
    expect(captureMedia(createSeedProject())).toEqual(['입자', '소리'])
    expect(captureMedia(simExampleProject())).toEqual(['입자', '소리']) // 전에는 ['소리']뿐(MOCK 입자 노드가 없어서)
    expect(captureMedia(firstArtworkProject())).toContain('3D')
    const mute = createSeedProject(); delete mute.composition.nodes['node-audio-fm']
    expect(captureMedia(mute)).toEqual(['입자'])
  })
})
