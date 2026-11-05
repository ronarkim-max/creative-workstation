import { describe, expect, it } from 'vitest'
import { PICTURE_STALE_MS, PictureMonitor } from './picture-monitor.ts'

describe('PictureMonitor', () => {
  it('is not showing before any frame', () => {
    expect(new PictureMonitor(() => 0).showing()).toBe(false)
  })
  it('shows while frames keep coming and stops showing once they stop', () => {
    let t = 0
    const m = new PictureMonitor(() => t)
    m.frame()
    expect(m.showing()).toBe(true)
    t += PICTURE_STALE_MS
    expect(m.showing()).toBe(true)
    t += 1
    expect(m.showing()).toBe(false)
    m.frame()
    expect(m.showing()).toBe(true)
  })
  it('counts frames drawn in the last second', () => {
    let t = 0
    const m = new PictureMonitor(() => t)
    for (let i = 0; i < 60; i++) { t += 1000 / 30; m.frame() } // 2 s at 30 fps
    expect(m.fps()).toBeGreaterThanOrEqual(29)
    expect(m.fps()).toBeLessThanOrEqual(31)
    t += 2000
    expect(m.fps()).toBe(0)
  })
  it('broken frames are counted but never make it look like a picture is showing', () => {
    const m = new PictureMonitor(() => 0)
    m.failed(); m.failed()
    expect(m.badFrames()).toBe(2)
    expect(m.showing()).toBe(false)
  })
})

describe('Q-23 버린 장·앱 안 지연', () => {
  it('앞 장을 풀고 있어 버린 장을 초당으로 세고, 받은 뒤 그릴 때까지 시간을 잰다', async () => {
    const { PictureMonitor } = await import('./picture-monitor.ts')
    let t = 0
    const m = new PictureMonitor(() => t)
    expect(m.latency()).toBeNull()
    for (let i = 0; i < 10; i++) { t = i * 33; m.frame(t - (i === 9 ? 80 : 10)) }
    m.dropped(); m.dropped()
    expect(m.droppedPerSecond()).toBe(2)
    t += 1500
    expect(m.droppedPerSecond()).toBe(0)
    expect(m.latency()).toMatchObject({ p50: 10, p95: 80, n: 10 })
    m.frame(t + 5) // 미래 시각(시계가 다름)은 재지 않음
    expect(m.latency()!.n).toBe(10)
  })
  it('결과 화면 바퀴 시간: p50·p95·느린 바퀴', async () => {
    const { FrameTimes, SLOW_MS } = await import('./frame-times.ts')
    const f = new FrameTimes()
    expect(f.summary()).toBeNull()
    for (let i = 0; i < 99; i++) f.push(16)
    f.push(SLOW_MS + 30); f.push(NaN)
    expect(f.summary()).toMatchObject({ p50: 16, slow: 1, n: 100 })
  })
})
