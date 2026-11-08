/**
 * PD-08A S1(PROPOSED 설계의 첫 조각): Live MIDI 드럼 클립의 노트 → 리듬 성질(밀림·멈춤·타격) → 3D·소리 법칙 → 원래 리듬 그대로 새 Live 클립.
 * 등급: unit(실제 계산 — 결과 바퀴와 같은 SimLive.step·controlAt). Live 쪽 읽기는 desktop/bridges.test.cjs(가짜 Live), 실제 Live는 real-app 대기.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { NoteMaterial, Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { FM_NODE } from './fm.ts'
import { SimLive } from './sim-live.ts'
import { controlAt } from './control-graph.ts'
import { grooveAt, grooveFacts, grooveFactText, grooveNode, notesOnGroove, offsetOf, onsetsOf } from './groove.ts'
import { plan } from './plan.ts'

// 머뭇거리는 드럼 1마디(4박): 킥 0 · 스네어 1.04(살짝 늦음) · 킥 1.5 · 스네어 2.96(살짝 이름) — 그 뒤 4박까지 쉼(멈춤). 하이햇 하나는 뮤트.
const DRUM: NoteMaterial = {
  kind: 'notes', lengthBeats: 4, tempo: 100, sourceId: '/live/t1/c0', sourceName: 'Hesitant Drums',
  notes: [
    { pitch: 36, start: 0, duration: 0.25, velocity: 120, probability: 1, mute: false },
    { pitch: 42, start: 0, duration: 0.1, velocity: 60, probability: 1, mute: false },
    { pitch: 38, start: 1.04, duration: 0.25, velocity: 100, probability: 1, mute: false },
    { pitch: 36, start: 1.5, duration: 0.25, velocity: 90, probability: 0.5, mute: false },
    { pitch: 38, start: 2.96, duration: 0.25, velocity: 110, probability: 1, mute: false },
    { pitch: 42, start: 3.5, duration: 0.1, velocity: 40, probability: 1, mute: true },
  ],
}
const GROOVE = 'node-live-groove'
const edge = (id: string, s: string, sp: string, t: string, tp: string): Op => ({ type: 'edge.connect', args: { edge: { id, source: { nodeId: s, portId: sp }, target: { nodeId: t, portId: tp } } } })
function apply(p: Project, ops: Op[]): Project { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'Live 리듬', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const withGroove = (more: Op[] = []) => apply(firstArtworkProject(), [{ type: 'node.add', args: { node: grooveNode(GROOVE, DRUM), position: { x: 0, y: 700 } } }, ...more])
const setParam = (p: Project, nodeId: string, paramId: string, value: number) => apply(p, [{ type: 'param.set', args: { nodeId, paramId, base: value } }])
const sec = (beats: number) => (beats * 60) / DRUM.tempo

describe('측정한 것(원본 노트)과 해석(박자 칸)을 나눈다', () => {
  it('같은 시각 노트는 한 타격 · 뮤트는 안 침 · 기대 세기 = 세기 × 확률', () => {
    const on = onsetsOf(DRUM)
    expect(on.map((o) => o.beat)).toEqual([0, 1.04, 1.5, 2.96])
    expect(on[0]!.pitches).toEqual([36, 42])
    expect(on[2]!.expected).toBe(45)
  })
  it('밀림·당김은 박자 칸에 따라 다르다(16분 칸이면 1.04는 늦음 · 2.96은 이름) — 원본 노트는 그대로', () => {
    expect(offsetOf(1.04, 4)).toBeCloseTo(0.16, 9)
    expect(offsetOf(2.96, 4)).toBeCloseTo(-0.16, 9)
    expect(offsetOf(1.5, 4)).toBeCloseTo(0, 9) // 8분 뒷박은 16분 칸 위
    expect(offsetOf(1.5, 1)).toBeCloseTo(0.5, 9) // 박 칸이면 반 칸 밀림 — 해석이 다르면 성질이 다르다
    const facts = grooveFacts(DRUM, 4)
    expect(facts.onsets).toBe(4); expect(facts.muted).toBe(1)
    expect(facts.latestMs).toBeCloseTo(24, 6); expect(facts.earliestMs).toBeCloseTo(-24, 6) // 0.04박 × 600ms
    expect(facts.rests).toBe(3) // 0→1.04 · 1.5→2.96(1.46박) · 2.96→다음 바퀴 0(1.04박) — 모두 1박 넘음
    const text = grooveFactText(facts, 4).join('\n')
    expect(text).toMatch(/^측정\(Live 원본\)/m); expect(text).toMatch(/^해석\(박자 칸 박당 4/m); expect(text).toMatch(/^모름:/m)
  })
})

describe('시각마다 계산하는 세 출력', () => {
  const n = grooveNode(GROOVE, DRUM) as ReturnType<typeof grooveNode> & { material: NoteMaterial }
  it('타격은 치는 순간 최대이고 사라진다 · 밀림은 다음 타격까지 유지 · 멈춤은 긴 쉼에서만 오른다', () => {
    expect(grooveAt(n, 'hit', sec(1.04) + 1e-6)).toBeCloseTo(100 / 127, 3)
    expect(grooveAt(n, 'hit', sec(1.04) + 0.25)).toBeLessThan(0.3 * (100 / 127)) // 1.5박(0.9초) 타격 전
    expect(grooveAt(n, 'push', sec(1.2))).toBeCloseTo(0.16, 9)
    expect(grooveAt(n, 'push', sec(3.2))).toBeCloseTo(-0.16, 9)
    expect(grooveAt(n, 'rest', sec(1.3))).toBe(0)
    expect(grooveAt(n, 'rest', sec(2.9))).toBeGreaterThan(0.3) // 1.5 이후 1.4박 지남(1박 넘음)
    expect(grooveAt(n, 'push', sec(4 + 1.2))).toBeCloseTo(0.16, 9) // 되풀이
  })
  it('템포 값을 바꾸면 같은 노트가 더 빨리 지나간다(작품 시계 × 템포 — Live 재생 위치와 맞춘 것 아님)', () => {
    const fast = setParam(withGroove(), GROOVE, 'tempo', 200).composition.nodes[GROOVE]! as typeof n
    expect(grooveAt(fast, 'push', sec(1.2) / 2)).toBeCloseTo(0.16, 9)
  })
})

describe('작품에 잇기: 리듬의 성질이 3D·소리의 법칙을 바꾼다(값 복사 아님 — 시간 구조)', () => {
  const run = (p: Project, frames = 300) => { const book = new SimLive(), e: number[] = []; let t = 0; for (let k = 0; k < frames; k++) { t += 1 / 30; e.push(book.step(p, t, 1 / 30).get(`${FORM}:energy`) ?? 0) } return e }
  it('밀림 → 3D Push · 멈춤 → 3D Twist: 실행 판정 통과, 표면이 달라지고 plan이 이 노드를 실제 3D 조절로 말함', () => {
    const p = withGroove([edge('g-push', GROOVE, 'push', FORM, 'push'), edge('g-rest', GROOVE, 'rest', FORM, 'twist')])
    const ex = analyzeExecution(p.composition); expect(ex.ok && ex.executable).toBe(true)
    const a = run(firstArtworkProject()), b = run(p)
    expect(a.some((v, i) => Math.abs(v - b[i]!) > 1e-6)).toBe(true)
    expect(plan(p).nodes.find((x) => x.id === GROOVE)?.why.join(' ')).toMatch(/3D/)
  })
  it('타격 → FM 소리 변조: 소리 조절 값이 원본 타격 시각에 튄다', () => {
    const p = withGroove([{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } }, edge('g-hit', GROOVE, 'hit', FM_NODE, 'mod')])
    expect(controlAt(p, FM_NODE, 'mod', sec(1.04) + 1e-4)).toBeCloseTo(100 / 127, 2)
    expect(controlAt(p, FM_NODE, 'mod', sec(0.9))).toBeLessThan(0.1) // 0박 킥이 0.54초 동안 사라짐(e^-2.7)
  })
  it('박자 칸(해석)을 8분으로 바꾸면 같은 노트에서 다른 밀림 → 다른 3D', () => {
    const p = withGroove([edge('g-push', GROOVE, 'push', FORM, 'push')])
    const q = setParam(p, GROOVE, 'grid', 1)
    const a = run(p), b = run(q)
    expect(a.some((v, i) => Math.abs(v - b[i]!) > 1e-6)).toBe(true)
    expect(q.composition.nodes[GROOVE]!.material).toEqual(DRUM) // 원본 노트는 그대로
  })
})

describe('되돌려 보내기·저장', () => {
  it('원래 타격 시각 그대로 새 클립 노트(높이는 작품 값, 음계 반올림 없음 · 세기는 원본)', () => {
    const notes = notesOnGroove(DRUM, [0, 0.5, 1, 0.25])
    expect(notes.map((x) => x.start)).toEqual([0, 1.04, 1.5, 2.96])
    expect(notes.map((x) => x.pitch)).toEqual([36, 48, 60, 42])
    expect(notes.map((x) => x.velocity)).toEqual([120, 100, 90, 110])
    expect(notes[0]!.duration).toBe(0.1) // 그 타격의 가장 짧은 노트
  })
  it('저장하고 다시 열어도 원본 노트·출처가 그대로 · 이상한 노트는 열기에서 거절', () => {
    const p = withGroove([edge('g-push', GROOVE, 'push', FORM, 'push')])
    const back = parseProject(serializeProject(p)); if (!back.ok) throw new Error(back.error.message)
    expect(back.document.composition.nodes[GROOVE]!.material).toEqual(DRUM)
    const bad = JSON.parse(serializeProject(p)); bad.composition.nodes[GROOVE].material.notes[0].pitch = 300
    expect(parseProject(JSON.stringify(bad)).ok).toBe(false)
  })
})
