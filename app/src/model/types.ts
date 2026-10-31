/**
 * 작품 상태 모델 (UI-001-T02). React·DOM에 의존하지 않는 순수 TypeScript.
 * Result/Structure View, Inspector, Mock AI, Undo는 모두 이 모델을 단일 진실 원천으로 본다.
 *
 * ASSUMPTION(T02): 아래 필드 구성은 v0 구현용 임시 표현이다. 노드/파라미터/선택의
 * 의미 정의는 DECISION_REQUESTS.md의 PROPOSED 항목(사용자 확인 대기)을 따른다.
 */

export type NodeId = string
export type PortId = string
export type EdgeId = string
export type ParamId = string

export type NodeKind = 'source' | 'mapper' | 'audio' | 'visual' | 'output'

export interface Port {
  /** 노드 내부에서 유일한 ID */
  id: PortId
  label: string
  direction: 'in' | 'out'
}

export interface Param {
  /** 노드 내부에서 유일한 ID */
  id: ParamId
  label: string
  /** 기본(base) 값. 모듈레이션/최종값 계산은 T07 이후에 추가한다. */
  value: number
  min: number
  max: number
  unit?: string
}

export interface GraphNode {
  /** 프로젝트 전체에서 유일하고 안정적인 ID (렌더 순서·인덱스에 의존하지 않음) */
  id: NodeId
  kind: NodeKind
  label: string
  /** true면 실제 엔진/장치가 아니라 시뮬레이션. UI는 반드시 Mock으로 표시해야 한다. */
  mock: boolean
  position: { x: number; y: number }
  ports: Port[]
  params: Param[]
}

export interface Endpoint {
  nodeId: NodeId
  portId: PortId
}

export interface Edge {
  id: EdgeId
  /** direction이 'out'인 포트 */
  source: Endpoint
  /** direction이 'in'인 포트 */
  target: Endpoint
}

export interface Project {
  schemaVersion: 1
  id: string
  name: string
  nodes: GraphNode[]
  edges: Edge[]
}

/** ASSUMPTION: v0 선택은 노드 ID 집합. 결과 요소 선택은 T06/T08에서 확장한다. */
export interface Selection {
  nodeIds: readonly NodeId[]
}
