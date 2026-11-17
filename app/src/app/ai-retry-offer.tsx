/** CW-707 다시 시도 단추 — 뜻·근거는 ai-retry.ts */
import type { RetryCli, RetryOffer } from './ai-retry.ts'

const LABEL: Record<RetryCli, string> = { 'cli:claude': 'Claude Code', 'cli:codex': 'Codex' }

export function RetryOfferBar({ offer, busy, onRetry, onDismiss }: { offer: RetryOffer; busy: boolean; onRetry: (cli: RetryCli) => void; onDismiss: () => void }) {
  return <div className="ai-retry-offer" role="group" aria-label="다른 모델로 다시 시도">
    <p>{offer.failedModel}(로컬)로는 쓸 수 있는 안이 안 나왔어요. 같은 요청을 구독 CLI로 한 번 더 해 볼까요? <small>구독 사용량을 써요 · 종량제 아님 · 자동으로 하지 않음 · 결과는 똑같이 검사·검토를 거쳐요</small></p>
    {(['cli:claude', 'cli:codex'] as const).map((c) => <button key={c} disabled={busy} onClick={() => onRetry(c)} title={`${LABEL[c]}(구독)로 같은 요청을 한 번 다시 — 고른 기본 모델은 그대로`}>{LABEL[c]}로 다시 시도</button>)}
    <button disabled={busy} onClick={onDismiss}>그만두기</button>
  </div>
}
