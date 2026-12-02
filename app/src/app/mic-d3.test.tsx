/**
 * D3 마이크 권한·정리·전송 경계(등급: unit — jsdom + 가짜 getUserMedia/AudioContext · 진짜 장치·권한 창 아님. PC 실측: 진짜 마이크·운영체제 권한).
 * 수용 기준 ID는 명세 D3 4절. 소리 처리기 쪽(T03·T04·T05)은 tools/d3-mic.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { micDevice } from './mic-device.ts'
import { sharedAudio } from './shared-audio.ts'
import { musicRecorder } from './music-record.ts'
import { MicMode } from './mic-mode.tsx'
import { TrackMeter } from './rack-graphs.tsx'
import { liveMusicInputs, micLiveIn, micToRecorded } from '../loop/music-live-inputs.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { addTrack } from '../model/music-edit.ts'
import { emptyMusic, type MusicSection } from '../model/music.ts'
import type { MusicApi } from './music-shared.ts'

type Node = { connected: Set<unknown>; connect(x: unknown): void; disconnect(x?: unknown): void }
const node = (): Node => ({ connected: new Set(), connect(x) { this.connected.add(x) }, disconnect(x) { if (x === undefined) this.connected.clear(); else this.connected.delete(x) } })
let gum: ReturnType<typeof vi.fn>, sources: Node[] = [], gains: Node[] = [], tracks: { stopped: boolean }[] = [], destination: Node
beforeEach(() => {
  sources = []; gains = []; tracks = []; destination = node()
  gum = vi.fn(() => { const t = { kind: 'audio', stopped: false, stop() { this.stopped = true } }; tracks.push(t); return Promise.resolve({ getTracks: () => [t] }) })
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: gum } })
  vi.stubGlobal('MediaRecorder', class { constructor() { throw new Error('D3: MediaRecorder를 쓰면 안 됨') } })
  vi.stubGlobal('AudioContext', class { sampleRate = 48000; state = 'running'; destination = destination
    createAnalyser() { return { ...node(), fftSize: 0, getFloatTimeDomainData(b: Float32Array) { b.fill(0.1) } } }
    createMediaStreamSource() { const s = node(); sources.push(s); return s }
    createGain() { const g = { ...node(), context: this }; gains.push(g); return g }
    close() { return Promise.resolve() } })
  vi.useFakeTimers()
  micDevice.useAudio(sharedAudio())
})
afterEach(() => { micDevice.stop(); vi.useRealTimers(); vi.unstubAllGlobals() })

const proj = (mode: 'live' | 'capture') => {
  const p = createSeedProject(); let k = 0
  const m = addTrack(p.music ?? emptyMusic(), 'empty', (x: string) => `${x}d3${++k}`).music
  return { ...p, music: { ...m, mic: { mode, channels: 2 as const }, tracks: m.tracks.map((t) => ({ ...t, pd: { patch: 'obj 10 10 adc~ 1 2;\nobj 10 40 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 0 1 1 1;\n', ins: [{ track: '@mic', ch: 0 }, { track: '@mic', ch: 1 }] } })) } }
}

describe('D3 마이크 권한(런타임)·정리·전송 경계', () => {
  it('D3-T01 활성화 전 원음 접근 없음: Live·Capture 작품을 열고 · 모드를 고르고 · 실행 취소·다시 실행해도 getUserMedia를 부르지 않음 · Live는 켜기 전 거절', () => {
    const p = proj('live')
    const r = parseProject(serializeProject(p as never))
    expect(r.ok).toBe(true)
    const store = createDocumentStore((r as { document: typeof p }).document as never)
    const m1 = { ...store.getSnapshot().document.music!, mic: { mode: 'capture' as const, channels: 2 as const } }
    expect(store.dispatch({ id: 'm', label: 'mode', origin: 'user', ops: [{ type: 'music.set', args: { music: m1 } }] }).ok).toBe(true)
    store.undo(); store.redo(); store.undo()
    expect(micDevice.setLive(true)).toEqual({ ok: false, reason: expect.stringMatching(/먼저 마이크를 켜세요/) })
    expect(micDevice.setMonitor(true).ok).toBe(false)
    expect(gum).not.toHaveBeenCalled()
    expect(micDevice.on || micDevice.live || micDevice.monitor).toBe(false)
  })

  it('D3-T02 Feature: 켜도 원음은 분석기까지만(마이크 버스·스피커에 안 이음) · 저장(MediaRecorder) 없음 · 네트워크 없음', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    expect(await micDevice.connect()).toEqual({ ok: true })
    expect(gum).toHaveBeenCalledTimes(1)
    act(() => { vi.advanceTimersByTime(200) })
    expect(micDevice.routed).toBe(false)
    expect(sources[0]!.connected.size).toBe(1) // 분석기 하나만
    expect([...sources[0]!.connected].some((x) => x === destination || gains.includes(x as Node))).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })

  it('D3-T03 길: Live를 열면 소스가 마이크 버스(음악 처리기 둘째 입력)에만 — 스피커(destination)에는 직접 잇지 않음 · Live를 닫으면 버스에서 뗌', async () => {
    await micDevice.connect()
    expect(micDevice.setLive(true)).toEqual({ ok: true })
    expect(micDevice.routed).toBe(true)
    const bus = gains.find((g) => sources[0]!.connected.has(g))!
    expect(bus).toBeDefined(); expect(bus.connected.has(destination)).toBe(false) // 버스 자체도 스피커에 안 감(처리기 입력에만 — music-transport가 이음)
    expect(sources[0]!.connected.has(destination)).toBe(false)
    micDevice.setLive(false)
    expect(sources[0]!.connected.has(bus)).toBe(false); expect(micDevice.routed).toBe(false)
  })

  it('D3-T08 끄면 스트림·분석 타이머·소스·버스 잇기·Live·모니터링 정리 · 장치 트랙 stop · 그 뒤 값 없음', async () => {
    await micDevice.connect(); micDevice.setLive(true); micDevice.setMonitor(true)
    expect(micDevice.held()).toMatchObject({ stream: true, source: true, analyser: true, timer: true, routed: true, live: true, monitor: true })
    micDevice.stop()
    expect(micDevice.held()).toEqual({ stream: false, source: false, analyser: false, timer: false, routed: false, live: false, monitor: false, capturing: false })
    expect(tracks[0]!.stopped).toBe(true)
    expect(sources[0]!.connected.size).toBe(0)
  })

  it('Live 원음 저장 없음: Live가 스피커로 나가는 동안 "들은 그대로" 녹음은 막고 이유(Capture로)', async () => {
    await micDevice.connect(); micDevice.setLive(true); micDevice.setMonitor(true)
    expect(musicRecorder.guard?.()).toMatch(/Capture/)
    micDevice.setMonitor(false)
    expect(musicRecorder.guard?.()).toBeNull()
  })

  it('D3-T06 미기록 입력: 내보내기 알림 목록에 · 녹음 자산으로 바꾼 사본(작품은 그대로) · 녹음이 없으면 고를 수 없음', () => {
    const p = proj('live')
    expect(liveMusicInputs(p)).toContain('마이크 Live → Pd(기록 안 된 입력 — WAV에선 조용)')
    expect(micLiveIn(p.music)).toBe(true)
    expect(micToRecorded(p.music)).toBeNull()
    const m: MusicSection = { ...p.music, assets: [{ id: 'a', name: 'c', kind: 'file', file: { name: 'c', bytes: 1, sha256: 'a'.repeat(64) } }], mic: { mode: 'capture', channels: 2, rec: { asset: 'a', beat0: 0, bpm: 120, sampleRate: 48000, frames: 10 } } }
    const sw = micToRecorded(m)!
    expect(sw.tracks[sw.tracks.length - 1]!.pd!.ins).toEqual([{ track: '@mic-rec', ch: 0 }, { track: '@mic-rec', ch: 1 }])
    expect(m.tracks[m.tracks.length - 1]!.pd!.ins![0]!.track).toBe('@mic') // 원래 작품은 그대로
    expect(micLiveIn(sw)).toBe(false)
  })

  it('트랙 미터: 모니터링 꺼짐 트랙은 글로 0과 구별(접근성 이름에도) · 아닌 트랙은 예전 그대로', () => {
    const a = render(<TrackMeter trackId="t1" label="마이크 트랙" held />)
    expect(screen.getByTestId('meter-mic-held').textContent).toContain('모니터링 꺼짐')
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('모니터링 꺼짐')
    a.unmount(); render(<TrackMeter trackId="t1" label="보통 트랙" />)
    expect(screen.queryByTestId('meter-mic-held')).toBeNull()
  })
  it('모드 칸: 기본 끔 · 모드 고르기 = 작품 한 칸(권한은 그대로 꺼짐) · 켜기 단추를 눌러야 장치', () => {
    let music: MusicSection = proj('live').music, applied = 0
    const api = { get music() { return music }, apply: (f: (m: MusicSection) => MusicSection) => { music = f(music); applied++; return true }, notify: () => undefined, busy: false } as unknown as MusicApi
    const { unmount } = render(<MicMode api={api} />)
    expect((screen.getByLabelText('마이크 모드') as HTMLSelectElement).value).toBe('live')
    expect(screen.getByRole('button', { name: /Live 열기/ })).toBeDisabled() // 장치 권한 전
    act(() => { (screen.getByLabelText('마이크 모드') as HTMLSelectElement).value = 'capture'; screen.getByLabelText('마이크 모드').dispatchEvent(new Event('change', { bubbles: true })) })
    expect(applied).toBe(1); expect(music.mic?.mode).toBe('capture')
    expect(gum).not.toHaveBeenCalled()
    unmount()
  })
})

