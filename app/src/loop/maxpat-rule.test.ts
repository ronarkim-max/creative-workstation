/**
 * PK-15 시험(BUILD_SPEC PK-15 "scale→mtof 기존 성공 케이스 + feedback+delay/unknown external 거절 케이스 · sample-vs-control difference").
 * 등급: unit. "Max 뜻 모형"은 이 저장소의 해석기(옮긴 글과 따로 계산) — 실제 Max 출력과의 같음은 실기기 R2에서. 결과만 보지 않고:
 *  옮긴 식 = 모형(100개) · 일부러 실수로 옮긴 변형은 반례를 냄 · 옮기면 뜻이 달라지는 꼴은 이유와 함께 거절 · 상자를 하나씩 빼 보면 출력이 바뀜.
 */
import { describe, expect, it } from 'vitest'
import { analyzeMaxpat } from './maxpat-analyze.ts'
import { compareRule, genToExpr, intervene, modelChain, ruleFromMaxpat, walkChain, type MaxpatRule } from './maxpat-rule.ts'
import { parseMaxpat } from './maxpat-source.ts'
import { runExpr } from '../model/expr.ts'
import { renderExprVoice } from './expr-voice.ts'
import A from './fixtures/maxpat/A-irregular.maxpat?raw'
import voice from './fixtures/maxpat/voice.maxpat?raw'

const a = (() => { const r = parseMaxpat(A, 'A-irregular.maxpat'); if (!r.ok) throw new Error(r.error); return analyzeMaxpat(r.source, { 'voice.maxpat': voice }) })()
const rule = (path: string, mode: 'exact' | 'float' = 'exact'): MaxpatRule => { const r = ruleFromMaxpat(a, path, mode); if ('error' in r) throw new Error(r.error); return r }
const sweep = (lo: number, hi: number, n = 100) => Array.from({ length: n }, (_, i) => lo + ((hi - lo) * i) / (n - 1) + (i % 3 === 1 ? 0.37 : 0)) // 정수·실수 섞어

describe('PK-15 기존 성공 케이스: flonum → scale → * 0.5 → expr → mtof (파일에서)', () => {
  it('입력 100개 — 옮긴 식 = Max 뜻 모형 = PD-08A 손 계산', () => {
    const r = rule('/obj-14')
    expect(r.steps.map((s) => s.text)).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof'])
    expect(r.input).toEqual({ path: '/obj-10', label: 'pitch', int: false })
    const c = compareRule(a, r, '/obj-14', sweep(0, 127))
    expect([c.n, c.same, c.counterexamples]).toEqual([100, 100, []])
    const hand = (v: number) => 440 * 2 ** ((((v - 0) * (1 - 0)) / 127 * 0.5 * 24 + 48 - 69) / 12)
    for (const v of [0, 64, 127, 33.3]) expect(runExpr(r.source, v, 0).value).toBeCloseTo(hand(v), 9)
    // 실수만 지나는 사슬은 옛 옮기기(실수)와도 같음
    expect(compareRule(a, rule('/obj-14', 'float'), '/obj-14', sweep(0, 127)).same).toBe(100)
  })
  it('하위 패치 안으로 들어갔다 나옴(p ratios: inlet → * 1.5 → outlet) · 이름 길(r freq ← s freq)을 거슬러 감', () => {
    const sub = rule('/obj-42')
    expect(sub.steps.map((s) => s.path)).toEqual(['/obj-40/obj-2', '/obj-42'])
    expect(sub.input.path).toBe('/obj-15') // mtof 결과를 보이는 flonum에서 멈춤(숫자 상자 = x, PD-08A 규칙 그대로)
    expect(compareRule(a, sub, '/obj-42', sweep(0, 127)).same).toBe(100)
    const bus = rule('/obj-66')
    expect(bus.steps.map((s) => s.text)).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof', 'ftom'])
    for (const v of [0, 50, 127]) expect(runExpr(bus.source, v, 0).value).toBeCloseTo(v / 127 * 0.5 * 24 + 48, 9) // ftom(mtof(m)) = m
  })
})

