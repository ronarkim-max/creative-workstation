// RUE P2 · D1-T05: 작품 안 정의(abstraction·[clone])를 앱 안 Pd(wasm)가 **파일 없이** 짓고 돌림 — 진짜 Pd가 같은 글을 **파일로** 연 것과 대조.
// 등급: 진짜 wasm(앱 처리기 커널) vs 계측 네이티브 pd-serve(같은 C: Pure Data + engine/puredata-lite · `pd open` = Pd 자신의 abstraction 찾기).
// 앱 쪽 글 = pdDefsPrelude(작품 defs·use) + pdRuntime(정본) — 엔진 그래프를 지을 때와 같은 꼴(loop/music-graph.ts pdEngineText).
import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pdEngine } from '../src/worklets/pd-kernel.ts'
import { introspectServe, nativeAvailable, WASM_PATH } from './pd-dsptest/engine.ts'
import { cloneSpec, cloneTarget, parsePd, pdRuntime } from '../src/model/pd-record.ts'
import { pdDefsPrelude, pdEngineText } from '../src/model/pd-defs-run.ts'
import { editDef, importDef, sha256Hex, type PdDef } from '../src/model/pd-defs.ts'
import { engineGraph } from '../src/loop/music-graph.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { addTrack } from '../src/model/music-edit.ts'

const SR = 48000, BLOCK = 64
let mod: object | null = null
// oxlint-disable-next-line no-explicit-any
const wasmModule = () => (mod ??= new (globalThis as any).WebAssembly.Module(readFileSync(WASM_PATH)) as object)
const NATIVE = nativeAvailable()
const prints = (log: string) => log.split('\n').filter((l) => /^[\w$-]+: /.test(l))
const same = (a: Float32Array, b: Float32Array) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

/** 작품 정의 목록(판 1) — 진짜 importDef 길(원본 글·sha) */
function defsOf(files: Record<string, string>): { defs: PdDef[]; use: Record<string, number> } {
  let defs: PdDef[] = []; const use: Record<string, number> = {}
  for (const [f, t] of Object.entries(files)) { if (f === 'main.pd') continue; const n = f.replace(/\.pd$/, ''); const r = importDef(defs, n, t, `/tmp/${f}`); if (!r.ok) throw new Error(r.why); defs = r.defs; use[n] = r.def.version }
  return { defs, use }
}
function appRun(files: Record<string, string>, sends: string[], frames: number) {
  const { defs, use } = defsOf(files)
  const text = pdDefsPrelude({ defs, use }) + pdRuntime(files['main.pd']!, use).text
  const e = pdEngine(wasmModule(), SR); if (!e.ok) throw new Error('wasm init')
  if (e.fudi(text) < 0) throw new Error(`wasm가 글을 거절: ${e.error}`)
  e.fudi('__dsp 1;'); const built = e.log()
  for (const s of sends) e.fudi(s)
  const L = new Float32Array(frames), R = new Float32Array(frames)
  for (let f = 0; f < frames; f += BLOCK) { const v = e.render(BLOCK); for (let i = 0; i < BLOCK; i++) { L[f + i] = v[i * 2]!; R[f + i] = v[i * 2 + 1]! } }
  return { L, R, log: built + e.log(), e, text }
}
function nativeRun(files: Record<string, string>, sends: string[], frames: number) {
  const dir = mkdtempSync(join(tmpdir(), 'p2-')); for (const [n, t] of Object.entries(files)) writeFileSync(join(dir, n), t)
  const { raw, rep } = introspectServe(`__send pd open main.pd ${dir};\n${sends.join('\n')}\n`, frames / SR, 2, SR)
  const L = new Float32Array(frames), R = new Float32Array(frames)
  for (let i = 0; i < frames; i++) { L[i] = raw[i * 2]!; R[i] = raw[i * 2 + 1]! }
  return { L, R, log: rep.log, dir }
}
const pd = (...lines: string[]) => ['#N canvas 0 50 450 300 12;', ...lines, ''].join('\n')

