/**
 * PLAY-START-01(TIDE-ANIM-01 진짜 종단에서 부하 때 한 번: 박 48로 옮기고 재생 → 박 285에서 시작). 진짜 재생기(MusicTransport)와 진짜 처리기(worklets/cw-music.ts)를
 * 가짜 AudioContext·가짜 포트로 이어, 두 스레드 사이 메시지가 오가는 차례를 시험이 손으로 정한다(부하 = 처리기가 'play'를 아직 못 읽은 사이에 보고가 도착).
 * 원인: 처리기는 멈춰 있어도 약 4096프레임마다 보고를 보내고 그 보고에 '지난 재생의 구간(seg)'이 실림 → 새 재생을 막 시작한 메인이 그 옛 구간을 받아
 * 들리는 자리 = 옛 시작 박 + 그동안 흐른 시간(60 + 225박)으로 계산했다. 고침: 재생마다 번호(run) — 처리기가 구간·보고에 그 번호를 싣고, 메인은 지금 번호만 씀.
 * 등급: unit(진짜 재생기·진짜 처리기 코드 · 가짜 오디오 장치·가짜 메시지 통로 — 차례만 시험이 정함).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyMusic } from '../model/music.ts'

vi.mock('./cardinal-wasm-load.ts', () => ({ loadCardinal: () => Promise.resolve(null), cardinalBytes: () => new Uint8Array() }))
vi.mock('./pd-wasm-load.ts', () => ({ loadPd: () => Promise.resolve(null), pdBytes: () => new Uint8Array() }))

const SR = 48000, TPB = 3840
type Msg = Record<string, unknown>
const G = globalThis as unknown as Record<string, unknown>
/** 두 스레드 사이 통로: 보낸 것은 쌓이고, 시험이 deliver를 부를 때만 받는 쪽에 감(차례를 시험이 정함) */
class Lane { q: Msg[] = []; to: ((d: Msg) => void) | null = null; deliver() { const q = this.q; this.q = []; for (const d of q) this.to?.(d) } }
let toProc: Lane, toMain: Lane, proc: { process(i: unknown, o: Float32Array[][]): boolean } | null = null

class Node { connect(n: unknown) { return n } disconnect() {} }
class FakeCtx {
  sampleRate = SR; state = 'running'; currentTime = 0; baseLatency = 0; outputLatency = 0; destination = new Node(); onstatechange: (() => void) | null = null
  audioWorklet = { addModule: () => Promise.resolve() }
  createGain() { return Object.assign(new Node(), { gain: { value: 0, setTargetAtTime() {} } }) }
  createDynamicsCompressor() { return Object.assign(new Node(), { threshold: { value: 0 }, ratio: { value: 0 } }) }
  resume() { return Promise.resolve() }
  close() { return Promise.resolve() }
}
let ctx: FakeCtx
class FakeWorkletNode extends Node {
  port = { onmessage: null as ((m: { data: Msg }) => void) | null, postMessage: (m: Msg) => { toProc.q.push(structuredClone(m)) } }
  constructor(_c: unknown, _name: string, opts: { processorOptions?: Msg }) {
    super()
    toMain.to = (d) => this.port.onmessage?.({ data: d })
    const Proc = G.__cwProc as new (o: unknown) => { port: { onmessage: ((m: { data: Msg }) => void) | null }; process(i: unknown, o: Float32Array[][]): boolean }
    const p = new Proc({ processorOptions: opts.processorOptions })
    toProc.to = (d) => p.port.onmessage?.({ data: d })
    proc = p
  }
}
/** 처리기가 소리를 n프레임 그림(128씩) — 오디오 시계도 같이 감 */
function render(frames: number) {
  const L = new Float32Array(128), R = new Float32Array(128)
  for (let i = 0; i < frames; i += 128) { proc!.process([], [[L, R]]); G.currentFrame = (G.currentFrame as number) + 128; ctx.currentTime = (G.currentFrame as number) / SR }
}
/** 시간이 흐름(처리기는 계속 돌지만 그 사이 보고는 받지 않은 채로 버림 — 몇 분 지난 셈) */
function idle(seconds: number) { G.currentFrame = (G.currentFrame as number) + Math.round(seconds * SR); ctx.currentTime = (G.currentFrame as number) / SR }

