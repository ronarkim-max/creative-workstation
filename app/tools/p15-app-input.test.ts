/**
 * RUE P1.5 앱 그래프 소리 → Pd [adc~](원천 '@app') — 등급: 배포본과 같은 묶음 처리기 글(cw-music)을 가짜 AudioWorklet 전역에서(진짜 libpd wasm).
 * 공용 AudioContext에서 그래프 소리 버스가 처리기 입력으로 오는 것을 process(inputs)로 흉내 냄(같은 렌더 묶음의 입력).
 *  ① 입력 임펄스(처리기 시계 F) → Pd [adc~ 1 2] → [dac~] = 정확히 F + 64(표본 수까지) · L/R 따로
 *  ② 입력이 있어도 '@app'을 안 쓰는 작품은 입력 없는 처리기와 PCM 비트 같음(기존 소리 비교군) · 입력 목록이 비거나 undefined여도 같음
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, expect, it } from 'vitest'
import { buildMusicWorklet } from './music-worklet-bundle.ts'
import { song, THRU } from './pd-io-fixture.ts'
import { PD_APP_SOURCE } from '../src/model/music-pd.ts'

const wasm = readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))
let code = ''
beforeAll(async () => { code = await buildMusicWorklet() }, 60_000)

/** 처리기 하나를 띄워 frames만큼 그림. input(f) = 처리기 시계 f의 앱 소리 [L, R](없으면 입력 없음) · mode: 입력 배열 모양 */
function run(music: unknown, frames: number, input: ((f: number) => [number, number]) | null, mode: 'arrays' | 'empty' | 'none' = 'arrays') {
  class AWP { port = { postMessage: () => undefined, onmessage: null as null | ((e: { data: unknown }) => void) } }
  let P: new (o: unknown) => { port: AWP['port']; process(i: unknown, o: Float32Array[][]): boolean } = null!
  const clock = { frame: 0 }
  new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', '__clock', `with (__clock) {\n${code}\n}`)(AWP, (_n: string, c: typeof P) => { P = c }, 48000, { get currentFrame() { return clock.frame } })
  const p = new P({ processorOptions: { epoch: 1 } }), send = (d: Record<string, unknown>) => p.port.onmessage!({ data: { ...d, epoch: 1 } })
  const out = [[new Float32Array(128), new Float32Array(128)]], iL = new Float32Array(128), iR = new Float32Array(128)
  const ins = () => (mode === 'none' ? undefined : mode === 'empty' ? [[]] : [[iL, iR]])
  send({ kind: 'pd-wasm', bytes: wasm })
  for (let i = 0; i < 10; i++) { p.process(ins(), out); clock.frame += 128 }
  const F0 = clock.frame
  send({ kind: 'play', music, fromTick: 0, startFrame: F0, run: 1 })
  const L = new Float32Array(frames), R = new Float32Array(frames)
  while (clock.frame < F0 + frames) {
    const f = clock.frame
    for (let i = 0; i < 128; i++) { const v = input ? input(f + i - F0) : [0, 0]; iL[i] = v[0]; iR[i] = v[1] }
    p.process(ins(), out); clock.frame += 128
    for (let i = 0; i < 128; i++) { const g = f + i - F0; if (g >= 0 && g < frames) { L[g] = out[0]![0]![i]!; R[g] = out[0]![1]![i]! } }
  }
  return { L, R }
}
const nz = (a: Float32Array) => { const o: [number, number][] = []; for (let i = 0; i < a.length; i++) if (a[i] !== 0) o.push([i, +a[i]!.toFixed(6)]); return o }

it('① 앱 그래프 소리 임펄스 → Pd [adc~] → [dac~] = 정확히 +64 · L/R 따로(원천 @app ch 0·1)', () => {
  const m = song([{ id: 'd', pd: { patch: THRU, ins: [{ track: PD_APP_SOURCE, ch: 0 }, { track: PD_APP_SOURCE, ch: 1 }] } }])
  const r = run(m, 24000, (f) => [f === 5000 ? 1 : 0, f === 9001 ? 0.5 : 0])
  expect(nz(r.L)).toEqual([[5064, 1]]); expect(nz(r.R)).toEqual([[9065, 0.5]])
}, 120_000)

it('② 기존 소리 비교군: @app을 안 쓰는 작품은 입력이 들어와도 · 목록이 비어도 · 입력이 없어도 PCM 비트 같음', () => {
  const SIG = 'obj 10 10 osc~ 330;\nobj 10 40 *~ 0.2;\nobj 10 70 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n'
  const m = song([{ id: 's', pd: { patch: SIG } }, { id: 'd', pd: { patch: THRU, ins: [{ track: 's', ch: 0 }, { track: 's', ch: 1 }] } }])
  const noise = (f: number): [number, number] => [Math.sin(f * 0.37), Math.cos(f * 0.11)]
  const a = run(m, 24000, noise, 'arrays'), b = run(m, 24000, null, 'empty'), c = run(m, 24000, null, 'none')
  expect(nz(a.L).length).toBeGreaterThan(20000)
  for (const x of [b, c]) { expect(Buffer.compare(Buffer.from(x.L.buffer), Buffer.from(a.L.buffer))).toBe(0); expect(Buffer.compare(Buffer.from(x.R.buffer), Buffer.from(a.R.buffer))).toBe(0) }
}, 120_000)

it('③ 입력이 안 이어진 처리기(목록 빔)에서 @app은 조용함(0 — 지어내지 않음)', () => {
  const m = song([{ id: 'd', pd: { patch: THRU, ins: [{ track: PD_APP_SOURCE, ch: 0 }] } }])
  expect(nz(run(m, 8192, null, 'empty').L)).toEqual([])
}, 120_000)
