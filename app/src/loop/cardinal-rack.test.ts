/**
 * CARDINAL-RACK-01 비교 시험: 우리 랙 모듈 36종을 Rack 엔진 모듈로 다시 만든 wasm 커널(worklets/cardinal-rack.ts)이
 * 예전 JS 커널(worklets/rack-dsp.ts — 비교 기준으로만 남김)과 같은 소리를 내는가. 모듈마다 모든 입력에 신호를 꽂고(종류별 — 게이트·피치·오디오·cv)
 * 모든 출력을 out에 모아 1.2초를 그려 표본마다 비교 + 출력 단자마다 스코프(probe) 비교. 오차 수는 표로 찍어 남긴다(console).
 * 같은 wasm을 128·37·512 블록으로 돌려 바이트까지 같은지도 본다(블록 크기는 호출 묶음일 뿐).
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { rackDef } from '../model/music-rack-defs.ts'
import { addRackModule, connectRack, defaultRack, setLiasseMember, setQmapTarget, type MusicRack } from '../model/music-rack.ts'
import { engineRack } from './music-graph.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { cardinalRackKernel } from '../worklets/cardinal-rack.ts'

const SR = 48000
const WASM = new WebAssembly.Module(readFileSync(new URL('../worklets/cardinal/cardinal-lite.wasm', import.meta.url)))
const TYPES = Object.keys(RACK_IMPLS)

function rackFor(type: string): MusicRack {
  let n = 0
  const id = (p: string) => `${p}${++n}`
  let r = defaultRack(id)
  const find = (t: string) => r.modules.find((m) => m.type === t)!
  const keys = find('keys'), ton = find('ton'), env = find('adsr'), svf = find('svf'), out = find('out')
  let tid = r.modules.find((m) => m.type === type)?.id
  if (!tid) { const a = addRackModule(r, type, id); r = a.rack; tid = a.id }
  const d = rackDef(type)!
  const con = (fm: string, fp: string, tm: string, tp: string) => { const c = connectRack(r, { m: fm, p: fp }, { m: tm, p: tp }, id); if (c.ok) r = c.rack }
  if (type !== 'keys' && type !== 'out') {
    for (const p of d.ins) {
      if (p.kind === 'gate' || p.kind === 'clock') con(keys.id, p.kind === 'clock' ? 'clk' : 'gate', tid, p.id)
      else if (p.kind === 'pitch') con(keys.id, 'vo', tid, p.id)
      else if (p.kind === 'cv') con(env.id, 'env', tid, p.id)
      else con(svf.id, 'lp', tid, p.id)
    }
    for (const p of d.outs) con(tid, p.id, out.id, 'in')
  }
  if (type === 'qmap') { const sp = rackDef('svf')!.params[0]!.id; r = setQmapTarget(r, tid, 1, { m: svf.id, p: sp }); r = setQmapTarget(r, tid, 2, { m: ton.id, p: rackDef('ton')!.params[0]!.id }) }
  if (type === 'liasse') { r = setLiasseMember(r, tid, 1, ton.id); r = setLiasseMember(r, tid, 2, svf.id) }
  if (d.sample) r = { ...r, modules: r.modules.map((m) => (m.id === tid ? { ...m, sample: 'smp' } : m)) }
  return r
}
const SAMPLE = (() => { const len = 24000, a = new Float32Array(len), b = new Float32Array(len); for (let i = 0; i < len; i++) { a[i] = Math.sin(i * 0.031) * 0.8; b[i] = Math.sin(i * 0.017 + 1) * 0.5 } return { rate: SR, ch: [a, b], len } })()

// oxlint-disable-next-line no-explicit-any
function run(k: any, g: any, frames: number, block: number, probe?: { m: number; side: number; port: number }) {
  const r = k.build(g, null, (id: string) => (id === 'smp' ? SAMPLE : null))
  if (probe) k.setProbe(r, probe)
  const L = new Float32Array(frames), R = new Float32Array(frames)
  const ev: [number, () => void][] = [[0, () => { k.noteOn(r, 1, 60, 0.8); k.noteOn(r, 2, 64, 0.6) }], [24000, () => k.noteOff(r, 1)], [33600, () => { k.noteOff(r, 2); k.noteOn(r, 3, 67, 1) }], [48000, () => k.noteOff(r, 3)]]
  const tr = { beat0: 0, dBeat: 2 / SR, bpm: 120, frame0: 0 }
  let e = 0
  for (let f = 0; f < frames;) {
    while (e < ev.length && ev[e]![0] <= f) ev[e++]![1]()
    const next = e < ev.length ? ev[e]![0] : frames
    const n = Math.min(block, frames - f, next - f)
    tr.beat0 = f * tr.dBeat; tr.frame0 = f
    k.process(r, L, R, f, n, tr)
    f += n
  }
  return { L, R, probe: probe ? (k.readProbe(r) as number[]) : [], active: k.active(r) as number, status: k.status ? k.status(r) : 'js' }
}
const maxErr = (a: ArrayLike<number>, b: ArrayLike<number>) => { let m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i]! - b[i]!); if (!(d <= m)) m = d } return m }
const peak = (a: ArrayLike<number>) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]!)); return m }

describe('CARDINAL-RACK-01 우리 모듈 = Rack 엔진 모듈(wasm) · 예전 JS 커널과 비교', () => {
  const js = rackKernel(SR, RACK_IMPLS), cw = cardinalRackKernel(SR, () => WASM)
  const table: string[] = []
  for (const type of TYPES) {
    it(`${type}: 같은 패치 → 같은 소리(출력·단자마다 스코프)`, () => {
      const g = engineRack(rackFor(type))
      const a = run(js, g, 57600, 128), b = run(cw, g, 57600, 128)
      expect(b.status).toBe('ok')
      const e = Math.max(maxErr(a.L, b.L), maxErr(a.R, b.R)), pk = Math.max(peak(a.L), peak(a.R))
      const mi = g.mods.findIndex((m) => m.type === type)
      let pe = 0
      for (let p = 0; p < g.mods[mi]!.nout; p++) { const pa = run(js, g, 12000, 128, { m: mi, side: 1, port: p }), pb = run(cw, g, 12000, 128, { m: mi, side: 1, port: p }); pe = Math.max(pe, maxErr(pa.probe, pb.probe)) }
      expect(b.active).toBe(a.active)
      table.push(`${type.padEnd(8)} peak ${pk.toFixed(3)} · out max err ${e.toExponential(2)} · probe max err ${pe.toExponential(2)}`)
      expect(e).toBeLessThanOrEqual(Math.max(1e-4, pk * 1e-6)) // 차이는 sin·exp 같은 수학 함수의 마지막 자리뿐(wasm libm ↔ V8)
      expect(pe).toBeLessThanOrEqual(1e-3)
    }, 60000)
  }
  it('표', () => { console.log(`CARDINAL-RACK-01 비교(1.2초 · 48kHz · 128 블록)\n${table.join('\n')}`); expect(table.length).toBe(TYPES.length) })
  it('블록 크기(128 · 37 · 512 · 2000)는 소리를 바꾸지 않음 — 같은 wasm 바이트까지', () => {
    const g = engineRack(rackFor('ton'))
    const base = run(cw, g, 30000, 128)
    for (const b of [37, 512, 2000]) { const o = run(cw, g, 30000, b); expect(maxErr(base.L, o.L)).toBe(0); expect(maxErr(base.R, o.R)).toBe(0) }
  })
})
