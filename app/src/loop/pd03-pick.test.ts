/**
 * PD-03: 결과 화면의 실제 3D 형태·껍질 위 입자를 **그리기와 같은 투영**으로 고르고, 고른 것에서 원인으로 가고,
 * "지금 한 번만"(상태)과 "앞으로의 규칙"(문서)을 나눈다. 등급: unit(계산) — 화면 조작은 e2e artwork.spec.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { serializeProject } from '../model/session.ts'
import { firstArtworkProject, FIRST_ARTWORK_OSC } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM, formLayout, formsInRect, pickInForms, shellParticleScreen, surfaceScreen, formSelectionValid } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { SimLive, replayLive } from './sim-live.ts'
import { mergeSelection, rulesFor, selectionSize, describeSelection, emptySelection } from './object.ts'

const W = 1000, H = 700
const warm = () => { const p = firstArtworkProject(), book = new SimLive(); let t = 0; for (let i = 0; i < 90; i++) { t += 1 / 60; book.step(p, t, 1 / 60) } return { p, book, t } }

describe('같은 투영으로 고르기', () => {
  it('가운데를 누르면 표면 한 자리(앞쪽), 그 자리의 화면 위치는 누른 곳 가까이', () => {
    const { p, book } = warm(), scenes = book.formScenes(p), l = formLayout(1, W, H)[0]!
    const hit = pickInForms(scenes, l.cx, l.cy, W, H, 0.001) // 입자 반경 0 → 표면만
    expect(hit?.kind).toBe('surface')
    if (hit?.kind !== 'surface') return
    const at = surfaceScreen(scenes[0]!, l, hit.sel.vertex)!
    expect(at[2]).toBeLessThanOrEqual(0)
    expect(Math.hypot(at[0] - l.cx, at[1] - l.cy)).toBeLessThan(l.scale * 0.2)
    expect(formSelectionValid(p, hit.sel)).toBe(true)
  })
  it('앞쪽 껍질 입자의 화면 자리를 누르면 그 입자(실제 시뮬레이션 번호)가 잡힌다 — 2D 자리가 아님', () => {
    const { p, book } = warm(), scenes = book.formScenes(p), l = formLayout(1, W, H)[0]!
    let k = -1, at: [number, number, number] | null = null
    for (let i = 0; i < scenes[0]!.field!.count && k < 0; i++) { const s = shellParticleScreen(scenes[0]!, l, i)!; if (s[2] < -0.2) { k = i; at = s } }
    const hit = pickInForms(scenes, at![0], at![1], W, H, 3)
    expect(hit).toMatchObject({ kind: 'particle', simId: SIM })
    if (hit?.kind === 'particle') { const s2 = shellParticleScreen(scenes[0]!, l, hit.index)!; expect(Math.hypot(s2[0] - at![0], s2[1] - at![1])).toBeLessThanOrEqual(3) }
  })
  it('SPIN-UNDER-PARTICLE: 껍질 입자가 지나가는 자리에서도 "표면만 보기"는 그 아래 표면을 준다(잡아 돌리기가 입자가 있고 없고에 따라 달라지지 않게) — 보통 고르기는 전처럼 입자', () => {
    const { p, book } = warm(), scenes = book.formScenes(p), l = formLayout(1, W, H)[0]!
    let at: [number, number, number] | null = null
    for (let i = 0; i < scenes[0]!.field!.count && !at; i++) { const s = shellParticleScreen(scenes[0]!, l, i)!; if (s[2] < -0.2) at = s }
    if (!at) throw new Error('앞쪽 입자 없음')
    expect(pickInForms(scenes, at[0], at[1], W, H)?.kind).toBe('particle')
    const under = pickInForms(scenes, at[0], at[1], W, H, undefined, true)
    expect(under?.kind).toBe('surface'); expect(under?.kind === 'surface' && under.sel.nodeId).toBe(FORM)
  })
  it('영역으로 끌면 앞쪽 입자들 + 가운데가 들어간 형태', () => {
    const { p, book } = warm(), r = formsInRect(book.formScenes(p), 0, 0, W, H, W, H)
    expect(r.forms).toEqual([FORM])
    expect(r.sim[0]!.indices.length).toBeGreaterThan(50)
    expect(r.sim[0]!.indices.length).toBeLessThan(400) // 뒤쪽은 빠짐
  })
})

describe('고른 형태 → 원인 · 상태 vs 규칙', () => {
  it('고른 형태의 규칙 = 실제 그래프 위쪽(입자·Mapper·바람·발진기), 이름·크기', () => {
    const { p, book } = warm(), l = formLayout(1, W, H)[0]!, hit = pickInForms(book.formScenes(p), l.cx, l.cy, W, H, 0.001)
    if (hit?.kind !== 'surface') throw new Error('no surface')
    const sel = mergeSelection(emptySelection(), { particles: [], shapes: [], form: [hit.sel] }, false)
    expect(selectionSize(sel)).toBe(1); expect(describeSelection(sel)).toBe('3D 형태의 한 자리')
    const r = rulesFor(p, sel)
    expect(r.producers).toEqual([FORM])
    expect(r.ruleNodes).toEqual(expect.arrayContaining([FORM, SIM, 'node-mapper', 'node-sensor-noise', FIRST_ARTWORK_OSC]))
    expect(mergeSelection(sel, { particles: [], shapes: [], form: [hit.sel] }, true).form).toBeUndefined() // Shift로 다시 = 빼기
  })
  it('지금 한 번만(밀기)은 표면 상태만 바꾸고 작품 문서는 그대로 · 상태 기록에 남고 다시 돌리기에 넣으면 재현', () => {
    const { p, book, t } = warm(), before = serializeProject(p), l = formLayout(1, W, H)[0]!
    const hit = pickInForms(book.formScenes(p), l.cx, l.cy, W, H, 0.001); if (hit?.kind !== 'surface') throw new Error('no surface')
    const v0 = book.forms.get(FORM)!.form.v[hit.sel.vertex]!
    expect(book.pokeForm(hit.sel, 'poke', 6, t, 0)).toBeGreaterThan(5)
    expect(book.forms.get(FORM)!.form.v[hit.sel.vertex]).toBeCloseTo(v0 + 6, 5)
    expect(serializeProject(p)).toBe(before)
    const ev = book.events.at(-1)!
    expect(ev).toMatchObject({ op: 'poke', nodeId: FORM, origin: 'user' })
    const a = replayLive(p, { seconds: 3 }), b = replayLive(p, { seconds: 3, events: [ev] })
    const ka = a.series.get(`${FORM}:energy`)!, kb = b.series.get(`${FORM}:energy`)!
    expect(kb.some((x, i) => Math.abs(x - ka[i]!) > 1e-3)).toBe(true) // 누름이 실제로 출렁임을 바꿈(다시 돌려도)
  })
  it('돌리기(spin)는 각도만, 끌기 중 이미 돌렸으면 기록만', () => {
    const { p, book, t } = warm(), f = book.forms.get(FORM)!.form, sel = { nodeId: FORM, key: book.forms.get(FORM)!.key, vertex: 0 }
    const a0 = f.angle
    book.pokeForm(sel, 'spin', 0.5, t, 0); expect(f.angle).toBeCloseTo(a0 + 0.5)
    book.pokeForm(sel, 'spin', 0.5, t, 0, 'user', true); expect(f.angle).toBeCloseTo(a0 + 0.5)
    expect(book.events.filter((e) => e.op === 'spin').length).toBe(2)
    void p
  })
  it('detail·seed가 바뀌면 고른 자리는 다른 메시라 버린다(엉뚱한 꼭짓점 금지)', () => {
    const { p, book } = warm(), sel = { nodeId: FORM, key: book.forms.get(FORM)!.key, vertex: 3 }
    const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: FORM, paramId: 'detail', base: 3 } }] })
    if (!r.ok) throw new Error('tx')
    expect(formSelectionValid(r.state.document, sel)).toBe(false)
    book.step(r.state.document, 2, 1 / 60)
    expect(book.pokeForm(sel, 'poke', 6, 2, 1)).toBe(0)
  })
})
