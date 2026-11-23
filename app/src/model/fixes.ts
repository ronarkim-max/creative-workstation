/**
 * 구조 판정의 "한 번에 고치기"(CUT-02 "가능하면 한 번에 고치는 해결 제시", LOOP-01 "같은 도메인 순환은 숨은 지연 없이 진단 +
 * '지연 노드 넣기' 한 번 해결"). 2026-11-06 Q-12.
 *
 * - 자동으로 고치지 않는다(MODEL-20261031 승인 (2): 실행 불가 구조도 그대로 보존, 자동 수정 없음). 사람이 고르면 하나의
 *   거래(transaction)로 적용되어 실행 취소 한 번에 돌아간다.
 * - GUI·CLI·AI가 같은 함수를 쓴다(만드는 것은 보통 명령 Op 목록).
 */
import type { Op } from './commands.ts'
import { DELAY_UNIT_BY_DOMAIN, type BlockReason } from './execution.ts'
import type { EdgeId, GraphNode, Project } from './types.ts'

/** 막힌 이유를 사람 말로(구조 화면·CLI 공용) */
export const BLOCK_REASON_TEXT: Record<BlockReason, string> = {
  'zero-delay-cycle': 'Delay 없이 자기에게 돌아오는 고리 — 같은 순간의 값을 스스로 기다려서 계산할 수 없어요(소리도 이 연결은 읽지 않아요)',
  'domain-mismatch': '서로 다른 종류(조절·소리·그림·사건)를 바로 이음',
  'invalid-delay': 'Delay 길이가 올바르지 않음',
  'delay-unit-mismatch': 'Delay 단위가 이어진 종류와 다름',
  'combine-policy-required': '한 입력에 여럿이 이어졌는데 섞는 방법이 정해지지 않음',
  'combine-policy-incompatible': '섞는 방법이 이 종류에 맞지 않음',
  'unit-mismatch': '물리 단위의 차원이 다름(예: Hz → m) — 사이에 Mapping(범위·곡선)을 넣어 뜻을 정해 주세요',
  'shape-mismatch': '값의 형태가 다름(예: 숫자 하나 → 색) — 사이에 변환을 넣어 주세요',
}

/**
 * 0-지연 순환 위의 연결 하나 사이에 Delay(그 종류의 단위로 1)를 넣는 명령들. 끊기 → Delay 더하기 → 두 번 잇기.
 * 그 연결이 없거나 두 끝의 종류가 다르면 null(고칠 수 없는 것을 지어내지 않음).
 */
export function delayFixOps(project: Project, edgeId: EdgeId, newId: string): Op[] | null {
  const c = project.composition, e = c.edges[edgeId]
  if (!e) return null
  const from = c.nodes[e.source.nodeId]?.ports.find((p) => p.id === e.source.portId)
  const to = c.nodes[e.target.nodeId]?.ports.find((p) => p.id === e.target.portId)
  if (!from || !to || from.domain !== to.domain || Object.hasOwn(c.nodes, newId)) return null
  const domain = from.domain
  const node: GraphNode = {
    id: newId, kind: 'delay', label: 'Delay (고리 풀기)', mock: false,
    ports: [{ id: 'in', label: 'In', direction: 'in', domain, accepts: 'single' }, { id: 'out', label: 'Out', direction: 'out', domain }],
    params: [], feedthrough: [], delay: { amount: 1, unit: DELAY_UNIT_BY_DOMAIN[domain] },
  }
  const a = project.layout.nodes[e.source.nodeId], b = project.layout.nodes[e.target.nodeId]
  // 두 노드 가운데에서 노드 높이(약 130)보다 아래로 — 겹치지 않게
  const position = a && b ? { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2) + 160 } : { x: 80, y: 80 }
  return [
    { type: 'edge.disconnect', args: { edgeId } },
    { type: 'node.add', args: { node, position } },
    { type: 'edge.connect', args: { edge: { id: `${edgeId}-to-${newId}`, source: e.source, target: { nodeId: newId, portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: `${newId}-to-${e.target.nodeId}`, source: { nodeId: newId, portId: 'out' }, target: e.target } } },
  ]
}
