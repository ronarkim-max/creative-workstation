/**
 * RUE P1-msg 검토 3차 2: 연속 값 길에서 새 코드(사건 묶음 받기·돌려주기)가 커널 JS 할당을 늘리지 않는지 — 전송 빼고 커널 직접(Node 따로 프로세스, vitest 계측 없이).
 *   node tools/pd-msg-alloc-cont.ts → '@@CONT {"off":바이트,"on":바이트,"n":사건 칸 수}'  (60000블록 · [snapshot~] → [s cw_out_lfo] 수 사건이 블록 8개마다)
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { GCProfiler, getHeapStatistics } from 'node:v8'
import { pdKernel } from '../src/worklets/pd-kernel.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))) as object
const LFO = 'obj 10 10 osc~ 1;\nobj 10 40 snapshot~;\nobj 10 100 s cw_out_lfo;\nobj 120 40 env~;\nobj 120 70 t b;\nconnect 0 0 1 0;\nconnect 0 0 3 0;\nconnect 3 0 4 0;\nconnect 4 0 1 0;\nconnect 1 0 2 0;\n'
function measure(drain: boolean) {
  const k = pdKernel(48000, () => mod as never), p = k.build({ engine: 'pd', patch: LFO }, null)
  const L = new Float32Array(128), R = new Float32Array(128), tr = { frame0: 0 }, back = { evBack: null as unknown }
  let n = 0
  const run = (blocks: number) => { for (let i = 0; i < blocks; i++) { tr.frame0 += 128; k.process(p, L, R, 0, 128, tr); if ((i & 31) === 31) { if (drain) { const pk = k.events(p); if (pk) { n += pk.n; back.evBack = pk.b; k.message(p, back) } } } } }
  run(20000)
  const prof = new GCProfiler(); prof.start(); const u0 = getHeapStatistics().used_heap_size
  run(60000)
  const u1 = getHeapStatistics().used_heap_size, st = prof.stop()!
  let freed = 0; for (const g of st.statistics) freed += g.beforeGC.heapStatistics.usedHeapSize - g.afterGC.heapStatistics.usedHeapSize
  return { bytes: u1 - u0 + freed, n }
}
const off = measure(false), on = measure(true)
console.log(`@@CONT ${JSON.stringify({ off: off.bytes, on: on.bytes, n: on.n })}`)
