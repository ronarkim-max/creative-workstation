// D1 3차 검토 N1′(부류 전체): 사람이 볼 수 없고 지울 수 없는 엔진 상태가 작품 파일에서 생기는 길 — 공격 시나리오.
// 등급: 진짜 wasm(앱 처리기 커널) + 진짜 작품 검사(withSource → pdProblems · musicPdProblems 통과한 글만 엔진에). 검토 재현 zz-d1-host4 그대로 + 넓힘.
// 동적 패칭 자체는 막지 않음(사용자 캔버스·하위 패치 안 = 보이고 다시 짓기 때 지워짐).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdEngine } from '../src/worklets/pd-kernel.ts'
import { pdProblems } from '../src/model/music-pd.ts'
import { musicPdProblems, withSource } from '../src/model/pd-defs.ts'
import { pdDynamicBoxes, pdRootBoxCount } from '../src/model/pd-dynamic.ts'
import { pdRuntime } from '../src/model/pd-record.ts'
import { guardPd, isStackOverflow, NOTE_STACK } from '../src/worklets/pd-guard.ts'

const MOD = new (globalThis as any).WebAssembly.Module(readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm')))
const lb = (msg: string, extra = '') => ['#N canvas 0 50 450 300 12;', '#X obj 10 10 loadbang;', `#X msg 10 40 ${msg};`, extra, '#X connect 0 0 1 0;', ''].filter((l) => l !== '').join('\n') + '\n'
/** 작품 검사를 통과한 저장 꼴 → 엔진에 열기(앱과 같은 길) */
function open(src: string) {
  const w = withSource({ patch: '' } as never, src); if (!w.ok) throw new Error(w.why)
  expect([...pdProblems(w.store, 'pd'), ...musicPdProblems({ tracks: [{ id: 't', pd: w.store }] })], '작품 검사는 통과(동적 패칭은 Pd 기법)').toEqual([])
  const e = pdEngine(MOD, 48000); e.fudi(w.store.patch); e.fudi('__dsp 1;'); e.render(64)
  return e
}
const say = (e: ReturnType<typeof pdEngine>, fudi: string) => { e.log(); e.fudi(fudi); e.render(64); return e.log() }
const rebuild = (e: ReturnType<typeof pdEngine>) => { e.fudi('clear;'); e.fudi('obj 1 1 osc~ 1;'); e.render(64); e.log() }

describe('숨은 host 캔버스에 닿지 않음(이름을 풂)', () => {
  for (const nm of ['pd-host', 'pd-host.pd']) it(`H1 loadbang [; ${nm} obj …( — 열자마자도·다시 지은 뒤도 없음(검토 HOST4)`, () => {
    const e = open(lb(String.raw`\; ${nm} obj 300 10 r zz \; ${nm} obj 300 40 print H \; ${nm} connect 1 0 2 0`))
    expect(say(e, '__send zz 5;')).not.toMatch(/H: 5/)
    rebuild(e); expect(say(e, '__send zz 6;')).not.toMatch(/H: 6/)
    expect(JSON.parse(e.graph()).objects.map((o: { text: string }) => o.text)).toEqual(['osc~ 1'])
  })
  it('H3 [s pd-host] 길(평평한 글)도 닿지 않음', () => {
    const e = pdEngine(MOD, 48000)
    e.fudi('obj 10 10 r go;\nobj 10 40 list prepend obj 300 10 r zz;\nobj 10 70 list trim;\nobj 10 100 s pd-host;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;'); e.fudi('__dsp 1;')
    say(e, '__send go bang;')
    e.fudi('obj 10 130 print H2;'); expect(say(e, '__send zz 5;')).not.toMatch(/H2|zz/)
  })
})

describe('실행 중 #N canvas로 숨은 맨 위 캔버스를 만들지 못함', () => {
  it('H4 [; #N canvas … ; #X obj …( — 받는 이름이 생기지 않고 지울 것도 없음', () => {
    const e = open(lb(String.raw`\; #N canvas 0 0 100 100 zz 0 \; #X obj 0 0 r zz2 \; #X obj 0 30 print Z \; #X connect 0 0 1 0`))
    expect(say(e, '__send zz2 7;')).not.toMatch(/Z: 7/)
    const before = e.hidden().swept
    rebuild(e)
    expect(e.hidden().swept - before, '만들어진 숨은 캔버스 없음').toBe(0)
  })
})

describe("'pd' 전역 명령: 앱 안전을 해치는 것은 막고 이유를 로그에 · dsp 등은 그대로", () => {
  for (const cmd of ['menunew hid .', 'open zz.pd .', 'quit', 'verifyquit', 'audio-dialog', 'fast-forward 1000', 'save-preferences', 'audiostatus']) it(`H5 ; pd ${cmd} → 막음`, () => {
    const e = pdEngine(MOD, 48000); e.log()
    const w = withSource({ patch: '' } as never, lb(String.raw`\; pd ${cmd} \; pd-hid obj 0 0 r q \; pd-hid obj 0 30 print Q \; pd-hid connect 0 0 1 0`)); if (!w.ok) throw new Error(w.why)
    e.fudi('clear;'); e.fudi(w.store.patch); e.fudi('__dsp 1;'); e.render(64)
    const l = e.log()
    expect(l).toMatch(new RegExp(`cw-blocked: pd ${cmd.split(' ')[0]}`))
    expect(e.hidden().blocked).toBeGreaterThanOrEqual(1)
    expect(say(e, '__send q 9;')).not.toMatch(/Q: 9/)
    e.fudi('clear;'); e.fudi('obj 10 10 r go2; obj 10 40 print OK; connect 0 0 1 0;'); expect(say(e, '__send go2 1;')).toMatch(/OK: 1/) // 엔진은 그대로 돎(멈추거나 나가지 않음)
  })
  it('H6 ; pd dsp 1 · ; pd ping 은 그대로(창작 기법) · 막은 수 늘지 않음', () => {
    const e = open(lb(String.raw`\; pd dsp 1 \; pd ping`))
    expect(e.hidden().blocked).toBe(0)
    expect(e.log()).not.toMatch(/cw-blocked/)
  })
})

describe('동적 패칭은 그대로(보이고 다시 짓기 때 지워짐)', () => {
  it('H7 사용자 캔버스(pd-canvas) 안 동적 상자: 구조 보기에 보임 · 돎 · 다시 지으면 사라짐', () => {
    const e = open(lb(String.raw`\; pd-canvas obj 200 10 r dyn \; pd-canvas obj 200 40 print D \; pd-canvas connect 2 0 3 0`))
    const g = JSON.parse(e.graph()).objects.map((o: { text: string }) => o.text)
    expect(g).toContain('r dyn'); expect(g).toContain('print D')
    const src = lb(String.raw`\; pd-canvas obj 200 10 r dyn \; pd-canvas obj 200 40 print D \; pd-canvas connect 2 0 3 0`)
    expect(pdDynamicBoxes(pdRuntime(src).text, g.length), '구조 칸: 동적으로 생긴 상자 2개').toBe(2)
    expect(say(e, '__send dyn 4;')).toMatch(/D: 4/)
    rebuild(e); expect(say(e, '__send dyn 5;')).not.toMatch(/D: 5/)
  })
  it('H8 하위 패치 안 동적 상자(pd-inner): 돎 · 다시 지으면 사라짐', () => {
    const src = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 loadbang;', String.raw`#X msg 10 40 \; pd-inner obj 0 0 r din \; pd-inner obj 0 30 print I \; pd-inner connect 0 0 1 0;`, '#N canvas 0 50 450 300 inner 0;', '#X restore 10 80 pd inner;', '#X connect 0 0 1 0;', ''].join('\n')
    const e = open(src)
    expect(say(e, '__send din 2;')).toMatch(/I: 2/)
    rebuild(e); expect(say(e, '__send din 3;')).not.toMatch(/I: 3/)
  })
  it('H9 사용자 [pd canvas] 하위 패치가 있어도 엔진이 사용자 캔버스를 헷갈리지 않음(지우기·구조 보기)', () => {
    const src = ['#N canvas 0 50 450 300 12;', '#N canvas 0 50 450 300 canvas 0;', '#X restore 10 10 pd canvas;', '#X obj 10 40 r go;', '#X obj 10 70 print C;', '#X connect 1 0 2 0;', ''].join('\n')
    const e = open(src)
    expect(JSON.parse(e.graph()).objects.map((o: { text: string }) => o.text)).toEqual(['pd canvas', 'r go', 'print C'])
    expect(say(e, '__send go 3;')).toMatch(/C: 3/)
    e.fudi('clear;'); expect(JSON.parse(e.graph()).objects).toEqual([])
    expect(say(e, '__send go 4;')).not.toMatch(/C: 4/)
  })
})

describe('엔진 안 다른 맨 위 캔버스(Pd 틀 캔버스 등)에도 닿지 않음 · 배열은 그대로', () => {
  for (const nm of ['pd-_float_template', 'pd-_float_array_template', 'pd-_text_template']) it(`H10 [; ${nm} obj …( → 없음`, () => {
    const e = open(lb(String.raw`\; ${nm} obj 0 0 r tz \; ${nm} obj 0 30 print T \; ${nm} connect 0 0 1 0`))
    expect(say(e, '__send tz 1;')).not.toMatch(/T: 1/)
  })
  it('H11 배열([table]·#X array)이 다시 짓기를 여러 번 해도 그대로 돎(틀 캔버스를 지우지 않음)', () => {
    const src = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#X obj 10 40 tabread tb;', '#X obj 10 70 print A;', '#N canvas 0 50 450 250 (subpatch) 0;', '#X array tb 3 float 2;', '#X coords 0 1 3 0 200 140 1 0 0;', '#X restore 100 10 graph;', '#X connect 0 0 1 0;', '#X connect 1 0 2 0;', '#A 0 5 6 7;', ''].join('\n')
    const w = withSource({ patch: '' } as never, src); if (!w.ok) throw new Error(w.why)
    const e = pdEngine(MOD, 48000)
    for (let k = 0; k < 3; k++) { e.fudi('clear;'); e.fudi(w.store.patch); e.fudi('__dsp 1;'); e.render(64); expect(say(e, '__send go 1;')).toMatch(/A: 6/) }
    e.fudi('clear; obj 10 10 table tt 4; obj 10 40 r go; obj 10 70 tabread tt; obj 10 100 print B; connect 1 0 2 0; connect 2 0 3 0;'); e.render(64)
    expect(say(e, '__send go 0;')).toMatch(/B: 0/)
    expect(e.hidden().swept).toBe(0)
  })
})

describe('구조 칸 셈: 패치 글이 짓는 맨 위 상자 수(동적 상자 = 엔진 − 글)', () => {
  it('평평한 글 · clear · 판 2(하위 패치·그래프 = 부모에 상자 하나) · 엔진 상자 수와 같음', () => {
    expect(pdRootBoxCount('obj 10 10 r go; msg 10 40 1; connect 0 0 1 0;')).toBe(2)
    expect(pdRootBoxCount('obj 1 1 a; clear; obj 1 1 b;')).toBe(1)
    const src = ['#N canvas 0 50 450 300 12;', '#X obj 10 10 r go;', '#N canvas 0 50 450 300 inner 0;', '#X obj 10 10 inlet;', '#X obj 10 40 print in;', '#X connect 0 0 1 0;', '#X restore 10 40 pd inner;', '#N canvas 0 50 450 250 (subpatch) 0;', '#X array tb 3 float 2;', '#X restore 100 10 graph;', '#X text 10 90 note;', '#X connect 0 0 1 0;', ''].join('\n')
    const rt = pdRuntime(src).text
    expect(pdRootBoxCount(rt)).toBe(4)
    const e = pdEngine(MOD, 48000); e.fudi(rt); expect(JSON.parse(e.graph()).objects.length, '엔진도 4').toBe(4)
    expect(pdDynamicBoxes(rt, 4)).toBe(0)
  })
})

describe("검토 4차: 'pd' 허락 명령이 바꾸는 프로세스 전역 값은 다시 지으면 되돌아감", () => {
  const OSC = 'obj 10 10 osc~ 1234.5; obj 10 40 dac~; connect 0 0 1 0; connect 0 0 1 1;'
  const print = (e: ReturnType<typeof pdEngine>) => { e.fudi('clear;'); e.fudi(OSC); e.fudi('__dsp 1;'); let h = 0; for (let b = 0; b < 4; b++) { const s = e.render(512); for (let i = 0; i < s.length; i += 7) h = (h * 31 + Math.round(s[i]! * 1e6)) | 0 } return h }
  it('H12 ; pd compatibility 0.47 → 그 패치 안에서는 바뀜(창작 기법) · 다시 지으면 새 엔진과 같은 [osc~] 지문 · 되돌린 수 셈', () => {
    const fresh = print(pdEngine(MOD, 48000))
    const e = open(lb(String.raw`\; pd compatibility 0.47`))
    e.fudi(OSC.replace(/obj 10 /g, 'obj 300 ').replace('connect 0 0 1 0; connect 0 0 1 1;', 'connect 2 0 3 0; connect 2 0 3 1;')); e.fudi('__dsp 1;')
    let inPatch = 0; for (let b = 0; b < 4; b++) { const s = e.render(512); for (let i = 0; i < s.length; i += 7) inPatch = (inPatch * 31 + Math.round(s[i]! * 1e6)) | 0 }
    expect(inPatch, '그 패치 안에서는 옛 판 뜻(예전처럼 쓸 수 있음)').not.toBe(fresh)
    const r0 = e.hidden().reset
    expect(print(e), '다시 지은 뒤 = 새 엔진').toBe(fresh)
    expect(e.hidden().reset - r0).toBeGreaterThanOrEqual(1)
    expect(print(e), '한 번 더').toBe(fresh)
  })
  it('H12b ; pd perf 1 → 다시 지으면 되돌림(셈) · 허락 명령 나머지(dsp·ping·version·key·finderror)는 되돌릴 것이 없음 · 함께 보내도 엔진 멈춤 없음', () => {
    const e = open(lb(String.raw`\; pd perf 1`))
    const r0 = e.hidden().reset
    e.fudi('clear;'); expect(e.hidden().reset - r0).toBe(1)
    const f = open(lb(String.raw`\; pd dsp 1 \; pd ping \; pd version 0.99 \; pd key 1 65 0 \; pd finderror`))
    const r1 = f.hidden().reset; f.fudi('clear;'); expect(f.hidden().reset - r1).toBe(0)
  })
})

describe('검토 4차 D1-4-3: 메시지 되부름이 처리기 스택을 넘기면 그 트랙만 멈추고 이유를 그렇게 말함', () => {
  it('H13 자기 [loadbang] 되부름 → 던지는 것은 스택 넘침으로 알아봄 · guardPd가 그 오류를 넘겨 이유 = NOTE_STACK', () => {
    const w = withSource({ patch: '' } as never, lb(String.raw`\; pd-canvas loadbang`)); if (!w.ok) throw new Error(w.why)
    const e = pdEngine(MOD, 48000)
    let err: unknown = null
    try { e.fudi(w.store.patch) } catch (x) { err = x }
    expect(err, '앱 안 Pd(wasm)는 진짜 Pd의 1000단계 전에 처리기 스택이 참').not.toBeNull()
    expect(isStackOverflow(err)).toBe(true)
    const got: unknown[] = []
    const g = guardPd<{ trap?: boolean; req: string }, { patch: string }, undefined>({ build: () => { throw err }, process: () => {}, message: () => false, fresh: (x) => ({ req: x.patch }), trapped: (_p, e2) => { got.push(e2) } })
    g.build({ patch: 'x' }, null)
    expect(isStackOverflow(got[0])).toBe(true)
    expect(NOTE_STACK).toMatch(/stack overflow/)
    expect(isStackOverflow(new Error('RuntimeError: null function'))).toBe(false)
  })
})

// RUE P2 검토 P2-1·P2-3: 작품 정의 표도 숨은 엔진 상태 — 지우기·다시 짓기 뒤 옛 정의가 남지 않고, 128칸은 엔진 수명 동안 쌓이지 않음.
import { importDef } from '../src/model/pd-defs.ts'
import { pdDefsPrelude } from '../src/model/pd-defs-run.ts'
describe('RUE P2 정의 표(숨은 상태)', () => {
  const pdt = (...l: string[]) => ['#N canvas 0 50 450 300 12;', ...l, ''].join('\n')
  const defOf = (name: string, body: string) => { const r = importDef([], name, pdt('#X obj 10 10 inlet;', `#X obj 10 40 ${body};`, '#X connect 0 0 1 0;'), `/tmp/${name}.pd`); if (!r.ok) throw new Error(r.why); return { defs: r.defs, use: { [name]: r.def.version } } }
  it('H-P2-1 정의로 지은 뒤 다 지우고 정의 없는 글을 지으면 — 옛 정의가 남아 돌지 않음(새 엔진과 같음)', () => {
    const e = pdEngine(MOD, 48000)
    e.fudi(pdDefsPrelude(defOf('vv', 'print vv')) + 'obj 10 10 r go;\nobj 10 40 vv;\nconnect 0 0 1 0;'); e.fudi('__dsp 1;'); e.render(64); e.log()
    expect(say(e, '__send go 1;')).toMatch(/vv: 1/) // 정의로 지어져 돎
    while (e.clearSome(8) === 1) { /* 다 지움 */ }
    e.fudi('obj 10 10 r go;\nobj 10 40 vv;\nconnect 0 0 1 0;'); e.render(64)
    const after = e.log() + say(e, '__send go 2;')
    const fresh = pdEngine(MOD, 48000); fresh.fudi('obj 10 10 r go;\nobj 10 40 vv;\nconnect 0 0 1 0;'); fresh.fudi('__dsp 1;'); fresh.render(64)
    const ref = fresh.log() + say(fresh, '__send go 2;')
    expect(after).not.toMatch(/vv: 2/); expect(ref).not.toMatch(/vv: 2/)
    expect(JSON.parse(e.graph()).objects.map((o: { text: string }) => o.text)).toEqual(JSON.parse(fresh.graph()).objects.map((o: { text: string }) => o.text))
  })
  it('H-P2-1b `clear` 문장도 정의 표를 비움(같은 부류)', () => {
    const e = pdEngine(MOD, 48000); e.fudi(pdDefsPrelude(defOf('vw', 'print vw'))); e.fudi('clear;')
    e.fudi('obj 10 10 r go;\nobj 10 40 vw;\nconnect 0 0 1 0;'); e.fudi('__dsp 1;'); e.render(64)
    expect(say(e, '__send go 3;')).not.toMatch(/vw: 3/)
  })
  it('H-P2-3 이름이 다른 정의 130개를 한 엔진에서 차례로(지우고 새 머리글) — 끝까지 지어짐', () => {
    const e = pdEngine(MOD, 48000); e.fudi('__dsp 1;'); let bad = 0
    for (let k = 0; k < 130; k++) {
      const nm = `dd${k}`; e.fudi('clear;'); e.fudi(pdDefsPrelude(defOf(nm, `print ${nm}`)) + `obj 10 10 r go;\nobj 10 40 ${nm};\nconnect 0 0 1 0;`); e.render(64); e.log()
      if (!new RegExp(`${nm}: ${k}`).test(say(e, `__send go ${k};`))) bad++
    }
    expect(bad).toBe(0)
  })
  it('H-P2-3b 한 머리글에 129개 넘게 보내면 넘친 것은 이유 글을 남김(말없이 버리지 않음)', () => {
    const defs: ReturnType<typeof defOf>['defs'] = []; const use: Record<string, number> = {}
    for (let k = 0; k < 130; k++) { const d = defOf(`ee${k}`, 'print x'); defs.push(...d.defs); Object.assign(use, d.use) }
    const e = pdEngine(MOD, 48000); e.fudi(pdDefsPrelude({ defs, use })); expect(e.log()).toMatch(/definition table full/)
  })
})
