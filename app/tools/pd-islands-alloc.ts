/**
 * RUE P3 · D2 적용 — 소리 스레드 평상시 할당(섬 계획 길): music-dsp + 섬 커널(worklets/pd-islands.ts)을 따로 Node 프로세스(--single-threaded · GCProfiler)로.
 *   node --single-threaded tools/pd-islands-alloc.ts → '@@ALLOC {"track":{bytes,pd,…},"islands":{…}}'
 *   track = 같은 패치를 원래 계획(엔진 하나) · islands = 섬 셋(엔진 셋 · [adc~] 입력 · 4채널 출력 포함). 데우기 뒤 30000블록(128프레임) 동안 새 JS 힙 할당 · Pd(wasm) 할당 수.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { GCProfiler, getHeapStatistics } from 'node:v8'
import { musicDsp } from '../src/worklets/music-dsp.ts'
import { masterDsp } from '../src/worklets/master-dsp.ts'
import { driveDsp } from '../src/worklets/drive-dsp.ts'
import { pdKernel, withPd } from '../src/worklets/pd-kernel.ts'
import { pdIslandKernel } from '../src/worklets/pd-islands.ts'
import { engineGraph } from '../src/loop/music-graph.ts'
import { applicableIslands, splitIslands } from '../src/model/pd-island-split.ts'
import { planFp, PD_ENGINE_ID } from '../src/model/pd-island-plan.ts'
import type { MusicPd } from '../src/model/music-pd.ts'
import { song } from './pd-io-fixture.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))) as object
const SRC = 'obj 10 10 osc~ 220;\nobj 10 40 dac~ 1 2 3;\nconnect 0 0 1 0;\nconnect 0 0 1 1;\nconnect 0 0 1 2;\n'
export const ISL = 'obj 10 10 osc~ 220;\nobj 10 40 *~ 0.2;\nobj 10 70 dac~ 1 2;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\nobj 99 10 adc~ 1 2;\nobj 99 40 dac~ 1 2 4;\nconnect 3 0 4 0;\nconnect 3 1 4 1;\nconnect 3 0 4 2;\nobj 200 10 phasor~ 2;\nobj 200 40 dac~ 3;\nconnect 5 0 6 0;\n'
export function withPlan(pd: MusicPd): MusicPd {
  const a = applicableIslands({ id: 'x', pd }), s = splitIslands(pd, a.islands)
  if (!s.ok || a.islands.length !== 3) throw new Error(`섬 셋이 아님: ${JSON.stringify(a.blocked)}`)
  return { ...pd, plan: { v: 1, policy: 'suggest', islands: a.islands, texts: s.texts, engine: PD_ENGINE_ID, fp: planFp(pd, s.texts) } }
}
function measure(islands: boolean) {
  // oxlint-disable-next-line no-explicit-any
  const engines = new Set<any>()
  const e = musicDsp(48000, 0, (r: number) => { const pk = pdKernel(r, () => mod as never); const b = pk.build; pk.build = (g, prev) => { const p = b(g, prev); engines.add(p); return p }; return withPd({}, pdIslandKernel(pk, { SR: r, mod: () => mod as never })) }, masterDsp, driveDsp)
  const dst: MusicPd = { patch: ISL, outs: 4, fx: true, ins: [{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }] }
  const m = song([{ id: 'src', pd: { patch: SRC, outs: 4 } }, { id: 'dst', pd: islands ? withPlan(dst) : dst }])
  const g = engineGraph(m)
  if (islands !== !!(g.tracks[1]!.rack as { islands?: string[] }).islands) throw new Error('섬 계획이 엔진 그래프에 안 감')
  e.graph(g); e.prepare(128)
  const L = new Float32Array(128), R = new Float32Array(128)
  let f = 0
  const run = (n: number) => { for (let i = 0; i < n; i++) { e.process(L, R, 128, f); f += 128 } }
  run(10000)
  const live = [...engines].filter((p) => p.eng), pd0 = live.reduce((s, p) => s + p.eng.allocs(), 0)
  const prof = new GCProfiler(); prof.start(); const u0 = getHeapStatistics().used_heap_size
  run(30000)
  const u1 = getHeapStatistics().used_heap_size, st = prof.stop()!
  let freed = 0; for (const x of st.statistics) freed += x.beforeGC.heapStatistics.usedHeapSize - x.afterGC.heapStatistics.usedHeapSize
  const pd = live.reduce((s, p) => s + p.eng.allocs(), 0) - pd0
  let peak = 0; for (let i = 0; i < 128; i++) peak = Math.max(peak, Math.abs(L[i]!))
  return { bytes: u1 - u0 + freed, pd, sound: peak > 0, grows: e.bufferGrows, engines: live.length }
}
if (import.meta.main ?? process.argv[1]?.endsWith('pd-islands-alloc.ts')) {
  const track = measure(false), islands = measure(true)
  console.log('@@ALLOC ' + JSON.stringify({ track, islands }))
}
