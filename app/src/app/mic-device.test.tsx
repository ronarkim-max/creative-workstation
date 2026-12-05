/**
 * MIC-INPUT-01 마이크 장치 수명 — 독립 검토(Codex 2026-11-12) #2가 짚은 길: 켜는 중 또 누름 · 켜는 중 끔 · 장치는 열렸는데 그 뒤 실패 · 끄기 · 창 닫힘.
 * 등급: unit(jsdom + 가짜 getUserMedia/AudioContext — 진짜 장치 아님. 진짜 마이크는 실기기 확인).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { micDevice } from './mic-device.ts'
import { micInputs } from '../loop/mic-input.ts'
import { MicBadge } from './mic-badge.tsx'
import { sharedAudio } from './shared-audio.ts'

type FakeTrack = { kind: string; stopped: boolean; stop(): void; ended?: () => void; addEventListener?(n: string, f: () => void): void }
const streams: { tracks: FakeTrack[] }[] = []
let gate: { resolve(): void; reject(e: Error): void } | null = null
let ctxFails = false, contexts: { closed: boolean }[] = []
const newStream = () => { const tracks: FakeTrack[] = [{ kind: 'audio', stopped: false, stop() { this.stopped = true }, addEventListener(n, f) { if (n === 'ended') this.ended = f } }]; const s = { tracks, getTracks: () => tracks }; streams.push(s); return s }

beforeEach(() => {
  streams.length = 0; contexts = []; ctxFails = false; gate = null
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn((c: { audio: unknown; video: unknown }) => { expect(c.video).toBe(false); return new Promise((ok, no) => { gate = { resolve: () => ok(newStream()), reject: no } }) }) } })
  vi.stubGlobal('AudioContext', class { sampleRate = 48000; closed = false; constructor() { if (ctxFails) throw new Error('no audio'); contexts.push(this) }
    createAnalyser() { return { fftSize: 0, getFloatTimeDomainData(b: Float32Array) { for (let i = 0; i < b.length; i++) b[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / 48000) } } }
    createMediaStreamSource() { return { connect() { /* 분석기까지만 */ } } }
    close() { this.closed = true; return Promise.resolve() } })
  vi.useFakeTimers()
  micDevice.useAudio(sharedAudio()) // D3: 마이크도 앱 소리 장치 하나(P1.5) — 시험마다 새 장치
})
afterEach(() => { micDevice.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })
const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve() }) }

describe('MIC-INPUT-01 마이크 장치 수명', () => {
  it('켜기: 소리만 요청 · 숫자(세기·음높이)만 장부에 · 켜짐 표시가 어디서나 보이고 끄기 단추로 놓는다', async () => {
    render(<MicBadge />)
    expect(screen.queryByTestId('mic-badge')).toBeNull()
    const p = micDevice.connect(); gate!.resolve(); expect(await p).toEqual({ ok: true }); await settle()
    expect(micDevice.on).toBe(true); expect(screen.getByTestId('mic-badge').textContent).toContain('마이크 켜짐')
    act(() => { vi.advanceTimersByTime(120) })
    expect(micInputs.rawOf('level')!.value).toBeCloseTo(0.3 / Math.SQRT2, 2)
    expect(Math.abs(micInputs.rawOf('pitch')!.value - 220)).toBeLessThan(3)
    act(() => { screen.getByRole('button', { name: '끄기' }).click() })
    expect(micDevice.on).toBe(false); expect(streams[0]!.tracks[0]!.stopped).toBe(true)
    // D3: 마이크는 앱 소리 장치(음악과 같은 AudioContext — P1.5)를 닫지 않고 제 것(소스·분석기·타이머·버스 잇기)만 놓는다
    expect(contexts[0]!.closed).toBe(false); expect(micDevice.held()).toEqual({ stream: false, source: false, analyser: false, timer: false, routed: false, live: false, monitor: false, capturing: false, asking: false })
    expect(micInputs.rawOf('level')).toBeNull(); expect(screen.queryByTestId('mic-badge')).toBeNull()
    act(() => { vi.advanceTimersByTime(500) }); expect(micInputs.rawOf('level')).toBeNull() // 끈 뒤에는 분석도 멈춤
  })
  it('켜는 중에 또 눌러도 요청은 하나(장치·타이머가 둘 생기지 않음)', async () => {
    const a = micDevice.connect(), b = micDevice.connect()
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1)
    gate!.resolve(); expect(await a).toEqual({ ok: true }); expect(await b).toEqual({ ok: true })
    expect(streams).toHaveLength(1)
  })
  it('켜는 중에 끄면 뒤늦게 켜지지 않는다(열린 장치는 바로 놓음)', async () => {
    const p = micDevice.connect(); micDevice.stop(); gate!.resolve()
    expect(await p).toEqual({ ok: false, reason: '켜는 중에 껐어요' })
    expect(micDevice.on).toBe(false); expect(streams[0]!.tracks[0]!.stopped).toBe(true); expect(contexts).toHaveLength(0)
  })
  it('장치는 열렸는데 그 뒤에서 실패하면 연 장치를 놓는다 · 권한 거절은 이유를 말함', async () => {
    ctxFails = true
    const p = micDevice.connect(); gate!.resolve()
    expect((await p).ok).toBe(false); expect(streams[0]!.tracks[0]!.stopped).toBe(true); expect(micDevice.on).toBe(false)
    ctxFails = false
    const q = micDevice.connect(); gate!.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' }))
    expect(await q).toEqual({ ok: false, reason: expect.stringContaining('운영체제의 마이크 권한') })
  })
  it('창이 닫히면(pagehide) 장치를 놓는다', async () => {
    const p = micDevice.connect(); gate!.resolve(); await p
    window.dispatchEvent(new Event('pagehide'))
    expect(micDevice.on).toBe(false); expect(streams[0]!.tracks[0]!.stopped).toBe(true)
  })
  it('D3-④ 장치가 끊기면(track ended) 놓고 까닭이 어디서나 보임 · 닫기로 지움 · 다시 켜면 지워짐 · 사람이 끈 것은 까닭 없음', async () => {
    render(<MicBadge />)
    let p = micDevice.connect(); gate!.resolve(); expect(await p).toEqual({ ok: true }); await settle()
    act(() => { micDevice.stop() }); expect(micDevice.lost).toBeNull(); expect(screen.queryByTestId('mic-badge')).toBeNull()
    p = micDevice.connect(); gate!.resolve(); expect(await p).toEqual({ ok: true }); await settle()
    act(() => { streams[1]!.tracks[0]!.ended!() })
    expect(micDevice.on).toBe(false); expect(micDevice.live).toBe(false); expect(micDevice.held().stream).toBe(false)
    expect(micDevice.lost).toMatch(/끊겼어요/); expect(screen.getByTestId('mic-badge').textContent).toContain('끊겼어요')
    act(() => { screen.getByRole('button', { name: '닫기' }).click() }); expect(micDevice.lost).toBeNull(); expect(screen.queryByTestId('mic-badge')).toBeNull()
    p = micDevice.connect(); gate!.resolve(); await p; await settle()
    act(() => { streams[2]!.tracks[0]!.ended!() }); expect(micDevice.lost).not.toBeNull()
    p = micDevice.connect(); gate!.resolve(); await p; await settle(); expect(micDevice.lost).toBeNull()
    act(() => { streams[1]!.tracks[0]!.ended!() }); expect(micDevice.on).toBe(true) // 옛 장치의 늦은 ended는 지금 장치를 끄지 않음
  })
})
