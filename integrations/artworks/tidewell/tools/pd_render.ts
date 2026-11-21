/**
 * ART-TIDEWELL-01: tidewell.fudi를 진짜 앱 안 Pd(libpd wasm — app/src/worklets/pd/pd-lite.wasm)로 오프라인 렌더(패치 단독 — 앱 믹서 없음).
 * 블록(128프레임)마다 월드 시계 [r cw_time] [r cw_beat] [r cw_bpm] [r cw_play] — 앱 재생기가 소리 스레드에서 보내는 것과 같은 이름·같은 주기.
 * 음표: 인자 JSON의 notes [{beat, pitch, vel, dur}] → cw_pitch·cw_vel·cw_gate(블록 경계에 맞춤 — 64프레임 Pd 블록 해상도).
 * 쓰는 법: node pd_render.ts <설정.json> <출력.wav>   설정: { bpm, bars, fromBar?, notes, area?: [[bar, v]...], growth?: [[bar, v]...], patch? }
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pdEngine } from '../../../../app/src/worklets/pd-kernel.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../../../..')
type Note = { beat: number; pitch: number; vel: number; dur: number }
export interface PdRenderCfg { bpm: number; bars: number; fromBar?: number; notes: Note[]; area?: [number, number][]; growth?: [number, number][]; patch?: string; sr?: number; tail?: number }

const curve = (pts: [number, number][], bar: number) => { if (bar <= pts[0]![0]) return pts[0]![1]; for (let i = 1; i < pts.length; i++) if (bar <= pts[i]![0]) { const [a, va] = pts[i - 1]!, [b, vb] = pts[i]!; return va + ((vb - va) * (bar - a)) / (b - a) } return pts[pts.length - 1]![1] }

export function pdRender(cfg: PdRenderCfg) {
  const sr = cfg.sr ?? 48000, B = 128
  const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(ROOT, 'app/src/worklets/pd/pd-lite.wasm')))
  const e = pdEngine(mod, sr)
  const patch = cfg.patch ?? readFileSync(resolve(HERE, '../pd/tidewell.fudi'), 'ascii')
  e.fudi(patch); e.fudi('__dsp 1;')
  const listen = ['cw_out_resonance', 'cw_out_section']; for (const n of listen) e.listen(n)
  const beat0 = (cfg.fromBar ?? 0) * 4, beats = cfg.bars * 4
  const frames = Math.round((beats * 60 / cfg.bpm + (cfg.tail ?? 0)) * sr)
  const L = new Float32Array(frames), R = new Float32Array(frames)
  const ev: { f: number; on: boolean; n: Note }[] = []
  for (const n of cfg.notes) { if (n.beat < beat0 || n.beat >= beat0 + beats) continue; const f = Math.round(((n.beat - beat0) * 60 / cfg.bpm) * sr); ev.push({ f, on: true, n }, { f: f + Math.max(64, Math.round(n.dur * 60 / cfg.bpm * sr)), on: false, n }) }
  ev.sort((a, b) => a.f - b.f || (a.on ? 1 : -1))
  let k = 0
  const outs: { t: number; v: Record<string, number> }[] = []
  for (let f = 0; f < frames; f += B) {
    const beat = beat0 + (f / sr) * cfg.bpm / 60, bar = beat / 4
    e.send('cw_time', beat * 60 / cfg.bpm); e.send('cw_beat', beat); e.send('cw_bpm', cfg.bpm); e.send('cw_play', beat < beat0 + beats ? 1 : 0)
    if (cfg.area) e.send('cw_area', curve(cfg.area, bar))
    if (cfg.growth) e.send('cw_growth', curve(cfg.growth, bar))
    while (k < ev.length && ev[k]!.f < f + B) { const x = ev[k++]!; if (x.on) { e.send('cw_pitch', x.n.pitch); e.send('cw_vel', x.n.vel); e.send('cw_gate', 1) } else e.send('cw_gate', 0) }
    const n = Math.min(B, frames - f), v = e.render(B)
    for (let i = 0; i < n; i++) { L[f + i] = v[i * 2]!; R[f + i] = v[i * 2 + 1]! }
    if ((f / B) % 375 === 0) { const o = e.take(); if (Object.keys(o).length) outs.push({ t: f / sr, v: o }) }
  }
  const g = JSON.parse(e.graph()) as { objects: { ok: number; text: string }[]; connections: unknown[] }
  return { L, R, sr, frames, broken: g.objects.filter((o) => !o.ok).map((o) => o.text), nObj: g.objects.length, nConn: g.connections.length, log: e.log(), outs }
}

export function wav32(L: Float32Array, R: Float32Array, sr: number): Buffer {
  const n = L.length, b = Buffer.alloc(44 + n * 8)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 8, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(2, 22)
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 8, 28); b.writeUInt16LE(8, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(n * 8, 40)
  for (let i = 0; i < n; i++) { b.writeFloatLE(L[i]!, 44 + i * 8); b.writeFloatLE(R[i]!, 48 + i * 8) }
  return b
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cfg = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as PdRenderCfg
  const t0 = Date.now(), r = pdRender(cfg)
  writeFileSync(process.argv[3]!, wav32(r.L, r.R, r.sr))
  console.log(JSON.stringify({ seconds: r.frames / r.sr, ms: Date.now() - t0, objects: r.nObj, connections: r.nConn, broken: r.broken, log: r.log.slice(0, 600), outs: r.outs.slice(0, 8) }))
}
