/**
 * D1 실행 의미 시험(등급: engine — 진짜 Pd. 오디오 장치 없음 · 오프라인 블록 처리).
 *  - 기준(Pd 그대로): 원본 .pd 파일을 계측 네이티브 pd-serve(같은 C: Pure Data + engine/puredata-lite)가 `pd open`으로 연다(파일·abstraction 찾기 = Pd 자신).
 *  - 앱 길: 정본(pd-record) → 실행 글(pdRuntime) → 앱이 실제로 쓰는 pd-lite.wasm(pdEngine — 같은 커널 감싸개).
 *  - 비교: 출력 표본 비트 · [print] 메시지 순서. 네이티브가 없으면 그 비교는 건너뛰고 보고에 '미실행'(시험이 PASS인 척하지 않게 표시).
 * 같은 자극: [r go] 등에 시간 0 메시지 또는 [loadbang](판 2 실행 글은 엔진이 Pd 파일 읽기 길로 지어 끝에 loadbang — 1차 검토 E3 고침).
 */
import { describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pdEngine } from '../src/worklets/pd-kernel.ts'
import { introspectServe, nativeAvailable, WASM_PATH } from './pd-dsptest/engine.ts'
import { cloneSpec, cloneTarget, parsePd, pdMove, pdRuntime, printPd } from '../src/model/pd-record.ts'
import { pdProblems } from '../src/model/music-pd.ts'
import { sha256Hex } from '../src/model/pd-defs.ts'

const SR = 48000, BLOCK = 64
let mod: object | null = null
// oxlint-disable-next-line no-explicit-any
const wasmModule = () => (mod ??= new (globalThis as any).WebAssembly.Module(readFileSync(WASM_PATH)) as object)
function wasmRun(runtime: string, sends: string[], frames: number) {
  const e = pdEngine(wasmModule(), SR)
  if (!e.ok) throw new Error('wasm init')
  if (e.fudi(runtime) < 0) throw new Error(`wasm가 실행 글을 거절: ${e.error}`)
  e.fudi('__dsp 1;'); const built = e.log() // 지을 때 [loadbang]이 찍은 것도 남김(엔진 첫 줄 알림은 prints가 거름)
  for (const s of sends) e.fudi(s)
  const L = new Float32Array(frames), R = new Float32Array(frames)
  for (let f = 0; f < frames; f += BLOCK) { const v = e.render(BLOCK); for (let i = 0; i < BLOCK; i++) { L[f + i] = v[i * 2]!; R[f + i] = v[i * 2 + 1]! } }
  return { L, R, log: built + e.log() }
}
/** 원본 .pd(+ 같은 폴더의 abstraction 파일들)를 Pd가 직접 염 */
function nativeRun(files: Record<string, string>, sends: string[], frames: number) {
  const dir = mkdtempSync(join(tmpdir(), 'd1-')); for (const [n, t] of Object.entries(files)) writeFileSync(join(dir, n), t)
  const { raw, rep } = introspectServe(`__send pd open main.pd ${dir};\n${sends.join('\n')}\n`, frames / SR, 2, SR)
  const L = new Float32Array(frames), R = new Float32Array(frames)
  for (let i = 0; i < frames; i++) { L[i] = raw[i * 2]!; R[i] = raw[i * 2 + 1]! }
  return { L, R, log: rep.log, dir }
}
const same = (a: Float32Array, b: Float32Array) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))
const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
const prints = (log: string) => log.split('\n').filter((l) => /^[\w$-]+: /.test(l))
const NATIVE = nativeAvailable()

