/**
 * D3 마이크 Live·Capture — 소리 처리기 시험(등급: engine — 배포본과 같은 묶음 처리기 글 cw-music · 가짜 AudioWorklet 전역 · 진짜 libpd wasm · 128프레임 블록).
 * 처리기 둘째 입력 = 마이크 버스(앱에서는 mic-device가 공용 AudioContext의 마이크 소스를 이음). 여기서는 그 입력 칸에 가짜 마이크 표본을 직접 넣는다(진짜 장치 아님).
 *  - D3-T03: Live 원음이 앱 안 Pd [adc~](원천 '@mic')에 닿음 — 모니터링을 허락하면 [adc~]→[dac~] 출력 = 마이크 표본(정확히 64표본 뒤)
 *  - D3-T04: 모니터링 허락 전에는 그 트랙 · 그 트랙 소리를 받는 다른 Pd 트랙(간접) · 센드 리턴 모두 스피커 출력 0 — 다른 트랙은 그대로 들림
 *  - D3-T05: Capture 녹음 자산('@mic-rec')은 실시간 처리기 = renderMusic WAV(PCM 비트까지) · 시작 박 자리에 맞음
 * PC 실측 필요: 진짜 마이크 장치·권한 창·전체 입력 지연(장치 → 처리기 입력 — 이 시험은 처리기 입력부터).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import { buildMusicWorklet } from './music-worklet-bundle.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { song, THRU } from './pd-io-fixture.ts'
import { engineGraph, micFedTracks, micHeldTracks } from '../src/loop/music-graph.ts'
import type { MusicSection } from '../src/model/music.ts'

const wasm = readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))
let code = ''
beforeAll(async () => { code = await buildMusicWorklet() }, 60_000)
const IMP = 'obj 10 10 r imp;\nobj 10 40 vline~;\nobj 10 70 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n'
const mic = (f: number) => 0.25 * Math.sin(f * 0.0123) + 0.1 * Math.sin(f * 0.731) // 결정적 가짜 마이크 표본

/** 처리기 하나를 돌려 출력(작품 프레임 0부터 frames) — micAt(f) = 처리기 절대 프레임 f의 마이크 표본(없으면 입력 없음) */
function runProcessor(m: MusicSection, frames: number, o: { monitor?: boolean; micAt?: (f: number) => number; samples?: { id: string; rate: number; ch: Float32Array[] }[]; msgs?: [number, string, number][] } = {}) {
  const meter = new Map<string, number>() // 보고의 트랙 미터 — 구간 최댓값
  class AWP { port = { postMessage: (x: unknown) => { const r = x as { kind?: string; meters?: [string, number][] }; if (r && r.kind === 'report' && r.meters) for (const [id, v] of r.meters) meter.set(id, Math.max(meter.get(id) ?? 0, v)) }, onmessage: null as null | ((e: { data: unknown }) => void) } }
  let P: new (o: unknown) => { port: AWP['port']; process(i: unknown, o: Float32Array[][]): boolean } = null!
  const clock = { frame: 0 }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', '__clock', `with (__clock) {\n${code}\n}`)(AWP, (_n: string, c: typeof P) => { P = c }, 48000, { get currentFrame() { return clock.frame } })
  const p = new P({ processorOptions: { epoch: 1 } }), send = (d: Record<string, unknown>) => p.port.onmessage!({ data: { ...d, epoch: 1 } })
  const out = [[new Float32Array(128), new Float32Array(128)]], mL = new Float32Array(128), mR = new Float32Array(128)
  send({ kind: 'pd-wasm', bytes: wasm })
  for (const s of o.samples ?? []) send({ kind: 'sample', ...s })
  if (o.monitor) send({ kind: 'mic', monitor: true })
  const inputs = () => { if (!o.micAt) return [[], []]; for (let i = 0; i < 128; i++) { mL[i] = mic(clock.frame + i); mR[i] = -mL[i]! } return [[], [mL, mR]] }
  for (let i = 0; i < 10; i++) { p.process(inputs(), out); clock.frame += 128 }
  const F0 = clock.frame + 1280
  send({ kind: 'play', music: m, fromTick: 0, startFrame: F0, run: 1 })
  for (const [at, name, v] of o.msgs ?? []) send({ kind: 'pd-send', track: 'other', name, atoms: [v], at: F0 + at })
  const L = new Float32Array(frames), R = new Float32Array(frames)
  while (clock.frame < F0 + frames) {
    const f = clock.frame; p.process(inputs(), out); clock.frame += 128
    for (let i = 0; i < 128; i++) { const g = f + i - F0; if (g >= 0 && g < frames) { L[g] = out[0]![0]![i]!; R[g] = out[0]![1]![i]! } }
  }
  return { L, R, F0, meter }
}
const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

