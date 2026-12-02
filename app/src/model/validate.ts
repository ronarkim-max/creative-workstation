import type { Composition, EditorLayout, Endpoint, GraphNode, GraphNode as Node, Project } from './types.ts'
import { EVENT_OPS_MAX } from './event-ops.ts'
import { isFrozenComposition } from './graph-index.ts'
import { linksOf, linksProblems, pdTrackOfPath } from './links.ts'
import { musicProblems } from './music.ts'
import { musicPdProblems } from './pd-defs.ts'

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
  | 'single-input-occupied'
  | 'invalid-schema-version'
  | 'record-key-mismatch'
  | 'order-missing'
  | 'order-duplicate'
  | 'order-unknown'
  | 'layout-missing-node'
  | 'layout-extra-node'
  | 'non-finite-number'
  | 'invalid-feedthrough'
  | 'invalid-links'
  | 'invalid-music'

export interface ValidationIssue {
  code: IssueCode
  message: string
}

const hasOwn = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key)

/** 상속 속성(toString, constructor 등)을 실제 항목으로 취급하지 않는 조회 */
function own<T>(rec: Readonly<Record<string, T>>, key: string): T | undefined {
  return hasOwn(rec, key) ? rec[key] : undefined
}

const fin = (n: number): boolean => Number.isFinite(n)

function findDuplicates(ids: readonly string[]): string[] {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) dup.add(id)
    seen.add(id)
  }
  return [...dup]
}

function checkRecord(
  label: string,
  dupCode: IssueCode,
  record: Readonly<Record<string, { id: string } | undefined>>,
  issues: ValidationIssue[],
): void {
  const ids: string[] = []
  for (const key of Object.keys(record)) {
    const entity = record[key]
    if (!entity) continue
    if (entity.id !== key) {
      issues.push({ code: 'record-key-mismatch', message: `${label} 레코드 키 ${key} != id ${entity.id}` })
    }
    ids.push(entity.id)
  }
  for (const id of findDuplicates(ids)) {
    issues.push({ code: dupCode, message: `중복 ${label} ID: ${id}` })
  }
}

function checkOrder(
  label: string,
  record: Readonly<Record<string, unknown>>,
  order: readonly string[],
  issues: ValidationIssue[],
): void {
  const seen = new Set<string>()
  for (const id of order) {
    if (!hasOwn(record, id)) {
      issues.push({ code: 'order-unknown', message: `${label} 순서에 알 수 없는 ID: ${id}` })
    } else if (seen.has(id)) {
      issues.push({ code: 'order-duplicate', message: `${label} 순서에 반복된 ID: ${id}` })
    }
    seen.add(id)
  }
  for (const key of Object.keys(record)) {
    if (!seen.has(key)) issues.push({ code: 'order-missing', message: `${label} 순서에 누락된 ID: ${key}` })
  }
}

