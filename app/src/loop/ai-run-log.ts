/**
 * CW-701·704·706 AI 실행 기록(run manifest) — 사용자 11-16 "깃허브에 설계된대로": 마스터 플랜 CW-706 독립 검증 증거
 * "모델·비용·토큰·시도·성공/실패·사용자 개입·구조 수정가능성의 run manifest", CW-704 "retry cap, costs".
 *
 * 한 번의 AI 요청 = 한 줄. 무엇을 부탁했고, 어느 길(구독 CLI·로컬)로 몇 번 불렀고, 시도마다 무엇이 틀렸고, 왜 멈췄고,
 * 사람이 그 제안을 어떻게 했는지(검토 중·바로 적용·적용·예약·버림). 토큰 수는 다리가 알려 주지 않아 **모름**으로 적는다(지어내지 않음).
 * 작품 문서가 아니다(실행 취소 대상 아님) — 세션 동안 화면이 기억하고, 사람이 JSON으로 내보낼 수 있다(CW-706 비교의 재료).
 */
import type { Attempt, StopReason } from './ai-plan.ts'

/** 다리(desktop/connections.cjs aiBoundary)가 알려 준 비용·권한 경계 — 앱은 보여 주기만 */
export interface AIBoundary { route: 'subscription-cli' | 'local-ollama'; paidApi: 'blocked' | 'allowed-by-user'; network: string; tools: string; writes: string }
export type RunFate = 'no-proposal' | 'in-review' | 'applied-direct' | 'applied' | 'scheduled' | 'discarded' | 'conflict'
export interface AIRun {
  id: string
  /** 앱 시계(Date.now — 기록용, 소리·그림 계산에 쓰지 않음) */
  at: number
  kind: 'plan'
  instruction: string
  model: string | null
  boundary: AIBoundary | null
  calls: number
  attempts: { n: number; failureCodes: string[]; problems: number; observed: number }[]
  stop: StopReason
  /** 요청부터 답 검사까지 걸린 시간(ms, 앱 시계) */
  ms: number
  /** 토큰·돈: 다리가 알려 주지 않음 — 'unknown'. 종량제가 막혀 있으면 돈은 0이 아니라 '구독 범위'(정액) */
  tokens: 'unknown'
  baseRevision: number | null
  writeKeys: number
  fate: RunFate
  /** CW-707: 사람이 '다른 모델로 다시 시도'를 눌러 생긴 줄이면 원래 줄 id — 두 시도 비교 */
  retryOf?: string
  /** 사람이 한 일(검토·적용·버림·예약)의 순서 — 사용자 개입 기록 */
  human: { at: number; what: string }[]
}

const MAX = 60
let runs: AIRun[] = []
const subs = new Set<() => void>()
const emit = () => { for (const f of subs) f() }
let seq = 0

export const aiRuns = {
  get: (): readonly AIRun[] => runs,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  /** 시험용 — 기록 비우기 */
  reset: () => { runs = []; seq = 0; emit() },
  add(r: Omit<AIRun, 'id' | 'human' | 'tokens'>): string {
    const id = `run-${++seq}`
    const row: AIRun = { ...r, id, tokens: 'unknown', human: [] }
    runs = [row, ...runs].slice(0, MAX)
    emit(); return id
  },
  /** 사람이 그 제안을 어떻게 했는지 — 같은 줄을 새 값으로(불변) */
  mark(id: string | null | undefined, fate: RunFate, what: string, at = Date.now()) {
    if (!id) return
    runs = runs.map((r) => (r.id === id ? { ...r, fate, human: [...r.human, { at, what }] } : r))
    emit()
  },
  /** CW-706 비교 재료로 내보내기(지금 화면이 아는 그대로) */
  exportJson: () => JSON.stringify({ kind: 'cw-ai-runs', version: 1, note: '토큰·돈은 다리가 알려 주지 않아 unknown. 시간은 앱 시계(ms).', runs }, null, 1),
}

/** 시도 요약(답 원문은 기록에 넣지 않음 — 크고, 사람이 볼 것은 실패 종류·문제 수) */
export const attemptRows = (attempts: readonly Attempt[]) => attempts.map((a) => ({ n: a.n, failureCodes: [...new Set((a.failures ?? []).map((f) => f.code))], problems: a.problems.length, observed: a.observations?.length ?? 0 }))

/** 경계를 사람이 읽는 말로(화면·기록 같은 말) */
export function boundaryLines(b: AIBoundary | null): string[] {
  if (!b) return ['경계: 이 다리가 알려 주지 않음(예전 실행본) — 종량제 기본 차단 규칙은 그대로']
  return [
    b.route === 'subscription-cli' ? '길: 구독 CLI(정액 구독 범위)' : '길: 이 컴퓨터의 로컬 모델(Ollama)',
    b.paidApi === 'blocked' ? '종량제 API: 막힘(인증 변수 지움)' : '종량제 API: 사용자가 직접 켬(CW_ALLOW_PAID_API=1)',
    `네트워크: ${b.network === 'localhost-only' ? '이 컴퓨터 안(127.0.0.1)만' : b.network === 'cli-own-service' ? 'CLI가 자기 서비스에 접속' : b.network}`,
    `AI 도구 권한: ${b.tools === 'plan-mode-no-tools' ? '계획 모드(파일·명령 안 씀)' : b.tools === 'read-only-sandbox' ? '읽기 전용 샌드박스' : b.tools === 'none' ? '없음(글만 답함)' : b.tools}`,
    '작품 쓰기: 사람이 적용하기 전엔 없음',
  ]
}
