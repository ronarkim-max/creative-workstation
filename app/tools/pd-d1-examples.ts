/**
 * D1-T08(2차 검토 N2): 예제 작품의 Pd 트랙이 엔진 판이 바뀌어도 같은 결과인지 — 구조(상자 글·만들어짐·연결)·오류 줄·소리 지문.
 * 기준 = 1차 wasm(ac1991ad · sha256 d7077321…)으로 만든 tools/fixtures/d1-examples-r1.json(만드는 법: D1_REF_WASM=<옛 wasm> node --experimental-strip-types tools/pd-d1-examples.ts).
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pdEngine } from '../src/worklets/pd-kernel.ts'

export const ART = resolve(import.meta.dirname, '../../integrations/artworks')
export const FIXTURE = resolve(import.meta.dirname, 'fixtures/d1-examples-r1.json')
type Snap = { objects: [string, number][]; connections: number[][]; errors: string[]; sound: string; peak: number; fed: string[] }
/** 그 트랙이 듣는 이름([r 이름]) — 소리 지문 때 값을 넣어 실제로 소리가 나게(3차 검토 P3: 시험 자극만으로는 무음 트랙 셋) */
export const receivesOf = (patch: string) => [...new Set([...patch.matchAll(/(?:^|[;\n])\s*(?:#X )?obj -?\d+ -?\d+ (?:r|receive) ([^\s;]+)/g)].map((m) => m[1]!))].sort()
const feedValue = (name: string, b: number) => (name === 'cw_play' || name === 'cw_gate' ? 1 : name === 'cw_pitch' ? 60 : name === 'cw_vel' ? 0.8 : name === 'cw_beat' ? b / 4 : /_sec$/.test(name) ? (b * 512) / 48000 : 0.3 + 0.02 * b)

/** 예제마다 Pd 트랙 글 */
export function examplePdTracks(): { art: string; track: string; patch: string }[] {
  const out: { art: string; track: string; patch: string }[] = []
  for (const a of readdirSync(ART).sort()) {
    const dir = resolve(ART, a, 'project'); if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.cw.json')).sort()) {
      const j = JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as { music?: { tracks?: { id: string; pd?: { patch: string } }[] } }
      for (const t of j.music?.tracks ?? []) if (t.pd) out.push({ art: `${a}/${f}`, track: t.id, patch: t.pd.patch })
    }
  }
  return out
}

/** 한 판 wasm으로 그 글을 지어 구조·오류·소리 지문(음 하나를 켜고 8블록 × 512) */
export function snapshot(wasm: Uint8Array, patch: string): Snap {
  const e = pdEngine(new (globalThis as any).WebAssembly.Module(wasm), 48000)
  e.fudi(patch); e.fudi('__dsp 1;')
  const g = JSON.parse(e.graph()) as { objects: { text: string; ok: number }[]; connections: number[][] }
  const errors = e.log().split('\n').filter((l) => /error|couldn|no method|bad arg/i.test(l)).slice(0, 20)
  const fed = [...new Set(['cw_pitch', 'cw_vel', 'cw_gate', ...receivesOf(patch)])]
  let h = 2166136261, peak = 0
  for (let b = 0; b < 32; b++) {
    for (const n of fed) e.send(n, feedValue(n, b)) // 받는 곳이 없으면 엔진이 그냥 버림
    const s = e.render(512)
    for (let i = 0; i < s.length; i++) { const v = s[i]!; if (Math.abs(v) > peak) peak = Math.abs(v); h ^= Math.round(v * 1e5) & 0xffffffff; h = Math.imul(h, 16777619) >>> 0 }
  }
  return { objects: g.objects.map((o) => [o.text, o.ok]), connections: g.connections, errors, sound: h.toString(16), peak: Math.round(peak * 1e4) / 1e4, fed }
}

if (process.env.D1_REF_WASM) { // 기준 만들기(한 번)
  const w = readFileSync(process.env.D1_REF_WASM)
  const ref: Record<string, Snap> = {}
  for (const t of examplePdTracks()) ref[`${t.art}#${t.track}`] = snapshot(w, t.patch)
  writeFileSync(FIXTURE, JSON.stringify(ref, null, 1) + '\n')
  console.log('wrote', Object.keys(ref).length, FIXTURE)
}
