// RUE P1.5 공용 소리 장치(shared-audio.ts) 규칙 — 등급 unit(가짜 AudioContext). 실제 브라우저 통합은 e2e/p15-audio.spec.ts
import { describe, expect, it } from 'vitest'
import { sharedAudio } from './shared-audio.ts'

class FakeCtx { state = 'running'; closed = 0; gains = 0; createGain() { this.gains++; return { context: this } as unknown as GainNode } async close() { this.state = 'closed'; this.closed++ } }
describe('sharedAudio', () => {
  it('한 컨텍스트를 같이 씀 · 닫히면 다음에 새 세대', async () => {
    let made = 0; const a = sharedAudio(() => { made++; return new FakeCtx() as unknown as AudioContext })
    expect(a.current()).toBeNull(); expect(a.generation).toBe(0)
    const c1 = a.context(); expect(a.context()).toBe(c1); expect(made).toBe(1); expect(a.generation).toBe(1)
    await a.close(); expect((c1 as unknown as FakeCtx).closed).toBe(1); expect(a.current()).toBeNull()
    const c2 = a.context(); expect(c2).not.toBe(c1); expect(a.generation).toBe(2)
  })
  it('쉬게 하기 판단: 다른 엔진이 쓰는 중이면 true(그래프 소리를 꺼도 음악이 멈추지 않게) · 닫으면 비움', async () => {
    const a = sharedAudio(() => new FakeCtx() as unknown as AudioContext); a.context()
    a.hold('graph', true); expect(a.othersHold('graph')).toBe(false)
    a.hold('music', true); expect(a.othersHold('graph')).toBe(true); expect(a.othersHold('music')).toBe(true)
    a.hold('music', false); expect(a.othersHold('graph')).toBe(false)
    a.hold('music', true); await a.close(); expect(a.othersHold('graph')).toBe(false)
  })
  it('앱 그래프 소리 버스: 컨텍스트마다 하나(같은 컨텍스트면 같은 버스 · 새 컨텍스트면 새 버스)', async () => {
    const a = sharedAudio(() => new FakeCtx() as unknown as AudioContext)
    const c = a.context(), b1 = a.bus(c); expect(a.bus(c)).toBe(b1); expect((c as unknown as FakeCtx).gains).toBe(1)
    await a.close(); const d = a.context(); expect(a.bus(d)).not.toBe(b1)
  })
})
