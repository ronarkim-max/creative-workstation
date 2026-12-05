/**
 * MESH-EMBED-01: 시작 카드 '네 프로그램 그물'이 볼 것 — 이어진 프로그램의 받은 구조 + 지금 작품의 앱 안 Blender 장면(사이드카가 평가한 잰 값과 함께).
 * App.tsx를 키우지 않게 여기(새 기능 아님 — 고르는 규칙은 loop/mesh.ts meshChoice · loop/mesh-embed.ts).
 */
import { structureStores } from '../loop/td-structure.ts'
import { sceneNodeOf, type EmbeddedScene } from '../loop/mesh-embed.ts'
import type { MeshInputs } from '../loop/mesh.ts'
import { measurePort } from '../model/blend.ts'
import type { NodeId, Project } from '../model/types.ts'
import { blendSync, type BlendLive } from './blend-client.ts'

export function embeddedSceneOf(doc: Project, liveOf: (id: NodeId) => BlendLive | null = (id) => blendSync.live(id), owner: NodeId | null = blendSync.owner()): EmbeddedScene | null {
  const node = sceneNodeOf(doc, owner); if (!node) return null
  const l = liveOf(node.id), measures = new Map<string, number>()
  if (l && l.evalSeq > 0 && (l.state === 'ready' || l.state === 'busy')) for (const m of l.measures) if (Number.isFinite(m.value)) measures.set(measurePort(m.object, m.name), m.value)
  return { node, measures }
}
/** 그물 고르기의 입력(지금 작품 doc — 새 작품으로 바꾸기 전에 부름) */
export function meshInputsNow(doc: Project): MeshInputs {
  const g = (k: 'td' | 'blender' | 'ableton' | 'max') => structureStores[k].get()?.structure ?? null
  return { td: g('td'), blender: g('blender'), ableton: g('ableton'), max: g('max'), embedded: embeddedSceneOf(doc) }
}
