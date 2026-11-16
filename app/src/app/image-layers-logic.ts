/** IMAGE-LAYERS-01 구조 화면 판단(레이어로 더할지 · 선 글) — 화면 부품 파일과 나눔(빠른 새로고침 규칙) */
import { BLEND_LABEL, DEFAULT_LAYER, isResultImageInput, layerEdges } from '../model/image-layers.ts'
import type { Project } from '../model/types.ts'
import { isExprPicture } from '../loop/expr-picture.ts'

/** 이 연결을 레이어로 더할지: 식 그림 → 결과 그림 입력이고, 그 입력에 이미 식 그림만 있을 때 */
export function wantsLayer(p: Project, sourceId: string, targetId: string, portId: string): boolean {
  const { nodes, edges, edgeOrder } = p.composition
  if (!isExprPicture(nodes[sourceId]) || !isResultImageInput(nodes[targetId], portId)) return false
  const now = layerEdges(edges, edgeOrder, targetId, portId)
  return now.length > 0 && now.every((e) => isExprPicture(nodes[e.source.nodeId]))
}

/** 구조 선의 글(레이어가 둘 이상인 결과 그림 입력의 선만) */
export function layerLabel(p: Project, edgeId: string): string | undefined {
  const e = p.composition.edges[edgeId]
  if (!e || !isResultImageInput(p.composition.nodes[e.target.nodeId], e.target.portId)) return undefined
  const all = layerEdges(p.composition.edges, p.composition.edgeOrder, e.target.nodeId, e.target.portId)
  if (all.length < 2) return undefined
  const i = all.findIndex((x) => x.id === edgeId), b = e.layer ?? DEFAULT_LAYER
  return i === 0 ? '레이어 1 · 바탕' : `레이어 ${i + 1} · ${BLEND_LABEL[b.mode]} ${Math.round(b.opacity * 100)}%`
}

