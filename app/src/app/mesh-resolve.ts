/**
 * I119-B: 그물 중계기가 받기·보내기 전에 **같은 대상인지** 지금 받은 구조와 대조(loop/target-resolve.ts).
 * 미해결이면 그 노드는 쉬고 이유·후보를 판에 보인다(다른 객체에 조용히 쓰지 않음 · 고르지 않음). ID로 옮겨진 것이 확인되면 새 경로로.
 */
import { structureStores, type StructureSource } from '../loop/td-structure.ts'
import { resolveTarget, writePath, type Resolution } from '../loop/target-resolve.ts'
import type { ExternalBinding } from '../model/types.ts'

const SOURCE: Partial<Record<ExternalBinding['program'], StructureSource>> = { td: 'td', 'td-par': 'td', blender: 'blender', max: 'max', ableton: 'ableton' }

export type MeshTarget = { ok: true; b: ExternalBinding; r: Resolution } | { ok: false; why: string; candidates: string[]; r: Resolution }

/** 지금 이 잇기로 받거나 보낼 대상(옮겨졌으면 새 경로의 binding) — 아니면 쉬는 이유 */
export function meshTarget(b: ExternalBinding): MeshTarget {
  const src = SOURCE[b.program]
  const r = resolveTarget(b, src ? structureStores[src].get()?.structure : null)
  const w = writePath(b, r)
  if ('wait' in w) return { ok: false, why: r.state === 'unchecked' ? `${w.wait} — 잇기 때 본 대상과 대조한 뒤 보내요` : w.wait, candidates: r.state === 'unresolved' ? r.candidates : [], r }
  return { ok: true, b: w.path === b.path ? b : { ...b, path: w.path }, r }
}
