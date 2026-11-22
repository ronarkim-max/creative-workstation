/**
 * R4_REMAINING 7번 — WORLD-LANE-TOUCH(ASSUMPTION)를 장면 막대 남기기 · XY 끌기 · AI 값 바꾸기에도 같은 함수(touchHeldLanes)로.
 * 등급: unit(진짜 저장소·명령·제안 경로·실행 취소 · 가짜 운전대의 월드 시계). 화면 길은 e2e/lane-touch-paths.spec.ts.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { defaultTimeline } from '../model/timeline.ts'
import { addWorldLane, lanesOf, setWorldLanePoint, touchHeldLanes } from '../model/world-lanes.ts'
import { applyProposal, createProposal, forkExperiment, proposalFromExperiment } from '../model/session.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { ShadowRuntime } from '../loop/shadow.ts'
import { resultClock } from './result-clock.ts'
import { scheduleAt } from './shadow-apply.ts'
import { scheduleOnAudio, setSchedEngine } from './sched-audio.ts'
import type { FmVoice } from './audio-engine.ts'
import { resourceKey, type Op } from '../model/commands.ts'
import { worldClock } from '../loop/world-clock.ts'
import { aiLaneTouch, applyAI, withLaneTouch } from '../loop/lane-touch.ts'
import { transaction } from './editing.ts'
import { laneTouchOps } from './world-lane-touch.ts'
import { keepOps } from './scene-bar.tsx'

/** 값이 움직이는 노드 값 둘(a·b)에 레인 · 셋째(c)는 레인 없음 */
const setup = () => {
  const store = createDocumentStore(createSeedProject()), doc = store.getSnapshot().document
  const all = Object.values(doc.composition.nodes).flatMap((n) => n.params.filter((q) => q.max > q.min).map((q) => ({ node: n, param: q })))
  const [a, b, c] = all as [typeof all[0], typeof all[0], typeof all[0]]
  let tl = defaultTimeline(doc)
  for (const [id, x] of [['wl-a', a], ['wl-b', b]] as const) tl = setWorldLanePoint(addWorldLane(tl, { id, node: x.node.id, param: x.param.id, min: x.param.min, max: x.param.max, points: [] }), id, 0, 0, 'linear')
  expect(store.dispatch(transaction([{ type: 'timeline.set', args: { timeline: tl } }], 'lanes')).ok).toBe(true)
  return { store, a, b, c }
}
type X = ReturnType<typeof setup>['a']
const set = (x: X, u: number): Op => ({ type: 'param.set', args: { nodeId: x.node.id, paramId: x.param.id, base: x.param.min + (x.param.max - x.param.min) * u } })
const pts = (store: ReturnType<typeof createDocumentStore>, id: string) => lanesOf(store.getSnapshot().document.timeline).find((l) => l.id === id)!.points.map((p) => [p.beat, p.value])
let beat = 0, playing = false
afterEach(() => { worldClock.setDriver(null); playing = false; beat = 0; worldClock.seek(0) })

