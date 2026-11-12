import type { Project } from '../model/types.ts'
import { resultSimIds } from '../loop/particles.ts'
import { resultFormIds } from '../loop/form3d.ts'

/** AI-GROUP-ANY(R3): 정해 둔 두 묶음 말고도 **고른 노드 아무거나**(`node:<id>`) — 특정 노드 이름을 가정하지 않는다 */
export type AIGroupId = 'particle-behavior' | 'audio-timbre' | `node:${string}`
/** AI 한 번에 맡기는 값 수 상한(panels의 전체 요청 상한과 같음) */
export const AI_GROUP_MAX = 32
// Prototype functional groups, not a universal node/parameter-button policy.
const groups = {
  'particle-behavior': { label: '파티클 · 생성과 움직임', nodeId: 'node-particle-motion', kind: 'visual', params: ['count', 'speed'] },
  'audio-timbre': { label: '오디오 · FM 음색', nodeId: 'node-audio-fm', kind: 'audio', params: ['carrier', 'index'] },
} as const

export function resolveAIGroup(project: Project, id: AIGroupId) {
  if (id.startsWith('node:')) {
    const key = id.slice(5), node = Object.hasOwn(project.composition.nodes, key) ? project.composition.nodes[key] : undefined
    if (!node || !node.params.length) return null
    return { label: `${node.label} · 이 노드의 값 ${Math.min(node.params.length, AI_GROUP_MAX)}개`, targets: node.params.slice(0, AI_GROUP_MAX).map((p) => ({ nodeId: key, paramId: p.id })) } // 독립 검토 #5: 찾은 열쇠 그대로(노드 안의 id 글자를 믿지 않음)
  }
  if (!Object.hasOwn(groups, id)) return null
  const group = groups[id as keyof typeof groups]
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

/**
 * 지금 이 작품에서 실제로 쓸 수 있는 AI 묶음만(눌러야 "대상을 찾을 수 없습니다"가 나오던 것 — 처음부터 있는 것만 보인다).
 * 고른 노드에 값이 있으면 그 노드 묶음을 더한다(정해 둔 묶음과 대상이 같으면 한 번만).
 */
export function availableAIGroups(project: Project, selectedId: string | null): { id: AIGroupId; button: string }[] {
  const out: { id: AIGroupId; button: string }[] = []
  const covered = new Set<string>()
  for (const [id, button] of [['particle-behavior', '생성과 움직임 AI 조정'], ['audio-timbre', 'FM 음색 AI 조정']] as const) {
    const g = resolveAIGroup(project, id)
    if (!g) continue
    out.push({ id, button })
    if (new Set(g.targets.map((t) => t.nodeId)).size === 1 && g.targets.length === project.composition.nodes[g.targets[0]!.nodeId]?.params.length) covered.add(g.targets[0]!.nodeId)
  }
  const node = selectedId && Object.hasOwn(project.composition.nodes, selectedId) ? project.composition.nodes[selectedId] : undefined
  if (node && node.params.length && !covered.has(selectedId!)) out.push({ id: `node:${selectedId!}`, button: `${node.label} AI 조정` })
  return out
}

/**
 * MEDIA-ANY(R3): 포착 이름에 붙는 매체 낱말 — 전에는 두 노드 이름(node-particle-motion·node-audio-fm)이 있을 때만 붙어서
 * 실제 입자 시뮬레이션·3D 형태·식 소리로 만든 작품의 포착은 매체가 비어 있었다. 이 작품에 실제로 있는 것으로 정한다.
 */
export function captureMedia(project: Project): string[] {
  const nodes = Object.values(project.composition.nodes)
  const particles = Object.hasOwn(project.composition.nodes, 'node-particle-motion') || resultSimIds(project).length > 0
  return [particles && '입자', resultFormIds(project).length > 0 && '3D', nodes.some((n) => n.kind === 'audio') && '소리'].filter((m): m is string => !!m)
}
