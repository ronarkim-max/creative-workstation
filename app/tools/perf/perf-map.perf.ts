/**
 * PERF-MAP-01 (2026-11-25, Agent B) — 전체 성능 병목 실측. **제품 코드를 그대로 부른다**(가짜 계산 없음). 결과: `.check/perf-map/<시각>.json`(원자료 표본 포함).
 *   cd app && npx vitest run -c tools/perf/vitest.perf.config.ts
 *   PERF_ONLY=dsp,particles  → 그 영역만 · PERF_PROF=1 → 실행 동안 .cpuprofile(.check/perf-prof)
 * PERF_PROF=1이면 영역마다 .check/perf-prof/<영역>.cpuprofile(inspector, 200µs 표본) — tools/perf/prof-top.ts로 위 함수 표.
 * 영역: dsp(소리 블록) · sched(이벤트 계획·정렬) · graph(노드 그래프 계산) · expr(식·모듈레이션) · particles(입자) · mesh(Blender 메시 답 풀기·IPC 복제)
 *       · comm(OSC/FUDI 인코딩) · state(저장·열기·Undo·검사) · ipc(구조적 복제·JSON)
 * 판정 없음(측정만) — 같은 VM에서 다른 무거운 일이 돌 수 있으므로 시작·끝 부하(loadavg)를 함께 적는다.
 */
import { it } from 'vitest'
import { cpus, loadavg, totalmem, freemem, arch, platform, release } from 'node:os'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Session } from 'node:inspector'
import { sample, stat, gc, type Stat } from './stats.ts'
import { musicExample, MUSIC_EXAMPLES } from '../../src/model/music-examples.ts'
import { musicDsp } from '../../src/worklets/music-dsp.ts'
import { masterDsp } from '../../src/worklets/master-dsp.ts'
import { driveDsp } from '../../src/worklets/drive-dsp.ts'
import { cardinalRackKernel } from '../../src/worklets/cardinal-rack.ts'
import { cardinalKernel, withCardinal } from '../../src/worklets/cardinal-kernel.ts'
import { cardinalModule, setCardinalModule } from '../../src/worklets/cardinal-module.ts'
import wasmB64 from '../../src/worklets/cardinal/cardinal-lite.wasm?b64'
import { pdKernel, withPd } from '../../src/worklets/pd-kernel.ts'
import { pdModule } from '../../src/worklets/pd-module.ts'
import { MusicPlayer } from '../../src/loop/music-player.ts'
import { planRange, sortEvents, type PlanEvent } from '../../src/loop/music-plan.ts'
import { TICKS_PER_BAR } from '../../src/model/music.ts'
import { bigGraphProject } from '../../src/test/big-graph.ts'
import { SimLive } from '../../src/loop/sim-live.ts'
import { plan } from '../../src/loop/plan.ts'
import { controlAt } from '../../src/loop/control-graph.ts'
import { analyzeExecution } from '../../src/model/execution.ts'
import { validateProject } from '../../src/model/validate.ts'
import { serializeProject, parseProject } from '../../src/model/format.ts'
import { createDocumentStore } from '../../src/model/history.ts'
import { parseExpr, evalExpr, compileExpr, FUNCS, type ExprCtx } from '../../src/model/expr.ts'
import { exprWasmOf } from '../../src/model/expr-wasm.ts'
import { ParticleSim } from '../../src/loop/particles.ts'

