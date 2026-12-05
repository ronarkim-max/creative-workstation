// D1 2차 검토 N1(P1 보안) · N3: 숨은 host 캔버스 길 막음 · 옛 판(rt 없음·1)도 판 1 생성기로 대조 · 하위 패치 지우고 뒤 상자 고치기의 이유.
// 등급: 진짜 wasm(앱 처리기 커널) + 진짜 작품 검사(pdProblems · pdStoreProblems). 재현 = 검토 /tmp/d1d7-review/zz-d1-host*.test.ts 그대로의 글.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pdEngine } from '../src/worklets/pd-kernel.ts'
import { pdProblems } from '../src/model/music-pd.ts'
import { musicPdProblems } from '../src/model/pd-defs.ts'
import { pdApplyRootFlat, pdRootView, pdRuntime, PD_RUNTIME_V } from '../src/model/pd-record.ts'
import { pdRuntimeV1 } from '../src/model/pd-runtime-v1.ts'

const WASM = readFileSync(resolve(import.meta.dirname, '../src/worklets/pd/pd-lite.wasm'))
const SRC = '#N canvas 0 50 450 300 12;\n#X obj 10 10 r go;\n#N canvas 0 50 450 300 inner 0;\n#X obj 10 10 inlet;\n#X obj 10 40 print in;\n#X connect 0 0 1 0;\n#X restore 10 40 pd inner;\n#X connect 0 0 1 0;\n'
/** 앱이 작품을 열 때·고칠 때 보는 두 검사(문법 pdProblems + 저장 꼴 musicPdProblems — format·validate·timeline이 둘 다 부름) */
const check = (pd: object) => [...pdProblems(pd, 'pd'), ...musicPdProblems({ tracks: [{ id: 't', pd }] })]
const HOSTY = '#N canvas 0 50 450 300 12;\n#X obj 10 10 r go;\n'

describe('N1 작품 검사: 어떤 판이든 patch = 그 판 생성기의 글 · pd-host·pd-canvas 막음', () => {
  for (const nm of ['pd-host', 'pd-host.pd', 'pd-canvas']) for (const rt of [undefined, 1]) it(`rt ${rt ?? '없음'} · __send ${nm} → 거절(이유: 숨은 캔버스)`, () => {
    const patch = `${pdRuntimeV1(HOSTY).text}\n__send ${nm} obj 300 10 r zz;\n__send ${nm} obj 300 40 print H;\n__send ${nm} connect 1 0 2 0;`
    const p = check({ patch, source: HOSTY, ...(rt ? { rt } : {}) })
    expect(p.join(' / ')).toMatch(/숨은 캔버스/)
    expect(p.join(' / ')).toMatch(/판 1이 source에서 만드는 글과 달라요/)
  })
  it('옛 판 1 작품: patch = 판 1 생성기 글이면 그대로 열림(뜻이 몰래 바뀌지 않음 — 새 판 다시 만들기는 알림)', () => {
    expect(check({ patch: pdRuntimeV1(SRC).text, source: SRC })).toEqual([])
    expect(check({ patch: pdRuntimeV1(SRC).text, source: SRC, rt: 1 })).toEqual([])
  })
  it('옛 판에서 patch를 한 글자라도 따로 고치면 거절(대조 — 예전엔 받음)', () => {
    const p = check({ patch: `${pdRuntimeV1(SRC).text}\n__send pd-inner obj 50 50 print X;`, source: SRC })
    expect(p.join(' / ')).toMatch(/판 1이 source에서 만드는 글과 달라요/)
  })
  it('판 1에서 [pd host]·[pd canvas] 하위 패치 = 숨은 캔버스에 묶임 → 거절(이유) · 지금 판(rt 2)은 __pdx라 받음', () => {
    for (const name of ['host', 'canvas']) {
      const src = `#N canvas 0 50 450 300 12;\n#N canvas 0 50 450 300 ${name} 0;\n#X obj 10 10 print x;\n#X restore 10 40 pd ${name};\n`
      expect(check({ patch: pdRuntimeV1(src).text, source: src, rt: 1 }).join(' / ')).toMatch(new RegExp(`\\[pd ${name}\\]은 옛 실행 글 판 1에서`))
      expect(check({ patch: pdRuntime(src).text, source: src, rt: PD_RUNTIME_V })).toEqual([])
    }
  })
})