function checkEndpoint(
  nodes: Readonly<Record<string, GraphNode>>,
  endpoint: Endpoint,
  expected: 'in' | 'out',
  edgeId: string,
  issues: ValidationIssue[],
): void {
  const node = own(nodes, endpoint.nodeId)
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

function checkNode(node: Node, issues: ValidationIssue[]): void {
  for (const id of findDuplicates(node.ports.map((p) => p.id))) {
    issues.push({ code: 'duplicate-port-id', message: `노드 ${node.id}의 중복 포트 ID: ${id}` })
  }
  for (const id of findDuplicates(node.params.map((p) => p.id))) {
    issues.push({ code: 'duplicate-param-id', message: `노드 ${node.id}의 중복 파라미터 ID: ${id}` })
  }
  for (const param of node.params) {
    if (![param.base, param.min, param.max].every(fin)) {
      issues.push({ code: 'non-finite-number', message: `${node.id}.${param.id}: base/min/max는 유한한 수여야 함` })
    } else if (param.min > param.max) {
      issues.push({
        code: 'invalid-param-range',
        message: `${node.id}.${param.id}: min(${param.min}) > max(${param.max})`,
      })
    } else if (param.base < param.min || param.base > param.max) {
      issues.push({
        code: 'param-out-of-range',
        message: `${node.id}.${param.id}: 값 ${param.base}가 범위 [${param.min}, ${param.max}] 밖`,
      })
    }
  }
  for (const [from, to] of node.feedthrough ?? []) {
    const a = node.ports.find((p) => p.id === from)
    const b = node.ports.find((p) => p.id === to)
    if (a?.direction !== 'in' || b?.direction !== 'out') {
      issues.push({
        code: 'invalid-feedthrough',
        message: `노드 ${node.id}: feedthrough [${from}, ${to}]는 존재하는 [입력, 출력] 포트 쌍이어야 함`,
      })
    }
  }
}

/**
 * 그래프 구조만 검사한다(레이아웃·버전 제외). 빈 배열이면 유효하다.
 *
 * ASSUMPTION: 순환(피드백)은 창작 기법이므로 구조 단계에서 거부하지 않는다.
 * 포트 도메인 불일치도 여기서 거부·변환하지 않는다(실행 분석기에서 다룸).
 * single 입력은 엣지 1개만, multi 입력은 구조상 여러 개 허용(합성 의미는 T03-2).
 */
const structureChecked = new WeakMap<Composition, readonly ValidationIssue[]>()
export function validateStructure(composition: Composition): ValidationIssue[] {
  // PERF-GRAPH-01: 얼린 구성은 바뀔 수 없음 → 같은 객체면 같은 답(사본을 줌 — 부르는 쪽이 더해 써도 됨)
  const hit = structureChecked.get(composition)
  if (hit) return [...hit]
  const issues = structureFresh(composition)
  if (isFrozenComposition(composition)) structureChecked.set(composition, issues.map((x) => ({ ...x })))
  return issues
}
/**
 * Q-PERF-3(11-25 '코드로'): 얼린 구성에서 — 노드 검사는 노드 객체마다 한 번(작품 기록은 바뀐 노드만 새 객체) ·
 * 연결 검사(끝점·중복·single 입력)는 연결 기록과 노드마다 포트 배열이 앞 판과 같은 객체면 앞 판의 결과 그대로. 내놓는 문제의 **순서·글은 전과 같다**(같은 순서로 이어 붙임).
 * 전: 1000노드 거래 한 번마다 노드·연결 전부 다시(거래 시간의 약 45%).
 */
const nodeChecked = new WeakMap<Node, readonly ValidationIssue[]>()
let lastEdgeCheck: { edges: Composition['edges']; ports: Map<string, Node['ports']>; issues: readonly ValidationIssue[] } | null = null
function structureFresh(composition: Composition): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const { nodes, edges } = composition
  const frozen = isFrozenComposition(composition)

  checkRecord('노드', 'duplicate-node-id', nodes, issues)
  checkRecord('엣지', 'duplicate-edge-id', edges, issues)
  checkOrder('노드', nodes, composition.nodeOrder, issues)
  checkOrder('엣지', edges, composition.edgeOrder, issues)

  for (const key of Object.keys(nodes)) {
    const node = nodes[key]
    if (!node) continue
    if (!frozen) { checkNode(node, issues); continue }
    let mine = nodeChecked.get(node)
    if (!mine) { const out: ValidationIssue[] = []; checkNode(node, out); nodeChecked.set(node, mine = out) }
    for (const x of mine) issues.push({ ...x })
  }

  if (frozen && lastEdgeCheck && lastEdgeCheck.edges === edges && samePorts(lastEdgeCheck.ports, nodes)) { for (const x of lastEdgeCheck.issues) issues.push({ ...x }); return issues }
  const edgeIssues: ValidationIssue[] = []
  edgeChecks(nodes, edges, edgeIssues)
  if (frozen) lastEdgeCheck = { edges, ports: new Map(Object.keys(nodes).map((k) => [k, nodes[k]!.ports])), issues: edgeIssues.map((x) => ({ ...x })) }
  issues.push(...edgeIssues)
  return issues
}
/** 노드 목록(열쇠)과 노드마다 포트 배열이 같은 객체인가 */
function samePorts(prev: Map<string, Node['ports']>, nodes: Composition['nodes']): boolean {
  const keys = Object.keys(nodes)
  if (keys.length !== prev.size) return false
  for (const k of keys) { const n = nodes[k]; if (!n || prev.get(k) !== n.ports) return false }
  return true
}
function edgeChecks(nodes: Composition['nodes'], edges: Composition['edges'], issues: ValidationIssue[]): void {
  const seenPairs = new Set<string>()
  const inputCount = new Map<string, number>()
  for (const key of Object.keys(edges)) {
    const edge = edges[key]
    if (!edge) continue
    checkEndpoint(nodes, edge.source, 'out', edge.id, issues)
    checkEndpoint(nodes, edge.target, 'in', edge.id, issues)
    const pair = JSON.stringify([edge.source.nodeId, edge.source.portId, edge.target.nodeId, edge.target.portId])
    if (seenPairs.has(pair)) {
      issues.push({ code: 'duplicate-edge', message: `엣지 ${edge.id}: 같은 포트 쌍의 중복 연결` })
    }
    seenPairs.add(pair)

    const targetPort = own(nodes, edge.target.nodeId)?.ports.find((p) => p.id === edge.target.portId)
    if (targetPort?.direction === 'in' && targetPort.accepts === 'single') {
      const slot = JSON.stringify([edge.target.nodeId, edge.target.portId])
      inputCount.set(slot, (inputCount.get(slot) ?? 0) + 1)
    }
  }
  for (const [slot, count] of inputCount) {
    if (count > 1) {
      issues.push({ code: 'single-input-occupied', message: `single 입력 ${slot}에 엣지 ${count}개 연결됨` })
    }
  }
}