const require = createRequire(import.meta.url)
const ONLY = (process.env.PERF_ONLY ?? '').split(',').filter(Boolean)
const want = (area: string) => !ONLY.length || ONLY.includes(area)
/** PERF_PROF=1: 영역마다 V8 CPU 프로파일(.check/perf-prof/<영역>.cpuprofile) — 같은 프로세스 안에서 inspector로(포크 종료에 잃지 않게) */
const PROF = !!process.env.PERF_PROF, session = PROF ? new Session() : null
if (session) { session.connect(); session.post('Profiler.enable'); session.post('Profiler.setSamplingInterval', { interval: 200 }) }
function area(name: string, body: () => void) {
  if (!want(name)) return
  if (!session) { body(); return }
  session.post('Profiler.start'); body()
  session.post('Profiler.stop', (err, r) => { if (!err) { mkdirSync('.check/perf-prof', { recursive: true }); writeFileSync(`.check/perf-prof/${name}.cpuprofile`, JSON.stringify(r.profile)) } })
}
interface Row { area: string; name: string; unit: string; reps: number; stat: Stat; throughput?: string; budget?: string; heapDeltaMB: number; rssMB: number; note?: string; raw: number[] }
const rows: Row[] = []
const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d
function record(area: string, name: string, unit: string, s: ReturnType<typeof sample>, extra: Partial<Row> = {}) {
  const st = stat(s.times)
  rows.push({ area, name, unit, reps: s.times.length, stat: st, heapDeltaMB: s.heapDeltaMB, rssMB: s.rssMB, raw: s.times.map((x) => round(x, 4)), ...extra })
  console.log(`PERF ${area.padEnd(9)} ${name.padEnd(42)} mean ${st.mean.toFixed(3)} p95 ${st.p95.toFixed(3)} p99 ${st.p99.toFixed(3)} max ${st.max.toFixed(3)} ms/${unit}${extra.throughput ? ' · ' + extra.throughput : ''}${extra.budget ? ' · ' + extra.budget : ''}`)
}

// tsconfig.node에는 DOM 형식이 없어 WebAssembly를 globalThis에서(music-render.ts와 같은 꼴)
interface WasmApi { Module: new (b: Uint8Array) => object; Instance: new (m: object, imports: object) => { exports: Record<string, unknown> } }
const WA = () => (globalThis as unknown as { WebAssembly: WasmApi }).WebAssembly
function ensureCardinal() {
  if (cardinalModule()) return
  const bin = atob(wasmB64), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i)
  setCardinalModule(new (WA().Module)(b))
}