describe('N1 엔진: __send로 pd-host·pd-host.pd·pd-canvas에 아무것도 안 감(검토 재현 그대로)', () => {
  const mod = new (globalThis as any).WebAssembly.Module(WASM)
  for (const nm of ['pd-host.pd', 'pd-host']) for (const base of [0, 1]) it(`${nm} · 번호 ${base}`, () => {
    const e = pdEngine(mod, 48000)
    e.fudi(`__send ${nm} obj 300 10 r zz;\n__send ${nm} obj 300 40 print H;\n__send ${nm} connect ${base} 0 ${base + 1} 0;`); e.fudi('__dsp 1;'); e.log()
    e.fudi('__send zz 5;'); e.render(64)
    expect(e.log()).not.toMatch(/H: 5/)
    e.fudi('clear;'); e.fudi('obj 1 1 osc~ 1;'); e.log(); e.fudi('__send zz 6;'); e.render(64)
    expect(e.log()).not.toMatch(/H: 6/)
  })
  it('__send pd-canvas clear · obj 도 막음(사용자 캔버스는 보통 문장으로만 — 구조 보기에 보이는 길)', () => {
    const e = pdEngine(mod, 48000)
    e.fudi('obj 10 10 r go; obj 10 40 print P; connect 0 0 1 0;')
    e.fudi('__send pd-canvas clear; __send pd-canvas obj 0 0 print sneaky;')
    const g = JSON.parse(e.graph()) as { objects: { text: string }[] }
    expect(g.objects.map((o) => o.text)).toEqual(['r go', 'print P'])
    e.fudi('__send go 3;'); e.render(64); expect(e.log()).toMatch(/P: 3/)
  })
  it('평소 길(__send 받는 이름 · 판 2 __pdx 하위 패치)은 그대로', () => {
    const e = pdEngine(mod, 48000)
    e.fudi(pdRuntime(SRC).text); e.fudi('__dsp 1;'); e.log()
    e.fudi('__send go 4;'); e.render(64)
    expect(e.log()).toMatch(/in: 4/)
  })
})

describe('N3 하위 패치를 지우고 뒤 상자를 고침 → 그대로 됨(짝을 맞는 꼴끼리) · 못 하는 경우 이유가 실제 원인', () => {
  const S2 = '#N canvas 0 50 450 300 12;\n#X obj 10 10 r go;\n#N canvas 0 50 450 300 inner 0;\n#X obj 10 10 inlet;\n#X restore 10 40 pd inner;\n#X obj 10 80 print a;\n'
  it('지우기 + 고치기 한 번에', () => {
    const v = pdRootView(S2)
    expect(v).toBe('obj 10 10 r go;\nobj 10 40 pd inner;\nobj 10 80 print a;')
    const r = pdApplyRootFlat(S2, v, 'obj 10 10 r go;\nobj 10 80 print b;')
    expect(r.ok, r.ok ? '' : r.why).toBe(true)
    if (r.ok) { expect(r.text).not.toMatch(/pd inner/); expect(r.text).toMatch(/print b/); expect(r.text).not.toMatch(/inlet/) }
  })
  it('가운데 끼우기는 이유와 함께 거절(하위 패치 탓이 아님)', () => {
    const v = pdRootView(S2)
    const r = pdApplyRootFlat(S2, v, 'obj 10 10 r go;\nmsg 10 20 hi;\nobj 10 40 pd inner;\nobj 10 80 print a;')
    expect(r.ok).toBe(false)
    if (!r.ok) { expect(r.why).toMatch(/가운데에 끼울 수 없어요/); expect(r.why).not.toMatch(/pd 이름/) }
  })
})

describe('3차: `__send pd …`(엔진을 부리는 쪽 길)은 어떤 판 작품 글에도 못 들어감', () => {
  it('평평한 글 · 판 1 · 판 2 · [table pd]가 있어도 거절', () => {
    expect(check({ patch: '__send pd open x.pd .;' }).join(' / ')).toMatch(/__send/)
    const tsrc = '#N canvas 0 50 450 300 12;\n#X obj 10 10 table pd 3;\n'
    expect(check({ patch: `${pdRuntimeV1(tsrc).text}\n__send pd 1 2 3;`, source: tsrc, rt: 1 }).length).toBeGreaterThan(0)
    expect(check({ patch: `${pdRuntime(SRC).text}\n__send pd open x.pd .;`, source: SRC, rt: PD_RUNTIME_V }).length).toBeGreaterThan(0)
  })
})
