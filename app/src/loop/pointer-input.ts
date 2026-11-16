/**
 * WEK-01 시연 패드: 마우스(포인터) 위치를 작품의 **입력 노드**로 — 배운 대응에 "이 자리면 이 값"을 보여 주고, 실행 중에도 패드 위 손짓이 값이 됨.
 *  - 노드: kind 'source' · effect external-read · tags ['pointer-input', 'pointer-x'|'pointer-y'] · 출력 'value'(0..1, 패드 왼쪽·위가 0).
 *    바깥 프로그램 값이 아니라서 external 칸은 없다(태그로 축을 앎). 바깥 입력이라 다시 돌리기에는 기록이 필요(replay.ts needs-record — 그대로).
 *  - 정직: 패드 밖으로 나가면 마지막 자리를 유지하고 화면이 그렇게 말한다(움직이는 척하지 않음). 한 번도 안 올라왔으면 값 없음(0).
 *  - 저장·전송 없음: 지금 자리 숫자 두 개만(기록하지 않음).
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'

export const POINTER_PORT = 'value'
export type PointerAxis = 'x' | 'y'
const TAG = 'pointer-input'
export const isPointerInput = (n: GraphNode | undefined): boolean => !!n && n.kind === 'source' && !!n.tags?.includes(TAG) && !!n.effects?.includes('external-read')
export const pointerAxis = (n: GraphNode | undefined): PointerAxis | null => !isPointerInput(n) ? null : n!.tags!.includes('pointer-y') ? 'y' : n!.tags!.includes('pointer-x') ? 'x' : null

export function pointerInputNode(id: string, axis: PointerAxis): GraphNode {
  return {
    id, kind: 'source', label: `시연 패드 ${axis === 'x' ? '가로' : '세로'}`, mock: false, effects: ['external-read'], tags: [TAG, `pointer-${axis}`],
    ports: [{ id: POINTER_PORT, label: '값(0..1)', direction: 'out', domain: 'control' }], params: [], feedthrough: [],
  }
}

let at: { x: number; y: number } | null = null, inside = false
const subs = new Set<() => void>()
export const pointerInputs = {
  /** 패드 위 자리(0..1). 패드 밖이면 마지막 자리 유지 */
  set(x: number, y: number) { if (!Number.isFinite(x) || !Number.isFinite(y)) return; at = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }; inside = true; subs.forEach((f) => f()) },
  leave() { inside = false; subs.forEach((f) => f()) },
  clear() { at = null; inside = false; subs.forEach((f) => f()) },
  get now() { return at }, get inside() { return inside },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  /** 작품의 그 노드가 패드 입력이면 지금 값(없으면 undefined — 다른 장부가 볼 차례) */
  valueFor(doc: Project, id: NodeId): number | undefined {
    const ax = pointerAxis(doc.composition.nodes[id])
    if (!ax) return undefined
    return at ? at[ax] : 0
  },
}

/** 배운 대응 노드의 입력 x·y에 시연 패드를 잇는 한 묶음(이미 패드 노드가 있으면 그것을 이음 · 이미 이어졌으면 아무것도 안 함) */
export function pointerConnectOps(project: Project, wekId: NodeId, ids: { x: string; y: string }, position: { x: number; y: number }): Op[] {
  const c = project.composition, ops: Op[] = []
  for (const axis of ['x', 'y'] as const) {
    const existing = c.nodeOrder.find((nid) => pointerAxis(c.nodes[nid]) === axis), from = existing ?? ids[axis]
    if (!existing) ops.push({ type: 'node.add', args: { node: pointerInputNode(ids[axis], axis), position: { x: position.x, y: position.y + (axis === 'y' ? 80 : 0) } } })
    const already = c.edgeOrder.some((e) => { const d = c.edges[e]!; return d.source.nodeId === from && d.target.nodeId === wekId && d.target.portId === axis })
    if (!already) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-pad-${axis}-${wekId}`, source: { nodeId: from, portId: POINTER_PORT }, target: { nodeId: wekId, portId: axis } } } })
  }
  return ops
}
