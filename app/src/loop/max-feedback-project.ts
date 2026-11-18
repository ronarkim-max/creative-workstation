/**
 * MAX-FEEDBACK-01 — 읽은 되먹임 점화식을 **작품의 보통 구조**로: [입력 식] → [되먹임 식(상태 식 — 프레임마다 한 걸음)] → [식 그림(x = 되먹임 값)] → 결과의 그림 입력.
 * 넣은 세 노드는 사람이 그대로 고칠 수 있는 식 노드다(계수·지연·그림 식). 명령 한 묶음(실행 취소 한 번이면 빠짐).
 */
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { exprNode } from './templates.ts'
import { EXPR_PICTURE_PORT, exprPictureNode } from './expr-picture.ts'
import type { FeedbackOffer } from './max-feedback.ts'

/** 그림 식(ASSUMPTION — 사람이 고침): 되먹임 값 x가 세로 줄무늬의 밝기와 휘어짐을 움직인다. (u, v) = (0.25, 0.5)에서 값이 x와 같다(측정이 이 점을 읽음) */
export const FB_PICTURE = 'x * sin(u * 2 * pi) * (0.5 + 0.5 * cos((v - 0.5) * x))'
/** 입력 식(ASSUMPTION): 바깥 입력이 있는 고리면 2초마다 한 번 1(두드림 — 넣자마자 되먹임이 보이게) — 사람이 다른 것을 이으면 됨. 없는 고리면 입력 노드를 만들지 않음 */
export const FB_INPUT = 't - floor(t / 2) * 2 < dt ? 1 : 0'

export function feedbackPictureOps(p: Project, offer: FeedbackOffer, key: string, opts: { input?: string; picture?: string } = {}): { ops: Op[]; ids: { input: string | null; loop: string; picture: string } } | { error: string } {
  if (!offer.read.ok) return { error: offer.read.why }
  if (!offer.expr) return { error: offer.problem ?? '옮길 식이 없어요' }
  const eq = offer.read.eq, ids = { input: eq.hasInput ? `node-fbin-${key}` : null, loop: `node-fb-${key}`, picture: `node-fbpic-${key}` }
  for (const id of Object.values(ids)) if (id && p.composition.nodes[id]) return { error: '같은 이름의 노드가 이미 있어요' }
  const n = Object.keys(p.composition.nodes).length, at = (i: number) => ({ x: 120 + i * 240, y: 120 + (n % 5) * 60 + 420 })
  const loop = { ...exprNode(ids.loop, offer.expr), label: `Max 되먹임 ${eq.text}`.slice(0, 80) }
  const pic = { ...exprPictureNode(ids.picture, opts.picture ?? FB_PICTURE), label: '되먹임이 움직이는 식 그림' }
  const ops: Op[] = []
  if (ids.input) ops.push({ type: 'node.add', args: { node: { ...exprNode(ids.input, opts.input ?? FB_INPUT), label: '되먹임 입력(2초마다 두드림)' }, position: at(0) } })
  ops.push({ type: 'node.add', args: { node: loop, position: at(1) } }, { type: 'node.add', args: { node: pic, position: at(2) } })
  if (ids.input) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-fb-a-${key}`, source: { nodeId: ids.input, portId: 'out' }, target: { nodeId: ids.loop, portId: 'in' } } } })
  ops.push({ type: 'edge.connect', args: { edge: { id: `edge-fb-b-${key}`, source: { nodeId: ids.loop, portId: 'out' }, target: { nodeId: ids.picture, portId: EXPR_PICTURE_PORT } } } })
  const res = p.composition.nodeOrder.map((id) => p.composition.nodes[id]).find((x) => x?.kind === 'output'), port = res?.ports.find((q) => q.direction === 'in' && q.domain === 'image')
  if (res && port) ops.push({ type: 'edge.connect', args: { edge: { id: `edge-fb-c-${key}`, source: { nodeId: ids.picture, portId: 'out' }, target: { nodeId: res.id, portId: port.id } }, layer: true } }) // 레이어로 얹음(IMAGE-LAYERS-01 — 있던 그림을 바꿔 끼우지 않음)
  return { ops, ids }
}