const liveSong = (): MusicSection => {
  const m = song([
    { id: 'live', pd: { patch: THRU, ins: [{ track: '@mic', ch: 0 }, { track: '@mic', ch: 1 }] } },
    { id: 'ind', pd: { patch: THRU, ins: [{ track: 'live', ch: 0 }, { track: 'live', ch: 1 }] } }, // 간접: 마이크가 닿은 트랙 소리를 받음
    { id: 'other', pd: { patch: IMP } },
  ])
  // 센드 리턴(딜레이)도 마이크가 새면 안 됨
  return { ...m, mic: { mode: 'live', channels: 2 }, ret: { chain: [{ id: 'd', type: 'delay', bypass: false, params: {} } as never], level: 1 }, tracks: m.tracks.map((t) => (t.id === 'live' ? { ...t, mix: { ...t.mix, send: 1 } } : t)) }
}

it('D3-T04 마이크가 닿는 트랙(바로·간접) 계산: live·ind — other는 아님 · 모니터링 문이 막은 트랙 = 엔진 micMute(뮤트된 건 아님)', () => {
  expect([...micFedTracks(liveSong())].sort()).toEqual(['ind', 'live'])
  expect([...micHeldTracks(liveSong(), false)].sort()).toEqual(['ind', 'live'])
  expect(micHeldTracks(liveSong(), true).size).toBe(0)
  const muted = { ...liveSong(), tracks: liveSong().tracks.map((t) => (t.id === 'ind' ? { ...t, mute: true } : t)) }
  expect([...micHeldTracks(muted, false)]).toEqual(['live']) // 뮤트로 이미 안 들리는 건 '모니터링 꺼짐'이 아님
  const g = engineGraph(liveSong()), by = (id: string) => g.tracks.find((t) => t.id === id)!
  expect([by('live').audible, by('live').micMute, by('ind').micMute, by('other').micMute, by('other').audible]).toEqual([false, true, true, undefined, true])
  expect(engineGraph(liveSong(), undefined, undefined, { micMonitor: true }).tracks.every((t) => t.audible && !t.micMute)).toBe(true)
})

