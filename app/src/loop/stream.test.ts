import { describe, expect, it } from 'vitest'
import { MOTION_MAX, MOTION_STREAM_HZ, MotionStreamer } from './stream.ts'

function setup(fail = false) {
  let now = 0
  const sent: number[] = []
  const pending: (() => void)[] = []
  const sink = {
    streamMotion: ({ target, value }: { target: 'touchdesigner'; value: number }) => {
      expect(target).toBe('touchdesigner')
      sent.push(value)
      return new Promise<unknown>((ok, no) => pending.push(() => (fail ? no(new Error('port closed')) : ok({}))))
    },
  }
  const s = new MotionStreamer(sink, () => now)
  const flush = async () => { while (pending.length) pending.shift()!(); await Promise.resolve(); await Promise.resolve() }
  return { s, sent, flush, tick: (ms: number) => { now += ms } }
}

describe('motion streamer', () => {
  it('is unavailable without a desktop bridge and never sends', () => {
    const s = new MotionStreamer(undefined, () => 0)
    expect(s.getStatus().state).toBe('unavailable')
    s.start()
    expect(s.offer(1)).toBe(false)
    expect(s.getStatus().state).toBe('unavailable')
  })
  it('sends nothing until turned on, and nothing after turning off', async () => {
    const { s, sent, flush, tick } = setup()
    expect(s.offer(1.2)).toBe(false)
    s.start(); expect(s.offer(1.2)).toBe(true); await flush()
    s.stop(); tick(100); expect(s.offer(1.3)).toBe(false)
    expect(sent).toEqual([1.2])
    expect(s.getStatus()).toMatchObject({ state: 'off', sent: 1 })
  })
  it(`limits to ${MOTION_STREAM_HZ} per second and skips frames while one is in flight`, async () => {
    const { s, sent, flush, tick } = setup()
    s.start()
    expect(s.offer(1)).toBe(true)
    tick(50); expect(s.offer(2)).toBe(false) // still in flight: skipped, not queued
    await flush()
    tick(5); expect(s.offer(3)).toBe(true) // 55ms since last send
    await flush()
    tick(10); expect(s.offer(4)).toBe(false) // only 10ms since last send
    let frames = 0
    for (let i = 0; i < 60; i++) { tick(1000 / 60); if (s.offer(1)) frames++; await flush() } // one second at 60 fps
    expect(frames).toBeGreaterThanOrEqual(MOTION_STREAM_HZ - 1)
    expect(frames).toBeLessThanOrEqual(MOTION_STREAM_HZ)
    expect(sent.slice(0, 2)).toEqual([1, 3])
  })
  it('does not send when there is no 3D shape or the value is broken', () => {
    const { s, sent } = setup()
    s.start()
    expect(s.offer(null)).toBe(false)
    expect(s.offer(Number.NaN)).toBe(false)
    expect(sent).toEqual([])
  })
  it('keeps values inside the receiver range and says so when it had to cap', async () => {
    const { s, sent, flush, tick } = setup()
    s.start()
    s.offer(-3); await flush(); tick(40)
    s.offer(99); await flush(); tick(300)
    s.offer(1); await flush()
    expect(sent).toEqual([0, MOTION_MAX, 1])
    expect(s.getStatus()).toMatchObject({ state: 'sending', capped: true })
  })
  it('stops and shows the reason on failure instead of retrying silently', async () => {
    const { s, sent, flush, tick } = setup(true)
    s.start(); s.offer(1); await flush()
    expect(s.getStatus()).toMatchObject({ state: 'failed', error: 'port closed' })
    tick(100); expect(s.offer(1)).toBe(false)
    expect(sent).toEqual([1])
  })
  it('ignores a late reply from before stop/start', async () => {
    const { s, flush } = setup()
    s.start(); s.offer(1); s.stop(); s.start()
    await flush()
    expect(s.getStatus()).toMatchObject({ state: 'sending', sent: 0 })
  })
})
