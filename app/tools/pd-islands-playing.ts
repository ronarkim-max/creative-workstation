/**
 * RUE P3 · 사용자 "정지 중에만" 시험 도우미: 따로 Node 프로세스(시험 도구의 큰 힙 GC가 재는 고리에 걸리지 않게 — 처리기는 자기 작은 isolate).
 * 재생 중 트랙 → 섬 계획이 와도 준비 걸음 0번인지, 그동안 처리기 부름(128프레임) 시간 최대를 잼. Node 오프라인 값 — 실제 AudioWorklet·장치 아님.
 *   node --single-threaded tools/pd-islands-playing.ts → '@@PLAY {...}'
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pdKernel } from '../src/worklets/pd-kernel.ts'
import { pdIslandKernel } from '../src/worklets/pd-islands.ts'
import { verifyIslands } from '../src/loop/pd-island-verify.ts'

// oxlint-disable-next-line no-explicit-any
const mod = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))) as never
const TWO = 'obj 10 10 osc~ 220;\nobj 10 40 *~ 0.3;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nobj 99 10 phasor~ 3;\nobj 99 40 dac~;\nconnect 3 0 4 0;'
const v = verifyIslands({ patch: TWO }, 't', mod)
if (!v.ok) throw new Error(v.why)
let playing = true
const pi = pdIslandKernel(pdKernel(48000, () => mod), { SR: 48000, mod: () => mod, playing: () => playing })
// oxlint-disable-next-line no-explicit-any
const t: any = pi.build({ engine: 'pd', patch: TWO }, null), L = new Float32Array(128), R = new Float32Array(128)
for (let b = 0; b < 500; b++) pi.process(t, L, R, 0, 128)
// oxlint-disable-next-line no-explicit-any
const p: any = pi.build({ engine: 'pd', patch: TWO, islands: v.plan.texts }, t)
for (let b = 0; b < 200; b++) pi.process(p, L, R, 0, 128)
const N = 4000, calls = new Float64Array(N), base = new Float64Array(N)
// 비교군: 같은 트랙을 섬 계획 없이(예전 길) — 같은 프로세스·같은 횟수
// oxlint-disable-next-line no-explicit-any
const t2: any = pi.build({ engine: 'pd', patch: TWO }, null)
for (let b = 0; b < 500; b++) pi.process(t2, L, R, 0, 128)
for (let b = 0; b < N; b++) { const t0 = performance.now(); pi.process(t2, L, R, 0, 128); base[b] = performance.now() - t0 }
for (let b = 0; b < N; b++) { const t0 = performance.now(); pi.process(p, L, R, 0, 128); calls[b] = performance.now() - t0 }
const sorted = [...calls].sort((a, b) => a - b)
const res = { maxAt: calls.indexOf(Math.max(...calls)), calls: N, prepSteps: p.prepSteps, kids: p.prep ? p.prep.kids.length : -1, sameTrack: p.isl.length === 1 && p.isl[0] === t, wait: !!pi.health(p).prepWait, maxMs: sorted[N - 1], p99Ms: sorted[Math.floor(N * 0.99)], over: sorted.filter((x) => x > 2.667).length, baseMaxMs: Math.max(...base), baseOver: [...base].filter((x) => x > 2.667).length }
playing = false
for (let b = 0; b < 400 && p.prep; b++) pi.process(p, L, R, 0, 128)
console.log('@@PLAY ' + JSON.stringify({ ...res, afterStop: { islands: p.isl.length, prep: !!p.prep } }))
