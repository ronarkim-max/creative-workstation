/**
 * 작품 상태 모델 (UI-001-T03-1). React·DOM에 의존하지 않는 순수 TypeScript.
 * 작품 데이터(Composition) / 배치(EditorLayout) / 작업공간(WorkspaceState)을 분리한다.
 * 선택(Selection)은 작품(Project)에 저장되지 않는다.
 *
 * ASSUMPTION: 도메인 불일치·순환의 실행 의미 분석은 이후 Task(analyzer)에서 다룬다.
 */

export type NodeId = string
export type PortId = string
export type EdgeId = string
export type ParamId = string

export type NodeKind = 'source' | 'mapper' | 'audio' | 'visual' | 'output' | 'delay'

export type PortDomain = 'control' | 'audio' | 'image' | 'event'

/** 입력 포트 정책: single은 엣지 1개만, multi는 구조상 여러 개 허용(합성 의미는 T03-2). */
export type InputPolicy = 'single' | 'multi'

interface PortBase {
  /** 노드 내부에서 유일한 ID */
  id: PortId
  label: string
  domain: PortDomain
}

export interface InputPort extends PortBase {
  direction: 'in'
  accepts: InputPolicy
}

export interface OutputPort extends PortBase {
  direction: 'out'
  accepts?: never
}

export type Port = InputPort | OutputPort

export interface Param {
  /** 노드 내부에서 유일한 ID */
  id: ParamId
  label: string
  /** 기본(base) 값. 모듈레이션/최종값 계산은 이후 Task에서 추가한다. */
  base: number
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
  ports: Port[]
  params: Param[]
  /** 선택: [입력 포트, 출력 포트] 즉시 통과 후보 쌍. 없으면 의미를 가정하지 않는다. */
  feedthrough?: [PortId, PortId][]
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

export interface Composition {
  nodes: Record<NodeId, GraphNode>
  nodeOrder: NodeId[]
  edges: Record<EdgeId, Edge>
  edgeOrder: EdgeId[]
}

export interface EditorLayout {
  nodes: Record<NodeId, { x: number; y: number }>
}

export interface Project {
  schemaVersion: 2
  id: string
  name: string
  composition: Composition
  layout: EditorLayout
}

/** ASSUMPTION: v0 선택은 노드 ID 집합. 결과 요소 선택은 T06/T08에서 확장한다. */
export interface Selection {
  nodeIds: readonly NodeId[]
}

/** 작업공간 상태: 작품과 별개로 보관한다. */
export interface WorkspaceState {
  selection: Selection
}
