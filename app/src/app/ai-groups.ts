import type { Project } from '../model/types.ts'
import { resultSimIds } from '../loop/particles.ts'

export type AIGroupId = 'particle-behavior' | 'audio-timbre'
// Prototype functional groups, not a universal node/parameter-button policy.
const groups = {
  'particle-behavior': { label: '파티클 · 생성과 움직임', nodeId: 'node-particle-motion', kind: 'visual', params: ['count', 'speed'] },
  'audio-timbre': { label: '오디오 · FM 음색', nodeId: 'node-audio-fm', kind: 'audio', params: ['carrier', 'index'] },
} as const

export function resolveAIGroup(project: Project, id: AIGroupId) {
  if (!Object.hasOwn(groups, id)) return null
  const group = groups[id]
  if (!group) return null
  // CW-700/702: MOCK 입자 노드가 없고 결과에 실제 입자 시뮬레이션이 이어져 있으면 그것(결합·잡음)을 조절 대상으로 — 고정 이름만 보던 것 고침
  if (id === 'particle-behavior' && !project.composition.nodes[group.nodeId]) {
    const simId = resultSimIds(project)[0]
    if (!simId) return null
    return { label: '파티클 · 실제 시뮬레이션의 결합과 잡음', targets: [{ nodeId: simId, paramId: 'coupling' }, { nodeId: simId, paramId: 'noise' }] }
  }
  const node = project.composition.nodes[group.nodeId]
  if (!node || node.kind !== group.kind) return null
  const targets = group.params.map(paramId => ({ nodeId: node.id, paramId }))
  if (targets.some(t => !node.params.some(p => p.id === t.paramId))) return null
  return { label: group.label, targets }
}
