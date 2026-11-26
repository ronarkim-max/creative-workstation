/**
 * RUE P1-msg 검토 2차 7 — 실시간 = WAV(형식 있는 시각 메시지까지). 등급: 배포본과 같은 묶음 처리기 글(cw-music)을 가짜 AudioWorklet 전역에서(진짜 libpd wasm)
 * vs renderMusic(WAV 내보내기와 같은 함수). 같은 작품·같은 메시지(실시간 = 'pd-send' {atoms, at: 시작 프레임 + r} · WAV = pdMessages {atoms, at: r})
 * → 같은 PCM(표본까지) · 같은 [s cw_out_…] 사건(프레임 = 시작부터 r · 차례 · 내용).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import { buildMusicWorklet } from './music-worklet-bundle.ts'
import { addTrack } from '../src/model/music-edit.ts'
import { emptyMusic, type MusicSection } from '../src/model/music.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { pdEvReader, type PdEvPack } from '../src/worklets/pd-ev.ts'

const wasm = readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))
let code = ''
beforeAll(async () => { code = await buildMusicWorklet() }, 60_000)
const PATCH = 'obj 10 10 r in;\nobj 10 40 route go;\nobj 10 70 vline~;\nobj 10 100 dac~;\nobj 120 70 s cw_out_g;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nconnect 2 0 3 1;\nconnect 1 0 4 0;\nobj 200 10 r tag;\nobj 200 40 s cw_out_t;\nconnect 5 0 6 0;\n'
function song(): MusicSection {
  let k = 0; const m = addTrack(emptyMusic(), 'bass', (p: string) => `${p}w${++k}`).music
  return { ...m, bpm: 120, bars: 1, master: { ...m.master, limiter: { on: false, ceiling: -1, release: 0.1 } }, tracks: m.tracks.map((t) => ({ ...t, chain: [], pd: { patch: PATCH } })) }
}
const MSGS: { send: string; atoms: (number | string)[]; at: number }[] = [
  { send: 'in', atoms: ['go', 0.5], at: 1000 }, { send: 'tag', atoms: ['symbol', 'a'], at: 1000 }, { send: 'in', atoms: ['go', 0.25], at: 1001 },
  { send: 'tag', atoms: [1, 'two', 3], at: 3333 }, { send: 'in', atoms: ['go', 0.75], at: 3333 }, { send: 'tag', atoms: [], at: 40000 }, { send: 'in', atoms: ['go', 0], at: 60001 },
]

it('실시간 처리기(묶음 cw-music + pd-send atoms·at) = renderMusic WAV(pdMessages): PCM 표본까지 · 사건(프레임·차례·내용) 같음', () => {
  const music = song(), track = music.tracks[0]!.id, frames = 96000
  // 실시간
  const posted: Record<string, unknown>[] = []
  class AWP { port = { postMessage: (x: unknown) => posted.push(x as Record<string, unknown>), onmessage: null as null | ((m: { data: unknown }) => void) } }
  let P: new (o: unknown) => { port: AWP['port']; process(i: unknown, o: Float32Array[][]): boolean } = null!
  const clock = { frame: 0 }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', '__clock', `with (__clock) {\n${code}\n}`)(AWP, (_n: string, c: typeof P) => { P = c }, 48000, { get currentFrame() { return clock.frame } })
  const p = new P({ processorOptions: { epoch: 1 } }), send = (d: Record<string, unknown>) => p.port.onmessage!({ data: { ...d, epoch: 1 } })
  const out = [[new Float32Array(128), new Float32Array(128)]]
  const block = () => { p.process([], out); clock.frame += 128 }
  send({ kind: 'pd-wasm', bytes: wasm })
  for (let i = 0; i < 10; i++) block()
  const F0 = clock.frame + 1280
  send({ kind: 'play', music, fromTick: 0, startFrame: F0, run: 1 })
  for (const m of MSGS) send({ kind: 'pd-send', track, name: m.send, atoms: m.atoms, at: F0 + m.at })
  const RL = new Float32Array(frames), rd = pdEvReader(Infinity)
  while (clock.frame < F0 + frames + 8192) {
    const f = clock.frame; block()
    for (let i = 0; i < 128; i++) { const g = f + i - F0; if (g >= 0 && g < frames) RL[g] = out[0]![0]![i]! }
    for (const r of posted.splice(0)) if (r.kind === 'report' && r.trackOut) { const pk = (r.trackOut as Record<string, Record<string, unknown>>)[track]?.['@ev'] as PdEvPack | undefined; if (pk?.b) { rd.read(pk); send({ kind: 'pd-ev-back', track, buf: pk.b }) } }
  }
  const rtEv = rd.since(null).map((e) => [e.frame - F0, e.name, e.sel, e.atoms])
  // WAV
  setPdModule(new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(wasm))
  const W = renderMusic(music, { sampleRate: 48000, pdMessages: MSGS })
  const wvEv = (W.pdEvents[track] ?? []).map((e) => [e.frame, e.name, e.sel, e.atoms])
  expect(W.latency).toBe(0)
  expect(wvEv).toEqual(rtEv)
  expect(rtEv.map((e) => e[0])).toEqual([1000, 1000, 1001, 3333, 3333, 40000, 60001])
  let diff = 0; for (let i = 0; i < Math.min(frames, W.frames); i++) if (W.L[i] !== RL[i]) diff++
  expect(diff).toBe(0)
  expect(RL[999]).toBe(0); expect(RL[1000]).not.toBe(0); expect(RL[1001]).not.toBe(RL[1000]) // 메시지가 그 표본에서 소리를 바꿈(가짜로 같은 0끼리 비교하지 않음)
}, 120_000)
