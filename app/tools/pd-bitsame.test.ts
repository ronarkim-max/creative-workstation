/**
 * RUE P1-msg 수용 기준 1(기존 경로 비트 같음)을 다시 돌릴 수 있게: P1-msg 전 wasm(sha256 9b670c73927c4fcf14a5b6ff273bdd7e128d69318f43e59dde391c1b3c4d3179,
 * W1-pd 마지막 판)으로 잰 PCM·trackOut 지문을 고정값으로 둔다. 지금 wasm·커널로 같은 것을 그려 같아야 한다. 등급: 실제 엔진(진짜 libpd wasm, Node).
 * 길: ① WAV(renderMusic — 2마디, 스텝 다섯 · 넷째는 화음 [60,64,67]) ② 커널 직접(1024프레임 47번 · 2048에 켬 · 9216에 끔 · 매번 outputs = 예전 꼴 trackOut).
 * 패치: 기본 8보이스(PD_DEFAULT_PATCH) · Tidewell 작품 Pd 글 · LFO([snapshot~] → [f] → [s cw_out_lfo] + osc~ 330) · SNAP([snapshot~] → [s] 바로).
 * ③ 미리 보낸 음(tr.ahead → pde_at 오프셋 예약 · cw_note 보이스 + cw_pitch·cw_vel·cw_gate): 기본 패치.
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
// [snapshot~] → [s cw_out_s] 바로 잇기(listhook 수 하나짜리 list 길 — PD-SNAP-01) + 소리
const SNAP = 'obj 10 10 osc~ 3;\nobj 10 40 snapshot~;\nobj 10 100 s cw_out_s;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 3 0;\nconnect 3 0 4 0;\nconnect 4 0 1 0;\nconnect 1 0 2 0;\nobj 200 10 osc~ 110;\nobj 200 40 dac~;\nconnect 5 0 6 0;'
const LFO = 'obj 10 10 osc~ 1;\nobj 10 40 snapshot~;\nobj 10 70 f;\nobj 10 100 s cw_out_lfo;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 4 0;\nconnect 4 0 5 0;\nconnect 5 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nobj 200 10 osc~ 330;\nobj 200 40 dac~;\nconnect 6 0 7 0;'
const h = (a: Float32Array) => createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16)
function song(patch: string): MusicSection {
  let k = 0; const id = (p: string) => `${p}v${++k}`
  let m = addTrack(emptyMusic(), 'bass', id).music
  m = paintSteps(m, m.tracks[0]!.id, [0, 3, 6, 9, 12], 'on')
  return { ...m, bpm: 120, bars: 2, tracks: m.tracks.map((t) => ({ ...t, chain: [], pd: { patch }, steps: t.steps.map((s, i) => (i === 3 ? { ...s, pitches: [60, 64, 67] } : s)) })) }
}
function wav(patch: string) { setPdModule(mod); const r = renderMusic(song(patch), { sampleRate: 48000 }); return `${h(r.L)} ${h(r.R)} ${r.frames}` }
/** 커널 직접: 1024프레임 47번 · 2048에 켬 · 9216에 끔(바로 — cw_pitch·cw_vel·cw_gate·cw_note) · 매번 outputs(trackOut 꼴) · 사건 수(새 판만 — 옛 판은 사건 길 없음) */
function kernel(patch: string) {
  const k = pdKernel(48000, () => mod as never), p = k.build({ engine: 'pd', patch }, null), L = new Float32Array(1024), R = new Float32Array(1024), seen: string[] = []
  let events = 0
  const kk = k as unknown as { events?: (p: unknown) => { n: number; b: Float64Array } | null; message: (p: unknown, m: unknown) => boolean }
  const drain = () => { const pk = kk.events?.(p); if (pk) { for (let i = 0; i < pk.n; i += 6 + 2 * pk.b[i + 4]!) events++; kk.message(p, { evBack: pk.b }) } }
  for (let f = 0; f < 48000; f += 1024) { if (f === 2048) k.noteOn(p, 1, 60, 0.8); if (f === 9216) k.noteOff(p, 1); k.process(p, L, R, 0, 1024, { frame0: f }); seen.push(JSON.stringify(k.outputs(p)), h(L), h(R)); drain() }
  const can = !!kk.events && ((p as unknown as { eng?: { M?: { evCap(): number } } }).eng?.M?.evCap() ?? 0) > 0 // 사건 길이 있는 판(새 커널 + 새 wasm)만 사건 수를 봄(2차 1 — 옛 wasm은 PCM만)
  return { hash: createHash('sha256').update(seen.join('|')).digest('hex').slice(0, 16), events: can ? events : -1 }
}
/** 커널 직접 · 미리 보낸 음(music-dsp가 하는 그대로 tr.ahead — 블록 안 오프셋으로 pde_at 예약): 화음 켬 2050·2050·2101, 끔 9300·9300·9301 — 128프레임 호출 */
function ahead(patch: string) {
  const k = pdKernel(48000, () => mod as never), p = k.build({ engine: 'pd', patch }, null), L = new Float32Array(128), R = new Float32Array(128), seen: string[] = []
  const notes: [number, number, number, number, number][] = [[3, 2050, 1, 60, 0.8], [3, 2050, 2, 64, 0.7], [3, 2101, 3, 67, 0.6], [0, 9300, 1, 60, 0], [0, 9300, 2, 64, 0], [0, 9301, 3, 67, 0]]
  let late = 0
  const ah = (from: number, to: number, visit: (k: number, f: number, id: number, pitch: number, vel: number) => boolean) => { for (const [kd, f, id, pi, v] of notes) if (f >= from && f < to && !visit(kd, f, id, pi, v)) late++ }
  for (let f = 0; f < 24000; f += 128) { k.process(p, L, R, 0, 128, { frame0: f, ahead: ah } as never); seen.push(h(L), h(R)); if ((f & 4095) === 3968) seen.push(JSON.stringify(k.outputs(p))) }
  return { hash: createHash('sha256').update(seen.join('|')).digest('hex').slice(0, 16), late }
}
/** 옛 wasm(9b670c73…3179) + 옛 커널(ui-r5 — P1-msg 전 JS)으로 잰 값(11-26 밤). 사건 수(events)만 새 판으로 잰 값(옛 판엔 사건 길 없음 — 부작용이 늘거나 줄면 잡힘) */
const BASE: Record<string, { wav: string; kernel: string; ahead?: string }> = {
  default: { wav: 'a544837340a46fe9 a544837340a46fe9 192000', kernel: '8f4a11aaf6ce1ed6', ahead: '7795cb3fa355e8e3' },
  tidewell: { wav: '8fd091e47bbcc5ac a15b6bc595f04243 192000', kernel: '418bcce4c5705db0' },
  lfo: { wav: 'f2f9a84ba5e30463 351a8054b2314489 192000', kernel: '68f6dbd4de65e730' },
  snap: { wav: 'f087bd364b6dbeb7 351a8054b2314489 192000', kernel: 'b3311bf5e6c1e1bf' },
}
const EVENTS: Record<string, number> = { default: 0, tidewell: 0, lfo: 94, snap: 94 }
describe('RUE P1-msg 기존 경로 비트 같음(옛 wasm·옛 커널 지문 고정)', () => {
  for (const [name, patch] of [['default', PD_DEFAULT_PATCH], ['tidewell', TIDE], ['lfo', LFO], ['snap', SNAP]] as const) it(name, () => {
    const kr = kernel(patch), got: { wav: string; kernel: string; ahead?: string } = { wav: wav(patch), kernel: kr.hash }
    if (BASE[name]!.ahead !== undefined) { const a = ahead(patch); expect(a.late).toBe(0); got.ahead = a.hash }
    if (process.env.PD_BITSAME_WASM) console.log('PD_BITSAME', name, JSON.stringify(got), 'events', kr.events)
    expect(got).toEqual(BASE[name])
    if (kr.events >= 0) expect(kr.events).toBe(EVENTS[name]) // 새 판: 사건 칸 부작용(수 사건 수)
  })
})
