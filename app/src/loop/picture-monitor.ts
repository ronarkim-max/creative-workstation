/**
 * 외부 프로그램이 실제로 그린 화면(VISUAL-01, 2026-11-04)이 "지금 오고 있는지"를 판단한다.
 *
 * 마지막 정상 프레임이 STALE_MS 안에 왔으면 보여 주는 중, 아니면 기다리는 중. 초당 장수는 최근
 * 1초 동안 그린 장수로 센다. 시계를 주입할 수 있어 시험에서 정확히 확인한다.
 */
export const PICTURE_STALE_MS = 1500

export class PictureMonitor {
  private times: number[] = []
  private lastAt = -Infinity
  private bad = 0
  private readonly now: () => number

  constructor(now: () => number = () => performance.now()) {
    this.now = now
  }

  /** 한 장을 실제로 그렸을 때. */
  frame(): void {
    const t = this.now()
    this.lastAt = t
    this.times.push(t)
    while (this.times.length && t - this.times[0]! > 1000) this.times.shift()
  }

  /** 받았지만 그림으로 풀지 못한 장(깨진 JPEG 등). 보여 주는 중으로 치지 않는다. */
  failed(): void { this.bad++ }

  showing(): boolean { return this.now() - this.lastAt <= PICTURE_STALE_MS }

  fps(): number {
    const t = this.now()
    return this.times.filter((x) => t - x <= 1000).length
  }

  badFrames(): number { return this.bad }
}
