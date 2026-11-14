/**
 * PD-04: 고른 것의 실제 생성 부분을 자르고(어디까지 담나), 그 순간 상태를 담고, 조각만 따로 펼쳐 법칙·입력·상태를 바꿔 다시 돌린다.
 * 등급: unit(실제 계산 — 같은 결과 바퀴 함수). 화면은 e2e.
 */
import { describe, expect, it } from 'vitest'
import { firstArtworkProject, FIRST_ARTWORK_OSC as OSC } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { SimLive } from './sim-live.ts'
import { rulesFor } from './object.ts'
import { applyState, cutFragment, fragmentProject, runFragment, snapshotState, socketKey } from './cut.ts'
import { analyzeExecution } from '../model/execution.ts'

const warm = (seconds = 2) => { const p = firstArtworkProject(), book = new SimLive(); let t = 0; for (let i = 0; i < seconds * 60; i++) { t += 1 / 60; book.step(p, t, 1 / 60) } book.lastT = t; return { p, book } }
const formSel = { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] }
const series = (r: ReturnType<typeof runFragment>, what: string) => r.outputs.find((o) => o.what === what)?.values ?? []

describe('의존성 자르기(어디까지 담나)', () => {
  it('기본은 아무것도 안 자름 = 규칙 전부, 소켓 없음 · 자르면 그 자리가 소켓이 된다 · 만든 곳은 못 자른다', () => {
    const { p } = warm(0.1), r = rulesFor(p, formSel)
    const all = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [], carry: [] }, 0)
    expect(all.nodes).toEqual(expect.arrayContaining([FORM, SIM, OSC, 'node-mapper', 'node-sensor-noise']))
    expect(all.closure.sockets).toEqual([])
    const cut = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [SIM, 'node-sensor-noise', FORM], carry: [] }, 0)
    expect(cut.nodes).toContain(FORM) // 만든 곳은 그대로
    expect(cut.nodes).not.toContain(SIM)
    expect(cut.closure.sockets.map((s) => `${s.nodeId}.${s.portId}`).sort()).toEqual(['node-form3d.field', 'node-mapper.in'])
    expect(cut.closure.runnable).toBe('needs-inputs')
  })
})

describe('그 순간 상태 담기', () => {
  it('담은 상태 = 지금 장부의 실제 값(반올림 1e-4), 담으면 Closure가 "함께 담음"이라고 말함', () => {
    const { p, book } = warm(), r = rulesFor(p, formSel)
    const c = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [], carry: [FORM, SIM] }, 0, book)
    expect(c.state.map((s) => s.kind).sort()).toEqual(['form', 'sim'])
    const f = c.state.find((s) => s.kind === 'form')!, live = book.forms.get(FORM)!.form
    expect(f.data[0]!.length).toBe(live.vertexCount)
    expect(Math.abs(f.data[0]![7]! - live.d[7]!)).toBeLessThanOrEqual(5e-5)
    expect(c.closure.state.find((s) => s.nodeId === FORM)!.carried).toBe(true)
    expect(c.closure.state.find((s) => s.nodeId === OSC)!.carried).toBe(false)
  })
  it('다른 장부에 넣으면 같은 상태가 되고, 열쇠가 다르면 넣지 않는다', () => {
    const { p, book } = warm(), snap = snapshotState(book, p, FORM)!, other = new SimLive()
    other.step(p, 1e-6, 1e-6)
    expect(applyState(other, FORM, snap)).toBe(true)
    expect(Array.from(other.forms.get(FORM)!.form.d).every((v, i) => Math.abs(v - snap.data[0]![i]!) < 1e-6)).toBe(true)
    expect(applyState(other, FORM, { ...snap, key: '3|5' })).toBe(false)
  })
})

describe('조각 작업대(펼쳐서 고치고 다시 돌리기)', () => {
  const { p, book } = warm(), r = rulesFor(p, formSel)
  const frag = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [SIM], carry: [FORM] }, 0, book)
  it('조각만으로 된 작품이 실행 판정을 통과하고 결과 그림에 형태가 이어진다', () => {
    const { project, problems } = fragmentProject(frag.ruleJson, frag.closure)
    expect(problems).toEqual([])
    expect(analyzeExecution(project.composition).ok).toBe(true)
    expect(project.composition.edges['frag-to-image']?.source.nodeId).toBe(FORM)
  })
  it('담은 상태에서 시작하면 처음부터 시작한 것과 다르게 출렁인다(상태가 실제로 이식됨)', () => {
    const a = runFragment(frag.ruleJson, frag.closure, frag.state, {}, 1), b = runFragment(frag.ruleJson, frag.closure, frag.state, { useState: false }, 1)
    expect(a.startedFromState).toEqual([FORM])
    expect(series(a, '3D 표면 출렁임')[0]).not.toBeCloseTo(series(b, '3D 표면 출렁임')[0]!, 3)
  })
  it('법칙(Tension)을 고치면 출력이 바뀌고, 잘린 입자 자리(field)에 고정 값을 넣는 건 그림 입력이라 못 함 · 잘린 바람 쪽은 고정 값으로 구동', () => {
    const base = runFragment(frag.ruleJson, frag.closure, frag.state)
    const tense = runFragment(frag.ruleJson, frag.closure, frag.state, { params: { [FORM]: { tension: 30 } } })
    expect(series(tense, '3D 표면 출렁임')).not.toEqual(series(base, '3D 표면 출렁임'))
    expect(frag.closure.sockets.some((s) => s.portId === 'field' && s.domain === 'image')).toBe(true)
    const bad = runFragment(frag.ruleJson, frag.closure, frag.state, { sockets: { [socketKey(FORM, 'field')]: 1 } })
    expect(bad.problems.join()).toMatch(/image 입력에는 고정 숫자를 넣을 수 없어요/)
    const cut2 = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [SIM, 'node-mapper', 'node-sensor-noise'], carry: [] }, 0)
    const push = cut2.closure.sockets.find((x) => x.portId === 'push')!
    const calm = runFragment(cut2.ruleJson, cut2.closure, [], { sockets: { [socketKey(push.nodeId, 'push')]: 0 } }), windy = runFragment(cut2.ruleJson, cut2.closure, [], { sockets: { [socketKey(push.nodeId, 'push')]: 2 } })
    expect(series(windy, '3D 표면 출렁임')).not.toEqual(series(calm, '3D 표면 출렁임'))
  })
  it('틀린 값(범위 밖)은 명령이 거절하고 문제로 돌려준다(작품은 그대로)', () => {
    const r2 = runFragment(frag.ruleJson, frag.closure, frag.state, { params: { [FORM]: { tension: 999 } } })
    expect(r2.problems.length).toBeGreaterThan(0)
  })
})