describe('PK-15 Max 정수 계산(인자에 점 없음) — 옛 옮기기(실수)는 반례를 숨기지 않음', () => {
  it('number → / 2: exact는 100개 같음 · float 변형은 홀수에서 다름(3 → Max 1, 실수 1.5)', () => {
    const exact = rule('/obj-18'), float = rule('/obj-18', 'float')
    expect(exact.input.int).toBe(true)
    const xs = sweep(-20, 20)
    expect(compareRule(a, exact, '/obj-18', xs).same).toBe(100)
    const c = compareRule(a, float, '/obj-18', xs)
    expect(c.same).toBeLessThan(100)
    expect(modelChain(a, '/obj-18', 3)).toBe(1); expect(modelChain(a, '/obj-18', -3)).toBe(-1); expect(modelChain(a, '/obj-18', 2.9)).toBe(1)
    expect(runExpr(exact.source, -3, 0).value).toBe(-1)
    expect(runExpr(float.source, 3, 0).value).toBe(1.5)
    expect(c.counterexamples[0]).toMatchObject({ max: expect.any(Number), ours: expect.any(Number) })
  })
  it('expr의 $i1·정수 나머지·int() · !/ · 정수 scale — 모형(숫자 해석)과 옮긴 글(우리 식)이 따로 계산해도 100개 같음', () => {
    const box = (id: string, text: string, y: number) => ({ box: { id, maxclass: 'newobj', text, numinlets: 2, numoutlets: 1, patching_rect: [20, y, 80, 22] } })
    const patch = { patcher: { boxes: [{ box: { id: 'in', maxclass: 'flonum', numinlets: 1, numoutlets: 2, patching_rect: [20, 0, 50, 22] } }, box('e1', 'expr ($i1 * 7) % 16', 40), box('d', '/ 3', 80), box('r', '!/ 100', 120), box('s', 'scale 0 100 0 10', 160), box('e2', 'expr $f1 / 2 + int(3.7) - $i1 / 4', 200)],
      lines: [['in', 'e1'], ['e1', 'd'], ['d', 'r'], ['r', 's'], ['s', 'e2']].map(([f, t]) => ({ patchline: { source: [f, 0], destination: [t, 0] } })) } }
    const p = parseMaxpat(JSON.stringify(patch), 'int.maxpat'); if (!p.ok) throw new Error(p.error)
    const b = analyzeMaxpat(p.source)
    const exact = ruleFromMaxpat(b, '/e2'); if ('error' in exact) throw new Error(exact.error)
    const xs = sweep(-40, 40)
    expect(compareRule(b, exact, '/e2', xs)).toMatchObject({ n: 100, same: 100 })
    const float = ruleFromMaxpat(b, '/e2', 'float'); if ('error' in float) throw new Error(float.error)
    expect(compareRule(b, float, '/e2', xs).same).toBeLessThan(50)
    expect(modelChain(b, '/d', 0)).toBe(0) // 0 → (0*7)%16 = 0 → / 3 = 0
    expect(modelChain(b, '/r', 0)).toBe(0) // !/ 100 에 0이 들어오면 0(나누기 0 — Max 결과는 실기기에서 확인)
    expect(walkChain(a, '/obj-33')).toMatchObject({ error: expect.stringContaining('상태를 쌓는') }) // A 파일: counter 위는 상태
  })
})

describe('PK-15 거절(옮기면 뜻이 달라지는 꼴) — 이유와 자리', () => {
  it('오른쪽 입구로 인자가 바뀌는 상자(* 0.25 ← depth)', () => {
    expect(ruleFromMaxpat(a, '/obj-21')).toMatchObject({ error: expect.stringContaining('2번째 입구로 값이 들어와'), at: '/obj-21' })
  })
  it('상태 물체(counter) · 지연 없는 제어 고리(+ 1 ↔ t i i) · 신호 되먹임(tapin~/tapout~) · 모르는 외부 객체', () => {
    expect(ruleFromMaxpat(a, '/obj-34')).toMatchObject({ error: expect.stringContaining('숫자 상자') })
    expect(ruleFromMaxpat(a, '/obj-33')).toMatchObject({ error: expect.stringContaining('counter 0 15'), at: '/obj-32' })
    expect(ruleFromMaxpat(a, '/obj-80')).toMatchObject({ error: expect.stringMatching(/되먹임|출구/) })
    expect(ruleFromMaxpat(a, '/obj-54')).toMatchObject({ error: expect.stringMatching(/상태|되먹임/) })
    expect(ruleFromMaxpat(a, '/obj-63')).toMatchObject({ error: expect.stringMatching(/선이 없어요|옮길 줄 몰라요/) })
    const unknownMid = JSON.parse(A)
    unknownMid.patcher.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-12').box.text = 'fl.warp 0.5'
    const r = parseMaxpat(JSON.stringify(unknownMid), 'x.maxpat'); if (!r.ok) throw new Error(r.error)
    expect(ruleFromMaxpat(analyzeMaxpat(r.source), '/obj-14')).toMatchObject({ error: expect.stringContaining('옮길 줄 몰라요'), at: '/obj-12' })
  })
  it('sample-vs-control: 신호 상자(*~)는 같은 계산을 조절 식으로 옮기되 그렇다고 적음', () => {
    const raw = JSON.parse(A)
    raw.patcher.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-12').box.text = '*~ 0.5'
    const r = parseMaxpat(JSON.stringify(raw), 'x.maxpat'); if (!r.ok) throw new Error(r.error)
    const x = ruleFromMaxpat(analyzeMaxpat(r.source), '/obj-14')
    if ('error' in x) throw new Error(x.error)
    expect(x.notes.join(' ')).toContain('샘플마다 아님')
  })
})

