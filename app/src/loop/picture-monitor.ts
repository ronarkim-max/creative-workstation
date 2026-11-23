/**
 * 외부 프로그램이 실제로 그린 화면(VISUAL-01, 2026-11-04)이 "지금 오고 있는지"를 판단한다.
 *
 * 마지막 정상 프레임이 STALE_MS 안에 왔으면 보여 주는 중, 아니면 기다리는 중. 초당 장수는 최근
 * 1초 동안 그린 장수로 센다. 시계를 주입할 수 있어 시험에서 정확히 확인한다.
 *
 * Q-23(품질 감사): 앞 장을 아직 풀고 있어 버린 장(초당), 받은 뒤 그릴 때까지 걸린 시간(앱 안 지연, 최근 120장 p50/p95)도 잰다.
 * 프로그램 → 앱 전송 지연은 여기서 알 수 없다(보낸 시각이 없음) — 앱 안에서 쓴 시간만.
 */
export const LATENCY_WINDOW = 120
export const PICTURE_STALE_MS = 1500

export class PictureMonitor {
  private times: number[] = []
  private lastAt = -Infinity
  private bad = 0
  private drops: number[] = []
  private latencies: number[] = []
  private readonly now: () => number

  constructor(now: () => number = () => performance.now()) {
    this.now = now
  }

  /** 한 장을 실제로 그렸을 때. receivedAt = 데스크톱에서 받은 시각(같은 시계), 있으면 앱 안 지연을 잰다. */
  frame(receivedAt?: number): void {
    const t = this.now()
    if (receivedAt !== undefined && Number.isFinite(receivedAt) && receivedAt <= t) { this.latencies.push(t - receivedAt); if (this.latencies.length > LATENCY_WINDOW) this.latencies.shift() }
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

  /** 앞 장을 아직 풀고 있어 버린 장(쌓지 않음). */
  dropped(): void { const t = this.now(); this.drops.push(t); while (this.drops.length && t - this.drops[0]! > 1000) this.drops.shift() }
  /** 최근 1초에 버린 장수 */
  droppedPerSecond(): number { const t = this.now(); return this.drops.filter((x) => t - x <= 1000).length }
  /** 받은 뒤 그릴 때까지(ms), 최근 LATENCY_WINDOW장. 잰 것이 없으면 null. */
  latency(): { p50: number; p95: number; n: number } | null {
    if (!this.latencies.length) return null
    const v = [...this.latencies].sort((a, b) => a - b), at = (q: number) => v[Math.min(v.length - 1, Math.floor(q * v.length))]!
    return { p50: at(0.5), p95: at(0.95), n: v.length }
  }
}