/** 지원 범위 패치 묶음: 각각 D1-T02(출력·순서)와 D1-T03(의미 항목)의 근거 */
const CASES: { id: string; what: string; pd: string; sends: string[]; sound?: boolean }[] = [
  { id: 'D1-T03 hot/cold', what: '왼쪽(hot) 입구만 내보냄 — 오른쪽(cold)은 저장만', sends: ['__send go bang;'], pd: [
    '#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#X obj 10 40 t b b;', '#X msg 10 70 3;', '#X msg 80 70 5;', '#X obj 10 100 + ;', '#X obj 10 130 print sum;',
    '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 1 1 3 0;', '#X connect 2 0 4 0;', '#X connect 3 0 4 1;', '#X connect 4 0 5 0;', ''].join('\n') },
  { id: 'D1-T03 trigger·연결 순서', what: '[t b b b] 오른쪽부터 · 한 출구 여러 선은 Pd가 정한 차례(만든 차례에 따름)', sends: ['__send go bang;'], pd: [
    '#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#X obj 10 40 t b b b;', '#X obj 10 80 print L;', '#X obj 60 80 print M;', '#X obj 110 80 print R;',
    '#X obj 200 40 r go;', '#X obj 200 80 print first;', '#X obj 260 80 print second;', '#X obj 320 80 print third;',
    '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 1 1 3 0;', '#X connect 1 2 4 0;', '#X connect 5 0 6 0;', '#X connect 5 0 7 0;', '#X connect 5 0 8 0;', ''].join('\n') },
  { id: 'D1-T03 $0·하위 패치', what: '하위 패치는 부모 $0을 나눔 — [s $0-x] → 안쪽 [r $0-x] · 3단 중첩 안까지', sends: ['__send go 7;'], pd: [
    '#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#X obj 10 40 s \\$0-x;',
    '#N canvas 0 50 450 300 a 0;', '#N canvas 0 50 450 300 b 0;', '#N canvas 0 50 450 300 c 0;', '#X obj 10 10 r \\$0-x;', '#X obj 10 40 * 2;', '#X obj 10 70 print deep;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X restore 10 10 pd c;',
    '#X obj 10 40 r \\$0-x;', '#X obj 10 70 print mid;', '#X connect 1 0 2 0;', '#X restore 10 10 pd b;', '#X restore 10 70 pd a;',
    '#X connect 0 0 1 0;', ''].join('\n') },
  { id: 'D1-T03 block~·신호 하위 패치', what: '[block~ 128] 하위 패치 안 osc~ → outlet~ → dac~ (출력 비트)', sends: [], sound: true, pd: [
    '#N canvas 0 50 450 300 12;', '#N canvas 0 50 450 300 sig 0;', '#X obj 10 10 osc~ 330;', '#X obj 10 40 *~ 0.25;', '#X obj 10 70 outlet~;', '#X obj 100 10 block~ 128;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X restore 10 10 pd sig;',
    '#X obj 10 40 dac~;', '#X obj 100 40 osc~ 110;', '#X obj 100 70 *~ 0.1;', '#X connect 0 0 1 0;', '#X connect 2 0 3 0;', '#X connect 3 0 1 1;', ''].join('\n') },
  { id: 'D1-T03 switch~', what: '[switch~](기본 꺼짐) 하위 패치는 소리 없음 · 켜면 남', sends: [], sound: true, pd: [
    '#N canvas 0 50 450 300 12;', '#N canvas 0 50 450 300 off 0;', '#X obj 10 10 osc~ 200;', '#X obj 10 40 outlet~;', '#X obj 100 10 switch~;', '#X connect 0 0 1 0;', '#X restore 10 10 pd off;',
    '#N canvas 0 50 450 300 on 0;', '#X obj 10 10 osc~ 300;', '#X obj 10 40 *~ 0.2;', '#X obj 10 70 outlet~;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X restore 10 40 pd on;',
    '#X obj 10 80 dac~;', '#X connect 0 0 2 0;', '#X connect 1 0 2 1;', ''].join('\n') },
  { id: 'D1-T03 공유 배열', what: '배열 그래프(#A 저장 값) — 다른 하위 패치의 [tabread]가 같은 표를 읽음 · [tabwrite] 뒤 다시 읽음', sends: ['__send go 2;', '__send w 9.5 1;', '__send go 1;'], pd: [
    '#N canvas 0 50 450 300 12;',
    '#N canvas 0 50 450 250 (subpatch) 0;', '#X array shared 4 float 3;', '#A 0 0.5 1.5 2.5 3.5;', '#X coords 0 4 4 0 200 140 1 0 0;', '#X restore 200 10 graph;',
    '#N canvas 0 50 450 300 reader 0;', '#X obj 10 10 r go;', '#X obj 10 40 tabread shared;', '#X obj 10 70 print val;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X restore 10 10 pd reader;',
    '#X obj 10 50 r w;', '#X obj 10 80 unpack f f;', '#X obj 10 110 tabwrite shared;', '#X connect 2 0 3 0;', '#X connect 3 0 4 0;', '#X connect 3 1 4 1;', ''].join('\n') },
  { id: 'D1-T02 메시지 이스케이프·쉼표·세미콜론', what: '[$1 15, 0 100( · [; cw_x 3( 보내기 · 폭 `, f 20` 레코드', sends: ['__send go 4;'], pd: [
    '#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#X msg 10 40 \\$1 15 \\, 0 100 \\; cw_x 3;', '#X obj 10 70 print m, f 20;', '#X obj 100 10 r cw_x;', '#X obj 100 40 print x;',
    '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 3 0 4 0;', '#X text 200 10 주석(한글) — 실행에는 영향 없음;', ''].join('\n') },
  // 1차 독립 검토 재현(E1·E3·E4·E5) — 고친 뒤 진짜 Pd와 같아야 함
  { id: 'D1-T02 E4 배열 이름 = 받는 이름', what: '배열 foo의 저장 값(#A)은 배열에만 — 같은 이름 [r foo]에 메시지가 가지 않음 · tabread로 값 확인', sends: ['__send go 2;'], pd: [
    '#N canvas 0 50 450 300 12;', '#N canvas 0 50 450 250 (subpatch) 0;', '#X array foo 3 float 3;', '#A 0 1 2 3;', '#X coords 0 4 3 0 200 140 1 0 0;', '#X restore 200 10 graph;',
    '#X obj 10 10 r foo;', '#X obj 10 40 print R;', '#X obj 100 10 r go;', '#X obj 100 40 tabread foo;', '#X obj 100 70 print t;', '#X connect 1 0 2 0;', '#X connect 3 0 4 0;', '#X connect 4 0 5 0;', ''].join('\n') },
  { id: 'D1-T02 E5 숫자 이름 하위 패치', what: '[pd 808]', sends: ['__send go 5;'], pd: ['#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#N canvas 0 50 450 300 808 0;', '#X obj 10 10 inlet;', '#X obj 10 40 print in808;', '#X connect 0 0 1 0;', '#X restore 10 40 pd 808;', '#X connect 0 0 1 0;', ''].join('\n') },
  { id: 'D1-T02 E5 $0 이름 하위 패치', what: '[pd $0-inner] + 안에서 [s $0-back] → 맨 위 [r $0-back]', sends: ['__send go 5;'], pd: ['#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#N canvas 0 50 450 300 \\$0-inner 0;', '#X obj 10 10 inlet;', '#X obj 10 40 print inner;', '#X obj 10 70 s \\$0-back;', '#X connect 0 0 1 0;', '#X connect 0 0 2 0;', '#X restore 10 40 pd \\$0-inner;', '#X obj 10 80 r \\$0-back;', '#X obj 10 110 print back;', '#X connect 0 0 1 0;', '#X connect 2 0 3 0;', ''].join('\n') },
  { id: 'D1-T02 E1 사용자 이름이 예전 별칭 꼴', what: '[pd cw-sub1] + 같은 이름 [pd dup] 둘 — 모두 받음(엔진 트랩 없음)', sends: ['__send go bang;'], pd: ['#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;',
    '#N canvas 0 50 450 300 cw-sub1 0;', '#X obj 10 10 inlet;', '#X obj 10 40 print user;', '#X connect 0 0 1 0;', '#X restore 10 40 pd cw-sub1;',
    '#N canvas 0 50 450 300 dup 0;', '#X obj 10 10 inlet;', '#X obj 10 40 print dupA;', '#X connect 0 0 1 0;', '#X restore 100 40 pd dup;',
    '#N canvas 0 50 450 300 dup 0;', '#X obj 10 10 inlet;', '#X obj 10 40 print dupB;', '#X connect 0 0 1 0;', '#X restore 200 40 pd dup;',
    '#X connect 0 0 1 0;', '#X connect 0 0 2 0;', '#X connect 0 0 3 0;', ''].join('\n') },
  { id: 'D1-T02 E3 loadbang', what: '[loadbang] → [1( → [tabread tb](배열 7 8) · 하위 패치 안 [loadbang]도 · 자극 없음', sends: [], pd: ['#N canvas 0 50 450 300 12;', '#N canvas 0 50 450 250 (subpatch) 0;', '#X array tb 2 float 3;', '#A 0 7 8;', '#X coords 0 10 2 0 200 140 1 0 0;', '#X restore 200 10 graph;',
    '#X obj 10 10 loadbang;', '#X msg 10 40 1;', '#X obj 10 70 tabread tb;', '#X obj 10 100 print lb;', '#N canvas 0 50 450 300 deep 0;', '#X obj 10 10 loadbang;', '#X obj 10 40 print inner;', '#X connect 0 0 1 0;', '#X restore 100 10 pd deep;',
    '#X connect 1 0 2 0;', '#X connect 2 0 3 0;', '#X connect 3 0 4 0;', ''].join('\n') },
  { id: 'D1-T02 상자 폭 , f N(메시지·상자)', what: '[$1 15, 0 100; cw_x 3( 폭 20 · [print m] 폭 12 — 쉼표 = Pd처럼 폭(엔진 pde_fudi 쉼표 고침)', sends: ['__send go 4;'], pd: [
    '#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#X msg 10 40 \\$1 15 \\, 0 100 \\; cw_x 3, f 20;', '#X obj 10 70 print m, f 12;', '#X obj 100 10 r cw_x;', '#X obj 100 40 print x;',
    '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 3 0 4 0;', ''].join('\n') }]