describe('D1-T05 [clone] — 앱 안 Pd(정의 글) = 진짜 Pd(파일)', () => {
  const VOICE = pd('#X obj 10 10 inlet;', '#X obj 10 40 list prepend \\$1 \\$2;', '#X obj 10 70 list trim;', '#X obj 10 100 print v;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 2 0 3 0;')
  const MAIN = pd('#X obj 10 10 r m;', '#X obj 10 40 clone -s 1 voice 3 100;', '#X connect 0 0 1 0;')
  const MSGS = [['2', 'hello'], ['1', 'z'], ['5', 'gone'], ['3', 'q'], ['all', 'x']]
  it.skipIf(!NATIVE)('개수 3 · 인자($1 = 1..3, $2 = 100) · 첫 원자 주소 · 범위 밖은 버림(오류 글) · all — [print] 차례까지 진짜 Pd와 같음 · 모델 예측과도 같음', () => {
    const files = { 'main.pd': MAIN, 'voice.pd': VOICE }
    const sends = MSGS.map((m) => `__send m ${m.join(' ')};`)
    const ref = nativeRun(files, sends, BLOCK * 4), app = appRun(files, sends, BLOCK * 4)
    const v = (l: string) => prints(l).filter((x) => x.startsWith('v: '))
    expect(v(app.log)).toEqual(v(ref.log))
    expect(v(app.log).slice(0, 3)).toEqual(['v: 2 100 hello', 'v: 1 100 z', 'v: 3 100 q'])
    expect(app.log).toMatch(/clone: instance number 5 out of range/); expect(ref.log).toMatch(/clone: instance number 5 out of range/)
    const d = parsePd(MAIN, { voice: 1 }), node = d.nodes.find((n) => n.kind === 'clone')!, spec = cloneSpec(node.text.split(' ').slice(1))!
    expect(MSGS.slice(0, 4).flatMap((m) => (cloneTarget(spec, m) ?? []).map((k) => `v: ${spec.instances[k - spec.start]!.join(' ')} ${m.slice(1).join(' ')}`))).toEqual(v(ref.log).slice(0, 3))
    expect(node.supportStatus.level, '이제 앱 안 Pd가 돌림').toBe('supported')
    expect(pdRuntime(MAIN, { voice: 1 }).blocked).toEqual([])
  })
  it.skipIf(!NATIVE)('신호 [clone]: 복제마다 osc~ $1*110 → outlet~ → 합쳐 dac~ — 출력 비트까지 같음', () => {
    const OSC = pd('#X obj 10 10 osc~ \\$1;', '#X obj 10 40 *~ 0.1;', '#X obj 10 70 outlet~;', '#X obj 100 10 r \\$0-f;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;')
    const MAIN2 = pd('#X obj 10 10 clone osc 4 110;', '#X obj 10 40 dac~;', '#X connect 0 0 1 0;', '#X connect 0 0 1 1;')
    const files = { 'main.pd': MAIN2, 'osc.pd': OSC }
    const ref = nativeRun(files, [], BLOCK * 32), app = appRun(files, [], BLOCK * 32)
    expect(peak(ref.L)).toBeGreaterThan(0.05)
    expect(same(app.L, ref.L) && same(app.R, ref.R), '비트 같음').toBe(true)
  })
})

