/**
 * CW-707 '필요할 때만 전문 모델 협업'(마스터 플랜 · 사용자 11-17 R4-FINISH) — 측정이 보여 준 이득만큼만.
 * 11-17 사용자 PC 실측(`docs/working/AI_MODEL_COMPARE_20261117.md`): 같은 네 과제에서 로컬 qwen3:4b 1/4 · gpt-oss:20b 0/4, 구독 CLI claude 4/4 · codex 4/4.
 * → 로컬 모델이 실패로 멈추면(고칠 만큼 고쳤는데 안 됨) **사람이 한 번 눌러** 구독 CLI로 같은 요청을 다시 시도하는 단추를 보인다.
 * - 자동이 아님: 사람이 누를 때만 · 구독 사용량을 씀(종량제 아님 — NO-PAID-API-01 그대로) 문구를 단추에 적음.
 * - 자동 고르기 기본: 2026-11-18 사용자 결정으로 구조 짓기(plan)만 Claude Code CLI(AI-AUTO-PLAN-CLI — desktop/ai-models.cjs). Claude Code CLI가 없는 컴퓨터·사람이 로컬을 고른 때는 이 단추가 그대로 쓰임.
 * - 두 시도는 실행 기록에서 retryOf로 이어져 비교됨. 다시 시도도 같은 검사·돌려 보기·검토 경로(따로 길 없음). AI끼리 고리 없음(사람 한 번 = 한 번).
 */
import type { StopReason } from '../loop/ai-plan.ts'

export type RetryCli = 'cli:claude' | 'cli:codex'
/** 실패로 멈춘 이유 — 모델이 답은 했는데 쓸 수 있는 안이 안 나온 경우(모델 없음·부르기 실패는 다른 모델로 바꿔 봐도 이 단추의 뜻이 아님) */
const FAILED: readonly StopReason[] = ['retries-exhausted', 'no-progress', 'declined', 'model-error', 'model-timeout']

export interface RetryOffer { text: string; failedModel: string; runId: string }

/** 다시 시도를 권할까: 로컬(구독 CLI가 아닌) 모델이 실패로 멈췄을 때만 */
export function retryOfferFor(stop: StopReason, model: string | null, text: string, runId: string): RetryOffer | null {
  if (!model || model.startsWith('cli:')) return null
  if (!FAILED.includes(stop)) return null
  return { text, failedModel: model, runId }
}