describe('D1 실행 의미 — 원본(Pd가 직접 염) vs 정본 실행 글(앱 wasm)', () => {
  for (const c of CASES) it(`${c.id}: ${c.what}`, () => {
    const d = parsePd(c.pd)
    expect(printPd(d)).toBe(c.pd) // 왕복 바이트
    const rt = pdRuntime(c.pd)
    expect(rt.blocked).toEqual([])
    expect(pdProblems({ patch: rt.text, source: c.pd }, 'pd')).toEqual([]) // 작품에 넣을 수 있는 글
    const frames = BLOCK * 400
    const app = wasmRun(rt.text, c.sends, frames)
    // 자리 옮김(의미 없는 편집) 뒤 실행 글도 같은 출력 — 화면 자리가 실행 뜻을 바꾸지 않음
    const moved = pdMove(c.pd, d.nodes.find((n) => n.kind !== 'array')!.nodeId, 333, 222) as { ok: true; text: string }
    const app2 = wasmRun(pdRuntime(moved.text).text, c.sends, frames)
    expect(same(app.L, app2.L) && same(app.R, app2.R)).toBe(true)
    expect(app2.log).toBe(app.log)
    if (c.sound) expect(peak(app.L) + peak(app.R)).toBeGreaterThan(0.01); else expect(prints(app.log).length).toBeGreaterThan(0)
    if (!NATIVE) return
    const ref = nativeRun({ 'main.pd': c.pd }, c.sends, frames)
    expect(prints(app.log)).toEqual(prints(ref.log)) // 메시지 내용·순서 같음
    expect(same(app.L, ref.L)).toBe(true); expect(same(app.R, ref.R)).toBe(true) // 출력 비트 같음
  })

  it('D1-T03 기대값(사람이 Pd 규칙으로 계산한 것)과도 맞음 — 비교 상대 둘 다 틀리는 경우를 막음', () => {
    const run = (k: number) => prints(wasmRun(pdRuntime(CASES[k]!.pd).text, CASES[k]!.sends, BLOCK * 4).log)
    expect(run(0)).toEqual(['sum: 8'])
    expect(run(1).filter((l) => /^[LMR]:/.test(l))).toEqual(['R: bang', 'M: bang', 'L: bang'])
    expect(run(2).sort()).toEqual(['deep: 14', 'mid: 7'])
    expect(run(5)).toEqual(['val: 2.5', 'val: 9.5'])
    expect(run(6)).toEqual(['m: 4 15', 'm: 0 100', 'x: 3'])
    const by = (id: string) => { const c = CASES.find((x) => x.id.startsWith(id))!; return prints(wasmRun(pdRuntime(c.pd).text, c.sends, BLOCK * 4).log) }
    expect(by('D1-T02 E4')).toEqual(['t: 3']) // [r foo]에는 아무것도 안 감
    expect(by('D1-T02 E5 숫자')).toEqual(['in808: 5'])
    expect(by('D1-T02 E5 $0').sort()).toEqual(['back: 5', 'inner: 5'])
    expect(by('D1-T02 E1').sort()).toEqual(['dupA: bang', 'dupB: bang', 'user: bang'])
    expect(by('D1-T02 E3').sort()).toEqual(['inner: bang', 'lb: 8'])
    expect(by('D1-T02 상자 폭')).toEqual(['m: 4 15', 'm: 0 100', 'x: 3'])
  })

  it('엔진 __pdx: 짓다가(하위 캔버스 열린 채) 지우기가 오면 묶기를 되돌림 — 다음 글이 맨 위에 바르게 지어짐(커널의 바꿔 끼우기·실패 되돌림 길)', () => {
    const e = pdEngine(wasmModule(), SR); if (!e.ok) throw new Error('init')
    expect(e.fudi('__pdx 1;\n#N canvas 0 50 450 300 half 0;\n#X obj 1 1 r go;\n')).toBeGreaterThan(0) // restore 없이 멈춤
    expect(e.clearSome(1000)).toBe(0)
    const rt = pdRuntime(CASES[0]!.pd).text
    expect(e.fudi(rt)).toBeGreaterThan(0); e.fudi('__dsp 1;'); e.log(); e.fudi('__send go bang;'); e.render(BLOCK)
    expect(prints(e.log())).toEqual(['sum: 8'])
    expect(JSON.parse(e.graph()).objects.length).toBe(6) // 맨 위(pd-canvas)에 상자 6개 — 반쯤 연 캔버스 안이 아님
  })
})

