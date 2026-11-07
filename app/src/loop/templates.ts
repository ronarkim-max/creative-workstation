/**
 * 새로 더할 수 있는 노드 종류 — 화면(노드 도구)·CLI·AI가 **같은 목록**을 읽는다(CW-700 capability discovery: 한 출처).
 * 템플릿은 예제 작품의 노드 + 실제 입자 시뮬레이션. 여기 없는 종류를 AI가 만들자고 하면 거절(지어낸 노드 모양을 받지 않음).
 */
import type { GraphNode } from '../model/types.ts'
import { createSeedProject } from '../model/seed.ts'
import { simNode } from './particles.ts'
import { oscNode } from './oscillators.ts'
import { exprVoiceNode } from './expr-voice.ts'

export const CATALOG = [
  ['source', '입력 · Sensor/Noise'], ['mapper', '변환 · Mapper'],
  ['audio', '오디오 · FM'], ['visual', '영상 · Particle Motion'], ['sim', '영상 · 입자 시뮬레이션(실제)'], ['expr', '변환 · 식(글로 쓴 규칙)'], ['osc', '입력 · 결합 발진기(정렬 법칙 이식)'], ['expr-voice', '오디오 · 식 소리(샘플마다 글로 쓴 계산)'], ['output', '결과 · Result'],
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
  if (kind === 'expr') return exprNode()
  if (kind === 'osc') return oscNode()
  if (kind === 'expr-voice') return exprVoiceNode()
  return structuredClone(Object.values(createSeedProject().composition.nodes).find((n) => n.kind === kind)!)
}

/** 사람·AI가 읽는 요약: 포트(분야·단위)·값(범위)·effect */
export function catalogSummary() {
  return CATALOG.map(([kind, label]) => {
    const n = template(kind)
    return { kind, label, markedMock: !!n.mock, ports: n.ports.map((p) => ({ id: p.id, direction: p.direction, domain: p.domain, ...(p.unit ? { unit: p.unit } : {}) })), params: n.params.map((p) => ({ id: p.id, min: p.min, max: p.max, base: p.base })), effects: n.effects ?? null, state: n.state?.map((s) => s.id) ?? [] }
  })
}
