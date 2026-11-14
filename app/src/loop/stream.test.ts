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

describe('3단계: 여러 신호 보내기', () => {
  const sig = (over: Partial<Record<string, number | null>> = {}) => ({ motion: 1.5, wind: 0.4, particles: 2, fm: null, hesitate: 0, ...over }) as import('./stream.ts').Signals
  function multi() {
    let now = 0
    const sent: Record<string, number>[] = [], motion: number[] = []
    const sink = {
      streamMotion: ({ value }: { value: number }) => { motion.push(value); return Promise.resolve({}) },
      streamSignals: ({ values }: { values: Record<string, number> }) => { sent.push(values); return Promise.resolve({}) },
    }
    const s = new MotionStreamer(sink, () => now)
    return { s, sent, motion, tick: (ms: number) => { now += ms } }
  }
  it('기본은 3D 물체 움직임 하나(예전 길 그대로), 고르면 고른 채널만 한 번에, 없는 값(null)은 빼고, 범위 밖은 자름', async () => {
    const { s, sent, motion, tick } = multi()
    s.start()
    expect(s.offerSignals(sig())).toBe(true); await Promise.resolve()
    expect(motion).toEqual([1.5]); expect(sent).toEqual([])
    s.setChannels(['wind', 'fm', 'hesitate', 'particles'])
    expect(s.getChannels()).toEqual(['wind', 'particles', 'fm', 'hesitate'])
    tick(100); s.offerSignals(sig({ particles: 40 })); await Promise.resolve(); await Promise.resolve()
    expect(sent).toEqual([{ wind: 0.4, particles: 16, hesitate: 0 }])
    expect(s.getStatus()).toMatchObject({ capped: true })
    tick(100); expect(s.offerSignals(sig({ wind: null, particles: null, hesitate: null }))).toBe(false) // 고른 것이 다 없음
  })
  it('데스크톱이 여러 채널을 못 보내면 움직임만 고를 수 있다', () => {
    const s = new MotionStreamer({ streamMotion: () => Promise.resolve({}) }, () => 0)
    expect(s.multi).toBe(false)
    s.setChannels(['wind', 'motion'])
    expect(s.getChannels()).toEqual(['motion'])
  })
  it('멈칫: 바람이 0.35 아래로 0.15초 넘게 머문 동안만 1(잡기의 멈칫 규칙과 같음)', async () => {
    const { HesitationDetector } = await import('./stream.ts')
    const h = new HesitationDetector()
    expect([h.push(0, 0.8), h.push(0.1, 0.2), h.push(0.2, 0.2), h.push(0.3, 0.1), h.push(0.4, 0.5), h.push(0.5, 0.2)]).toEqual([0, 0, 0, 1, 0, 0])
  })
})
