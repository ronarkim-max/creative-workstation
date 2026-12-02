/**
 * RUE P1-io 실시간 = WAV(같은 커널): 배포본과 같은 묶음 처리기 글(cw-music)을 가짜 AudioWorklet 전역에서(진짜 libpd wasm · 128프레임 블록)
 * vs renderMusic(WAV 내보내기와 같은 함수). 트랙 소리 → Pd [adc~] · 다채널 [dac~ 3 4] → 다른 Pd · 효과 줄(VCA) · 자기 되먹임이 한 작품에 다 있음.
 * 재생 시작 프레임(F0 = 작품 프레임 0의 처리기 시계)을 64 격자에 맞춘 곳(2560)과 어긋난 곳(2560 + 37 · + 100 — 검토 1차 D5)에 둬서 같은지 봄.
 * 입력 블록은 엔진 절대 프레임(실시간 = 처리기 시계 · WAV = 0부터) 64 격자라 F0가 어긋나면 두 쪽 격자 위상이 다를 수 있다 — 그래도 PCM이 같아야 함(작품 시각 기준 결과).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import { buildMusicWorklet } from './music-worklet-bundle.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { song, THRU } from './pd-io-fixture.ts'

const wasm = readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))
let code = ''
beforeAll(async () => { code = await buildMusicWorklet() }, 60_000)

const SRC4 = 'obj 10 10 r imp;\nobj 10 40 vline~;\nobj 100 10 r imp2;\nobj 100 40 vline~;\nobj 10 70 dac~ 1 2 3 4;\nconnect 0 0 1 0;\nconnect 2 0 3 0;\nconnect 1 0 4 0;\nconnect 1 0 4 2;\nconnect 3 0 4 1;\nconnect 3 0 4 3;\n' // 자유 발진기 없음: 실시간 Pd는 재생 전부터 돌아 [osc~] 위상이 WAV와 다름(원래 그렇다 — pd-rt-wav도 메시지로만 소리)
const FB = 'obj 10 10 adc~ 1 2 3;\nobj 10 40 *~ 0.5;\nobj 10 70 dac~ 1 2;\nconnect 0 0 2 0;\nconnect 0 1 2 1;\nconnect 0 2 1 0;\nconnect 1 0 2 0;\n'
const music = () => song([
  { id: 'fb', pd: { patch: FB, ins: [{ track: 'src', ch: 2 }, { track: 'src', ch: 3 }, { track: 'fb', ch: 0 }] } }, // 받는 쪽이 앞 · 자기 L을 ×0.5로 되먹임
  { id: 'src', pd: { patch: SRC4, outs: 4, fx: true }, chain: [{ id: 'v', type: 'vca', bypass: false, params: { level: 0.7, slew: 0 } } as never] },
  { id: 'th', pd: { patch: THRU, ins: [{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }] }, gain: -6 }, // 효과 줄 뒤 L·R
])
const MSGS = [[1000, 'imp', 1], [1001, 'imp', 0], [3333, 'imp2', 1], [3334, 'imp2', 0], [40000, 'imp', 1], [40001, 'imp', 0]] as const

for (const off of [0, 37, 100]) it(`실시간 처리기(묶음 cw-music, 128 블록 · 재생 시작 F0 = 2560 + ${off}) = renderMusic WAV — Pd 입력·다채널·효과 줄·되먹임 한 작품, PCM 양 채널 표본까지`, () => {
  const m = music(), frames = 96000
  const posted: unknown[] = []
  class AWP { port = { postMessage: (x: unknown) => posted.push(x), onmessage: null as null | ((e: { data: unknown }) => void) } }
  let P: new (o: unknown) => { port: AWP['port']; process(i: unknown, o: Float32Array[][]): boolean } = null!
  const clock = { frame: 0 }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', '__clock', `with (__clock) {\n${code}\n}`)(AWP, (_n: string, c: typeof P) => { P = c }, 48000, { get currentFrame() { return clock.frame } })
  const p = new P({ processorOptions: { epoch: 1 } }), send = (d: Record<string, unknown>) => p.port.onmessage!({ data: { ...d, epoch: 1 } })
  const out = [[new Float32Array(128), new Float32Array(128)]]
  send({ kind: 'pd-wasm', bytes: wasm })
  for (let i = 0; i < 10; i++) { p.process([], out); clock.frame += 128 }
  const F0 = clock.frame + 1280 + off // 처리기 시계 2560(+off) = 작품 프레임 0
  send({ kind: 'play', music: m, fromTick: 0, startFrame: F0, run: 1 })
  for (const [at, name, v] of MSGS) send({ kind: 'pd-send', track: 'src', name, atoms: [v], at: F0 + at })
  const RL = new Float32Array(frames), RR = new Float32Array(frames)
  while (clock.frame < F0 + frames) {
    const f = clock.frame; p.process([], out); clock.frame += 128
    for (let i = 0; i < 128; i++) { const g = f + i - F0; if (g >= 0 && g < frames) { RL[g] = out[0]![0]![i]!; RR[g] = out[0]![1]![i]! } }
    posted.length = 0
  }
  setPdModule(new (globalThis as unknown as { WebAssembly: { Module: new (b: Uint8Array) => object } }).WebAssembly.Module(wasm))
  const W = renderMusic(m, { sampleRate: 48000, pdMessages: MSGS.map(([at, send, v]) => ({ track: 'src', send, atoms: [v], at })) })
  let dl = 0, dr = 0; for (let i = 0; i < frames; i++) { if (W.L[i] !== RL[i]) dl++; if (W.R[i] !== RR[i]) dr++ }
  expect([dl, dr]).toEqual([0, 0])
  // 뜻도 확인: fb 트랙 R = [adc~ 2] = src [dac~ 4] — 3333 임펄스가 3397에(+64) 그대로(×1 · 음량 0 dB · 마스터 0 dB)
  // 뜻: R = src R(imp2 ×0.7 VCA) 3333 + th(src R 효과 뒤 → +64, −6 dB) 3397 + fb([adc~ 2] = src [dac~ 4] → +64) 3397
  if (off) return // 아래 값 확인은 맞춘 판에서만(어긋난 판은 위 비트 같음이 주장)
  expect([RR[3333], RR[3334]]).toEqual([Math.fround(0.7), 0]); expect(RR[3397]).toBeCloseTo(1 + 0.7 * Math.pow(10, -6 / 20), 5)
}, 120_000)
