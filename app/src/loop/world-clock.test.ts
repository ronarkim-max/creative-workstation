import { describe, expect, it } from 'vitest'
import { barBeatText, beatsToSeconds, createWorldClock, frameToSeconds, secondsToBeats, secondsToFrame } from './world-clock.ts'

/** 가짜 운전대: 시험이 시간을 직접 밂 */
function fakeDriver() {
  const d = { on: false, beat: 0, starts: [] as number[], playing: () => d.on, positionBeats: () => (d.on ? d.beat : null), play(from: number) { d.on = true; d.beat = from; d.starts.push(from) }, stop() { d.on = false } }
  return d
}

describe('WORLD-TIME-01 월드 시계', () => {
  it('바꾸기: 박 ↔ 초(템포 지도) ↔ 프레임(fps · 첫 프레임) · 마디.박 글', () => {
    const tempo = [{ atBeat: 0, bpm: 120 }, { atBeat: 8, bpm: 60 }]
    expect(beatsToSeconds(tempo, 4)).toBe(2); expect(beatsToSeconds(tempo, 10)).toBe(6)
    expect(secondsToBeats(tempo, 6)).toBe(10); expect(secondsToBeats(tempo, -1)).toBe(0)
    expect(secondsToFrame(2, 24, 1)).toBe(49); expect(frameToSeconds(49, 24, 1)).toBe(2); expect(frameToSeconds(5, 0)).toBe(0)
    expect(barBeatText(0, 4)).toBe('1.1'); expect(barBeatText(9, 4)).toBe('3.2')
  })
  it('재생 → 자리가 운전대(소리 시계)를 따라감 · 초는 템포 지도대로 · 듣는 쪽에 알림', () => {
    const c = createWorldClock(), d = fakeDriver()
    let n = 0
    c.subscribe(() => { n++ })
    c.setDriver(d); c.setTempo([{ atBeat: 0, bpm: 120 }], 4, null)
    c.play(); expect(d.starts).toEqual([0]); expect(c.get().playing).toBe(true)
    d.beat = 6; c.pulse()
    expect(c.get()).toMatchObject({ playing: true, positionBeats: 6, positionSeconds: 3, bpm: 120, beatsPerBar: 4 })
    expect(n).toBeGreaterThan(1)
    const same = c.get(); c.pulse(); expect(c.get()).toBe(same) // 안 바뀌면 같은 객체(화면이 다시 그리지 않음)
  })
  it('멈추면 그 자리에 머묾 → 다시 재생하면 그 자리부터 · 멈춘 채 또 멈추면 처음으로', () => {
    const c = createWorldClock(), d = fakeDriver()
    c.setDriver(d); c.play(); d.beat = 5.5; c.pulse()
    c.stop(); expect(c.get()).toMatchObject({ playing: false, positionBeats: 5.5 })
    c.play(); expect(d.starts).toEqual([0, 5.5])
    c.stop(); c.stop(); expect(c.get().positionBeats).toBe(0)
  })
  it('옮기기: 멈춰 있으면 잡아 둔 자리만 · 재생 중이면 그 박부터 다시 · 음수·이상한 값은 0', () => {
    const c = createWorldClock(), d = fakeDriver()
    c.setDriver(d)
    c.seek(12); expect(c.get().positionBeats).toBe(12); expect(d.starts).toEqual([])
    c.play(); expect(d.starts).toEqual([12])
    c.seek(3); expect(d.starts).toEqual([12, 3]); expect(c.get().positionBeats).toBe(3)
    c.seek(-4); expect(c.get().positionBeats).toBe(0); c.seek(Number.NaN); expect(c.get().positionBeats).toBe(0)
  })
  it('다른 곳(음악 편집 화면)이 운전대를 직접 켜고 꺼도 같은 시계: 켜면 따라가고, 꺼지면 마지막 자리에 머묾', () => {
    const c = createWorldClock(), d = fakeDriver()
    c.setDriver(d)
    d.play(8); d.beat = 9; c.pulse(); expect(c.get()).toMatchObject({ playing: true, positionBeats: 9 })
    d.stop(); c.pulse(); expect(c.get()).toMatchObject({ playing: false, positionBeats: 9 })
  })
  it('운전대가 없으면(소리 장치 없음) 재생하지 않고 정직하게 멈춘 채 — 옮기기는 됨 · 반복 구간은 작품 값 그대로', () => {
    const c = createWorldClock()
    c.play(); expect(c.get().playing).toBe(false)
    c.setTempo([{ atBeat: 0, bpm: 90 }], 3, { startBeat: 4, lengthBeats: 8 }); c.seek(4)
    expect(c.get()).toMatchObject({ bpm: 90, beatsPerBar: 3, positionBeats: 4, loop: { startBeat: 4, lengthBeats: 8 } })
  })
})
