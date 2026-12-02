/**
 * D5 / FC-10: AI 카드에 보일 TaskRoute 글(이유 · 실제 길 · 비용 · 전환/복구 상태). 데스크톱 desktop/cm-task-route.cjs의 기록을 그대로 옮김(지어내지 않음).
 * 비용은 둘로 나눠 씀: '추정'(재벤치 같은 꼴 평균) · '이번 실측'(도구 부름 수·시간 — 제품 부름은 CLI 글 출력이라 토큰 수는 안 옴).
 * TaskRoute는 실행 기록이다 — 작품 Undo가 아님.
 */
export interface TaskRouteView {
  requestedMode: 'auto' | 'direct' | 'code-mode' | 'explicit'
  selectedRoute: 'direct' | 'code-mode' | 'blocked' | 'hybrid' | 'none'
  wanted?: 'direct' | 'code-mode'
  reasons: string[]
  class?: string
  policyVersion: string
  transactionId: string | null
  status: 'selected' | 'switched' | 'blocked' | 'done' | 'done-with-errors' | 'failed' | 'unknown-write' | 'no-tools'
  /** 검토 E1: 이 부름의 Code Mode 실행에서 결과 모르는 쓰기 → 그 부름의 다음 cm_execute 거절 */
  cmHalt?: boolean
  held: { app: string; n?: number; from?: string; checked?: boolean; inCall?: boolean; why?: 'unknown' | 'unknown-app' | 'lost' | 'restore-failed'; restored?: boolean }[]
  /** 결과 불명 기록을 디스크에 남기는가(데스크톱을 다시 켜도 남음) — 아니면 이 실행 동안만 */
  persist?: boolean
  /** 검토 4차: 결과 불명 기록을 디스크에 못 씀(데스크톱을 다시 켜면 이 기록을 잃음 — 지금 실행 동안은 그대로 막음) */
  saveFailed?: boolean
  pending?: string[]
  switch?: { from: string | null; fromRoute: string | null; to: string; kept: string[]; note: string }
  candidates: string[]
  estimate?: { tokensK?: number; turns?: number; s?: number; from: string }
  metrics: { routerMs: number; routerTokens: number; toolCalls: number; rejected: number; unknown: number; reads: number; ms?: number }
}

const NAME: Record<string, string> = { direct: 'Direct', 'code-mode': 'Code Mode', blocked: '막힘', hybrid: '직접 지정(시험)', none: '길 없음' }
const ASKED: Record<string, string> = { auto: 'Auto', direct: '사람이 Direct', 'code-mode': '사람이 Code Mode', explicit: '직접 지정' }

/** 한 줄 요약 + 자세한 줄들(카드가 펼쳐 보임) */
export function routeLines(r: TaskRouteView): { head: string; why: string[]; cost: string; state: string[] } {
  const head = `AI 길: ${NAME[r.selectedRoute] ?? r.selectedRoute}(${ASKED[r.requestedMode] ?? r.requestedMode}${r.status === 'switched' ? ' · 못 쓰는 길이라 바꿈' : ''})`
  const est = r.estimate && Number.isFinite(r.estimate.tokensK) ? `추정 입력 ≈${Math.round(r.estimate.tokensK!)}k 토큰·왕복 ≈${r.estimate.turns}·≈${r.estimate.s}s(${r.estimate.from})` : `추정 없음(${r.estimate?.from ?? '—'})`
  const m = r.metrics
  const real = `이번 실측: 도구 ${m.toolCalls}번${m.rejected ? `·거절 ${m.rejected}` : ''}${Number.isFinite(m.ms) ? `·${(m.ms! / 1000).toFixed(1)}s` : ''}·토큰 수는 안 옴`
  const cost = `${est} · ${real} · 라우터 ${m.routerTokens}토큰·${m.routerMs.toFixed(1)}ms`
  const state: string[] = []
  if (r.held.length) state.push(`복구 먼저: ${r.held.map((h) => `${h.app}${h.checked ? '(읽어 확인함)' : h.why === 'restore-failed' ? '(지난 기록을 못 읽음 — 읽어 확인 먼저)' : `(결과 모르는 쓰기${h.why === 'unknown-app' ? ' — 어느 앱인지 몰라 닿던 앱 모두' : ''}${h.restored ? ' · 데스크톱을 다시 켜기 전 기록' : ''} — 읽기 전 쓰기 거절)`}`).join(', ')}`)
  if (r.held.length) state.push('확인은 앱 단위 — 그 앱의 읽기 도구가 한 번 정상으로 답하면 풀림(바뀐 물체를 골라 읽는지는 보지 않음)')
  if (m.unknown) state.push(`이번 부름에 결과 모르는 쓰기 ${m.unknown}번 — 다시 보내지 않음 · 다음 부름은 읽어 확인부터`)
  if (r.saveFailed) state.push('결과 불명 기록을 디스크에 못 씀 — 지금은 막지만 데스크톱을 다시 켜면 이 기록을 잃어요(다시 켠 뒤 그 앱을 먼저 읽어 확인하세요)')
  if (r.cmHalt) state.push('Code Mode 실행 멈춤: 결과 모르는 쓰기 — 같은 실행을 다시 보내지 않음')
  if (r.status === 'failed' || r.status === 'done-with-errors') state.push(r.status === 'failed' ? '도구가 모두 실패 — 실측에서 성공으로 안 셈' : '도구 오류 있음 — 실측에서 성공으로 안 셈')
  if (r.switch) state.push(`전환: ${NAME[r.switch.fromRoute ?? ''] ?? '앞 부름'} → ${NAME[r.switch.to] ?? r.switch.to} · 앞 부름의 미채택 후보 ${r.switch.kept.length}개 그대로`)
  if (r.candidates.length) state.push(`미채택 후보 ${r.candidates.length}개(사람 채택 대기)`)
  if (r.status === 'blocked') state.push('막힘: 이 길로는 부르지 않았어요 — 다른 길로 다시')
  return { head, why: r.reasons.slice(0, 4), cost, state }
}

/** 전환 단추가 가리킬 다른 길(없으면 null) */
export const otherRoute = (r: TaskRouteView): 'direct' | 'code-mode' | null =>
  r.selectedRoute === 'direct' ? 'code-mode' : r.selectedRoute === 'code-mode' ? 'direct' : r.selectedRoute === 'blocked' ? (r.wanted === 'direct' ? 'code-mode' : 'direct') : null
