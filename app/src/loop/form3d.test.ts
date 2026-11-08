/**
 * PD-00/PD-01: 첫 작품(fixture)과 실제 3D 형태. 등급: unit(실제 계산 — 그리기·소리 장치는 e2e·사용자).
 * 확인하는 것: 작품이 검사를 통과하고 한 결과 바퀴에서 입자·형태·발진기가 함께 돌며, 구조/값을 바꾸면 **실제 상태**가 바뀌고, 되돌리면 같아진다.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { validateProject } from '../model/validate.ts'
import { analyzeExecution } from '../model/execution.ts'
import type { Project } from '../model/types.ts'
import { FIRST_ARTWORK_OSC, FIRST_ARTWORK_TARGETS, firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM, SurfaceForm, formSettings, formNode, icosphere, isFormNode, resultFormIds } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM, resultSimIds, directResultSimIds } from './particles.ts'
import { SimLive, replayLive } from './sim-live.ts'
import { plan } from './plan.ts'
import { fmVoices } from './fm.ts'
import { traceControl } from './control-graph.ts'
// PD-00 기준 작품 파일(고정): 코드가 만드는 작품과 글자까지 같아야 한다 — 다르면 작품이 몰래 바뀐 것(의도한 변경이면 파일을 다시 만들고 이유를 커밋에)
import w1Json from '../../fixtures/benchmarks/W1-first-artwork.v3.json?raw'

const apply = (p: Project, ops: Op[]): Project => {
  const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops })
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.state.document
}
/** 고정 간격으로 n바퀴 돌린 장부 */
const run = (p: Project, seconds: number, dt = 1 / 60) => { const book = new SimLive(); let t = 0, live = new Map<string, number>(); for (let i = 0; i < Math.round(seconds / dt); i++) { t += dt; live = book.step(p, t, dt) } return { book, live } }
const surface = (book: SimLive) => Array.from(book.forms.get(FORM)!.form.d)

describe('icosphere', () => {
  it('detail마다 꼭짓점 수가 맞고 이웃이 5~6개', () => {
    expect([1, 2, 3, 4, 5].map((d) => icosphere(d).pos.length / 3)).toEqual([12, 42, 162, 642, 2562])
    const m = icosphere(3), degs = new Set<number>()
    for (let i = 0; i < m.pos.length / 3; i++) degs.add(m.nbrStart[i + 1]! - m.nbrStart[i]!)
    expect([...degs].sort()).toEqual([5, 6])
  })
})

describe('SurfaceForm (실제 표면 상태)', () => {
  const s = formSettings(formNode())
  it('결정적: 같은 seed·같은 입력열이면 비트까지 같다', () => {
    const a = new SurfaceForm(3, 5), b = new SurfaceForm(3, 5)
    for (let i = 0; i < 120; i++) { a.step(1 / 60, s, { push: Math.sin(i / 9), pulse: 0.2, twist: 0 }); b.step(1 / 60, s, { push: Math.sin(i / 9), pulse: 0.2, twist: 0 }) }
    expect(Array.from(a.d)).toEqual(Array.from(b.d))
  })
  it('입력이 없으면 가만히, 바람(push)이 있으면 출렁임(energy)이 생기고 감쇠로 잦아든다', () => {
    const f = new SurfaceForm(3, 5)
    for (let i = 0; i < 60; i++) f.step(1 / 60, s, { push: 0, pulse: 0, twist: 0 })
    expect(f.energy()).toBe(0)
    for (let i = 0; i < 90; i++) f.step(1 / 60, s, { push: 1.5, pulse: 0, twist: 0 })
    const driven = f.energy()
    expect(driven).toBeGreaterThan(0.02)
    for (let i = 0; i < 600; i++) f.step(1 / 60, s, { push: 0, pulse: 0, twist: 0 })
    expect(f.energy()).toBeLessThan(driven * 0.05)
  })
  it('입자 자리(field)가 실제로 표면을 누른다 — 같은 입력에 입자만 다르면 표면이 다르다', () => {
    const a = new SurfaceForm(3, 5), b = new SurfaceForm(3, 5)
    const x = Float32Array.from({ length: 200 }, (_, i) => (i * 0.37) % 1), y = Float32Array.from({ length: 200 }, (_, i) => (i * 0.61) % 1)
    for (let i = 0; i < 60; i++) { a.step(1 / 60, s, { push: 0, pulse: 0, twist: 0, field: { x, y, count: 200 } }); b.step(1 / 60, s, { push: 0, pulse: 0, twist: 0 }) }
    expect(a.energy()).toBeGreaterThan(0.005)
    expect(b.energy()).toBe(0)
  })
  it('비정상 입력(NaN·무한)은 0으로 — 상태가 퍼지지 않는다', () => {
    const f = new SurfaceForm(2, 1)
    for (let i = 0; i < 30; i++) f.step(1 / 60, s, { push: Number.NaN, pulse: Infinity, twist: -Infinity })
    expect(Array.from(f.d).every(Number.isFinite)).toBe(true)
  })
})

