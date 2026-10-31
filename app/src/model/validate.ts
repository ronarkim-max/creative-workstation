import type { Endpoint, GraphNode, Project } from './types.ts'

export type IssueCode =
  | 'duplicate-node-id'
  | 'duplicate-port-id'
  | 'duplicate-param-id'
  | 'duplicate-edge-id'
  | 'duplicate-edge'
  | 'unknown-node'
  | 'unknown-port'
  | 'wrong-direction'
  | 'invalid-param-range'
  | 'param-out-of-range'

export interface ValidationIssue {
  code: IssueCode
  message: string
}

function findDuplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) dup.add(id)
    seen.add(id)
  }
  return [...dup]
}

function checkEndpoint(
  nodes: ReadonlyMap<string, GraphNode>,
  endpoint: Endpoint,
  expected: 'in' | 'out',
  edgeId: string,
  issues: ValidationIssue[],
): void {
  const node = nodes.get(endpoint.nodeId)
  if (!node) {
    issues.push({ code: 'unknown-node', message: `엣지 ${edgeId}: 존재하지 않는 노드 ${endpoint.nodeId}` })
    return
  }
  const port = node.ports.find((p) => p.id === endpoint.portId)
  if (!port) {
    issues.push({
      code: 'unknown-port',
      message: `엣지 ${edgeId}: ${endpoint.nodeId}에 포트 ${endpoint.portId}가 없음`,
    })
    return
  }
  if (port.direction !== expected) {
    issues.push({
      code: 'wrong-direction',
      message: `엣지 ${edgeId}: ${endpoint.nodeId}.${endpoint.portId}는 '${port.direction}' 포트인데 '${expected}' 자리에 사용됨`,
    })
  }
}

/**
 * 작품 무결성 검사. 문제 목록을 반환하며, 빈 배열이면 유효하다.
 *
 * ASSUMPTION(T02): 순환(피드백) 연결은 창작 기법으로 쓰일 수 있으므로 거부하지 않는다.
 * 한 입력 포트에 여러 엣지도 허용한다(다중 모듈레이션 합성 방향, DL-067).
 */
export function validateProject(project: Project): ValidationIssue[] {
  const issues: ValidationIssue[] = []

  for (const id of findDuplicates(project.nodes.map((n) => n.id))) {
    issues.push({ code: 'duplicate-node-id', message: `중복 노드 ID: ${id}` })
  }
  for (const node of project.nodes) {
    for (const id of findDuplicates(node.ports.map((p) => p.id))) {
      issues.push({ code: 'duplicate-port-id', message: `노드 ${node.id}의 중복 포트 ID: ${id}` })
    }
    for (const id of findDuplicates(node.params.map((p) => p.id))) {
      issues.push({ code: 'duplicate-param-id', message: `노드 ${node.id}의 중복 파라미터 ID: ${id}` })
    }
    for (const param of node.params) {
      if (!(param.min <= param.max)) {
        issues.push({
          code: 'invalid-param-range',
          message: `${node.id}.${param.id}: min(${param.min}) > max(${param.max})`,
        })
      } else if (!(param.value >= param.min && param.value <= param.max)) {
        issues.push({
          code: 'param-out-of-range',
          message: `${node.id}.${param.id}: 값 ${param.value}가 범위 [${param.min}, ${param.max}] 밖`,
        })
      }
    }
  }

  for (const id of findDuplicates(project.edges.map((e) => e.id))) {
    issues.push({ code: 'duplicate-edge-id', message: `중복 엣지 ID: ${id}` })
  }

  const nodeMap = new Map(project.nodes.map((n) => [n.id, n]))
  const seenPairs = new Set<string>()
  for (const edge of project.edges) {
    checkEndpoint(nodeMap, edge.source, 'out', edge.id, issues)
    checkEndpoint(nodeMap, edge.target, 'in', edge.id, issues)
    const key = JSON.stringify([edge.source.nodeId, edge.source.portId, edge.target.nodeId, edge.target.portId])
    if (seenPairs.has(key)) {
      issues.push({ code: 'duplicate-edge', message: `엣지 ${edge.id}: 같은 포트 쌍의 중복 연결` })
    }
    seenPairs.add(key)
  }

  return issues
}

export function assertValidProject(project: Project): void {
  const issues = validateProject(project)
  if (issues.length > 0) {
    throw new Error(`유효하지 않은 작품:\n${issues.map((i) => `- [${i.code}] ${i.message}`).join('\n')}`)
  }
}
