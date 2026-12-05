// PD-08A A5 첫 조각: 결과 시계를 Live 곡 위치에 맞추기(Link 아님). 등급: unit.
import { describe, expect, it } from 'vitest'
import { afterEach } from 'vitest'
import { nextClock, resultClockStep } from './transport-follow.ts'
import { worldClock } from '../loop/world-clock.ts'

describe('Live 재생에 따라가기', () => {
  it('따라가지 않으면 dt만큼 · 크게 어긋나면 뛰어 맞춤 · 조금이면 조금씩 당김', () => {
    expect(nextClock(1, 0.1, null)).toEqual({ clock: 1.1, jumped: false })
    expect(nextClock(1, 0.1, 8)).toEqual({ clock: 8, jumped: true })
    const n = nextClock(1, 0.1, 1.2)
    expect(n.jumped).toBe(false); expect(n.clock).toBeCloseTo(1.12, 9)
  })
})

describe('STIME-01 결과 계산 시계를 월드 시간에', () => {
  afterEach(() => { worldClock.setDriver(null); worldClock.setTempo([{ atBeat: 0, bpm: 120 }], 4, null) })
  it('월드가 재생 중이면 결과 시계 = 월드 초(템포 지도대로 · 되풀이로 돌아가면 같이) · 멈추면 그 자리에서 제 빠르기로', () => {
    let beats: number | null = 6, playing = true
    worldClock.setTempo([{ atBeat: 0, bpm: 120 }, { atBeat: 4, bpm: 60 }], 4, null)
    worldClock.setDriver({ playing: () => playing, positionBeats: () => (playing ? beats : null), play: () => {}, stop: () => {} })
    expect(resultClockStep(100, 0.016)).toEqual({ clock: 4, jumped: true }) // 4박(2초) + 2박 × 1초
    beats = 6.5; expect(resultClockStep(4, 0.016)).toEqual({ clock: 4.5, jumped: true })
    beats = 6.51; const s = resultClockStep(4.5, 0.01); expect(s.jumped).toBe(false); expect(s.clock).toBeCloseTo(4.51, 9)
    beats = 1; expect(resultClockStep(4.51, 0.016)).toEqual({ clock: 0.5, jumped: true }) // 되풀이 처음으로
    playing = false; expect(resultClockStep(0.5, 0.1).clock).toBeCloseTo(0.6, 9) // 멈춤: 결과 화면은 늘 돎
  })
})