describe('abstraction — 인자 · 인스턴스마다 $0 · 정의 안 정의 · 자기 안 자기 · 없는 정의 = 진짜 Pd와 같음', () => {
  it.skipIf(!NATIVE)('인자와 $0 분리: [adder 5] · [adder 7] — 각자 [s $0-x]·[r $0-x]는 자기 안에서만', () => {
    const ADDER = pd('#X obj 10 10 inlet;', '#X obj 10 40 + \\$1;', '#X obj 10 70 s \\$0-x;', '#X obj 10 100 r \\$0-x;', '#X obj 10 130 print add\\$1;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 3 0 4 0;')
    const MAIN = pd('#X obj 10 10 r go;', '#X obj 10 40 adder 5;', '#X obj 100 40 adder 7;', '#X connect 0 0 1 0;', '#X connect 0 0 2 0;')
    const files = { 'main.pd': MAIN, 'adder.pd': ADDER }
    const ref = nativeRun(files, ['__send go 1;'], BLOCK * 2), app = appRun(files, ['__send go 1;'], BLOCK * 2)
    expect(prints(app.log)).toEqual(prints(ref.log))
    expect(prints(app.log).sort()).toEqual(['add5: 6', 'add7: 8'])
  })
  it.skipIf(!NATIVE)('정의 안에서 다른 정의([outer] 안 [inner $1])', () => {
    const INNER = pd('#X obj 10 10 inlet;', '#X obj 10 40 * \\$1;', '#X obj 10 70 print in;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;')
    const OUTER = pd('#X obj 10 10 inlet;', '#X obj 10 40 inner \\$1;', '#X connect 0 0 1 0;')
    const MAIN = pd('#X obj 10 10 r go;', '#X obj 10 40 outer 3;', '#X connect 0 0 1 0;')
    const files = { 'main.pd': MAIN, 'outer.pd': OUTER, 'inner.pd': INNER }
    const ref = nativeRun(files, ['__send go 4;'], BLOCK * 2), app = appRun(files, ['__send go 4;'], BLOCK * 2)
    expect(prints(app.log)).toEqual(prints(ref.log)); expect(prints(app.log)).toEqual(['in: 12'])
  })
  it.skipIf(!NATIVE)('자기 안에서 자기를 열면 Pd처럼 거절(엔진 멈춤 없음) · 없는 정의는 못 만듦', () => {
    const SELF = pd('#X obj 10 10 selfy;', '#X obj 10 40 print inside;')
    const MAIN = pd('#X obj 10 10 selfy;', '#X obj 10 40 r go;', '#X obj 10 70 print ok;', '#X connect 1 0 2 0;')
    const files = { 'main.pd': MAIN, 'selfy.pd': SELF }
    const ref = nativeRun(files, ['__send go 1;'], BLOCK * 2), app = appRun(files, ['__send go 1;'], BLOCK * 2)
    expect(ref.log).toMatch(/selfy: can't load abstraction within itself/); expect(app.log).toMatch(/selfy: can't load abstraction within itself/)
    expect(prints(app.log).filter((l) => l.startsWith('ok'))).toEqual(['ok: 1'])
    const e = pdEngine(wasmModule(), SR); e.fudi('obj 10 10 nosuchdef 1;'); expect(JSON.parse(e.graph()).objects[0].ok).toBe(0)
  })
})

describe('정의 판을 바꾸면 다시 지은 엔진이 새 판으로 · 작품 원본 정의 글은 그대로(D1-T04)', () => {
  it('판 1 → 판 2(엔진 앞글이 바뀜 = 커널이 다시 지음) · 원본 sha 그대로', () => {
    const V1 = pd('#X obj 10 10 inlet;', '#X obj 10 40 print v1;', '#X connect 0 0 1 0;'), V2 = pd('#X obj 10 10 inlet;', '#X obj 10 40 print v2;', '#X connect 0 0 1 0;')
    const MAIN = pd('#X obj 10 10 r go;', '#X obj 10 40 vv;', '#X connect 0 0 1 0;')
    let defs: PdDef[] = []
    const a = importDef(defs, 'vv', V1, '/tmp/vv.pd'); if (!a.ok) throw new Error(a.why); defs = a.defs
    const b = editDef(defs, 'vv', 1, V2); if (!b.ok) throw new Error(b.why); defs = b.defs
    const run = (ver: number) => { const e = pdEngine(wasmModule(), SR); e.fudi(pdDefsPrelude({ defs, use: { vv: ver } }) + pdRuntime(MAIN, { vv: ver }).text); e.fudi('__dsp 1;'); e.log(); e.fudi('__send go 1;'); e.render(64); return prints(e.log()) }
    expect(run(1)).toEqual(['v1: 1']); expect(run(b.def.version)).toEqual(['v2: 1'])
    expect(pdDefsPrelude({ defs, use: { vv: 1 } })).not.toBe(pdDefsPrelude({ defs, use: { vv: b.def.version } }))
    expect(defs.find((d) => d.version === 1)!.sha256).toBe(sha256Hex(V1))
  })
  it('엔진 그래프(music-graph) = 앞글 + 실행 글 · 정본 없는 평평한 트랙은 예전 그대로(바이트 같음)', () => {
    const V = pd('#X obj 10 10 inlet;', '#X obj 10 40 print q;', '#X connect 0 0 1 0;')
    const MAIN = pd('#X obj 10 10 r go;', '#X obj 10 40 qq;', '#X connect 0 0 1 0;')
    const r = importDef([], 'qq', V, '/tmp/qq.pd'); if (!r.ok) throw new Error(r.why)
    const store = { source: MAIN, patch: pdRuntime(MAIN, { qq: 1 }).text, defs: r.defs, use: { qq: 1 }, rt: 2 }
    expect(pdEngineText(store).startsWith('__pdd x;\n__pdd b qq;')).toBe(true)
    expect(pdEngineText({ patch: 'obj 10 10 osc~ 1;' })).toBe('obj 10 10 osc~ 1;')
    const p = createSeedProject()
    let k = 0
    const mm = addTrack(p.music!, 'empty', (x: string) => `${x}p2${++k}`).music
    const music = { ...mm, tracks: mm.tracks.map((t, i) => (i === mm.tracks.length - 1 ? { ...t, pd: store } : t)) }
    const g = engineGraph(music)
    const rack = g.tracks.at(-1)!.rack as { engine: string; patch: string }
    expect(rack.engine).toBe('pd'); expect(rack.patch).toBe(pdEngineText(store))
  })
})