describe('D1 검토 E1 방어 — 커널: Pd wasm이 트랩하면 그 트랙만 멈춤', () => {
  it('옛 판 1 실행 글(별칭 충돌 — 1차 검토가 찾은 트랩): 처리기가 던지지 않고 다른 트랙 소리는 계속 · 그 트랙 상태에 이유 · 새 글이면 새 엔진', async () => {
    const { musicDsp } = await import('../src/worklets/music-dsp.ts'), { masterDsp } = await import('../src/worklets/master-dsp.ts'), { driveDsp } = await import('../src/worklets/drive-dsp.ts')
    const { pdKernel, withPd } = await import('../src/worklets/pd-kernel.ts'), { engineGraph } = await import('../src/loop/music-graph.ts')
    const { addTrack } = await import('../src/model/music-edit.ts'), { emptyMusic } = await import('../src/model/music.ts')
    const V1 = readFileSync(join(import.meta.dirname, 'fixtures', 'd1-e1-v1-trap.txt'), 'utf8')
    let k = 0; const nid = (p: string) => `${p}tr${++k}`
    let m = addTrack(emptyMusic(), 'empty', nid).music; m = addTrack(m, 'empty', nid).music
    const SIN = 'obj 10 10 osc~ 440;\nobj 10 40 dac~;\nconnect 0 0 1 0;\nconnect 0 0 1 1;\n'
    const ok = { ...m, tracks: m.tracks.map((t) => ({ ...t, steps: t.steps.map((st) => ({ ...st, on: false })), pd: { patch: SIN } })) }
    const bad = { ...ok, tracks: ok.tracks.map((t, i) => (i === 1 ? { ...t, pd: { patch: V1 } } : t)) }
    const states: { trap?: boolean; note: string }[] = []
    const e = musicDsp(48000, 0, (r: number) => { const pk = pdKernel(r, () => wasmModule() as never); const b = pk.build; pk.build = (g, prev) => { const p = b(g, prev); states.push(p as never); return p }; return withPd({}, pk) }, masterDsp, driveDsp)
    e.graph(engineGraph(ok as never)); e.prepare(128)
    const L = new Float32Array(128), R = new Float32Array(128); let f = 0
    const peak = () => { let p = 0; for (let i = 0; i < 60; i++) { e.process(L, R, 128, f); f += 128; for (const v of L) p = Math.max(p, Math.abs(v)) } return p }
    expect(peak()).toBeGreaterThan(0.01)
    e.graph(engineGraph(bad as never))
    expect(() => peak()).not.toThrow()
    expect(peak()).toBeGreaterThan(0.01) // 첫 트랙은 계속 소리
    const trapped = states.filter((p) => p.trap)
    expect(trapped.length).toBeGreaterThan(0)
    expect(trapped[0]!.note).toMatch(/wasm 트랩/)
    const fixed = { ...ok, tracks: ok.tracks.map((t, i) => (i === 1 ? { ...t, pd: { patch: 'obj 10 10 osc~ 220;\nobj 10 40 dac~;\nconnect 0 0 1 0;\n' } } : t)) }
    e.graph(engineGraph(fixed as never))
    expect(() => peak()).not.toThrow()
    expect(states.at(-1)!.trap).toBeFalsy() // 새 글 = 새 엔진
  })
})

