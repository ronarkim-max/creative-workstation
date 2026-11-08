/** PD-12 GAP-023 장면 전환(SCENE-01). 등급: unit(결과 바퀴와 같은 SimLive.step · 같은 명령 실행기 · 같은 저장 형식). */
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SimLive } from './sim-live.ts'
import { morphProject, sceneStartAt, ScenePlayer, structureDiffers } from './scene.ts'
import { keepOps } from '../app/scene-bar.tsx'

function withParam(p: Project, nodeId: string, paramId: string, base: number): Project {
  const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'v', origin: 'user', ops: [{ type: 'param.set', args: { nodeId, paramId, base } }] })
  if (!r.ok) throw new Error(r.error.message)
  return r.state.document
}
const a = firstArtworkProject()
const formParam = a.composition.nodes[FORM]!.params.find((q) => q.id === 'tension')!
const b = withParam(a, FORM, formParam.id, (formParam.min ?? 0) + ((formParam.max ?? 1) - (formParam.min ?? 0)) * 0.9)
const valueIn = (p: Project) => p.composition.nodes[FORM]!.params.find((q) => q.id === formParam.id)!.base

describe('섞기: 숫자 값만 서서히, 구조는 도착 장면 것', () => {
  it('k=0 → 출발 값, k=1 → 도착 문서 그대로, 사이는 직선', () => {
    expect(valueIn(morphProject(a, b, 0))).toBeCloseTo(valueIn(a), 9)
    expect(morphProject(a, b, 1)).toBe(b)
    expect(valueIn(morphProject(a, b, 0.5))).toBeCloseTo((valueIn(a) + valueIn(b)) / 2, 9)
    expect(valueIn(morphProject(a, b, 7))).toBe(valueIn(b)) // 넘으면 도착에서 멈춤
  })
  it('섞어도 원래 문서는 그대로(연주 값 — 작품 기록 안 바뀜)', () => {
    const before = serializeProject(a)
    morphProject(a, b, 0.3)
    expect(serializeProject(a)).toBe(before)
  })
  it('둘 다 정수인 값(detail·seed)은 반에서 한 번에 — 사이 값을 만들지 않음', () => {
    const c = withParam(a, FORM, 'seed', 700)
    const seedIn = (p: Project) => p.composition.nodes[FORM]!.params.find((q) => q.id === 'seed')!.base
    expect(seedIn(morphProject(a, c, 0.3))).toBe(seedIn(a)); expect(seedIn(morphProject(a, c, 0.6))).toBe(700)
  })
  it('도착 장면에만 있는 노드는 자기 값, 구조가 다르면 표시', () => {
    expect(structureDiffers(a, b)).toBe(false)
    const fewer = structuredClone(a); fewer.composition.nodeOrder = fewer.composition.nodeOrder.filter((id) => id !== FORM); delete fewer.composition.nodes[FORM]
    fewer.composition.edgeOrder = fewer.composition.edgeOrder.filter((e) => { const x = fewer.composition.edges[e]!; return x.source.nodeId !== FORM && x.target.nodeId !== FORM })
    expect(structureDiffers(fewer, b)).toBe(true)
    expect(valueIn(morphProject(fewer, b, 0.2))).toBe(valueIn(b))
  })
  it('섞은 문서로 결과 바퀴를 돌리면 3D가 두 장면 사이에 있음(실제 계산)', () => {
    const run = (p: Project) => { const s = new SimLive(); let e = 0, t = 0; for (let i = 0; i < 60; i++) { t += 1 / 30; e = s.step(p, t, 1 / 30).get(`${FORM}:energy`) ?? 0 } return e }
    const ea = run(a), eb = run(b), em = run(morphProject(a, b, 0.5))
    expect(ea).not.toBeCloseTo(eb, 6)
    // 반쯤 섞은 문서는 실제 계산 결과를 바꿈(두 장면 어느 쪽과도 같지 않음 — 비선형 계산이라 꼭 사이에 있지는 않음)
    expect(Math.abs(em - ea)).toBeGreaterThan(1e-6); expect(Math.abs(em - eb)).toBeGreaterThan(1e-6)
  })
})

describe('언제·연주기', () => {
  const on = { on: true, bpm: 120, beatsPerBar: 4 }
  it('다음 박(0.5초)·다음 마디(2초) · 템포가 꺼지면 지금', () => {
    expect(sceneStartAt(1.1, 'beat', on)).toBeCloseTo(1.5, 9)
    expect(sceneStartAt(1.1, 'bar', on)).toBeCloseTo(2, 9)
    expect(sceneStartAt(1.1, 'bar', { ...on, on: false })).toBe(1.1)
    expect(sceneStartAt(1.1, 'now', on)).toBe(1.1)
  })
  it('서서히: 기다림 → 0..1 → 끝나면 도착 장면에 섬 · 노브 섞기 · 멈추기', () => {
    const p = new ScenePlayer()
    p.go('v1', 1.1, 'bar', { kind: 'fade', seconds: 2 }, on)
    expect(p.at(1.5)).toMatchObject({ waiting: true, k: 0, fromId: 'original', toId: 'v1' })
    expect(p.at(3)!.k).toBeCloseTo(0.5, 9)
    expect(p.at(4.5)).toMatchObject({ k: 1, toId: 'v1' })
    expect(p.current).toBe('v1')
    p.go('original', 5, 'now', { kind: 'instant' }, on)
    expect(p.at(5)).toMatchObject({ k: 1, toId: 'original' })
    p.mix('original', 'v1', 0.25)
    expect(p.at(99)).toMatchObject({ k: 0.25, fromId: 'original', toId: 'v1' })
    p.stop(); expect(p.at(100)).toBeNull()
  })
})

describe('남기기·박자는 작품 기록(실행 취소 한 칸), 저장 형식', () => {
  it('keepOps: 다른 값만 param.set, 같은 값·없는 노드는 안 건드림', () => {
    const ops = keepOps(a, morphProject(a, b, 0.5))
    expect(ops).toEqual([{ type: 'param.set', args: { nodeId: FORM, paramId: formParam.id, base: (valueIn(a) + valueIn(b)) / 2 } }])
    expect(keepOps(a, a)).toEqual([])
  })
  it('timing.set: 범위 검사 · 저장/다시 열기 그대로 · 틀린 값 거절', () => {
    const r = executeTransaction({ document: a, revision: 0 }, { id: 't', label: '박자', origin: 'user', ops: [{ type: 'timing.set', args: { timing: { on: true, bpm: 96, beatsPerBar: 3 } } }] })
    if (!r.ok) throw new Error(r.error.message)
    const back = parseProject(serializeProject(r.state.document)); if (!back.ok) throw new Error(back.error.message)
    expect(back.document.timing).toEqual({ on: true, bpm: 96, beatsPerBar: 3 })
    const bad = executeTransaction({ document: a, revision: 0 }, { id: 't', label: '박자', origin: 'user', ops: [{ type: 'timing.set', args: { timing: { on: true, bpm: 9999, beatsPerBar: 3 } } }] })
    expect(bad.ok).toBe(false)
    const raw = JSON.parse(serializeProject(r.state.document)); raw.timing.beatsPerBar = 0
    expect(parseProject(JSON.stringify(raw)).ok).toBe(false)
  })
})