// RUE P2 검토 P2-4·P2-5: 모델이 "supported"라고 하는 것과 엔진이 받는 것이 맞음
import { pdStoreProblems, withSource, PD_ENGINE_TEXT_MAX } from '../src/model/pd-defs.ts'
describe('정의 검사(P2-4 크기 · P2-5 닫히지 않은 #N canvas)', () => {
  it('P2-5 닫히지 않은 #N canvas가 든 정의는 들이지 않음(importDef·editDef) · 저장된 작품 검사도 이유를 말함', () => {
    const bad = pd('#N canvas 0 0 100 100 x 0;', '#X obj 10 10 print in2;')
    const r = importDef([], 'bad', bad, '/tmp/bad.pd'); expect(r.ok).toBe(false); if (!r.ok) expect(r.why).toMatch(/닫히지 않은|canvas/)
    const ok = importDef([], 'good', pd('#X obj 10 10 inlet;'), '/tmp/g.pd'); if (!ok.ok) throw new Error(ok.why)
    const e = editDef(ok.defs, 'good', 1, bad); expect(e.ok).toBe(false)
    const forged = { ...ok.defs[0]!, text: bad, sha256: sha256Hex(bad) }
    expect(pdStoreProblems({ patch: '', defs: [forged] }, 'pd').join()).toMatch(/정의 글을 읽지 못함/)
  })
  it('P2-4 정의 머리글(16진 2배)까지 합쳐 엔진 글 상한을 넘으면 이유를 말함 · 작으면 말하지 않음', () => {
    const big = pd('#X obj 10 10 inlet;', `#X text 10 40 ${'a'.repeat(140_000)};`)
    const r = importDef([], 'bigdef', big, '/tmp/b.pd'); if (!r.ok) throw new Error(r.why)
    const w = withSource({ patch: '', defs: r.defs, use: { bigdef: 1 } }, pd('#X obj 10 10 bigdef;'))
    // withSource는 문법만 보므로 저장 검사가 크기 이유를 말해야 함
    const store = w.ok ? w.store : { patch: '', source: pd('#X obj 10 10 bigdef;'), defs: r.defs, use: { bigdef: 1 } }
    expect(pdEngineText(store).length).toBeGreaterThanOrEqual(PD_ENGINE_TEXT_MAX)
    expect(pdStoreProblems(store, 'pd').join()).toMatch(/엔진 글이 \d+자/)
    const small = importDef([], 'sm', pd('#X obj 10 10 inlet;'), '/tmp/s.pd'); if (!small.ok) throw new Error(small.why)
    const w2 = withSource({ patch: '', defs: small.defs, use: { sm: 1 } }, pd('#X obj 10 10 sm;')); if (!w2.ok) throw new Error(w2.why)
    expect(pdStoreProblems(w2.store, 'pd')).toEqual([])
  })
})
