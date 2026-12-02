/**
 * RUE P1-io 소리 스레드 할당(평상시 경로): 음악 엔진(music-dsp + Pd 커널)을 직접 — vitest 계측 없이 따로 Node 프로세스(--single-threaded).
 *   node --single-threaded tools/pd-io-alloc.ts → '@@ALLOC {"off":{bytes,pd},"on":{bytes,pd}}'
 *   off = Pd 트랙 둘(입력 없음 · 예전 길) · on = 같은 소리 + [adc~] 입력 3(다른 트랙 L·R · [dac~ 3]) · 출력 4채널 · 효과 줄(VCA).
 *   bytes = 데우기 뒤 60000블록(128프레임) 동안 새 JS 힙 할당(사용량 차이 + GC가 비운 양 — v8 GCProfiler) · pd = 그동안 Pd(wasm) getbytes·resizebytes 수.
 *   보고(report)는 부르지 않는다(보고는 처리기가 약 4096프레임마다 따로 — P1-msg 승인 예외 쪽).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { GCProfiler, getHeapStatistics } from 'node:v8'
import { musicDsp } from '../src/worklets/music-dsp.ts'
import { masterDsp } from '../src/worklets/master-dsp.ts'
import { driveDsp } from '../src/worklets/drive-dsp.ts'
import { pdKernel, withPd } from '../src/worklets/pd-kernel.ts'
import { engineGraph } from '../src/loop/music-graph.ts'
import { song, THRU } from './pd-io-fixture.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))) as object
const SRC = 'obj 10 10 osc~ 220;\nobj 10 40 dac~ 1 2 3;\nconnect 0 0 1 0;\nconnect 0 0 1 1;\nconnect 0 0 1 2;\n'
function measure(on: boolean) {
  // oxlint-disable-next-line no-explicit-any
  const states: any[] = []
  const e = musicDsp(48000, 0, (r: number) => { const pk = pdKernel(r, () => mod as never); const b = pk.build; pk.build = (g, prev) => { const p = b(g, prev); states.push(p); return p }; return withPd({}, pk) }, masterDsp, driveDsp)
  const m = song([
    { id: 'src', pd: { patch: SRC, ...(on ? { outs: 4, fx: true } : {}) }, ...(on ? { chain: [{ id: 'v', type: 'vca', bypass: false, params: { level: 0.5, slew: 0 } } as never] } : {}) },
    { id: 'dst', pd: { patch: THRU, ...(on ? { ins: [{ track: 'src', ch: 0 }, { track: 'src', ch: 1 }, { track: 'src', ch: 2 }] } : {}) } },
  ])
  e.graph(engineGraph(m)); e.prepare(128)
  const L = new Float32Array(128), R = new Float32Array(128)
  let f = 0
  const run = (n: number) => { for (let i = 0; i < n; i++) { e.process(L, R, 128, f); f += 128 } }
  run(20000)
  const pd0 = states.reduce((s, p) => s + p.eng.allocs(), 0)
  const prof = new GCProfiler(); prof.start(); const u0 = getHeapStatistics().used_heap_size
  run(60000)
  const u1 = getHeapStatistics().used_heap_size, st = prof.stop()!
  let freed = 0; for (const g of st.statistics) freed += g.beforeGC.heapStatistics.usedHeapSize - g.afterGC.heapStatistics.usedHeapSize
  const pd = states.reduce((s, p) => s + p.eng.allocs(), 0) - pd0
  let peak = 0; for (let i = 0; i < 128; i++) peak = Math.max(peak, Math.abs(L[i]!))
  return { bytes: u1 - u0 + freed, pd, sound: peak > 0, grows: e.bufferGrows }
}
const off = measure(false), on = measure(true)
console.log('@@ALLOC ' + JSON.stringify({ off, on }))
