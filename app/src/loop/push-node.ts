/**
 * #118 3단계 — "점에서 밀어내는 힘" 규칙(loop/push-field.ts)을 **작품 그래프의 노드 하나**로. 새 엔진·새 패널·새 저장 형식을 만들지 않는다(OPEN-CREATIVE/SIMPLE-INTERACTION):
 *  - 값(Count·Seed·Center XYZ·Radius·Strength·Damping·Bound)은 보통 노드 params — Inspector 노브·숫자, 기존 명령(실행 취소·다시 실행), 월드 타임라인 레인, 작품 파일이 그대로 다룬다.
 *  - 조절 입력(cx·cy·cz·radius·strength)은 다른 노드(식·Mapper·발진기·바깥 입력…)를 이어 값에 **더한다**(control-sum — 3D 형태의 push 입력과 같은 방식).
 *  - 출력: 그림(out → 결과의 그림 입력) · inside(반경 안 입자 비율 0~1 — GPU에서 센 요약 값, 늦게 와도 소리·화면이 기다리지 않음).
 * 기존 Vicsek 입자 노드(particles.ts)의 포트 의미·시간 계약은 건드리지 않는다(이슈: "위치별 벡터 힘은 별도 규칙으로 추가").
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { PUSH_PARAMS, pushFieldSettings, type PushFieldSettings } from './push-field.ts'

export const PUSH_NODE_TEMPLATE_ID = 'node-push-field'
/** 조절 입력으로 더할 수 있는 값(그 값의 params id와 같은 포트 id) */
export const PUSH_INPUTS = ['cx', 'cy', 'cz', 'radius', 'strength'] as const

/** 밀어내기 장 노드인가(모양으로 — 이름 고정 아님): 그림 종류 + strength·radius 값 + inside 출력 */
export const isPushNode = (n: GraphNode | undefined): boolean =>
  !!n && n.kind === 'visual' && !n.mock && n.params.some((p) => p.id === 'strength') && n.params.some((p) => p.id === 'radius') && n.ports.some((p) => p.id === 'inside' && p.direction === 'out')

export function pushNode(id: string = PUSH_NODE_TEMPLATE_ID): GraphNode {
  const label = (k: string) => PUSH_PARAMS.find((d) => d.id === k)!.label
  return {
    id, kind: 'visual', label: '입자 밀어내기 장(WebGPU)', mock: false,
    effects: ['stateful', 'reads-time'],
    state: [{ id: 'particles', label: '입자 위치·속도(GPU 버퍼 또는 CPU 대체)', shape: 'buffer', version: 1 }],
    ports: [
      ...PUSH_INPUTS.map((k) => ({ id: k, label: label(k), direction: 'in' as const, domain: 'control' as const, accepts: 'multi' as const, combine: 'control-sum' as const })),
      { id: 'out', label: 'Image', direction: 'out', domain: 'image' },
      { id: 'inside', label: 'Inside', direction: 'out', domain: 'control', unit: 'ratio', tags: ['반경 안 입자 비율'] },
    ],
    // 순서: Inspector는 첫 값만 펼쳐 보임(나머지 '상세 매개변수') — 힘의 세기를 맨 앞에(ASSUMPTION I118-PARAM-ORDER), 나머지는 규칙 순서
    params: ['strength', ...PUSH_PARAMS.map((d) => d.id).filter((k) => k !== 'strength')].map((k) => { const d = PUSH_PARAMS.find((x) => x.id === k)!; return { id: d.id, label: d.label, base: d.base, min: d.min, max: d.max } }),
    feedthrough: [], // 상태를 거친다(같은 순간 즉시 통과 없음)
  }
}

/** 이 바퀴의 값: 노드 값 + 이어진 조절 입력(더하기) → 규칙 범위로 자름(읽을 때만 — 저장값은 그대로) */
export function pushNodeSettings(n: GraphNode, input: (port: string) => number): PushFieldSettings {
  const added = n.params.map((p) => (PUSH_INPUTS as readonly string[]).includes(p.id) ? { id: p.id, base: p.base + input(p.id) } : p)
  return pushFieldSettings(added)
}

/** 결과의 그림 입력에 바로 이어진 밀어내기 장(작품 순서) — 결과 화면이 그리는 것 */
export function directResultPushIds(p: Project): NodeId[] {
  const { nodes, edges, nodeOrder } = p.composition
  const into = new Set(Object.values(edges).filter((e) => { const t = nodes[e.target.nodeId]; return t?.kind === 'output' && t.ports.some((q) => q.id === e.target.portId && q.domain === 'image') }).map((e) => e.source.nodeId))
  return nodeOrder.filter((id) => into.has(id) && isPushNode(nodes[id]))
}
