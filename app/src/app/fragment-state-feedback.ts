/**
 * R0-STATE-FEEDBACK-01: 붙인 조각의 담은 상태를 결과 바퀴가 **실제로 넣어 보다가 못 넣었을 때** 그 사실을 기존 알림으로 알린다.
 * 전에는 엔진이 맞지 않는 상태를 옳게 거절하고도 SimLive.stateResults에 ok:false만 쌓였고 읽는 곳이 없었다(붙일 때 알림은 "그 상태에서 시작"이라고 미리 말함).
 *
 * 하는 일(새 엔진·기록 보관소가 아님 — 시도·거절 판단은 SimLive.step + applyState 그대로):
 * - SimLive가 시도 결과를 적고 알릴 때(emit) 그 목록을 **비우면서** 읽는다 → 한 시도는 한 번만, 쌓이지 않음.
 * - ok:false인 노드만 모아 그 바퀴 것을 알림 하나로(이름은 지금 화면 작품에서). ok:true는 말하지 않는다 — true에는 일부만 되살린 경우도 있어 "정확히 넣었다"고 할 수 없다.
 * - 왜 못 넣었는지는 말하지 않는다(엔진이 주는 것은 됨/안 됨뿐 — 이유를 지어내지 않음).
 * - 지금 화면 작품에 없는 노드의 결과는 버린다(다른 작품으로 새지 않게). 시작할 때 남아 있던 결과(누구 것인지 모름)도 버린다.
 * 붙이기·붙이고 잇기·도구 쓰기와 그 다시 실행은 모두 같은 대기열(SimLive.pendingState)을 거치므로 이 한 길로 알린다.
 */
import type { NodeId } from '../model/types.ts'
import type { SimLive } from '../loop/sim-live.ts'

export interface FragmentStateFeedbackOptions {
  /** 지금 결과 바퀴가 도는 작품에서 그 노드의 이름(그 작품에 없으면 undefined) */
  labelOf: (id: NodeId) => string | undefined
  notify: (text: string) => void
}
/** 붙일 때 알림에 붙이는 말: 아직 넣지 않았다 — 돌기 시작할 때 넣어 보고, 못 넣으면 처음부터(그때 알림) */
export const pendingStateNote = (count: number) => `담은 상태 ${count}개는 그 노드가 결과에 이어져 돌기 시작할 때 넣어 봐요(안 맞으면 처음부터 시작 — 그때 알려요)`
export const failedStateNotice = (labels: readonly string[]) => `담은 상태를 넣지 못했어요 · ${labels.join(', ')} — ${labels.length > 1 ? `이 노드 ${labels.length}개는 ` : ''}처음부터 시작했어요 (그대로 계속 고치거나 Ctrl+Z로 되돌릴 수 있어요)`

export function createFragmentStateFeedback(book: Pick<SimLive, 'stateResults' | 'subscribe'>, o: FragmentStateFeedbackOptions) {
  book.stateResults.length = 0
  let failed: string[] = [], queued = false, live = true
  const flush = () => { queued = false; const labels = failed; failed = []; if (live && labels.length) o.notify(failedStateNotice(labels)) }
  const off = book.subscribe(() => {
    if (!book.stateResults.length) return
    for (const r of book.stateResults.splice(0)) {
      if (r.ok) continue
      const label = o.labelOf(r.nodeId)
      if (label !== undefined) failed.push(label)
    }
    // 한 바퀴에서 여러 노드가 실패해도 알림 하나(바퀴가 끝난 바로 뒤)
    if (failed.length && !queued) { queued = true; queueMicrotask(flush) }
  })
  return { dispose(): void { live = false; failed = []; off() } }
}
export type FragmentStateFeedback = ReturnType<typeof createFragmentStateFeedback>
