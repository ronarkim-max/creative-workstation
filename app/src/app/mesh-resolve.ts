/**
 * I119-B: 그물 중계기가 받기·보내기 전에 **같은 대상인지** 지금 받은 구조와 대조(loop/target-resolve.ts).
 * 미해결이면 그 노드는 쉬고 이유·후보를 판에 보인다(다른 객체에 조용히 쓰지 않음 · 고르지 않음). ID로 옮겨진 것이 확인되면 새 경로로.
 */
import { structureStores, type StructureSource } from '../loop/td-structure.ts'
import { repickBinding, repickCandidates, resolveTarget, writePath, type Resolution } from '../loop/target-resolve.ts'
import type { Op } from '../model/commands.ts'
import type { ExternalBinding, NodeId, Project } from '../model/types.ts'

const SOURCE: Partial<Record<ExternalBinding['program'], StructureSource>> = { td: 'td', 'td-par': 'td', blender: 'blender', max: 'max', ableton: 'ableton' }

export type MeshTarget = { ok: true; b: ExternalBinding; r: Resolution } | { ok: false; why: string; candidates: string[]; r: Resolution }

/** 지금 이 잇기로 받거나 보낼 대상(옮겨졌으면 새 경로의 binding) — 아니면 쉬는 이유 */
const structureOf = (b: ExternalBinding) => { const src = SOURCE[b.program]; return src ? structureStores[src].get()?.structure ?? null : null }
export function meshTarget(b: ExternalBinding): MeshTarget {
  const s = structureOf(b), r = resolveTarget(b, s)
  const w = writePath(b, r)
  // 후보: 판정이 찾은 것(같은 이름·같은 ID) — 없으면 같은 종류·같은 값을 가진 대상(사람이 '바로 다시 고르기'로 누를 것 · 고르지 않음)
  if ('wait' in w) return { ok: false, why: r.state === 'unchecked' ? `${w.wait} — 잇기 때 본 대상과 대조한 뒤 보내요` : w.wait, candidates: r.state === 'unresolved' ? (r.candidates.length ? r.candidates : repickCandidates(b, s)) : [], r }
  return { ok: true, b: w.path === b.path ? b : { ...b, path: w.path }, r }
}

/**
 * I119-B '바로 다시 고르기': 사람이 판에서 누른 후보로 그 노드의 잇기만 다시 씀 — 기존 명령(node.remove → 같은 id·같은 노드·같은 자리로 node.add →
 * 끊긴 선 그대로 edge.connect) 한 묶음 = 실행 취소 한 칸. 법칙·범위·이름표·선은 그대로, 경로와 그 대상의 지금 모습(안정 ID)만 바뀜.
 * 그 구조에 없는 경로·맞지 않는 대상이면 null(지어내지 않음).
 */
export function repickOps(p: Project, nodeId: NodeId, path: string): Op[] | null {
  const n = p.composition.nodes[nodeId], b = n?.external, s = b ? structureOf(b) : null
  const nb = b && s ? repickBinding(b, s, path) : null
  if (!n || !nb) return null
  const edges = p.composition.edgeOrder.map((id) => p.composition.edges[id]!).filter((e) => e.source.nodeId === nodeId || e.target.nodeId === nodeId)
  return [{ type: 'node.remove', args: { nodeId } }, { type: 'node.add', args: { node: { ...structuredClone(n), external: nb }, position: p.layout.nodes[nodeId] ?? { x: 0, y: 0 } } },
    ...edges.map((edge) => ({ type: 'edge.connect' as const, args: { edge: structuredClone(edge) } }))]
}