describe('R4-7 타임라인이 잡은 값을 노브 밖에서 고쳐도 그 자리에 점', () => {
  it('공통 함수: 잡힌 값마다 점 · 잡히지 않은 값은 건드리지 않음 · 잡힌 값이 없으면 null', () => {
    const { store, a, b, c } = setup(), tl = store.getSnapshot().document.timeline
    const ops = [set(a, 0.5), set(c, 0.9), set(b, 0.25)]
    const out = touchHeldLanes(tl, ops.map((o) => o.args as never), 4)!
    expect(lanesOf(out).map((l) => l.points.map((p) => [p.beat, p.value]))).toEqual([[[0, 0], [4, 0.5]], [[0, 0], [4, 0.25]]])
    expect(touchHeldLanes(tl, [set(c, 0.9).args as never], 4)).toBeNull()
  })
  it('장면 막대 남기기: keepOps 값 + 그 자리 점 = 한 칸 · 실행 취소로 둘 다', () => {
    const { store, a, b } = setup(), original = store.getSnapshot().document
    const performed = structuredClone(original)
    performed.composition.nodes[a.node.id]!.params.find((q) => q.id === a.param.id)!.base = a.param.min + (a.param.max - a.param.min) * 0.75
    worldClock.seek(8)
    const ops = withLaneTouch(original, keepOps(original, performed))
    expect(ops.map((o) => o.type)).toEqual(['param.set', 'timeline.set'])
    expect(store.dispatch(transaction(ops, '장면 값 남기기')).ok).toBe(true)
    expect(pts(store, 'wl-a')).toEqual([[0, 0], [8, 0.75]]); expect(pts(store, 'wl-b')).toEqual([[0, 0]])
    store.undo(); expect(pts(store, 'wl-a')).toEqual([[0, 0]])
    void b
  })
  it('XY 끌기(가로·세로 둘을 한 제스처): 멈춤 = 각 레인에 점 하나(끄는 동안 쌓이지 않음) · 재생 중 = 지나간 자리마다 · 놓으면 한 칸', () => {
    const { store, a, b, c } = setup()
    worldClock.seek(4)
    expect(store.beginGesture('control-x', 'XY').ok).toBe(true)
    for (const u of [0.2, 0.3, 0.4]) expect(store.updateGesture(transaction(laneTouchOps(store, [set(a, u), set(b, 1 - u), set(c, u)]), 'XY')).ok).toBe(true)
    store.commitGesture()
    expect(pts(store, 'wl-a')).toEqual([[0, 0], [4, 0.4]]); expect(pts(store, 'wl-b')).toEqual([[0, 0], [4, 0.6]])
    store.undo(); expect(pts(store, 'wl-a')).toEqual([[0, 0]]); expect(pts(store, 'wl-b')).toEqual([[0, 0]])
    worldClock.setDriver({ playing: () => playing, positionBeats: () => (playing ? beat : null), play: (x) => { beat = x; playing = true }, stop: () => { playing = false } })
    worldClock.seek(2); worldClock.play(); worldClock.pulse()
    expect(store.beginGesture('control-x', 'XY').ok).toBe(true)
    for (const [bt, u] of [[2, 0.1], [3, 0.2], [5, 0.3]] as const) { beat = bt; worldClock.pulse(); expect(store.updateGesture(transaction(laneTouchOps(store, [set(a, u), set(b, u)]), 'XY')).ok).toBe(true) }
    store.commitGesture()
    expect(pts(store, 'wl-a')).toEqual([[0, 0], [2, 0.1], [3, 0.2], [5, 0.3]]); expect(pts(store, 'wl-b')).toEqual([[0, 0], [2, 0.1], [3, 0.2], [5, 0.3]])
  })
  it('AI 값 바꾸기(제안 → 적용): alsoOps로 적용하는 때의 자리에 점 — 범위 검사는 제안 명령만 · 실행 취소 한 칸 · 없으면 예전처럼 값만(레인이 덮음 = 고치기 전 결함)', () => {
    const { store, a } = setup(), key = resourceKey(['param.value', a.node.id, a.param.id])
    const made = createProposal(store.getCommittedState(), transaction([set(a, 0.6)], 'AI 제안'), { readKeys: [key], scope: [key] })
    if (!made.ok) throw new Error(made.error.message)
    worldClock.seek(12)
    const r = applyProposal(store, made.proposal, { alsoOps: aiLaneTouch })
    expect(r.status).toBe('applied')
    expect(pts(store, 'wl-a')).toEqual([[0, 0], [12, 0.6]])
    store.undo(); expect(pts(store, 'wl-a')).toEqual([[0, 0]])
    const again = createProposal(store.getCommittedState(), transaction([set(a, 0.6)], 'AI 제안'), { readKeys: [key], scope: [key] })
    if (!again.ok) throw new Error(again.error.message)
    expect(applyProposal(store, again.proposal).status).toBe('applied')
    expect(pts(store, 'wl-a')).toEqual([[0, 0]]) // 덧붙이지 않으면 점이 없음 — 결과는 레인 값(0) 그대로였음
  })
  it('AI 제안이 시간축도 바꾸면 그 위에 점(제안의 시간축을 덮지 않음)', () => {
    const { store, a } = setup(), doc = store.getSnapshot().document
    const tl2 = setWorldLanePoint(doc.timeline!, 'wl-a', 16, 1, 'linear')
    const k1 = resourceKey(['param.value', a.node.id, a.param.id])
    const tx = transaction([set(a, 0.3), { type: 'timeline.set', args: { timeline: tl2 } }], 'AI 제안')
    const probe = createProposal(store.getCommittedState(), tx, { readKeys: [k1], scope: [k1] })
    const scope = probe.ok ? [k1] : (probe.error.keys ?? []).concat(k1)
    const made = createProposal(store.getCommittedState(), tx, { readKeys: [k1], scope })
    if (!made.ok) throw new Error(made.error.message)
    worldClock.seek(4)
    expect(applyProposal(store, made.proposal, { alsoOps: aiLaneTouch }).status).toBe('applied')
    expect(pts(store, 'wl-a')).toEqual([[0, 0], [4, 0.3], [16, 1]])
  })
})

/**
 * 11-23 WORLD-LANE-TOUCH 남은 길(사용자 확정 11-23 08:12 '그 자리에 점'): 실험 채택 · 박자에 맞춰 적용(지금 길 · 샘플 정확 길).
 * 버전 '이것만 가져오기'는 App 안 길이라 e2e(lane-touch-paths.spec.ts)가 봄. GN 노출 입력 막대는 paramSetOps(위 속성 노브와 같은 함수).
 */
