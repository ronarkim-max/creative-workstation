import { describe, expect, it } from 'vitest'
import { TD_LINK_HZ, TdLinkState } from './td-link.ts'

describe('TD link loop prevention + rate limit', () => {
  it('skips exactly one outgoing offer right after an incoming value, then resumes', () => {
    let t = 0
    const s = new TdLinkState(() => t)
    expect(s.shouldSendOut()).toBe(true) // first offer always sends (nothing to skip yet)
    t += 1000
    s.received()
    expect(s.shouldSendOut()).toBe(false) // the echo of what we just received is skipped
    expect(s.shouldSendOut()).toBe(true) // the next real local change goes out as normal
  })
  it(`limits outgoing sends to about ${TD_LINK_HZ} per second`, () => {
    let t = 0
    const s = new TdLinkState(() => t)
    let sent = 0
    for (let i = 0; i < 100; i++) { t += 1000 / 100; if (s.shouldSendOut()) sent++ } // 100 offers across 1 second
    expect(sent).toBeGreaterThanOrEqual(TD_LINK_HZ - 1)
    expect(sent).toBeLessThanOrEqual(TD_LINK_HZ + 1)
  })
  it('several incoming values in a row only ever skip the very next offer, never pile up', () => {
    let t = 0
    const s = new TdLinkState(() => t)
    s.received(); s.received(); s.received()
    t += 1000
    expect(s.shouldSendOut()).toBe(false) // one skip, not three
    t += 1000
    expect(s.shouldSendOut()).toBe(true)
  })
  it('reset clears both the skip flag and the rate-limit clock', () => {
    let t = 0
    const s = new TdLinkState(() => t)
    s.shouldSendOut(); s.received()
    s.reset()
    expect(s.shouldSendOut()).toBe(true) // not stuck skipping after reset
  })
})
