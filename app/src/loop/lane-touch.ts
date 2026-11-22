/**
 * WORLD-LANE-TOUCH(ASSUMPTION · 사용자 확인 전 권장안 — DECISION_REQUESTS 'WORLD-TIME-4')를 **속성 노브 밖의 값 고침**에도 같은 규칙으로:
 * 켜진 타임라인 레인이 잡은 값을 고치면 지금 재생 막대 자리에 점 — 값 + 점 = 명령 하나(실행 취소 한 칸).
 * 점이 없으면 결과 계산은 늘 레인 값을 쓰므로(applyWorldLanes) 고친 것이 말없이 사라졌음(R4_REMAINING 7번 — 장면 막대 남기기 · XY 끌기 · AI 값 바꾸기).
 * 계산은 model/world-lanes.ts touchHeldLanes 하나(속성 노브·꽂힌 움직임의 app/world-lane-touch.ts paramSetOps도 같은 함수).
 */
import type { Op, Transaction } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import type { DocumentStore } from '../model/history.ts'
import { applyProposal, type ApplyOptions, type Proposal } from '../model/session.ts'
import { touchHeldLanes, type LaneTouchSet } from '../model/world-lanes.ts'
import { worldClock } from './world-clock.ts'

export const paramSets = (ops: readonly Op[]): LaneTouchSet[] =>
  ops.flatMap((o) => (o.type === 'param.set' && typeof o.args.base === 'number' ? [{ nodeId: o.args.nodeId, paramId: o.args.paramId, base: o.args.base }] : []))

/** 덧붙일 명령(잡힌 값이 없으면 빈 목록). doc = 시간축을 읽을 문서 */
export function laneTouchExtra(doc: Project, ops: readonly Op[], beat = worldClock.get().positionBeats): Op[] {
  const tl = touchHeldLanes(doc.timeline, paramSets(ops), beat)
  return tl ? [{ type: 'timeline.set', args: { timeline: tl } }] : []
}
/** 값 고침 명령 + (잡힌 값이면) 그 자리 점 — 장면 막대 '남기기'처럼 한 번에 넣는 것 */
export const withLaneTouch = (doc: Project, ops: readonly Op[], beat?: number): Op[] => [...ops, ...laneTouchExtra(doc, ops, beat)]
/**
 * 적용한 뒤의 문서 기준 덧붙임(변경이 시간축을 바꿨어도 그 위에) · 적용하는 때의 재생 막대 자리.
 * 쓰는 곳: applyProposal의 alsoOps(AI 값 바꾸기 · 버전 '이것만 가져오기' · 실험 채택) · ShadowRuntime의 also(박자에 맞춰 적용 — 두 길 모두).
 */
export const laneTouchAfter = (after: Project, tx: Transaction): Op[] => laneTouchExtra(after, tx.ops)
/** 예전 이름(AI 값 바꾸기) — 같은 함수 */
export const aiLaneTouch = laneTouchAfter
/** AI 제안 적용(화면의 AI 칸 · 검토 뒤 적용) — 같은 applyProposal + 위 덧붙임 */
export const applyAI = (store: DocumentStore, proposal: Proposal, options: ApplyOptions = {}) => applyProposal(store, proposal, { ...options, alsoOps: aiLaneTouch })
