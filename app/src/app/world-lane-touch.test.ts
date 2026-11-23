/** WORLD-TIME-4 타임라인이 잡은 값 — 표시(지금 값) · 손으로 고치면 그 자리에 점 · 재생 중 끌기 = 지나간 자리마다 적기(덮어쓰기) · 쉬는 레인. 등급: unit(진짜 저장소·명령·실행 취소 · 가짜 운전대의 월드 시계) */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { defaultTimeline } from '../model/timeline.ts'
import { addWorldLane, lanesOf, moveWorldLanePoints, movedBeats, pasteWorldLanePoints, removeWorldLanePoints, setWorldLaneCurve, setWorldLaneOff, setWorldLanePoint, snapWorldBeat, touchWorldLane, worldLanesProblem, applyWorldLanes } from '../model/world-lanes.ts'
import { worldClock } from '../loop/world-clock.ts'
import { transaction } from './editing.ts'
import { heldCount, laneFocus, laneHoldNow, paramSetOps } from './world-lane-touch.ts'

const setup = () => {
  const store = createDocumentStore(createSeedProject()), doc = store.getSnapshot().document
  const node = Object.values(doc.composition.nodes).find((n) => n.params.some((q) => q.max > q.min))!, param = node.params.find((q) => q.max > q.min)!
  let tl = addWorldLane(defaultTimeline(doc), { id: 'wl-a', node: node.id, param: param.id, min: param.min, max: param.max, points: [] })
  tl = setWorldLanePoint(setWorldLanePoint(tl, 'wl-a', 0, 0, 'linear'), 'wl-a', 8, 1, 'linear')
  expect(store.dispatch(transaction([{ type: 'timeline.set', args: { timeline: tl } }], 'lane')).ok).toBe(true)
  return { store, node, param }
}
let beat = 0, playing = false
const drive = () => worldClock.setDriver({ playing: () => playing, positionBeats: () => (playing ? beat : null), play: (b) => { beat = b; playing = true }, stop: () => { playing = false } })
afterEach(() => { worldClock.setDriver(null); playing = false; beat = 0; worldClock.seek(0) })
const lane = (store: ReturnType<typeof createDocumentStore>) => lanesOf(store.getSnapshot().document.timeline)[0]!

