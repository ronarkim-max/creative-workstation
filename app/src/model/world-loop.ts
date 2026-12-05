/**
 * STIME-01(가이드 P0-02 "공통 시간축 완성 · 반복 동기화"): 작품의 되풀이 구간은 **하나**다.
 *  예전(WORLD-TIME-01 ASSUMPTION WORLD-LOOP-ARR/GAP): 편곡의 music.loop(틱 · 재생기가 샘플 단위로 넘김)와 타임라인의 timeline.loop(박 · 화면 바퀴가 재생기를 다시 켜서 넘김)가
 *  따로 있어 두 화면이 서로 다른 구간을 보이고, 타임라인 구간은 넘을 때 끊겼다.
 *  이제:
 *   - 읽기: worldLoop(p) 하나 — timeline.loop가 있으면 그것(옛 작품의 우선순위 그대로), 없으면 music.loop. 재생기·월드 시계·공통 시간표·두 화면이 모두 이것을 읽음.
 *   - 재생: 재생기(loop/music-player.ts)가 이 구간을 샘플 단위로 넘김(play-music.ts가 PlayMusic.loop에 넣음) — 화면 바퀴의 다시 켜기 없음.
 *   - 쓰기: worldLoopOps — 구간이 지금 사는 자리(없으면 고친 화면의 자리)에 쓰고 다른 자리의 사본은 지움 → 한 번 고치면 저장 자리도 하나.
 *     파일 형식은 그대로(두 칸 다 예전 뜻) — 옛 작품은 열자마자 바뀌지 않음.
 */
import type { Op } from './commands.ts'
import type { ArrLoop, MusicSection } from './music.ts'
import type { CompTimeline, Project } from './types.ts'
import { setLoopRegion } from './music-arrange.ts'
import { defaultTimeline } from './timeline.ts'

const TPB = 3840
/** timeline.loop의 가장 짧은 길이(0.25박 — model/timeline.ts 검사와 같음) */
const TL_MIN = TPB / 4

export type WorldLoopTicks = ArrLoop
/** 작품의 되풀이 구간(틱) — 없으면 null */
export function worldLoop(p: Pick<Project, 'music' | 'timeline'>): WorldLoopTicks | null {
  const tl = p.timeline?.loop
  if (tl) return { from: Math.round(tl.startBeat * TPB), to: Math.round((tl.startBeat + tl.lengthBeats) * TPB) }
  const m = p.music?.loop
  return m ? { from: m.from, to: m.to } : null
}
export const loopToBeats = (l: WorldLoopTicks | null): CompTimeline['loop'] => (l ? { startBeat: l.from / TPB, lengthBeats: (l.to - l.from) / TPB } : null)
export const sameLoop = (a: WorldLoopTicks | null | undefined, b: WorldLoopTicks | null | undefined) => (!a && !b) || (!!a && !!b && a.from === b.from && a.to === b.to)

/**
 * 되풀이 구간 바꾸기 명령(한 거래에 같이 넣으면 실행 취소 한 칸). home = 고친 화면의 자리(타임라인·공통 시간표 = 'timeline' · 편곡·AI = 'music').
 * 지금 구간이 있으면 그 자리에(두 화면이 같은 것을 고침), 없으면 home에. 다른 자리에 남은 사본은 지움.
 */
export function worldLoopOps(p: Project, next: WorldLoopTicks | null, home: 'timeline' | 'music'): Op[] {
  const inTimeline = !!p.timeline?.loop || (!p.music?.loop && home === 'timeline') || !p.music
  const ops: Op[] = []
  if (inTimeline) {
    const tl = p.timeline ?? defaultTimeline(p)
    const loop = next ? { startBeat: Math.max(0, Math.min(next.from, next.to)) / TPB, lengthBeats: Math.max(TL_MIN, Math.abs(next.to - next.from)) / TPB } : null
    if (!sameLoop(worldLoop({ timeline: tl }), next) || !p.timeline) ops.push({ type: 'timeline.set', args: { timeline: { ...tl, loop } } })
    if (p.music?.loop) { const { loop: _drop, ...rest } = p.music; ops.push({ type: 'music.set', args: { music: rest as MusicSection } }) }
    return ops
  }
  ops.push({ type: 'music.set', args: { music: setLoopRegion(p.music!, next) } })
  return ops
}
