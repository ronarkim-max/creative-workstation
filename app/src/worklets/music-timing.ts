/**
 * STIME-01(가이드 P0-02 "샘플 단위 오디오 스케줄링 · 반복 이음매"): 소리 엔진의 박 원점(구간 tick·frame)과 템포를 **그 프레임에** 바꿈.
 * 재생기(loop/music-player.ts)는 되풀이 끝·템포 경계를 소리보다 PLAN_AHEAD(약 2048프레임) 앞서 계획하면서 새 구간을 엔진에 보낸다.
 * 예전에는 엔진이 받는 즉시 바꿔서, 이음매 앞 최대 2048프레임 동안 LFO 박·랙(Pd·Cardinal) 박·딜레이 박자가 새 구간으로 계산됐다
 * (되풀이 끝 직전에 박이 구간 시작보다 앞으로 튐 · 템포가 경계보다 일찍 바뀜). 이제 앞날 구간은 그 프레임까지 기다렸다가 바꾼다.
 * 소리 스레드 안에서 돈다 — 할당 없음(작은 배열 재사용).
 */
export interface SegTiming { tick: number; frame: number; bpm: number }

export function segTimeline(first: SegTiming = { tick: 0, frame: 0, bpm: 120 }) {
  let cur = first
  const ahead: SegTiming[] = []
  return {
    get cur(): SegTiming { return cur },
    /** 새 구간: 시작 프레임이 아직 안 왔으면(now = 다음에 그릴 프레임) 그때까지 미룸 · 이미 왔으면 바로(미룬 것은 버림 — 재생기가 다시 보냄) */
    set(t: SegTiming, now: number) {
      if (t.frame > now) { while (ahead.length && ahead[ahead.length - 1]!.frame >= t.frame) ahead.pop(); ahead.push(t) }
      else { ahead.length = 0; cur = t }
    },
    /** 그 프레임까지 온 구간을 적용하고 지금 구간 */
    at(f: number): SegTiming { while (ahead.length && ahead[0]!.frame <= f) cur = ahead.shift()!; return cur },
    /** 다음에 바뀌는 프레임(없으면 Infinity) — 그리기를 그 프레임에서 쪼갬 */
    next(): number { return ahead.length ? ahead[0]!.frame : Infinity },
    clear() { ahead.length = 0 },
  }
}