describe('PK-15 개입 실험(§15-4): 상자를 하나씩 빼 보면 출력이 얼마나 바뀌나 — 원인 하나를 정하지 않음', () => {
  it('scale→mtof 사슬의 네 상자 모두 출력에 기여 · 바꾸지 않는 상자(* 1)는 0', () => {
    const r = intervene(a, '/obj-14', sweep(0, 127))
    if ('error' in r) throw new Error(r.error)
    expect(r.contributions.map((c) => c.text)).toEqual(['scale 0 127 0. 1.', '* 0.5', 'expr $f1 * 24 + 48', 'mtof'])
    for (const c of r.contributions) expect(c.meanAbsChange).toBeGreaterThan(0)
    const raw = JSON.parse(A); raw.patcher.boxes.find((b: { box: { id: string } }) => b.box.id === 'obj-12').box.text = '* 1.'
    const p = parseMaxpat(JSON.stringify(raw), 'x.maxpat'); if (!p.ok) throw new Error(p.error)
    const r2 = intervene(analyzeMaxpat(p.source), '/obj-14', sweep(0, 127)); if ('error' in r2) throw new Error(r2.error)
    expect(r2.contributions.find((c) => c.text === '* 1.')!.maxAbsChange).toBe(0)
  })
})

describe('PK-15 gen~ codebox → 우리 식 소리(샘플마다)', () => {
  const code = a.code.find((c) => c.lang === 'genexpr')!.code!
  it('History(초깃값 0.5 포함)·Param·samplerate·twopi — 샘플 단위로 gen 뜻(손으로 쓴 기준)과 같음', () => {
    const g = genToExpr(code); if ('error' in g) throw new Error(g.error)
    expect(g.histories).toEqual(['ph', 'y']); expect(g.params).toEqual([{ name: 'r', value: 3.9 }])
    expect(g.notes.join(' ')).toContain('첫 샘플에만 0.5')
    const sr = 48000, n = 2400, out = renderExprVoice(g.source, n / sr, sr)
    // 기준: gen의 뜻을 손으로 — History는 앞 샘플 값, 줄 순서대로
    let ph = 0, y = 0.5, worst = 0
    for (let i = 0; i < n; i++) { const o = Math.sin(2 * Math.PI * ph) * y; y = 3.9 * y * (1 - y); ph = (ph + 220 / sr) % 1; worst = Math.max(worst, Math.abs(o - out.pcm[i]!)) }
    expect(out.bad).toBe(0)
    expect(worst).toBeLessThan(1e-6) // Float32 PCM
  })
  it('뜻이 갈리는 꼴은 거절: 쓴 뒤 다시 읽는 History · Data · out2 · 모르는 함수(wrap) · if', () => {
    expect(genToExpr('History z(0);\nz = in1 + z * 0.5;\nout1 = z;')).toMatchObject({ error: expect.stringContaining('쓴 뒤에 다시 읽어요') })
    expect(genToExpr('Data d(64);\nout1 = 0;')).toMatchObject({ error: expect.stringContaining('Data') })
    expect(genToExpr('out1 = in1;\nout2 = in1;')).toMatchObject({ error: expect.stringContaining('out2') })
    expect(genToExpr('out1 = wrap(in1, 0, 1);')).toMatchObject({ error: expect.stringContaining('wrap') })
    expect(genToExpr('if (in1 > 0) { out1 = 1; } else { out1 = 0; }')).toMatchObject({ error: expect.stringContaining('if') })
    expect(genToExpr('out1 = a * 2;\na = in1;')).toMatchObject({ error: expect.stringContaining('정하기 전에') })
  })
})
