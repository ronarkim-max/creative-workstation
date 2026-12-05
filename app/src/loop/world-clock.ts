/**
 * WORLD-TIME-01(사용자 2026-11-21 15:27 "모든 워크스테이션에서 다 호환이 되는 그 월드 타임라인 … 시퀀서랑 연동이 돼야 돼"): 앱 전체의 시계 하나.
 *  - 주인은 음악 재생기의 소리 시계(샘플 단위 — ASSUMPTION WORLD-AUDIO-MASTER): 이 파일은 그 시계를 '운전대(driver)'로 받아 읽기만 한다. 따로 세지 않음.
 *  - 멈춰 있을 때는 '잡아 둔 자리'(held)를 가진다 — 옮기기(seek)로 바꾸고, 재생하면 그 자리부터. 멈추면 그 자리에 머묾(멈춘 채 또 멈추면 처음으로).
 *  - 다른 프로그램(Blender·TouchDesigner·Max·Pure Data)·값 레인·화면은 모두 이 상태(박·초·재생 중·템포)를 읽는다.
 * 계약: /home/claude/audit/world-time-contract.md(ARRANGE 포크와 같이 씀). 화면·장치에 기대지 않음(시험됨).
 */
import { beatToSeconds, bpmAt, secondsToBeat } from '../model/timeline.ts'
import type { Project, TempoPoint } from '../model/types.ts'
import { applyWorldLanes } from '../model/world-lanes.ts'

export interface WorldLoop { startBeat: number; lengthBeats: number }
export interface WorldState { playing: boolean; bpm: number; beatsPerBar: number; positionBeats: number; positionSeconds: number; loop: WorldLoop | null }
/** 운전대 = 실제 시계를 가진 쪽(음악 재생기). positionBeats: 재생 중이 아니면 null */
export interface WorldDriver { playing(): boolean; positionBeats(): number | null; play(fromBeat: number): void | Promise<void>; stop(): void }

export const beatsToSeconds = (tempo: readonly TempoPoint[], beats: number) => beatToSeconds(tempo, Math.max(0, beats))
export const secondsToBeats = (tempo: readonly TempoPoint[], seconds: number) => secondsToBeat(tempo, Math.max(0, seconds))
/** 초 → 프레임(그 프로그램의 fps · 첫 프레임 번호 start) — Blender 장면 프레임 등 */
export const secondsToFrame = (seconds: number, fps: number, start = 0) => start + Math.round(Math.max(0, seconds) * fps)
export const frameToSeconds = (frame: number, fps: number, start = 0) => (fps > 0 ? Math.max(0, frame - start) / fps : 0)
/** 마디:박(1부터) 글 — 3.2 = 셋째 마디 둘째 박 */
export function barBeatText(beats: number, beatsPerBar: number): string {
  const b = Math.max(0, beats), bpb = Math.max(1, beatsPerBar)
  return `${Math.floor(b / bpb) + 1}.${Math.floor(b % bpb) + 1}`
}

export function createWorldClock() {
  let tempo: TempoPoint[] = [{ atBeat: 0, bpm: 120 }], beatsPerBar = 4, loop: WorldLoop | null = null
  let driver: WorldDriver | null = null, held = 0, wasPlaying = false
  let state: WorldState = { playing: false, bpm: 120, beatsPerBar: 4, positionBeats: 0, positionSeconds: 0, loop: null }
  const subs = new Set<() => void>()
  const read = (): { playing: boolean; beats: number } => {
    const playing = !!driver?.playing(), at = playing ? driver!.positionBeats() : null
    return { playing, beats: at ?? held }
  }
  /** 지금 상태를 다시 읽음 — 바뀌었으면 알림. 재생 중에는 누군가(실행기)가 주기적으로 부른다 */
  const pulse = () => {
    let r = read()
    if (wasPlaying && !r.playing) { held = state.positionBeats; r = read() } // 운전대가 멈춤(누가 멈췄든): 마지막으로 들린 자리에 머묾
    wasPlaying = r.playing
    const beats = Math.max(0, r.beats), bpm = bpmAt(tempo, beats)
    if (state.playing === r.playing && state.positionBeats === beats && state.bpm === bpm && state.beatsPerBar === beatsPerBar && state.loop === loop) return
    state = { playing: r.playing, bpm, beatsPerBar, positionBeats: beats, positionSeconds: beatToSeconds(tempo, beats), loop }
    subs.forEach((f) => f())
  }
  return {
    get: (): WorldState => state,
    /** 지금 운전대가 말하는 자리(알림 없이 · 화면 바퀴마다 읽어도 됨 — 결과 계산 시계가 씀, STIME-01) */
    peek: () => read(),
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
    pulse,
    tempo: (): readonly TempoPoint[] => tempo,
    setDriver(d: WorldDriver | null) { driver = d; pulse() },
    /** 작품의 템포 지도·마디당 박·반복(작품이 바뀔 때마다 실행기가 부름) */
    setTempo(points: readonly TempoPoint[], bpb: number, lp: WorldLoop | null) {
      tempo = points.length ? points.map((p) => ({ ...p })) : [{ atBeat: 0, bpm: 120 }]; beatsPerBar = Math.max(1, Math.round(bpb) || 4)
      loop = lp && (state.loop && state.loop.startBeat === lp.startBeat && state.loop.lengthBeats === lp.lengthBeats ? state.loop : { ...lp })
      pulse()
    },
    /** 옮기기: 멈춰 있으면 잡아 둔 자리만 · 재생 중이면 그 박부터 다시 */
    seek(beats: number) {
      held = Math.max(0, Number.isFinite(beats) ? beats : 0)
      if (driver?.playing()) void driver.play(held)
      pulse()
    },
    play() { if (!driver || driver.playing()) return; void driver.play(held); pulse() },
    /** 멈추기: 그 자리에 머묾 · 이미 멈춰 있으면 처음으로 */
    stop() {
      if (driver?.playing()) { held = driver.positionBeats() ?? held; driver.stop(); wasPlaying = false } else held = 0
      pulse()
    },
    toggle() { if (driver?.playing()) this.stop(); else this.play() },
  }
}
export type WorldClock = ReturnType<typeof createWorldClock>
/** 앱 전체가 같이 쓰는 시계 */
export const worldClock = createWorldClock()

/** 결과 계산이 볼 작품: 지금 월드 박의 값 레인을 넣은 사본(레인이 없으면 같은 작품 · 같은 작품·같은 박이면 같은 사본 — 멈춰 있을 때 다시 계산하지 않게) */
let lanesMemo: { p: Project; beat: number; out: Project } | null = null
export function lanesNow(p: Project): Project {
  if (!p.timeline?.lanes?.length) return p
  const beat = worldClock.get().positionBeats
  if (lanesMemo && lanesMemo.p === p && lanesMemo.beat === beat) return lanesMemo.out
  const out = applyWorldLanes(p, beat)
  lanesMemo = { p, beat, out }
  return out
}
