/**
 * Q-23(품질 감사): 결과 화면 한 바퀴(requestAnimationFrame 사이) 시간을 잰다 — 소리 조절·TD 신호도 이 바퀴에서 계산되므로
 * 바퀴가 느리면 그만큼 늦게 바뀐다. 최근 WINDOW 바퀴의 p50/p95와 느린 바퀴(SLOW_MS 넘음) 수.
 */
export const FRAME_WINDOW = 300
export const SLOW_MS = 50

export class FrameTimes {
  private v: number[] = []
  push(ms: number): void { if (!Number.isFinite(ms) || ms < 0) return; this.v.push(ms); if (this.v.length > FRAME_WINDOW) this.v.shift() }
  summary(): { p50: number; p95: number; slow: number; n: number } | null {
    if (!this.v.length) return null
    const s = [...this.v].sort((a, b) => a - b), at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))]!
    return { p50: at(0.5), p95: at(0.95), slow: this.v.filter((x) => x > SLOW_MS).length, n: s.length }
  }
}