beforeEach(async () => {
  toProc = new Lane(); toMain = new Lane(); proc = null
  G.currentFrame = 0; G.sampleRate = SR
  G.AudioWorkletProcessor = class { port = { onmessage: null as unknown, postMessage: (m: Msg) => { toMain.q.push(structuredClone(m)) } } }
  G.registerProcessor = (_n: string, c: unknown) => { G.__cwProc = c }
  vi.stubGlobal('AudioWorkletNode', FakeWorkletNode)
  vi.resetModules()
  await import('../worklets/cw-music.ts')
})
afterEach(() => { vi.unstubAllGlobals(); for (const k of ['currentFrame', 'sampleRate', 'AudioWorkletProcessor', 'registerProcessor', '__cwProc']) delete G[k] })

describe('PLAY-START-01 재생은 늘 옮긴 자리에서 시작', () => {
  it('멈춘 동안 처리기가 보낸 옛 구간 보고가 새 재생 뒤에 도착해도 들리는 자리 = 옮긴 박(48) · 처리기가 새 구간을 알린 뒤에도 48부터', async () => {
    const { MusicTransport } = await import('./music-transport.ts')
    const t = new MusicTransport(() => (ctx = new FakeCtx()) as unknown as AudioContext)
    const music = { ...emptyMusic(), bpm: 72 }
    const beat = () => t.heardTick() / TPB
    // 첫 재생: 박 60에서 15초 — 처리기와 메인이 정상적으로 주고받음
    await t.play(music, 60 * TPB); toProc.deliver(); render(4096); toMain.deliver()
    render(15 * SR); toMain.deliver()
    expect(beat()).toBeGreaterThan(77); expect(beat()).toBeLessThan(79)
    t.stop(); toProc.deliver(); render(256); toMain.deliver()
    // 몇 분(187.5초) 흐름 · 그 끝에 처리기가 보고를 하나 보냄(멈춰 있지만 지난 재생의 구간이 실림) — 아직 메인에 안 감
    idle(187.5); render(4096 + 128)
    expect(toMain.q.some((d) => d.kind === 'report')).toBe(true)
    // 사람이 박 48로 옮기고 재생: 메인은 재생 중 · 처리기는 'play'를 아직 못 읽음 · 그 사이 옛 보고가 메인에 도착(부하)
    await t.play(music, 48 * TPB)
    toMain.deliver()
    render(128 * 40) // 시작 앞당김(80 ms) 안 — 처리기는 아직 play를 안 읽음(보고는 더 쌓이지 않게 짧게)
    expect(beat(), '옛 보고가 와도 옮긴 자리').toBeCloseTo(48, 1)
    toProc.deliver(); render(128); toMain.deliver() // 처리기가 play를 읽고 새 구간을 알림
    expect(beat()).toBeCloseTo(48, 1)
    render(SR); toMain.deliver()
    expect(beat(), '1초 뒤 = 48 + 1.2박').toBeGreaterThan(48.9); expect(beat()).toBeLessThan(49.5)
  })
  it('재생 중 옮기기(200 → 48)도 같음: 옛 재생의 보고가 늦게 와도 뒤로 옮긴 자리에서', async () => {
    const { MusicTransport } = await import('./music-transport.ts')
    const t = new MusicTransport(() => (ctx = new FakeCtx()) as unknown as AudioContext)
    const music = { ...emptyMusic(), bpm: 72 }
    await t.play(music, 200 * TPB); toProc.deliver(); render(4096); toMain.deliver()
    render(4096 + 128) // 옛 재생의 보고가 쌓임(아직 메인에 안 감)
    await t.play(music, 48 * TPB)
    toMain.deliver(); render(128 * 20)
    expect(t.heardTick() / TPB).toBeCloseTo(48, 1)
    toProc.deliver(); render(128); toMain.deliver(); render(SR / 2); toMain.deliver()
    expect(t.heardTick() / TPB).toBeGreaterThan(48.3); expect(t.heardTick() / TPB).toBeLessThan(49)
  })
})
