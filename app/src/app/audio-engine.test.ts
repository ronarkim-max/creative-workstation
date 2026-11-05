import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FmSettings } from '../loop/fm.ts'

/** 가짜 Web Audio: 값 설정을 기록하고, 진짜처럼 NaN·무한이면 예외를 던진다. */
class Param { value = 0; calls: number[] = []; setTargetAtTime(v: number) { if (!Number.isFinite(v)) throw new TypeError('non-finite'); this.value = v; this.calls.push(v) } }
class Node { connect(n: unknown) { return n } disconnect() {} }
class Gain extends Node { gain = new Param() }
class Osc extends Node { frequency = new Param(); stopped = false; start() {} stop() { this.stopped = true } }
const made: { osc: Osc[]; gain: Gain[] } = { osc: [], gain: [] }
class FakeCtx {
  currentTime = 1; destination = new Node()
  createGain() { const g = new Gain(); made.gain.push(g); return g }
  createOscillator() { const o = new Osc(); made.osc.push(o); return o }
  createDynamicsCompressor() { return Object.assign(new Node(), { threshold: new Param(), ratio: new Param() }) }
  createAnalyser() { return Object.assign(new Node(), { fftSize: 0, getFloatTimeDomainData() {} }) }
  resume() { return Promise.resolve() }
}
const fm = (over: Partial<FmSettings> = {}): FmSettings => ({ active: true, carrier: 220, ratio: 1, modFreq: 220, index: 2, depth: 440, ...over })

describe('Q-16 실제 소리 엔진(가짜 Web Audio)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); made.osc.length = 0; made.gain.length = 0 })
  const boot = async () => {
    vi.stubGlobal('AudioContext', FakeCtx)
    const { FmVoice } = await import('./audio-engine.ts')
    const v = new FmVoice(); await v.start()
    return v
  }
  it('목소리 n개는 각각 1/√n 세기, 이것만 듣기·끄기, 사라진 목소리는 닫힘', async () => {
    vi.useFakeTimers()
    const v = await boot()
    expect(v.state).toBe('on')
    v.update(new Map([['a', fm()], ['b', fm({ carrier: 440, modFreq: 440 })]]))
    expect(v.voices).toBe(2)
    const gates = () => made.gain.slice(-4).filter((_, i) => i % 2 === 1).map((g) => g.gain.value) // 목소리마다 depth, gate 순
    expect(gates()[0]).toBeCloseTo(1 / Math.sqrt(2)); expect(gates()[1]).toBeCloseTo(1 / Math.sqrt(2))
    v.setSolo('b'); v.update(new Map([['a', fm()], ['b', fm()]]))
    expect(gates()).toEqual([0, 1])
    v.setSolo('b'); v.toggleMute('a'); v.update(new Map([['a', fm()], ['b', fm()]]))
    expect(gates()[0]).toBe(0)
    const before = made.osc.length
    v.update(new Map([['b', fm()]]))
    expect(v.voices).toBe(1)
    vi.advanceTimersByTime(250)
    expect(made.osc.slice(0, before).filter((o) => o.stopped)).toHaveLength(2) // a의 반송파·변조파
  })
  it('NaN·무한 설정이 와도 예외로 멈추지 않고 그 목소리만 조용히, 음량은 상한', async () => {
    const v = await boot()
    expect(() => v.update(new Map([['a', fm({ carrier: Number.NaN })], ['b', fm({ depth: Number.POSITIVE_INFINITY })]]))).not.toThrow()
    const gate = made.gain.filter((_, i) => i >= 2 && (i - 2) % 2 === 1) // mix·volume 다음부터 목소리
    expect(gate.every((g) => g.gain.value === 0)).toBe(true)
    v.update(new Map([['a', fm()]]))
    expect(gate[0]!.gain.value).toBe(1)
    const { MAX_VOLUME } = await import('./audio-engine.ts')
    v.setVolume?.(9)
    expect(v.volume).toBeLessThanOrEqual(MAX_VOLUME)
  })
})