it('D3-T03·T04 Live: 모니터링 허락 전 스피커 출력에 마이크 소리 없음(바로·간접·센드) · 다른 트랙은 들림 — 허락하면 [adc~] → 출력이 마이크 표본 그대로(바로 +64 · 간접 +128)', () => {
  const frames = 24000, msgs: [number, string, number][] = [[2000, 'imp', 1], [2001, 'imp', 0]]
  const off = runProcessor(liveSong(), frames, { micAt: mic, msgs })
  // 허락 전: 출력 = other의 임펄스뿐(2000 한 표본) — 마이크 소리 0
  const offL = Float32Array.from(off.L); offL[2000] = 0
  expect(off.L[2000]).toBeCloseTo(1, 5)
  expect(peak(offL)).toBe(0); expect(peak(off.R.map((v, i) => (i === 2000 ? 0 : v)))).toBe(0)
  // 미터는 정직: 스피커는 0이어도 마이크가 닿는 트랙의 미터는 그 소리를 셈(화면은 '모니터링 꺼짐'으로 구별) — 마이크 표본 최대 ≈ 0.35
  expect(off.meter.get('live')!).toBeGreaterThan(0.3); expect(off.meter.get('ind')!).toBeGreaterThan(0.3)
  const on = runProcessor(liveSong(), frames, { micAt: mic, msgs, monitor: true })
  expect(peak(on.L)).toBeGreaterThan(0.2) // 들림
  expect(on.meter.get('live')!).toBeCloseTo(off.meter.get('live')!, 3) // 허락 전후 미터가 같은 길을 셈
  // 뜻: 작품 프레임 g의 L = live([adc~] = 마이크 g−64) + ind([adc~] = live L g−64 = 마이크 g−128) + 리턴(딜레이 — 늦게) + other
  const g = 5000, want = mic(on.F0 + g - 64) + mic(on.F0 + g - 128)
  const ret = runProcessor({ ...liveSong(), tracks: liveSong().tracks.map((t) => (t.id === 'live' ? { ...t, mix: { ...t.mix, send: 0 } } : t)) }, frames, { micAt: mic, msgs, monitor: true })
  expect(ret.L[g]).toBeCloseTo(want, 5) // 센드를 빼면 바로 + 간접만 정확히
  // 마이크 입력을 안 주면(장치 꺼짐 · 권한 없음) Live 트랙은 조용함
  const none = runProcessor(liveSong(), frames, { msgs, monitor: true })
  const noneL = Float32Array.from(none.L); noneL[2000] = 0
  expect(peak(noneL)).toBe(0)
  expect(none.meter.get('live') ?? 0).toBe(0) // 입력이 없으면 미터도 0(꾸미지 않음)
}, 180_000)

it('D3-T05 Capture 녹음 자산(@mic-rec): 실시간 처리기 = renderMusic WAV(PCM 비트까지) · 시작 박 자리(0.5박 = 12000프레임 · Pd +64)', () => {
  const n = 30000, pcm = [new Float32Array(n), new Float32Array(n)]
  for (let i = 0; i < n; i++) { pcm[0]![i] = mic(i); pcm[1]![i] = -mic(i) * 0.5 }
  const base = song([{ id: 'rec', pd: { patch: THRU, ins: [{ track: '@mic-rec', ch: 0 }, { track: '@mic-rec', ch: 1 }] } }])
  const m: MusicSection = { ...base, assets: [{ id: 'a1', name: 'cap.wav', kind: 'file', file: { name: 'cap.wav', bytes: 1, sha256: 'f'.repeat(64) } }], mic: { mode: 'capture', channels: 2, rec: { asset: 'a1', beat0: 0.5, bpm: 120, sampleRate: 48000, frames: n } } }
  const frames = 48000
  const rt = runProcessor(m, frames, { samples: [{ id: 'a1', rate: 48000, ch: pcm }] }) // 녹음 재생은 모니터링과 무관(사람이 남긴 작품 자산)
  setPdModule(new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(wasm))
  const W = renderMusic(m, { sampleRate: 48000, files: () => ({ rate: 48000, ch: pcm }) })
  let dl = 0, dr = 0; for (let i = 0; i < frames; i++) { if (W.L[i] !== rt.L[i]) dl++; if (W.R[i] !== rt.R[i]) dr++ }
  expect([dl, dr]).toEqual([0, 0])
  // 뜻: 출력 g = 녹음[g − 12000 − 64](0.5박 @120 = 12000) · 그 앞은 조용
  expect(peak(rt.L.subarray(0, 12000 + 64))).toBe(0)
  for (const g of [12065, 15000, 30000]) { expect(rt.L[g] === pcm[0]![g - 12064]!).toBe(true); expect(rt.R[g] === pcm[1]![g - 12064]!).toBe(true) }
  expect(peak(rt.L.subarray(12064 + n))).toBe(0) // 녹음 끝 뒤 조용
}, 180_000)
