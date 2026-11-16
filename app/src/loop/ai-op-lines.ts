/** CW-701 변경 전 계획 카드의 그래프 변화 줄(app/ai-plan-card.tsx) — 명령 그대로 한 줄씩 */
import type { Op } from '../model/commands.ts'

/** 작품 그래프 변화(명령 그대로 — 지어낸 요약 아님). 노드 이름은 제안 미리보기 문서에서 찾음 */
export function opLines(ops: readonly Op[], name: (id: string) => string): string[] {
  return ops.map((op) => {
    switch (op.type) {
      case 'node.add': return `노드 더하기: ${op.args.node.label} (${op.args.node.kind})`
      case 'node.remove': return `노드 빼기: ${name(op.args.nodeId)}`
      case 'node.rename': return `이름 바꾸기: ${name(op.args.nodeId)} → ${op.args.label}`
      case 'node.code.set': return `식 쓰기: ${name(op.args.nodeId)} = ${op.args.source.slice(0, 60)}`
      case 'node.js.set': return `JS 코드 쓰기: ${name(op.args.nodeId)}`
      case 'edge.connect': return `잇기: ${name(op.args.edge.source.nodeId)}.${op.args.edge.source.portId} → ${name(op.args.edge.target.nodeId)}.${op.args.edge.target.portId}${op.args.replace ? ' (원래 연결 바꿈)' : ''}`
      case 'edge.disconnect': return `연결 끊기: ${op.args.edgeId}`
      case 'param.set': return `값: ${name(op.args.nodeId)} · ${op.args.paramId} → ${op.args.base}`
      case 'node.move': return `옮기기: ${name(op.args.nodeId)}`
      default: return `${op.type}`
    }
  })
}