function validateLayout(composition: Composition, layout: EditorLayout, issues: ValidationIssue[]): void {
  for (const key of Object.keys(composition.nodes)) {
    if (!hasOwn(layout.nodes, key)) {
      issues.push({ code: 'layout-missing-node', message: `레이아웃에 노드 ${key} 좌표가 없음` })
    }
  }
  for (const key of Object.keys(layout.nodes)) {
    if (!hasOwn(composition.nodes, key)) {
      issues.push({ code: 'layout-extra-node', message: `레이아웃에 알 수 없는 노드 ${key}` })
    }
    const pos = layout.nodes[key]
    if (!pos || !fin(pos.x) || !fin(pos.y)) {
      issues.push({ code: 'non-finite-number', message: `레이아웃 ${key}: 좌표는 유한한 수여야 함` })
    }
  }
}

/** 작품 전체 무결성 검사: 버전 + 그래프 구조 + 레이아웃. 빈 배열이면 유효하다. */
export function validateProject(project: Project): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const version: number = project.schemaVersion
  if (version !== 3) {
    issues.push({ code: 'invalid-schema-version', message: `지원하지 않는 schemaVersion: ${version}` })
  }
  issues.push(...validateStructure(project.composition))
  validateLayout(project.composition, project.layout, issues)
  if (project.music !== undefined) for (const m of [...musicProblems(project.music), ...musicPdProblems(project.music)]) issues.push({ code: 'invalid-music', message: m })
  // UCR-FORMAT-Q(v3): 외부 노드·잇기 노드의 짝 맞춤, 그래프에서 읽어 낸 잇기에 기존 규칙
  for (const id of project.composition.nodeOrder) {
    const n = project.composition.nodes[id]
    if (!n) continue
    // PD-08A A3: 바깥 입력(source · external-read)은 Live 값 하나를 가리킬 수 있음 — 그 밖의 종류에는 external 금지
    // MESH-01: 네 프로그램 어느 값이든 받기(source · external-read)가 될 수 있음
    const liveInput = n.kind === 'source' && n.external !== undefined && !!n.effects?.includes('external-read')
    if (!liveInput && (n.kind === 'external') !== (n.external !== undefined)) issues.push({ code: 'invalid-links', message: `${id}: external 종류에만 외부 값(external)이 있어야 해요` })
    if ((n.kind === 'mapping') !== (n.mapping !== undefined)) issues.push({ code: 'invalid-links', message: `${id}: mapping 종류에만 잇기 설정(mapping)이 있어야 해요` })
    if (n.external) {
      const b = n.external
      // PD-12 GAP-025: MIDI 장치 이름은 사람이 정한 글(빈칸·한글 가능, 128자까지, 제어 문자 없음) · par = cc:<채널 1..16>:<번호 0..127>
      const midiOk = b.program === 'midi' && typeof b.path === 'string' && b.path.length > 0 && b.path.length <= 128 && !/[\u0000-\u001f]/.test(b.path)
        && /^cc:(?:[1-9]|1[0-6]):(?:\d|[1-9]\d|1[01]\d|12[0-7])$/.test(b.par) && typeof b.label === 'string' && b.label.length > 0 && b.label.length <= 128
      const micOk = b.program === 'mic' && b.path === 'mic' && (b.par === 'level' || b.par === 'pitch') && typeof b.label === 'string' && b.label.length > 0 && b.label.length <= 128
      // PD-OUT-01: 앱 안 Pd [s cw_out_…] — 경로 '/pd/<트랙 id>' · 이름 cw_out_<이름>
      const pdOk = b.program === 'pd' && !!pdTrackOfPath(b.path) && /^cw_out_[A-Za-z0-9_]{1,57}$/.test(b.chan)
      const ok = b.program === 'midi' ? midiOk : b.program === 'mic' ? micOk : b.program === 'pd' ? pdOk : b.program === 'td' ? typeof b.path === 'string' && typeof b.chan === 'string' && b.chan.length > 0 && b.chan.length <= 64
        : b.program === 'blender' || b.program === 'ableton' || b.program === 'max' || b.program === 'td-par' ? typeof b.path === 'string' && /^\w{1,64}$/.test(b.par) && typeof b.label === 'string' && b.label.length > 0 && b.label.length <= 128 : false
      if (!ok || (b.program !== 'midi' && b.program !== 'mic' && (!/^\/[\w./-]*$/.test(b.path) || b.path.length > 256))) issues.push({ code: 'invalid-links', message: `${id}: 외부 값의 경로·이름이 규칙에 맞지 않아요` })
      // D4 · 검토 E4: 사건 연산 글은 짧은 한 줄 글이면 받음 — 못 읽는 연산(다음 판 연산 등)은 그 노드만 꺼짐(원문 보존 · 이유는 Inspector), 작품은 열림
      if (b.program === 'pd' && 'events' in b && b.events !== undefined && (typeof b.events !== 'string' || b.events.length > EVENT_OPS_MAX || /[\u0000-\u001f]/.test(b.events))) issues.push({ code: 'invalid-links', message: `${id}: 사건 연산(events)은 ${EVENT_OPS_MAX}자 이하 한 줄 글이어야 해요` })
      // I119-B: 잇기 때 본 대상의 모습(선택) — 짧은 글만 · 값 종류는 number|boolean
      const x = b.expect as Record<string, unknown> | undefined
      if (x !== undefined && (typeof x !== 'object' || x === null || Array.isArray(x) || Object.keys(x).some((k) => !['uid', 'type', 'family', 'valueType'].includes(k))
        || ['uid', 'type', 'family'].some((k) => x[k] !== undefined && (typeof x[k] !== 'string' || (x[k] as string).length > 128))
        || (x.valueType !== undefined && x.valueType !== 'number' && x.valueType !== 'boolean'))) issues.push({ code: 'invalid-links', message: `${id}: 외부 값의 대상 모습(expect)이 규칙에 맞지 않아요` })
    }
  }
  for (const message of linksProblems(linksOf(project))) issues.push({ code: 'invalid-links', message: `외부 잇기·합성: ${message}` })
  return issues
}

export function assertValidProject(project: Project): void {
  const issues = validateProject(project)
  if (issues.length > 0) {
    throw new Error(`유효하지 않은 작품:\n${issues.map((i) => `- [${i.code}] ${i.message}`).join('\n')}`)
  }
}
