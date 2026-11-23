/**
 * 결과 화면 바퀴의 결과 시계(초) — 예약 적용(shadow-apply)이 쓰는 하나의 시계. 메인 결과 화면만 알린다(나란히 보기의 두 번째 화면은 안 알림).
 * 결과 화면이 안 돌면 now = null(지어낸 시각 없음).
 */
const listeners = new Set<(t: number) => void>()
export const resultClock = {
  now: null as number | null,
  tick(t: number) { this.now = t; for (const f of [...listeners]) f(t) },
  stop() { this.now = null },
  on(f: (t: number) => void): () => void { listeners.add(f); return () => { listeners.delete(f) } },
}
