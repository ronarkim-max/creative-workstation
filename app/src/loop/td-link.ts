/**
 * TouchDesigner와 실시간으로 잇기: 고리 방지 + 초당 제한 (2026-11-03).
 *
 * 들어오는 값을 적용한 바로 다음 나가는 차례는 건너뛴다. TD 쪽이 받은 값을 그대로 다시 보내지
 * 않는 한(설계상 TD는 받는 자리 `amount`와 보내는 자리 `from_td`를 분리해 두어 그러지 않는다)
 * 이 한 틱짜리 건너뜀만으로 끝없이 도는 고리가 생기지 않는다.
 */
export const TD_LINK_HZ = 20

export class TdLinkState {
  private skip = false
  private lastOutAt = -Infinity
  private readonly now: () => number

  constructor(now: () => number = () => performance.now()) {
    this.now = now
  }

  /** 받은 값을 적용하기 직전에 부르는 한 번 건너뛰기. 2026-11-04부터 화면(`use-external-link.ts`)은 "마지막으로 맞춰진 값" 비교로
   *  메아리를 막으므로 이것을 쓰지 않는다(같은 값을 받으면 건너뛰기가 남는 문제). 초당 제한(`shouldSendOut`)은 그대로 쓴다. */
  received(): void { this.skip = true }

  /** 내 쪽 값이 바뀌었을 때 불러서 지금 내보내야 하는지 묻는다. */
  shouldSendOut(): boolean {
    if (this.skip) { this.skip = false; return false }
    const t = this.now()
    if (t - this.lastOutAt < 900 / TD_LINK_HZ) return false
    this.lastOutAt = t
    return true
  }

  /** 잇기를 끄거나 새로 켤 때 상태를 비운다. */
  reset(): void { this.skip = false; this.lastOutAt = -Infinity }
}