describe('R4-7b 남은 길도 그 자리에 점', () => {
  const on = { on: true, bpm: 120, beatsPerBar: 4 }
  /** 결과 시계를 조금씩 돌려(멈춘 바퀴로 안 보이게) 끝날 때까지 */
  const runUntil = (done: () => boolean, from: number) => { for (let t = from; t < from + 6 && !done(); t += 0.05) resultClock.tick(t) }
  afterEach(() => { resultClock.stop(); setSchedEngine(null) })

  it('실험 채택(선택한 값 채택 검토 → 적용): 원래의 레인이 잡은 값이면 적용하는 때의 자리에 점 · 한 칸', () => {
    const { store, a } = setup(), ex = forkExperiment(store)
    expect(ex.store.dispatch(transaction([set(a, 0.8)], '실험에서')).ok).toBe(true)
    const made = proposalFromExperiment(ex, [{ nodeId: a.node.id, paramId: a.param.id }])
    if (!made.ok) throw new Error(made.error.message)
    worldClock.seek(6)
    expect(applyAI(store, made.proposal).status).toBe('applied')
    expect(pts(store, 'wl-a')).toEqual([[0, 0], [6, 0.8]])
    store.undo(); expect(pts(store, 'wl-a')).toEqual([[0, 0]])
  })

  it('박자에 맞춰 적용(지금 길): 준비 때가 아니라 적용하는 순간의 자리에 점 · 값 + 점 = 한 칸 · 훅 없는 실행기는 값만(고치기 전 결함)', () => {
    const { store, a } = setup()
    worldClock.setDriver({ playing: () => playing, positionBeats: () => (playing ? beat : null), play: (x) => { beat = x; playing = true }, stop: () => { playing = false } })
    worldClock.seek(2); worldClock.play(); worldClock.pulse()
    resultClock.tick(1.1)
    let done = ''
    const r = scheduleAt(store, transaction([set(a, 0.6)], '예약'), 'bar', on, 'defer', (_t, text) => { done = text })
    expect(r.ok).toBe(true)
    beat = 8; worldClock.pulse() // 경계에 닿을 때 재생 막대는 8박
    runUntil(() => done !== '', 1.15)
    expect(done).toContain('적용했어요')
    expect(pts(store, 'wl-a')).toEqual([[0, 0], [8, 0.6]])
    store.undo(); expect(pts(store, 'wl-a')).toEqual([[0, 0]])
    // 같은 실행기에 덧붙임 훅이 없으면(고치기 전): 값만 바뀌고 점이 없음 → 결과는 레인 값(0) 그대로
    const bare = new ShadowRuntime(store), t = bare.prepare(transaction([set(a, 0.6)], '예약'), { requested: 0 })
    bare.arm(t.id, { kind: 'now' }, 0); bare.tick(0)
    expect(bare.get(t.id)!.state).toBe('committed')
    expect(pts(store, 'wl-a')).toEqual([[0, 0]])
  })

  it('박자에 맞춰 적용(샘플 정확 길): 처리기가 적용했다고 알릴 때 그 자리에 점(같은 칸) — 레인이 처리기에 넘긴 값을 되덮지 않음', () => {
    const p = firstArtworkProject(); p.composition.nodes['node-audio-fm']!.params.unshift({ id: 'ratio', label: '변조 비', base: 1, min: 0.01, max: 16 } as never)
    const store = createDocumentStore(p)
    const tl = setWorldLanePoint(addWorldLane(defaultTimeline(p), { id: 'wl-r', node: 'node-audio-fm', param: 'ratio', min: 0, max: 16, points: [] }), 'wl-r', 0, 0.0625, 'linear')
    expect(store.dispatch(transaction([{ type: 'timeline.set', args: { timeline: tl } }], 'lane')).ok).toBe(true)
    const listen = new Set<(id: string, m: Record<string, unknown>) => void>()
    const e = { state: 'on', clockEpoch: 0, schedEngine: 'ready', getSampleSched: () => true, schedOn: () => true, getIds: () => ['node-audio-fm'], schedFrame: () => 48000, sampleRate: () => 48000,
      onSched(f: (id: string, m: Record<string, unknown>) => void) { listen.add(f); return () => { listen.delete(f) } }, subscribe: () => () => undefined,
      sendSched: () => true, schedHandoff: () => undefined, schedRelease: () => true }
    setSchedEngine(e as unknown as FmVoice)
    resultClock.tick(10.2); worldClock.seek(12)
    let done = ''
    const r = scheduleOnAudio(store, transaction([{ type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: 'ratio', base: 4 } }], '변조 비'), 'beat', on as never, 'defer', (_t, text) => { done = text })
    if (!r.ok) throw new Error(r.reason)
    const q = r.schedule.request
    for (const f of [...listen]) f('node-audio-fm', { v: 1, deferred: 0, reason: null, requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: 0, status: 'applied', targetFrame: q.targetFrame, actualFrame: q.targetFrame })
    expect(done).toContain('실행 취소 한 칸')
    expect(pts(store, 'wl-r')).toEqual([[0, 0.063], [12, 0.25]])
    store.undo(); expect(pts(store, 'wl-r')).toEqual([[0, 0.063]])
  })
})
