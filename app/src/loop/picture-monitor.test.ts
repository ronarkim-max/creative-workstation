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
