/**
 * RUE P1-msg 수용 기준 1(기존 경로 비트 같음)을 다시 돌릴 수 있게: P1-msg 전 wasm(sha256 9b670c73927c4fcf14a5b6ff273bdd7e128d69318f43e59dde391c1b3c4d3179,
 * W1-pd 마지막 판)으로 잰 PCM·trackOut 지문을 고정값으로 둔다. 지금 wasm·커널로 같은 것을 그려 같아야 한다. 등급: 실제 엔진(진짜 libpd wasm, Node).
 * 길: ① WAV(renderMusic — 2마디, 스텝 다섯 · 넷째는 화음 [60,64,67]) ② 커널 직접(1024프레임 47번 · 2048에 켬 · 9216에 끔 · 매번 outputs = 예전 꼴 trackOut).
 * 패치: 기본 8보이스(PD_DEFAULT_PATCH) · Tidewell 작품 Pd 글 · LFO([snapshot~] → [s cw_out_lfo] + osc~ 330).
 * 소리를 일부러 바꾸는 엔진 변경이면 이 값을 다시 잰다(옛 판·새 판 둘 다로 잰 근거와 이유를 커밋에). PD_BITSAME_WASM=<경로>로 다른 wasm을 잴 수 있음(지문만 찍음).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { pdKernel } from '../src/worklets/pd-kernel.ts'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { addTrack, paintSteps } from '../src/model/music-edit.ts'
import { emptyMusic, type MusicSection } from '../src/model/music.ts'
import { PD_DEFAULT_PATCH } from '../src/model/music-pd.ts'
import { renderMusic } from '../src/loop/music-render.ts'

const WASM = process.env.PD_BITSAME_WASM ?? resolve('src/worklets/pd/pd-lite.wasm')
// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(WASM)) as object
const TIDE = readFileSync(resolve('../integrations/artworks/tidewell/pd/tidewell.fudi'), 'ascii')
const LFO = 'obj 10 10 osc~ 1;\nobj 10 40 snapshot~;\nobj 10 70 f;\nobj 10 100 s cw_out_lfo;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 4 0;\nconnect 4 0 5 0;\nconnect 5 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nobj 200 10 osc~ 330;\nobj 200 40 dac~;\nconnect 6 0 7 0;'
const h = (a: Float32Array) => createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16)
function song(patch: string): MusicSection {
  let k = 0; const id = (p: string) => `${p}v${++k}`
  let m = addTrack(emptyMusic(), 'bass', id).music
  m = paintSteps(m, m.tracks[0]!.id, [0, 3, 6, 9, 12], 'on')
  return { ...m, bpm: 120, bars: 2, tracks: m.tracks.map((t) => ({ ...t, chain: [], pd: { patch }, steps: t.steps.map((s, i) => (i === 3 ? { ...s, pitches: [60, 64, 67] } : s)) })) }
}
function wav(patch: string) { setPdModule(mod); const r = renderMusic(song(patch), { sampleRate: 48000 }); return `${h(r.L)} ${h(r.R)} ${r.frames}` }
function kernel(patch: string) {
  const k = pdKernel(48000, () => mod as never), p = k.build({ engine: 'pd', patch }, null), L = new Float32Array(1024), R = new Float32Array(1024), seen: string[] = []
  for (let f = 0; f < 48000; f += 1024) { if (f === 2048) k.noteOn(p, 1, 60, 0.8); if (f === 9216) k.noteOff(p, 1); k.process(p, L, R, 0, 1024, { frame0: f }); seen.push(JSON.stringify(k.outputs(p)), h(L), h(R)) }
  return createHash('sha256').update(seen.join('|')).digest('hex').slice(0, 16)
}
/** 옛 wasm(9b670c73…3179) + 옛 커널(ui-r5 3c 병합 시점 — P1-msg 전 JS)으로 잰 값(11-26 밤, 옛 커널 + 옛 wasm · 새 커널 + 옛 wasm 둘 다 같은 값) */
const BASE: Record<string, { wav: string; kernel: string }> = {
  default: { wav: 'a544837340a46fe9 a544837340a46fe9 192000', kernel: '8f4a11aaf6ce1ed6' },
  tidewell: { wav: '8fd091e47bbcc5ac a15b6bc595f04243 192000', kernel: '418bcce4c5705db0' },
  lfo: { wav: 'f2f9a84ba5e30463 351a8054b2314489 192000', kernel: '68f6dbd4de65e730' },
}
describe('RUE P1-msg 기존 경로 비트 같음(옛 wasm 지문 고정)', () => {
  for (const [name, patch] of [['default', PD_DEFAULT_PATCH], ['tidewell', TIDE], ['lfo', LFO]] as const) it(name, () => {
    const got = { wav: wav(patch), kernel: kernel(patch) }
    if (process.env.PD_BITSAME_WASM) console.log('PD_BITSAME', name, JSON.stringify(got))
    expect(got).toEqual(BASE[name])
  })
})