describe('첫 작품 fixture (PD-00)', () => {
  const p = firstArtworkProject()
  it('문서 검사·실행 판정 통과, 3D 형태·발진기 되먹임은 상태를 거쳐 막히지 않음', () => {
    expect(validateProject(p)).toEqual([])
    const ex = analyzeExecution(p.composition)
    expect(ex.ok).toBe(true)
    if (ex.ok) expect(ex.edges.filter((e) => e.reasons.length)).toEqual([])
  })
  it('기준 작품 파일 W1-first-artwork.v3.json과 글자까지 같다(고정 fixture)', () => {
    expect(serializeProject(p)).toBe(w1Json)
  })
  it('저장 → 다시 열기 → 다시 저장이 글자까지 같다(v3)', () => {
    const text = serializeProject(p), r = parseProject(text)
    expect(r.ok).toBe(true)
    if (r.ok) expect(serializeProject(r.document)).toBe(text)
  })
  it('실행 계획: 형태 = 실제 3D, 입자는 결과에 바로가 아니라 형태를 거쳐 돌아감, 소리 = 실제', () => {
    expect(resultFormIds(p)).toEqual([FORM])
    expect(directResultSimIds(p)).toEqual([])
    expect(resultSimIds(p)).toEqual([SIM])
    const pl = plan(p), ex = (id: string) => pl.nodes.find((n) => n.id === id)!.executors
    expect(ex(FORM)).toContain('form')
    expect(ex(SIM)).toEqual(expect.arrayContaining(['sim', 'form']))
    expect(ex('node-audio-fm')).toContain('web-audio')
    expect(ex(FIRST_ARTWORK_OSC)).toContain('state')
    expect(ex('node-mapper')).toEqual(expect.arrayContaining(['sim', 'form']))
    expect(pl.nodes.every((n) => !n.executors.includes('mock-visual'))).toBe(true) // MOCK 그림 없음
  })
  it('한 바퀴에서 셋이 같이 돈다: 입자 정렬도·표면 출렁임·발진기 질서도가 모두 실제 값', () => {
    const { book, live } = run(p, 4)
    expect(book.entries.has(SIM) && book.forms.has(FORM) && book.oscs.has(FIRST_ARTWORK_OSC)).toBe(true)
    expect(live.get(SIM)!).toBeGreaterThan(0)
    expect(live.get(`${FORM}:energy`)!).toBeGreaterThan(0.01)
    expect(live.get(`${FIRST_ARTWORK_OSC}:order`)!).toBeGreaterThan(0)
    // 소리: 실제 엔진이 받는 변조 지수 = 기본 × 정렬도(입자 상태를 거침)
    const { voices } = fmVoices(p, 4, () => 1, undefined, live)
    expect(voices.get('node-audio-fm')!.index).toBeGreaterThan(0)
  })
  it('원인 찾기: 소리에서 거슬러 가면 입자·바람까지, 형태에서 거슬러 가면 입자·바람·발진기까지(상태를 거침)', () => {
    expect(traceControl(p, 'node-audio-fm', 'mod', true).nodes).toEqual(expect.arrayContaining([SIM, 'node-mapper', 'node-sensor-noise']))
    expect(traceControl(p, FORM, 'pulse', true).nodes).toEqual(expect.arrayContaining([FIRST_ARTWORK_OSC, FORM]))
    expect(traceControl(p, FIRST_ARTWORK_OSC, 'coupling', true).nodes).toEqual(expect.arrayContaining([FORM, SIM, 'node-mapper', 'node-sensor-noise', FIRST_ARTWORK_OSC]))
  })
  it('구조를 바꾸면 실제 표면이 바뀌고, 되돌리면(원래 문서) 비트까지 같다', () => {
    const base = surface(run(p, 3).book)
    const noSwarm = apply(p, [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-form' } }])
    expect(surface(run(noSwarm, 3).book)).not.toEqual(base)
    const stiff = apply(p, [{ type: 'param.set', args: { nodeId: FORM, paramId: 'tension', base: 30 } }])
    expect(surface(run(stiff, 3).book)).not.toEqual(base)
    expect(surface(run(p, 3).book)).toEqual(base) // 원래 문서는 그대로(명령은 새 문서)
  })
  it('잠깐 꺼 보기(형태): 발진기가 받는 결합이 사라져 질서도 시계열이 달라진다 — 3D가 실제 원인', () => {
    const a = replayLive(p, { seconds: 6 }), b = replayLive(p, { seconds: 6, off: new Set([FORM]) })
    const ra = a.series.get(`${FIRST_ARTWORK_OSC}:order`)!, rb = b.series.get(`${FIRST_ARTWORK_OSC}:order`)!
    expect(ra.length).toBe(rb.length)
    expect(ra.some((v, i) => Math.abs(v - rb[i]!) > 1e-3)).toBe(true)
  })
  it('뜯기/조립 대상 두 개가 작품 안의 실제 노드를 가리킨다', () => {
    for (const t of Object.values(FIRST_ARTWORK_TARGETS)) for (const id of t.nodes) expect(p.composition.nodes[id]).toBeDefined()
    expect(isFormNode(p.composition.nodes[FIRST_ARTWORK_TARGETS.b.nodes[0]])).toBe(true)
  })
  it('결과에서 빼면 형태 상태를 지운다(자원)', () => {
    const book = new SimLive(); book.step(p, 1 / 60, 1 / 60)
    expect(book.forms.size).toBe(1)
    book.step(apply(p, [{ type: 'edge.disconnect', args: { edgeId: 'edge-form-result' } }]), 2 / 60, 1 / 60)
    expect(book.forms.size).toBe(0)
  })
})
