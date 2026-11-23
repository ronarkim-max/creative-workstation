/**
 * 새로 더할 수 있는 노드 종류 — 화면(노드 도구)·CLI·AI가 **같은 목록**을 읽는다(CW-700 capability discovery: 한 출처).
 * 템플릿은 예제 작품의 노드 + 실제 입자 시뮬레이션. 여기 없는 종류를 AI가 만들자고 하면 거절(지어낸 노드 모양을 받지 않음).
 * MOCK-REMOVE-01(사용자 11-20 23:26): 예제의 궤도 입자(Particle Motion — 예제 작품의 그 노드 하나만 그려짐)는 목록에서 뺌. 입자는 'sim'(실제 시뮬레이션).
 */
import type { GraphNode } from '../model/types.ts'
import { createSeedProject } from '../model/seed.ts'
import { simNode } from './particles.ts'
import { pushNode } from './push-node.ts'
import { oscNode } from './oscillators.ts'
import { exprVoiceNode } from './expr-voice.ts'
import { formNode } from './form3d.ts'
import { exprPictureNode } from './expr-picture.ts'
import { jsBoxNode } from './js-box.ts'
import { wekNode } from './wek-learn.ts'
import { delayNode, gateNode } from './mesh-gate.ts'

export const CATALOG = [
  ['source', '입력 · 잡음(Noise — 정해진 식 · seed·rate)'], ['mapper', '변환 · Mapper'],
  ['audio', '오디오 · FM'], ['sim', '영상 · 입자 시뮬레이션(실제)'], ['push-field', '영상 · 입자 밀어내기 장(점에서 미는 힘 · WebGPU, 못 쓰면 CPU 1만 개)'], ['expr', '변환 · 식(글로 쓴 규칙)'], ['js-box', '변환 · 자유 코드(JS · 격리 상자 · 조절값)'], ['wek', '변환 · 배운 대응(예를 보여 주고 학습 — Wekinator식)'], ['osc', '입력 · 결합 발진기(정렬 법칙 이식)'], ['expr-voice', '오디오 · 식 소리(샘플마다 글로 쓴 계산)'], ['form3d', '3D · 형태(실제 표면 계산 — 입자 장·밀기·맥박을 받음)'], ['expr-picture', '영상 · 식 그림(픽셀마다 글로 쓴 계산 — u·v = 위치)'], ['gate', '변환 · 게이트(열림 입력이 문턱보다 크면 통과 — 그물에선 닫히면 쉼)'], ['delay', '변환 · 지연(의도한 시간만큼 늦게 — 되먹임 고리를 풀 때도)'], ['output', '결과 · Result'],
] as const
export type CatalogKind = typeof CATALOG[number][0]
export const isCatalogKind = (k: unknown): k is CatalogKind => typeof k === 'string' && CATALOG.some(([v]) => v === k)

/** CW-703 식 노드: 들어온 값 x와 결과 시계 t로 식을 계산해 내보냄(Mapper 자리). 처음 식 = x(그대로 통과) */
export function exprNode(id = 'node-expr', source = 'x'): GraphNode {
  return { id, kind: 'mapper', label: '식(글로 쓴 규칙)', mock: false, effects: ['pure'], code: { lang: 'expr', source },
    ports: [{ id: 'in', label: 'x', direction: 'in', domain: 'control', accepts: 'multi', combine: 'control-sum' }, { id: 'out', label: 'Value', direction: 'out', domain: 'control' }],
    params: [], feedthrough: [['in', 'out']] }
}

/** 그 종류의 새 노드(복사본, id는 부르는 쪽이 정함) */
export function template(kind: CatalogKind): GraphNode {
  if (kind === 'sim') return simNode()
  if (kind === 'push-field') return pushNode()
  if (kind === 'expr') return exprNode()
  if (kind === 'js-box') return jsBoxNode()
  if (kind === 'wek') return wekNode()
  if (kind === 'osc') return oscNode()
  if (kind === 'expr-voice') return exprVoiceNode()
  if (kind === 'form3d') return formNode()
  if (kind === 'expr-picture') return exprPictureNode()
  if (kind === 'gate') return gateNode()
  if (kind === 'delay') return delayNode()
  return structuredClone(Object.values(createSeedProject().composition.nodes).find((n) => n.kind === kind)!)
}

/**
 * 빈 작품(AI가 처음부터 짓는 자리): Result 하나만. 무엇을 쓸지는 AI·사람이 위 목록에서 고른다(정해 둔 길 없음).
 */
export function aiCanvasProject(name = 'AI 새 작품') {
  const p = createSeedProject(), c = p.composition
  const keep = c.nodeOrder.filter((id) => c.nodes[id]!.kind === 'output')
  for (const id of c.nodeOrder) if (!keep.includes(id)) { delete c.nodes[id]; delete p.layout.nodes[id] }
  c.nodeOrder = keep; c.edges = {}; c.edgeOrder = []
  for (const id of keep) p.layout.nodes[id] = { x: 900, y: 400 }
  p.name = name
  return p
}

/** 사람·AI가 읽는 요약: 포트(분야·단위)·값(범위)·effect */
export function catalogSummary() {
  return CATALOG.map(([kind, label]) => {
    const n = template(kind)
    return { kind, label, ports: n.ports.map((p) => ({ id: p.id, direction: p.direction, domain: p.domain, ...(p.unit ? { unit: p.unit } : {}) })), params: n.params.map((p) => ({ id: p.id, min: p.min, max: p.max, base: p.base })), effects: n.effects ?? null, state: n.state?.map((s) => s.id) ?? [] }
  })
}
