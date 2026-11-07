/**
 * AI 적용 방식 — 사용자 요구(인터뷰 7라운드, DECISIONS_CURRENT "사용자 최신 요구로 갱신되는 옛 항목 (2)"):
 * "작은 변경은 바로 / 큰 변경(구조)은 승인, 급진 실험 중에는 바로, 상황별 설정 가능. 바로 적용된 것도 되돌리기와 기록은 항상 남김."
 *  - 작은 변경 = 값 바꾸기(param.set)만, 8개 이하 → 바로
 *  - 구조(노드·연결·잇기·식) → 검토 뒤
 *  - 실험(원본이 아닌 복사본)에서는 → 바로
 *  - 설정으로 늘 검토 / 늘 바로도 고를 수 있음
 * 바로 적용도 같은 제안 경로(기준 판 확인·충돌 검사)를 지나고, 실행 취소 한 칸·기록이 남는다(이 함수는 고르기만).
 */
import type { Op } from '../model/commands.ts'

export type AIApplySetting = 'situational' | 'always-review' | 'always-apply'
export const AI_APPLY_SETTINGS: Record<AIApplySetting, string> = { situational: '상황에 따라(작은 건 바로·구조는 검토·실험 중엔 바로)', 'always-review': '늘 검토 뒤', 'always-apply': '늘 바로(실행 취소로 되돌림)' }
export const SMALL_MAX_OPS = 8

export function aiApplyMode(ops: readonly Op[], ctx: { inExperiment: boolean; setting: AIApplySetting }): { mode: 'apply' | 'review'; why: string } {
  if (ctx.setting === 'always-review') return { mode: 'review', why: '설정: 늘 검토' }
  if (ctx.setting === 'always-apply') return { mode: 'apply', why: '설정: 늘 바로' }
  if (ctx.inExperiment) return { mode: 'apply', why: '실험(복사본) 중이라 바로' }
  const small = ops.length > 0 && ops.length <= SMALL_MAX_OPS && ops.every((o) => o.type === 'param.set')
  return small ? { mode: 'apply', why: `값만 ${ops.length}개 — 작은 변경이라 바로` } : { mode: 'review', why: ops.some((o) => o.type !== 'param.set') ? '구조를 바꾸는 제안이라 검토 뒤' : `값이 ${ops.length}개로 많아 검토 뒤` }
}
