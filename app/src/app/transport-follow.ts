/**
 * PD-08A A5 첫 조각 "Live 재생에 따라가기"(Link 아님): 결과 시계를 Live의 곡 위치(LOM current_song_time, 10번/초)에 맞춘다.
 *  - 켜면: Live가 재생 중일 때 결과 시계 = 곡 위치(박) × 60 / 템포 + 마지막 값 뒤 지난 시간. 차이가 0.25초를 넘으면 뛰어 맞추고, 작으면 조금씩 당김.
 *  - Live가 멈추면 결과 시계는 제 빠르기로(멈추지 않음 — 결과 화면은 늘 돈다).
 *  - 정직: 10번/초 값이라 0.1초 안팎 어긋남. 박자 위상 공유(Link)·Arrangement 위치 소유가 아니다. 세션 클립이 0박부터 시작한다고 보지 않는다(리듬 노드와 맞는 것은 클립이 마디에 맞춰 시작했을 때).
 */
import { bridgeValues } from './bridges.ts'
import { beatsToSeconds, worldClock } from '../loop/world-clock.ts'

let on = false
const subs = new Set<() => void>()
export const transportFollow = {
  get: () => on,
  set(v: boolean) { if (v !== on) { on = v; subs.forEach((f) => f()) } },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
}

/** 지금(Date.now 기준) Live가 말하는 작품 시각(초). 따라가지 않거나 Live가 재생 중이 아니면 null */
export function liveClockTarget(nowMs = Date.now()): number | null {
  if (!on) return null
  const b = bridgeValues.get('ableton')
  if (b.state !== 'connected') return null
  const [tempo, beats, playing] = b.values
  if (playing !== 1 || typeof tempo !== 'number' || !(tempo > 0) || typeof beats !== 'number' || !Number.isFinite(beats)) return null
  if (nowMs - b.at > 1000) return null // 1초 넘게 값이 안 옴 — 따라가지 않음
  return (beats * 60) / tempo + Math.max(0, nowMs - b.at) / 1000
}

/** 결과 바퀴 한 번의 시계 진행: 따라가면 맞추고, 아니면 dt만큼 */
export function nextClock(current: number, dt: number, target: number | null): { clock: number; jumped: boolean } {
  if (target === null) return { clock: current + dt, jumped: false }
  const ahead = current + dt, gap = target - ahead
  if (Math.abs(gap) > 0.25) return { clock: target, jumped: true }
  return { clock: ahead + gap * 0.2, jumped: false }
}

/**
 * STIME-01(가이드 P0-02 · WORLD-TIME-01의 ASSUMPTION WORLD-RESULT-CLOCK을 끝냄): 결과 계산 시계(입자 장·FM·식 소리·값 레인·SimLive)를 월드 시간에 묶음.
 * 월드 시계(= 음악 재생기의 들리는 자리)가 재생 중이면 결과 시계 = 월드 초 그대로(옮기기·되풀이 처음으로 = 결과도 그 초로) · 멈추면 그 초에서 제 빠르기로 계속(결과 화면은 늘 돎).
 * Live 따라가기를 켰고 Live가 재생 중이면 그것이 먼저(사람이 고른 것).
 */
export function worldClockTarget(): number | null {
  const r = worldClock.peek()
  return r.playing ? beatsToSeconds(worldClock.tempo(), r.beats) : null
}
export function resultClockStep(current: number, dt: number): { clock: number; jumped: boolean } {
  const live = liveClockTarget()
  if (live !== null) return nextClock(current, dt, live)
  const w = worldClockTarget()
  return w === null ? { clock: current + dt, jumped: false } : { clock: w, jumped: Math.abs(w - (current + dt)) > 0.25 }
}