describe('WORLD-TIME-4 타임라인이 잡은 값', () => {
  it('표시: 지금 자리의 타임라인 값(작품 값이 아님) · 노드가 잡힌 값 수 · 쉬는 레인·점 없는 레인은 잡지 않음', () => {
    const { store, node, param } = setup(), p = store.getSnapshot().document
    const h = laneHoldNow(p, node.id, param.id, 4)!
    expect(h.holding).toBe(true); expect(h.value).toBeCloseTo(param.min + (param.max - param.min) * 0.5, 6)
    expect(heldCount(p, node.id)).toBe(1); expect(laneHoldNow(p, node.id, 'nope')).toBeNull()
    const off = { ...p, timeline: setWorldLaneOff(p.timeline!, 'wl-a', true) }
    expect(laneHoldNow(off, node.id, param.id, 4)).toMatchObject({ holding: false, value: null }); expect(heldCount(off, node.id)).toBe(0)
    expect(applyWorldLanes(off, 4)).toBe(off) // 쉬는 레인은 결과 계산도 건드리지 않음
    expect(worldLanesProblem(lanesOf(off.timeline))).toBeNull(); expect(worldLanesProblem([{ ...lanesOf(off.timeline)[0]!, off: false }])).toMatch(/off must be true/)
    expect(lanesOf(setWorldLaneOff(off.timeline!, 'wl-a', false))[0]).not.toHaveProperty('off')
  })
  it('손으로 고침(멈춤): 값 + 재생 막대 자리의 점 = 명령 묶음 하나 → 실행 취소 한 칸 · 레인이 없는 값은 값만', () => {
    const { store, node, param } = setup()
    worldClock.seek(2)
    const v = param.min + (param.max - param.min) * 0.9
    const ops = paramSetOps(store, node.id, param.id, v)
    expect(ops.map((o) => o.type)).toEqual(['param.set', 'timeline.set'])
    expect(store.dispatch(transaction(ops, '손')).ok).toBe(true)
    expect(lane(store).points.map((q) => [q.beat, q.value])).toEqual([[0, 0], [2, 0.9], [8, 1]])
    expect(laneHoldNow(store.getSnapshot().document, node.id, param.id, 2)!.value).toBeCloseTo(v, 6)
    store.undo()
    expect(lane(store).points.length).toBe(2); expect(store.getSnapshot().document.composition.nodes[node.id]!.params.find((q) => q.id === param.id)!.base).toBe(param.base)
    const other = Object.values(store.getSnapshot().document.composition.nodes).find((n) => n.id !== node.id && n.params.length)
    if (other) expect(paramSetOps(store, other.id, other.params[0]!.id, other.params[0]!.base).map((o) => o.type)).toEqual(['param.set'])
  })
  it('끌기(제스처): 멈춰 있으면 점 하나만(끄는 동안의 값이 쌓이지 않음) · 재생 중이면 지나간 자리마다 적히고 그 사이 옛 점은 덮어씀 — 놓으면 한 칸', () => {
    const { store, node, param } = setup(), span = param.max - param.min
    worldClock.seek(4)
    expect(store.beginGesture('g1', '끌기').ok).toBe(true)
    for (const u of [0.2, 0.3, 0.4]) expect(store.updateGesture(transaction(paramSetOps(store, node.id, param.id, param.min + span * u), '끌기')).ok).toBe(true)
    store.commitGesture()
    expect(lane(store).points.map((q) => [q.beat, q.value])).toEqual([[0, 0], [4, 0.4], [8, 1]])
    store.undo(); expect(lane(store).points.length).toBe(2)
    // 재생 중: 6박 → 9박까지 끄는 동안 8박의 옛 점은 덮어써짐
    drive(); worldClock.seek(6); worldClock.play(); worldClock.pulse()
    expect(store.beginGesture('g2', '끌기').ok).toBe(true)
    for (const [b, u] of [[6, 0.1], [7, 0.2], [8.5, 0.3], [9, 0.35]] as const) { beat = b; worldClock.pulse(); expect(store.updateGesture(transaction(paramSetOps(store, node.id, param.id, param.min + span * u), '끌기')).ok).toBe(true) }
    store.commitGesture()
    expect(lane(store).points.map((q) => [q.beat, q.value])).toEqual([[0, 0], [6, 0.1], [7, 0.2], [8.5, 0.3], [9, 0.35]])
    store.undo(); expect(lane(store).points.map((q) => q.beat)).toEqual([0, 8])
  })
  it('여러 점: 같이 옮기기(0박 아래로 못 감 — 묶음이 같이 멈춤) · 고른 점 따라가기 · 곡선 · 빼기 · 붙이기(간격 그대로) · 눈금', () => {
    const { store } = setup(); let tl = store.getSnapshot().document.timeline!
    tl = setWorldLanePoint(tl, 'wl-a', 4, 0.5, 'linear')
    expect(lanesOf(moveWorldLanePoints(tl, 'wl-a', [4, 8], 1.5, -0.25))[0]!.points.map((q) => [q.beat, q.value])).toEqual([[0, 0], [5.5, 0.25], [9.5, 0.75]])
    expect(movedBeats(lanesOf(tl)[0]!, [4, 8], 1.5)).toEqual([5.5, 9.5])
    expect(lanesOf(moveWorldLanePoints(tl, 'wl-a', [0, 4], -3, 0))[0]!.points.map((q) => q.beat)).toEqual([0, 4, 8]) // 첫 점이 0이라 못 감
    expect(lanesOf(moveWorldLanePoints(tl, 'wl-a', [4], 4, 0))[0]!.points.map((q) => [q.beat, q.value])).toEqual([[0, 0], [8, 0.5]]) // 놓인 자리의 옛 점은 바뀜
    expect(lanesOf(setWorldLaneCurve(tl, 'wl-a', [0, 8], 'hold'))[0]!.points.map((q) => q.curve)).toEqual(['hold', 'linear', 'hold'])
    expect(lanesOf(removeWorldLanePoints(tl, 'wl-a', [0, 8]))[0]!.points.map((q) => q.beat)).toEqual([4])
    const pasted = pasteWorldLanePoints(tl, 'wl-a', lanesOf(tl)[0]!.points.slice(1), 16.02)
    expect(lanesOf(pasted)[0]!.points.map((q) => q.beat)).toEqual([0, 4, 8, 16, 20])
    expect(worldLanesProblem(lanesOf(pasted))).toBeNull()
    expect(snapWorldBeat(5.4, 1)).toBe(5); expect(snapWorldBeat(5.4, 4)).toBe(4); expect(snapWorldBeat(5.4, 0.25)).toBe(5.5); expect(snapWorldBeat(5.41)).toBe(5.4375)
    expect(lanesOf(touchWorldLane(tl, 'wl-a', 6, 0.3))[0]!.points.find((q) => q.beat === 6)).toEqual({ beat: 6, value: 0.3, curve: 'linear' })
  })
  it('그 레인으로 가기: 부를 때마다 번호가 올라 화면이 다시 반응', () => {
    let n = 0; const un = laneFocus.subscribe(() => n++)
    laneFocus.go('a', 'p'); const first = laneFocus.get()!.n; laneFocus.go('a')
    expect(n).toBe(2); expect(laneFocus.get()).toEqual({ node: 'a', n: first + 1 }); un()
  })
})