describe('D1-T05 clone — 모델의 개수·인자·주소가 Pd 기준과 같음', () => {
  const VOICE = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 inlet;', '#X obj 10 40 list prepend \\$1 \\$2;', '#X obj 10 70 list trim;', '#X obj 10 100 print v;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#X connect 2 0 3 0;', ''].join('\n')
  const MAIN = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 r m;', '#X obj 10 40 clone -s 1 voice 3 100;', '#X connect 0 0 1 0;', ''].join('\n')
  const MSGS = [['2', 'hello'], ['1', 'z'], ['5', 'gone'], ['3', 'q']]
  it.skipIf(!NATIVE)('복제 수 3 · 인자($1 = 1..3, $2 = 100) · 첫 원자 주소(범위 밖은 버림) — 네이티브 Pd 출력과 모델 예측이 같음 · 원본 파일 SHA 불변', () => {
    const d = parsePd(MAIN, { voice: 1 }), node = d.nodes.find((n) => n.kind === 'clone')!
    const spec = cloneSpec(node.text.split(' ').slice(1))!
    expect(spec.count).toBe(3)
    const predicted = MSGS.flatMap((m) => (cloneTarget(spec, m) ?? []).map((k) => `v: ${spec.instances[k - spec.start]!.join(' ')} ${m.slice(1).join(' ')}`))
    const before = sha256Hex(VOICE)
    const ref = nativeRun({ 'main.pd': MAIN, 'voice.pd': VOICE }, MSGS.map((m) => `__send m ${m.join(' ')};`), BLOCK * 4)
    expect(prints(ref.log).filter((l) => l.startsWith('v: '))).toEqual(predicted)
    expect(ref.log).toMatch(/clone: instance number 5 out of range/) // 범위 밖 = Pd도 버림(오류 글)
    expect(predicted).toEqual(['v: 2 100 hello', 'v: 1 100 z', 'v: 3 100 q'])
    expect(sha256Hex(readFileSync(join(ref.dir, 'voice.pd'), 'utf8'))).toBe(before) // Pd가 열어도 원본 파일은 그대로
    // RUE P2: 정의가 작품에 있으면 앱 안 Pd도 돌림(앱 길 대조는 tools/pd-p2-defs.test.ts) · 정의가 없으면 이유와 함께 막힘
    expect(pdRuntime(MAIN, { voice: 1 }).blocked).toEqual([])
    expect(pdRuntime(MAIN, {}).blocked.join()).toMatch(/정의 voice이\(가\) 작품에 없음/)
  })
})