it('PERF-MAP-01', () => {
  const load0 = loadavg(), t0 = Date.now()
  let nid = 0; const newId = (p: string) => `${p}-${++nid}`

  // ── DSP: 실제 소리 엔진(music-dsp + 랙·Cardinal wasm·Pd wasm + 마스터·드라이브) 128 표본 블록 한 번의 시간 = 실시간 예산(48 kHz에서 2.667 ms) 대비
  area('dsp', () => {
    ensureCardinal()
    const sr = 48000, block = 128, budget = (block / sr) * 1000
    for (const ex of MUSIC_EXAMPLES) {
      const m = musicExample(ex.id, newId)
      const player = new MusicPlayer(sr, () => musicDsp(sr, 0, (r: number) => withPd(withCardinal(cardinalRackKernel(r, cardinalModule), cardinalKernel(r, cardinalModule)), pdKernel(r, pdModule)), masterDsp, driveDsp), { noLoop: false })
      player.play(m, 0, 0)
      const L = new Float32Array(block), R = new Float32Array(block); let f = 0
      const blocks = Math.round((m.bars * TICKS_PER_BAR > 0 ? 8 : 8) * sr / block) // 8초 분량
      const s = sample(() => { player.process(L, R, block, f); f += block }, blocks, 200)
      const st = stat(s.times)
      record('dsp', `block128 ${ex.id}`, 'block', s, { throughput: `실시간의 ${round(budget / st.mean, 1)}배`, budget: `p99/예산 ${round((st.p99 / budget) * 100, 1)}%` })
    }
  })

  // ── 이벤트 계획·정렬(샘플 정확 스케줄러의 메인 쪽): planRange 한 번(재생기가 PLAN_AHEAD마다 부르는 단위 = 1마디 창) · sortEvents 대량
  area('sched', () => {
    for (const ex of MUSIC_EXAMPLES) {
      const m = musicExample(ex.id, newId); let a = 0
      const s = sample(() => { planRange(m, a, a + TICKS_PER_BAR); a += TICKS_PER_BAR }, 300, 20)
      record('sched', `planRange 1bar ${ex.id}`, 'call', s)
    }
    const m = musicExample('poly-filter', newId), base = planRange(m, 0, TICKS_PER_BAR * 64)
    for (const n of [1000, 10000]) {
      const src: PlanEvent[] = Array.from({ length: n }, (_, i) => ({ ...base[i % base.length]!, tick: (base[i % base.length]!.tick * 7919 + i * 13) % (TICKS_PER_BAR * 64) }))
      const s = sample(() => { sortEvents(src.slice()) }, 50, 5)
      record('sched', `sortEvents n=${n}`, 'call', s, { throughput: `${round(n / stat(s.times).mean / 1000, 2)} M개/초` })
    }
  })

  // ── 노드 그래프 계산(PERF-GRAPH-01과 같은 큰 작품): 결과 한 바퀴(SimLive.step — 입자·발진기·형태 상태 포함) · 조절값 계산 · 계획 · 실행 분석
  area('graph', () => {
    for (const n of [200, 1000]) {
      // 제품과 같게 **작품 기록(immer)이 얼린 문서**로 잰다 — 0-지연 순환 판정 캐시가 얼린 구성에서만 듣는다(control-graph zeroDelayCycleEdges).
      // 얼리지 않은 객체를 그대로 넘기면 controlAt마다 구성 서명을 다시 만들어 1000노드 한 바퀴가 약 1.6 s(첫 측정 — 제품 길이 아님, 아래 'unfrozen' 줄로 남김)
      const p = createDocumentStore(bigGraphProject(n)).getSnapshot().document, live = new SimLive(); live.prepare(p); let t = 0
      record('graph', `SimLive.step n=${n} (dense)`, 'lap', sample(() => { t += 1 / 30; live.step(p, t, 1 / 30) }, 30, 3), { budget: '바퀴 예산 16.7/33.3 ms' })
      if (n === 200) { const raw = bigGraphProject(n), lr = new SimLive(); lr.prepare(raw); let tr = 0; record('graph', `SimLive.step n=${n} (dense, unfrozen — 제품 길 아님)`, 'lap', sample(() => { tr += 1 / 30; lr.step(raw, tr, 1 / 30) }, 10, 2)) }
      const pl = createDocumentStore(bigGraphProject(n, 'light')).getSnapshot().document, ll = new SimLive(); ll.prepare(pl); let tl = 0
      record('graph', `SimLive.step n=${n} (light)`, 'lap', sample(() => { tl += 1 / 30; ll.step(pl, tl, 1 / 30) }, 30, 3))
      const audio = p.composition.nodeOrder.filter((id) => p.composition.nodes[id]!.kind === 'audio')
      record('graph', `controlAt all-audio n=${n} (${audio.length}개)`, 'call', sample((i) => { for (const id of audio) controlAt(p, id, 'mod', Math.max(0, i) / 30) }, 30, 3))
      record('graph', `plan n=${n}`, 'call', sample(() => { plan(p) }, 20, 2))
      record('graph', `analyzeExecution n=${n}`, 'call', sample(() => { analyzeExecution(p.composition) }, 20, 2))
    }
  })

  // ── 식·모듈레이션: 같은 식을 48000 표본(1초 소리) — 해석기 · 닫힘 함수(compileExpr) · 우리가 짠 wasm(소리 스레드 기본 길)
  area('expr', () => {
    const src = 'sin(t*220*6.2832 + 2*sin(t*3)) * (0.5 + 0.5*cos(x*3.1416)) + 0.1*tanh(prev*3)'
    const pr = parseExpr(src)
    if (!pr.ok) throw new Error('식 해석 실패')
    record('expr', 'parseExpr', 'call', sample(() => { parseExpr(src) }, 2000, 100))
    const N = 48000, dt = 1 / N
    record('expr', 'evalExpr(해석기) 1초', 'sec-audio', sample(() => { let p = 0; for (let i = 0; i < N; i++) p = evalExpr(pr.ast, 0.3, i * dt, p, 0.3, dt) }, 20, 3))
    const fn = compileExpr(pr.ast), c: ExprCtx = { x: 0.3, t: 0, prev: 0, px: 0.3, dt, v: new Float64Array(0) }
    record('expr', 'compileExpr(닫힘) 1초', 'sec-audio', sample(() => { c.prev = 0; for (let i = 0; i < N; i++) { c.t = i * dt; c.prev = fn(c) } }, 20, 3))
    const bytes = exprWasmOf(src, pr)
    if (bytes) {
      const m: Record<string, unknown> = { fmod: (a: number, b: number) => a % b, powop: (a: number, b: number) => a ** b, dl: () => 0 }
      for (const k of Object.keys(FUNCS)) m[k] = (Math as unknown as Record<string, unknown>)[k] ?? (FUNCS as unknown as Record<string, [number, unknown]>)[k]![1]
      const W = WA(), inst = new W.Instance(new W.Module(bytes), { m })
      const step = inst.exports.step as (x: number, t: number, prev: number, px: number, dt: number) => number
      record('expr', 'wasm(우리가 짠 바이트) 1초', 'sec-audio', sample(() => { let p = 0; for (let i = 0; i < N; i++) p = step(0.3, i * dt, p, 0.3, dt) }, 20, 3))
    }
  })

  // ── 입자(CPU, Vicsek 정렬 — particles.ts): 단계 한 번. 결과 바퀴 예산 16.7 ms(60fps)
  area('particles', () => {
    for (const n of [300, 1000, 2000]) {
      const s = new ParticleSim(n, 11)
      record('particles', `ParticleSim.step n=${n}`, 'step', sample(() => s.step(1 / 60, { speed: 1, coupling: 0.3, noise: 0.4 }, 0.5), 300, 30), { budget: '60fps 바퀴 16.7 ms' })
      const s2 = new ParticleSim(n, 11)
      record('particles', `ParticleSim.step n=${n} radius3·attract·lag4`, 'step', sample(() => s2.step(1 / 60, { speed: 1, coupling: 0.3, noise: 0.4, radius: 3, attract: 0.3, lag: 4 }, 0.5), 200, 20))
    }
  })

  // ── Blender 메시 답(사이드카 stdout 한 줄 JSON + base64) → 데스크톱 풀기(typedMeshes) → 화면으로 IPC(구조적 복제). 사이드카(bpy) 자체 시간은 여기 없음(Blender 엔진 몫)
  area('mesh', () => {
    const { typedMeshes } = require('../../../desktop/blend-store.cjs') as { typedMeshes: (r: unknown) => { meshes: { positions: Float32Array }[] } }
    for (const verts of [10_000, 100_000, 500_000]) {
      const tris = verts * 2, pos = new Float32Array(verts * 3).map((_, i) => Math.sin(i) * 3), nor = new Float32Array(verts * 3).map((_, i) => Math.cos(i)), idx = new Uint32Array(tris * 3).map((_, i) => (i * 7) % verts)
      const b64 = (a: ArrayBufferView) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
      const line = 'CWJ ' + JSON.stringify({ ok: true, type: 'evaluated', meshes: [{ object: 'Obj', enc: 'b64', positions: b64(pos), normals: b64(nor), indices: b64(idx), fp: 'x' }] })
      const bytes = line.length
      const sParse = sample(() => { typedMeshes(JSON.parse(line.slice(4))) }, 15, 2)
      record('mesh', `parse+b64→typed verts=${verts}`, 'reply', sParse, { throughput: `${round(bytes / 1e6 / (stat(sParse.times).mean / 1000), 0)} MB/s (줄 ${round(bytes / 1e6, 1)} MB)` })
      const typed = typedMeshes(JSON.parse(line.slice(4)))
      record('mesh', `structuredClone(IPC) verts=${verts}`, 'reply', sample(() => { structuredClone(typed) }, 15, 2))
      const arr = Array.from(pos)
      const jsonLine = JSON.stringify({ positions: arr.map((v) => Math.round(v * 1e5) / 1e5) })
      record('mesh', `옛 JSON 숫자 배열 parse+from verts=${verts}`, 'reply', sample(() => { Float32Array.from(JSON.parse(jsonLine).positions as number[]) }, 8, 1), { note: '비교용: b64 전 방식(위치만)' })
    }
  })

  // ── 외부 프로그램 통신 인코딩(OSC 1.0 float · FUDI) — 데스크톱 connections-seq.cjs 그대로
  area('comm', () => {
    const { encodeSeqOsc, encodeFudi } = require('../../../desktop/connections-seq.cjs') as { encodeSeqOsc: (a: string, v: number[]) => Buffer; encodeFudi: (a: string, v: number[]) => string }
    const K = 10_000
    const so = sample(() => { for (let i = 0; i < K; i++) encodeSeqOsc('/cw/seq/track1', [i * 0.001, 0.5, 1]) }, 20, 3)
    record('comm', `encodeSeqOsc ×${K}`, 'batch', so, { throughput: `${round(K / stat(so.times).mean, 0)} k메시지/초` })
    const sf = sample(() => { for (let i = 0; i < K; i++) encodeFudi('/cw/seq/a', [i * 0.001, 0.5, 1]) }, 20, 3)
    record('comm', `encodeFudi ×${K}`, 'batch', sf, { throughput: `${round(K / stat(sf.times).mean, 0)} k메시지/초` })
  })

  // ── 저장·상태: 직렬화·열기·검사(1000 노드) · 값 바꾸기 거래 · Undo
  area('state', () => {
    for (const n of [200, 1000]) {
      const p = bigGraphProject(n), text = serializeProject(p)
      record('state', `serializeProject n=${n}`, 'call', sample(() => { serializeProject(p) }, 15, 2), { note: `${round(text.length / 1e6, 2)} MB` })
      record('state', `parseProject n=${n}`, 'call', sample(() => { parseProject(text) }, 15, 2))
      record('state', `validateProject n=${n}`, 'call', sample(() => { validateProject(p) }, 15, 2))
      const store = createDocumentStore(p), mapper = p.composition.nodeOrder.find((id) => p.composition.nodes[id]!.kind === 'mapper')!
      let v = 0, tx = 0
      const T = (ops: unknown[]) => ({ id: `perf-${++tx}`, label: 'perf', origin: 'user' as const, ops }) as never
      record('state', `dispatch param.set n=${n}`, 'tx', sample(() => { v = (v + 0.01) % 1; const r = store.dispatch(T([{ type: 'param.set', args: { nodeId: mapper, paramId: 'amount', base: v } }])); if (!r.ok) throw new Error(r.error.message) }, 30, 3))
      record('state', `undo n=${n}`, 'tx', sample(() => { store.undo() }, 25, 0))
    }
  })

  // ── IPC·복사·직렬화(작품 통째): 구조적 복제(Electron IPC가 쓰는 것) · JSON 왕복
  area('ipc', () => {
    const p = bigGraphProject(1000)
    record('ipc', 'structuredClone project n=1000', 'call', sample(() => { structuredClone(p) }, 15, 2))
    record('ipc', 'JSON.stringify+parse project n=1000', 'call', sample(() => { JSON.parse(JSON.stringify(p)) }, 15, 2))
  })

  gc()
  const out = {
    id: 'PERF-MAP-01', at: new Date(t0).toISOString(), seconds: round((Date.now() - t0) / 1000, 1),
    machine: { cpu: cpus()[0]?.model, cores: cpus().length, memGB: round(totalmem() / 1e9, 1), freeGBStart: round(freemem() / 1e9, 1), arch: arch(), platform: platform(), kernel: release(), node: process.version, v8: process.versions.v8 },
    load: { start: load0.map((x) => round(x, 2)), end: loadavg().map((x) => round(x, 2)) },
    only: ONLY, rows,
  }
  mkdirSync('.check/perf-map', { recursive: true })
  const file = `.check/perf-map/${out.at.replace(/[:.]/g, '-')}.json`
  writeFileSync(file, JSON.stringify(out, null, 1))
  console.log(`PERF-MAP 기록 ${file} · 부하 ${out.load.start.join('/')} → ${out.load.end.join('/')} · ${out.seconds}s`)
})
