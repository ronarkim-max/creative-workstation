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

describe('PK-08 목소리별 탭(가짜 Web Audio + 가짜 AudioWorklet)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); made.osc.length = 0; made.gain.length = 0 })
  class Port { onmessage: ((m: { data: unknown }) => void) | null = null; sent: { m: unknown; transfer?: unknown[] }[] = []; postMessage(m: unknown, transfer?: unknown[]) { this.sent.push({ m, transfer }) } }
  const nodes: { name: string; opts: { processorOptions?: Record<string, unknown> }; port: Port; inputs: unknown[] }[] = []
  class FakeWorkletNode extends Node {
    port = new Port(); parameters = new Map([['x', new Param()], ['level', new Param()]]); inputs: unknown[] = []
    readonly name: string; readonly opts: { processorOptions?: Record<string, unknown> }
    constructor(_ctx: unknown, name: string, opts: { processorOptions?: Record<string, unknown> }) { super(); this.name = name; this.opts = opts; nodes.push(this as never) }
  }
  // 이어진 순서를 보려고 connect를 기록한다
  const links: [unknown, unknown][] = []
  const boot = async () => {
    nodes.length = 0; links.length = 0
    const proto = Node.prototype as unknown as { connect(n: unknown): unknown }
    vi.spyOn(proto, 'connect').mockImplementation(function (this: unknown, n: unknown) { links.push([this, n]); return n })
    class Ctx extends FakeCtx { sampleRate = 48000; state = 'running'; audioWorklet = { addModule: () => Promise.resolve() } }
    vi.stubGlobal('AudioContext', Ctx); vi.stubGlobal('AudioWorkletNode', FakeWorkletNode)
    vi.stubGlobal('URL', class extends URL { static createObjectURL() { return 'blob:x' } static revokeObjectURL() {} })
    const { FmVoice } = await import('./audio-engine.ts')
    const v = new FmVoice(); await v.start()
    return v
  }
  const listener = () => {
    const got = { chunks: [] as [string, number, number][], controls: [] as { frame: number; resultT?: number; audible: readonly string[] }[], devices: [] as string[], contexts: [] as [string, number][] }
    return { got, l: { context: (id: string, sr: number) => got.contexts.push([id, sr]), chunk: (id: string, f: number, _d: Float32Array, n: number) => got.chunks.push([id, f, n]), control: (c: { frame: number; resultT?: number; audible: readonly string[] }) => got.controls.push(c), device: (s: string) => got.devices.push(s) } }
  }
  it('FM 목소리: 문 → 탭 → 섞기(탭은 섞기 전) · 들린 소리 탭은 리미터 뒤 · 탭 덩어리는 샘플 번호와 함께 듣는 쪽으로, 덩어리는 돌려줌', async () => {
    const v = await boot()
    expect(v.tapEngine).toBe('ready')
    const heard = nodes.find((n) => n.name === 'cw-tap')!
    expect(links.some(([a, b]) => b === heard && (a as { threshold?: unknown }).threshold)).toBe(true) // 리미터 → 들린 소리 탭
    const { got, l } = listener(); v.setTaps(l)
    expect(got.contexts[0]![0]).toMatch(/^app-audio:\d+$/); expect(got.contexts[0]![1]).toBe(48000)
    expect(heard.port.sent.at(-1)!.m).toEqual({ on: true })
    v.update(new Map([['a', fm()]]), 2.5)
    const tap = nodes.filter((n) => n.name === 'cw-tap')[1]!
    const gate = made.gain.at(-1)!
    expect(links.some(([a, b]) => a === gate && b === tap)).toBe(true)
    expect(links.some(([a, b]) => a === tap && b === made.gain[0])).toBe(true) // 탭 → 섞기(mix = 처음 만든 Gain)
    expect(tap.opts.processorOptions).toMatchObject({ chunk: 2048, pool: 8, on: true })
    const data = new Float32Array(2048)
    tap.port.onmessage!({ data: { frame: 4096, n: 2048, data, dropped: 0, disconnected: false } })
    expect(got.chunks).toEqual([['a', 4096, 2048]])
    expect(tap.port.sent.at(-1)!.m).toEqual({ give: data })
    expect(got.controls.at(-1)).toMatchObject({ frame: 48000, resultT: 2.5, audible: ['a'] }) // currentTime 1초 × 48000
    v.setTaps(null)
    expect(tap.port.sent.at(-1)!.m).toEqual({ on: false })
  })
  it('PK-09 식 소리 처리기의 상태 보고(0.25초마다)를 탭 듣는 쪽(exprState)으로 넘김 — 보고 칸이 없는 옛 보고는 그대로', async () => {
    const v = await boot()
    const states: [string, unknown][] = []
    const { l } = listener(); v.setTaps({ ...l, exprState: (id: string, st: unknown) => states.push([id, st]) })
    const { programOf } = await import('../loop/expr-voice.ts')
    v.update(new Map(), 1, new Map([['e1', { source: 'sin(t)', prog: programOf('sin(t)'), error: null, x: 0.2, level: 0.5 }]]))
    const node = nodes.find((n) => n.name === 'cw-expr-voice')!
    const st = { at: 9000, own: 4096, prev: 0.1, px: 0.2, x: 0.2, vars: [] }
    node.port.onmessage!({ data: { bad: 0, clipped: 0, n: 4096, state: st } })
    node.port.onmessage!({ data: { bad: 0, clipped: 0, n: 4096 } })
    expect(states).toEqual([['e1', st]])
    expect(v.exprReports.get('e1')).toEqual({ bad: 0, clipped: 0, n: 4096 })
  })
  it('끄면 장치 상태를 알림(off) · 탭 처리기를 못 올리면 이유 + 소리는 탭 없이 그대로', async () => {
    const v = await boot()
    const { got, l } = listener(); v.setTaps(l)
    await v.stop()
    expect(got.devices).toContain('off')
    vi.unstubAllGlobals(); vi.stubGlobal('AudioContext', FakeCtx)
    vi.resetModules()
    const { FmVoice } = await import('./audio-engine.ts')
    const w = new FmVoice(); await w.start()
    expect(w.tapEngine).toMatch(/못 켬/)
    expect(() => w.update(new Map([['a', fm()]]), 1)).not.toThrow()
    expect(w.voices).toBe(1)
  })
})
