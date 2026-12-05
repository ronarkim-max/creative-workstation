/**
 * PD-LITE-01 시험(등급: unit — 진짜 wasm 빌드 결과(app/src/worklets/pd/pd-lite.wasm)를 Node에서 돌림, 오디오 장치 없음).
 * (a) wasm 엔진: Pd MCP가 보내는 꼴의 FUDI로 지은 사인 → RMS·주파수가 계산값 · 같은 패치를 블록 64·4096으로 그려 바이트가 같음
 *     · 네이티브(gcc, engine/puredata-lite/build.sh native) 기준 WAV가 있으면(CW_PD_NATIVE_WAV) 차이 상한
 * (b) 구조: pde_graph가 상자·연결·못 만든 상자(ok 0)를 정직하게 · graphToFudi로 다시 지으면 같은 구조·같은 소리(되돌리기·저장의 바탕)
 * (c) 앱 길: Pd 트랙 → renderMusic(실시간 처리기와 같은 MusicPlayer·커널)이 블록 64·128·256·512에서 같고 놓침 0 · 음 켜기 = 목표 프레임 · 모듈 전엔 조용
 * (d) 연결 재료: [r 이름]에 수(pde_float) → 소리가 바뀜 · [s cw_out_…] → outputs로 앱에 옴
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdEngine, pdKernel } from '../src/worklets/pd-kernel.ts'
import { setPdModule } from '../src/worklets/pd-module.ts'
import { addTrack, paintSteps } from '../src/model/music-edit.ts'
import { emptyMusic, musicProblems } from '../src/model/music.ts'
import { PD_DEFAULT_PATCH, fudiStatements, graphToFudi, pdProblems, type PdGraph } from '../src/model/music-pd.ts'
import { renderMusic } from '../src/loop/music-render.ts'
import { MusicPlayer } from '../src/loop/music-player.ts'
import { musicDsp } from '../src/worklets/music-dsp.ts'
import { withPd } from '../src/worklets/pd-kernel.ts'
import { cardinalKernel, withCardinal } from '../src/worklets/cardinal-kernel.ts'
import { cardinalRackKernel } from '../src/worklets/cardinal-rack.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve('src/worklets/pd/pd-lite.wasm'))) as object
const fnv = (x: Float32Array) => { let h = 1469598103934665603n; const M = (1n << 64n) - 1n; for (const v of new Uint8Array(x.buffer, x.byteOffset, x.byteLength)) { h ^= BigInt(v); h = (h * 1099511628211n) & M } return h.toString(16).padStart(16, '0') }
const SINE = 'obj 10 10 osc~ 440;\nobj 10 40 *~ 0.1;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\nobj 120 10 r freq;\nconnect 3 0 0 0;\nobj 200 10 nosuchobject~ 3;\nobj 120 120 env~ 4096;\nconnect 1 0 5 0;\nobj 120 150 s cw_out_level;\nconnect 5 0 6 0;\n'

function draw(text: string, frames: number, block: number) {
  const e = pdEngine(mod, 48000)
  expect(e.ok).toBe(true)
  e.fudi(text); e.fudi('__dsp 1;')
  const L = new Float32Array(frames), R = new Float32Array(frames)
  for (let f = 0; f < frames; f += block) { const v = e.render(block); for (let i = 0; i < block; i++) { L[f + i] = v[i * 2]!; R[f + i] = v[i * 2 + 1]! } }
  return { e, L, R }
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length)
const upCross = (x: Float32Array) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1]! < 0 && x[i]! >= 0) n++; return n }

describe('PD-LITE-01 앱 안 Pure Data(libpd wasm)', () => {
  it('FUDI로 지은 사인: RMS 0.1/√2 · 440Hz · 좌우 같음 · 블록 64와 4096 바이트 같음 · (있으면) 네이티브 기준과 같음', () => {
    const a = draw(SINE, 48000, 64), b = draw(SINE, 48000, 4096)
    expect(rms(a.L)).toBeCloseTo(0.1 / Math.SQRT2, 4)
    expect(upCross(a.L)).toBe(440)
    expect(fnv(a.L)).toBe(fnv(a.R))
    expect(fnv(a.L)).toBe(fnv(b.L))
    const nf = process.env.CW_PD_NATIVE_WAV
    if (nf) { // engine/puredata-lite/build-native/pd-host test/sine.fudi 1 <wav>
      const n = new Float32Array(readFileSync(nf).buffer.slice(44)); let max = 0
      for (let i = 0; i < a.L.length; i++) max = Math.max(max, Math.abs(n[i * 2]! - a.L[i]!))
      expect(max).toBeLessThan(1e-6)
    }
  })
  it('구조: 상자·연결·못 만든 상자(ok 0)를 그대로 읽고 · graphToFudi로 다시 지으면 같은 구조·같은 소리', () => {
    const { e, L } = draw(SINE, 9600, 64)
    const g = JSON.parse(e.graph()) as PdGraph
    expect(g.dsp).toBe(1)
    expect(g.objects.map((o) => o.text)).toEqual(['osc~ 440', '*~ 0.1', 'dac~', 'r freq', 'nosuchobject~ 3', 'env~ 4096', 's cw_out_level'])
    expect(g.objects[4]!.ok).toBe(0); expect(g.objects.filter((o) => o.ok === 1).length).toBe(6)
    expect(g.connections).toHaveLength(6)
    expect(e.log()).toMatch(/couldn't create/)
    const again = graphToFudi(g)
    expect(pdProblems({ patch: again }, 'p')).toEqual([])
    const r = draw(again, 9600, 64)
    expect(JSON.parse(r.e.graph())).toEqual(g)
    expect(fnv(r.L)).toBe(fnv(L))
  })
  it('메시지 상자의 ; , $1 이 구조 → FUDI → 다시 짓기에서 살아남음(탈출 글)', () => {
    const t = 'msg 10 10 \\; cw_x 3 \\, 4;\nmsg 10 40 \\$1 15;\nobj 10 70 r cw_x;\n'
    const { e } = draw(t, 64, 64)
    const g = JSON.parse(e.graph()) as PdGraph
    expect(g.objects.map((o) => o.text)).toEqual(['\\; cw_x 3 \\, 4', '\\$1 15', 'r cw_x'])
    const r = draw(graphToFudi(g), 64, 64)
    expect(JSON.parse(r.e.graph())).toEqual(g)
  })
  it('연결 재료: [r freq]에 수 → 주파수 바뀜 · [s cw_out_level] → 앱에 dB 값', () => {
    const pk = pdKernel(48000, () => mod)
    const p = pk.build({ engine: 'pd', patch: SINE }, null)
    expect(pk.status(p)).toBe('ok')
    expect(pk.message(p, { send: 'freq', v: 220 })).toBe(true)
    const L = new Float32Array(48000), R = new Float32Array(48000); pk.process(p, L, R, 0, 48000)
    expect(upCross(L.subarray(4800))).toBeGreaterThanOrEqual(197); expect(upCross(L.subarray(4800))).toBeLessThanOrEqual(199) // 0.9초 × 220
    const o = pk.outputs(p)!
    expect(o.cw_out_level).toBeCloseTo(100 + 20 * Math.log10(0.1 / Math.SQRT2), 0) // env~ = dB(100 = 1.0)
    expect(pk.message(p, { send: 'freq', v: Number.NaN })).toBe(false)
  })
  it('커널: 같은 패치면 이어 씀 · 이어 붙인 패치는 나머지만(같은 Pd) · 다른 패치도 같은 Pd에서 다시 짓기(FX-09) · 블록 크기와 상관없이 같은 표본', () => {
    const pk = pdKernel(48000, () => mod)
    const a = pk.build({ engine: 'pd', patch: SINE }, null)
    expect(pk.build({ engine: 'pd', patch: SINE }, a)).toBe(a)
    const ext = pk.build({ engine: 'pd', patch: SINE + 'obj 300 10 osc~ 3;\n' }, a)
    expect(ext.eng).toBe(a.eng)
    expect(JSON.parse(ext.eng!.graph()).objects).toHaveLength(8)
    // W1 FX-09: 다른 패치는 새 Pd가 아니라 같은 Pd에서 줄이고 → 지우고 짓고 → 키움(새 wasm 인스턴스 없음 · pd-voices.test.ts가 소리까지 봄)
    const fresh = pk.build({ engine: 'pd', patch: 'obj 10 10 osc~ 100;\n' }, a)
    expect(fresh.eng).toBe(a.eng)
    pk.process(fresh, new Float32Array(512), new Float32Array(512), 0, 512)
    expect(JSON.parse(fresh.eng!.graph()).objects.map((o: { text: string }) => o.text)).toEqual(['osc~ 100'])
    const k1 = pdKernel(48000, () => mod), k2 = pdKernel(48000, () => mod)
    const p1 = k1.build({ engine: 'pd', patch: SINE }, null), p2 = k2.build({ engine: 'pd', patch: SINE }, null)
    const A = new Float32Array(4000), B = new Float32Array(4000), Z = new Float32Array(4000)
    k1.process(p1, A, Z, 0, 4000)
    for (let o = 0; o < 4000;) { const n = Math.min(37, 4000 - o); k2.process(p2, B, Z, o, n); o += n } // 37프레임씩(64와 안 맞음)
    expect(fnv(A)).toBe(fnv(B))
  })
  it('앱 길: Pd 트랙 → WAV(실시간과 같은 MusicPlayer·커널)가 블록 64·128·256·512에서 같고 놓침 0 · 음 켜기 = 목표 프레임 · 모듈 전엔 조용', () => {
    let k = 0; const id = (p: string) => `${p}p${++k}`
    let m = addTrack(emptyMusic(), 'bass', id).music
    const t = m.tracks[0]!
    m = paintSteps(m, t.id, [0, 4, 8, 12], 'on')
    m = { ...m, tracks: m.tracks.map((x) => ({ ...x, pd: { patch: PD_DEFAULT_PATCH } })) }
    expect(pdProblems(m.tracks[0]!.pd, 'p')).toEqual([])
    expect(musicProblems(m)).toEqual([])
    setPdModule(null)
    expect(renderMusic(m, { sampleRate: 48000 }).peak).toBe(0)
    setPdModule(mod)
    const a = renderMusic(m, { sampleRate: 48000, block: 128 })
    expect(a.stats.missed).toBe(0); expect(a.applied.length).toBe(4)
    for (const x of a.applied) expect(x.actual).toBe(x.target)
    for (const block of [64, 256, 512]) { const b = renderMusic(m, { sampleRate: 48000, block }); expect(fnv(b.L), `block ${block}`).toBe(fnv(a.L)); expect(fnv(b.R)).toBe(fnv(a.R)); expect(b.applied).toEqual(a.applied) }
    expect(a.peak).toBeGreaterThan(0.05)
    const off = renderMusic({ ...m, tracks: m.tracks.map(({ pd: _p, ...x }) => x) }, { sampleRate: 48000 })
    expect(fnv(off.L)).not.toBe(fnv(a.L))
    setPdModule(null)
  })
  it('작품 검사: 모르는 명령·__send·ASCII 밖 글·connect 모양을 거절 · 문장 나누기는 \\; 를 지킴', () => {
    expect(pdProblems({ patch: '__send x 1;' }, 'p').length).toBe(1)
    expect(pdProblems({ patch: 'obj 1 2 osc~ 가;' }, 'p').some((s) => s.includes('ASCII'))).toBe(true)
    expect(pdProblems({ patch: 'connect 1 2 x 0;' }, 'p').length).toBe(1)
    expect(pdProblems({ patch: 'obj a b osc~;' }, 'p').length).toBe(1)
    expect(pdProblems({ patch: 'x', extra: 1 }, 'p').some((s) => s.includes('모르는 칸'))).toBe(true)
    expect(fudiStatements('msg 1 2 \\; a 1;obj 1 2 b;')).toEqual(['msg 1 2 \\; a 1', 'obj 1 2 b'])
  })
  it('ART-TIDEWELL-01 결함 고침: 월드 시계([r cw_beat]·cw_time·cw_bpm·cw_play)가 WAV 렌더에서도 블록마다 Pd에 감(예전: 메인 스레드만 보내 WAV에는 안 감 → 시간 따라 바뀌는 패치가 조용) · 정지하면 cw_play 0 · pdSends로 바깥 값([r cw_area])도', () => {
    let k = 0; const id = (p: string) => `${p}c${++k}`
    let m = addTrack(emptyMusic(), 'bass', id).music
    // 주파수 = 200 + 100 × 박(cw_beat) · 크기 = cw_play × (1 + cw_area) × 0.1 — 시계가 안 오면 주파수 0(조용)
    const patch = ['obj 10 10 r cw_beat', 'obj 10 40 expr 200+100*\\$f1', 'obj 10 70 osc~', 'obj 10 100 *~', 'obj 10 130 dac~', 'obj 100 10 r cw_play', 'obj 160 10 r cw_area', 'obj 100 40 expr \\$f1*(1+\\$f2)*0.1', 'obj 200 40 r cw_area',
      'connect 0 0 1 0', 'connect 1 0 2 0', 'connect 2 0 3 0', 'connect 3 0 4 0', 'connect 3 0 4 1', 'connect 5 0 7 0', 'connect 6 0 7 1', 'connect 7 0 3 1'].map((x) => `${x};`).join('\n')
    m = { ...m, bpm: 120, bars: 2, tracks: m.tracks.map((t) => ({ ...t, pd: { patch } })) }
    expect(pdProblems(m.tracks[0]!.pd, 'p')).toEqual([])
    setPdModule(mod)
    const r = renderMusic(m, { sampleRate: 48000 })
    const tail = r.L.subarray(r.frames - 24000), head = r.L.subarray(2400, 26400) // 마지막 0.5초(박 7.5~8) · 처음 0.05~0.55초
    expect(upCross(head)).toBeGreaterThan(95); expect(upCross(head)).toBeLessThan(140) // 200 + 100×(0.1..1.1)Hz × 0.5초
    expect(upCross(tail)).toBeGreaterThan(470); expect(upCross(tail)).toBeLessThan(510) // 200 + 100×(7.5..8)Hz × 0.5초 ≈ 488
    const base = rms(tail); expect(base).toBeGreaterThan(0.01) // cw_play 1이 옴(마스터 −6 dB 뒤)
    const a = renderMusic(m, { sampleRate: 48000, pdSends: () => ({ cw_area: 1 }) })
    expect(rms(a.L.subarray(a.frames - 24000)) / base).toBeCloseTo(2, 2) // 바깥 값(1 + cw_area)이 WAV에도 들어감
    // 정지: 재생기가 Pd 트랙에 cw_play 0
    const sent: [string, unknown][] = []
    const player = new MusicPlayer(48000, () => { const d = musicDsp(48000, 0, (rr: number) => withPd(withCardinal(cardinalRackKernel(rr, () => null), cardinalKernel(rr, () => null)), pdKernel(rr, () => mod))); const orig = d.rackMessage; d.rackMessage = (t: string, x: unknown) => { sent.push([t, x]); return orig(t, x) }; return d })
    player.play(m, 0, 0)
    const L = new Float32Array(128), R = new Float32Array(128); player.process(L, R, 128, 0)
    expect(sent.slice(0, 4).map(([, x]) => (x as { send: string }).send)).toEqual(['cw_time', 'cw_beat', 'cw_bpm', 'cw_play'])
    sent.length = 0; player.stop()
    expect(sent).toEqual([[m.tracks[0]!.id, { send: 'cw_play', v: 0 }]])
    setPdModule(null)
  })
  it('ART-TIDEWELL-01 고리 5 결함 고침: 월드 타임라인 레인이 Pd [r 이름]을 움직임 — 재생기가 블록마다(실시간과 WAV가 같은 길) · 레인이 없으면(고치기 전과 같은 꼴) 값이 안 감', () => {
    let k = 0; const id = (p: string) => `${p}l${++k}`
    let m = addTrack(emptyMusic(), 'bass', id).music
    // 크기 = cw_play × cw_level → sig~ → dac~(직류) — 레인 값이 그대로 소리 세기
    const patch = ['obj 10 10 r cw_level', 'obj 10 40 r cw_play', 'obj 10 70 expr $f1*$f2', 'obj 10 100 sig~', 'obj 10 130 dac~', 'connect 0 0 2 0', 'connect 1 0 2 1', 'connect 2 0 3 0', 'connect 3 0 4 0', 'connect 3 0 4 1']
      .map((x) => `${x.replace('$', '\\$')};`).join('\n')
    m = { ...m, bpm: 120, bars: 2, master: { ...m.master, limiter: { on: false, ceiling: -1, release: 0.1 } }, tracks: m.tracks.map((t) => ({ ...t, chain: [], pd: { patch } })) }
    expect(pdProblems(m.tracks[0]!.pd, 'p')).toEqual([])
    setPdModule(mod)
    const tid = m.tracks[0]!.id
    const mean = (x: Float32Array) => { let s = 0; for (const v of x) s += v; return s / x.length }
    // 레인 없음(고치기 전 모양): cw_level을 아무도 안 보냄 → 조용
    const none = renderMusic(m, { sampleRate: 48000 })
    expect(Math.abs(mean(none.L.subarray(none.frames - 4800)))).toBeLessThan(1e-4)
    // 레인: 박 0 → 0.2 · 박 8 → 1(직선) — 2마디 = 8박
    const lanes = [{ track: tid, name: 'cw_level', min: 0, max: 1, points: [{ beat: 0, value: 0.2, curve: 'linear' as const }, { beat: 8, value: 1, curve: 'linear' as const }] }]
    const r = renderMusic({ ...m, pdLanes: lanes }, { sampleRate: 48000 })
    const at = (beat: number) => mean(r.L.subarray(Math.round(beat * 24000) - 1200, Math.round(beat * 24000) + 1200)) // 120 BPM = 0.5초/박
    const a2 = at(2), a6 = at(6)
    expect(a2).toBeGreaterThan(0.01)
    expect(a6 / a2).toBeCloseTo(0.8 / 0.4, 1) // 레인 값 0.4(박 2) → 0.8(박 6)의 비가 그대로(같은 이득)
    // 다른 트랙을 겨눈 레인은 이 트랙에 안 감
    const other = renderMusic({ ...m, pdLanes: [{ ...lanes[0]!, track: 'no-such' }] }, { sampleRate: 48000 })
    expect(Math.abs(mean(other.L.subarray(other.frames - 4800)))).toBeLessThan(1e-4)
    setPdModule(null)
  })
})
