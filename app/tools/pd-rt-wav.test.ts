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
function song(patch = PATCH): MusicSection {
  let k = 0; const m = addTrack(emptyMusic(), 'bass', (p: string) => `${p}w${++k}`).music
  return { ...m, bpm: 120, bars: 1, master: { ...m.master, limiter: { on: false, ceiling: -1, release: 0.1 } }, tracks: m.tracks.map((t) => ({ ...t, chain: [], pd: { patch } })) }
}
const MSGS: { send: string; atoms: (number | string)[]; at: number }[] = [
  { send: 'tag', atoms: [7.25], at: 900 }, { send: 'tag', atoms: [8], at: 1000 }, // 숫자 메시지 길(수 사건)도(6차)
  { send: 'in', atoms: ['go', 0.5], at: 1000 }, { send: 'tag', atoms: ['symbol', 'a'], at: 1000 }, { send: 'in', atoms: ['go', 0.25], at: 1001 },
  { send: 'tag', atoms: [1, 'two', 3], at: 3333 }, { send: 'in', atoms: ['go', 0.75], at: 3333 }, { send: 'tag', atoms: [], at: 40000 }, { send: 'in', atoms: ['go', 0], at: 60001 },
]

type Msg = { send: string; atoms: (number | string)[]; at: number }
/** 실시간(묶음 cw-music + 'pd-send' atoms·at, 보고마다 칸 돌려줌)과 renderMusic WAV(pdMessages) 둘 다 그림 */
function both(patch: string, msgs: Msg[], frames = 96000) {
  const music = song(patch), track = music.tracks[0]!.id
  const posted: Record<string, unknown>[] = []
  class AWP { port = { postMessage: (x: unknown) => posted.push(x as Record<string, unknown>), onmessage: null as null | ((m: { data: unknown }) => void) } }
  let P: new (o: unknown) => { port: AWP['port']; process(i: unknown, o: Float32Array[][]): boolean } = null!
  const clock = { frame: 0 }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', '__clock', `with (__clock) {\n${code}\n}`)(AWP, (_n: string, c: typeof P) => { P = c }, 48000, { get currentFrame() { return clock.frame } })
  const p = new P({ processorOptions: { epoch: 1 } }), send = (d: Record<string, unknown>) => p.port.onmessage!({ data: { ...d, epoch: 1 } })
  const out = [[new Float32Array(128), new Float32Array(128)]]
  send({ kind: 'pd-wasm', bytes: wasm })
  for (let i = 0; i < 10; i++) { p.process([], out); clock.frame += 128 }
  const F0 = clock.frame + 1280
  send({ kind: 'play', music, fromTick: 0, startFrame: F0, run: 1 })
  for (const m of msgs) send({ kind: 'pd-send', track, name: m.send, atoms: m.atoms, at: F0 + m.at })
  const RL = new Float32Array(frames), RR = new Float32Array(frames), rd = pdEvReader(Infinity)
  let health: Record<string, number> = {}
  while (clock.frame < F0 + frames + 8192) {
    const f = clock.frame; p.process([], out); clock.frame += 128
    for (let i = 0; i < 128; i++) { const g = f + i - F0; if (g >= 0 && g < frames) { RL[g] = out[0]![0]![i]!; RR[g] = out[0]![1]![i]! } }
    for (const r of posted.splice(0)) if (r.kind === 'report') {
      const pk = (r.trackEv as Record<string, PdEvPack | undefined> | undefined)?.[track]
      if (pk?.b) rd.read(pk)
      const h = (r.pdHealth as Record<string, Record<string, number>> | undefined)?.[track]; if (h) health = h
    }
  }
  const rt = { L: RL, R: RR, ev: rd.since(null).map((e) => [e.frame - F0, e.name, e.sel, e.atoms]), drop: rd.st.drop + rd.st.fdrop, msgDrop: health.msgDrop ?? 0 }
  setPdModule(new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(wasm))
  const W = renderMusic(music, { sampleRate: 48000, pdMessages: msgs })
  return { rt, W, track, frames }
}
function same(x: ReturnType<typeof both>) {
  const { rt, W, track, frames } = x
  expect(W.latency).toBe(0); expect(W.frames).toBe(96000); expect(W.L.length).toBe(96000); expect(W.R.length).toBe(96000) // 길이(검토 3차 6 — 1마디 120 BPM)
  expect(frames).toBeLessThanOrEqual(W.frames); expect(rt.L.length).toBe(frames); expect(rt.R.length).toBe(frames)
  expect((W.pdEvents[track] ?? []).map((e) => [e.frame, e.name, e.sel, e.atoms])).toEqual(rt.ev)
  let dl = 0, dr = 0; for (let i = 0; i < frames; i++) { if (W.L[i] !== rt.L[i]) dl++; if (W.R[i] !== rt.R[i]) dr++ }
  expect([dl, dr]).toEqual([0, 0]) // 양 채널(검토 3차 6)
}

it('실시간 처리기(묶음 cw-music + pd-send atoms·at) = renderMusic WAV(pdMessages): PCM 양 채널 표본까지 · 길이 · 사건(프레임·차례·내용) 같음', () => {
  const x = both(PATCH, MSGS)
  same(x)
  expect(x.rt.ev.map((e) => e[0])).toEqual([900, 1000, 1000, 1000, 1001, 3333, 3333, 40000, 60001])
  expect(x.rt.L[999]).toBe(0); expect(x.rt.L[1000]).not.toBe(0); expect(x.rt.L[1001]).not.toBe(x.rt.L[1000]) // 메시지가 그 표본에서 소리를 바꿈
}, 120_000)

it('검토 3차 4 보고 주기: 4096프레임마다 사건 1024개 안이지만 8192프레임 안에는 1800개 — 실시간·WAV 모두 잃지 않고 같은 사건', () => {
  const B = 'obj 10 10 r in;\nobj 10 40 route burst;\nobj 10 70 until;\nobj 10 100 s cw_out_b;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\n'
  const x = both(B, [{ send: 'in', atoms: ['burst', 900], at: 100 }, { send: 'in', atoms: ['burst', 900], at: 5000 }], 16384)
  expect(x.rt.ev.length).toBe(1800); expect(x.rt.drop).toBe(0)
  expect(x.W.pdEvLoss[x.track]!.drop).toBe(0)
  same(x)
}, 120_000)

it('검토 3차 5 WAV 큐: 한 블록에 257개 넘게 몰리면 실시간과 같이 거절하고 그 수를 결과에 · 시각이 NaN인 메시지만 거절(뒤를 막지 않음)', () => {
  const msgs: Msg[] = [{ send: 'in', atoms: ['go', 0.1], at: Number.NaN }, ...Array.from({ length: 300 }, (_, i) => ({ send: 'tag', atoms: [i, 'x'], at: 500 + (i % 3) }))] // list = 진짜 사건(수 사건 보고 상한 밖)
  const x = both(PATCH, msgs, 4096)
  expect(x.W.pdMsgLoss[x.track]).toEqual({ rejected: 300 - 256, badTime: 1 })
  expect(x.rt.msgDrop).toBe(300 - 256) // 실시간도 같은 칸 상한(큐 256)으로 같은 수를 거절
  expect((x.W.pdEvents[x.track] ?? []).length).toBe(256)
  same(x)
}, 120_000)
