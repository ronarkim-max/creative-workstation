import { describe, expect, it } from 'vitest'
import { addWorldLane, applyWorldLanes, pdLaneNames, pdLaneNode, pdLaneTarget, pdLanesOf, lanesOf, moveWorldLanePoint, removeWorldLane, removeWorldLanePoint, setWorldLanePoint, worldLaneParamAt, worldLanesProblem, worldLaneValueAt, type WorldLane } from './world-lanes.ts'
import { defaultTimeline, timelineProblem } from './timeline.ts'
import { createDocumentStore } from './history.ts'
import { createSeedProject as exampleProject } from './seed.ts'

const lane = (points: WorldLane['points'], over: Partial<WorldLane> = {}): WorldLane => ({ id: 'wl-1', node: 'n', param: 'p', min: 0, max: 10, points, ...over })

describe('WORLD-TIME-01 값 레인', () => {
  it('값: 첫 점 앞·마지막 점 뒤는 그 점 값 · linear·smooth·hold · 점이 없으면 건드리지 않음(null)', () => {
    const l = lane([{ beat: 4, value: 0, curve: 'linear' }, { beat: 8, value: 1, curve: 'hold' }, { beat: 12, value: 0.5, curve: 'smooth' }, { beat: 16, value: 1, curve: 'linear' }])
    expect(worldLaneValueAt(l, 0)).toBe(0); expect(worldLaneValueAt(l, 6)).toBe(0.5); expect(worldLaneValueAt(l, 10)).toBe(1)
    expect(worldLaneValueAt(l, 14)).toBeCloseTo(0.75, 5); expect(worldLaneValueAt(l, 13)).toBeLessThan(0.625) // smooth는 처음에 느림
    expect(worldLaneValueAt(l, 99)).toBe(1); expect(worldLaneParamAt(l, 6)).toBe(5)
    expect(worldLaneValueAt(lane([]), 3)).toBeNull()
  })
  it('검사: 모르는 칸·겹친 id·같은 노드 값에 레인 둘·순서 틀린 점·범위 밖 값은 거절 · 시간축 검사가 lanes(선택)를 받음', () => {
    expect(worldLanesProblem([lane([{ beat: 0, value: 0.2, curve: 'linear' }])])).toBeNull()
    expect(worldLanesProblem([{ ...lane([]), extra: 1 }])).toMatch(/exactly/)
    expect(worldLanesProblem([lane([]), lane([])])).toMatch(/unique id/)
    expect(worldLanesProblem([lane([]), lane([], { id: 'wl-2' })])).toMatch(/one lane per node value/)
    expect(worldLanesProblem([lane([{ beat: 2, value: 0, curve: 'linear' }, { beat: 2, value: 1, curve: 'linear' }])])).toMatch(/after the previous/)
    expect(worldLanesProblem([lane([{ beat: 0, value: 1.5, curve: 'linear' }])])).toMatch(/0\.\.1/)
    expect(worldLanesProblem([lane([], { min: 3, max: 3 })])).toMatch(/max > min/)
    const tl = defaultTimeline(exampleProject())
    expect(timelineProblem(tl)).toBeNull(); expect(timelineProblem(addWorldLane(tl, lane([])))).toBeNull()
    expect(timelineProblem({ ...tl, lanes: [{ id: 'x' }] })).toMatch(/lanes\[0\]/)
    expect(timelineProblem({ ...tl, other: 1 })).toMatch(/exactly/)
  })
  it('편집(순수): 레인 더하기(같은 값의 옛 레인은 바뀜)·점 넣기(1/16박 격자 · 같은 박은 바뀜)·옮기기·빼기·레인 빼기(마지막이면 lanes 칸도 없어짐)', () => {
    let tl = addWorldLane(defaultTimeline(exampleProject()), lane([]))
    tl = setWorldLanePoint(tl, 'wl-1', 4.01, 0.4, 'linear'); tl = setWorldLanePoint(tl, 'wl-1', 1, 2, 'smooth'); tl = setWorldLanePoint(tl, 'wl-1', 4, 0.6, 'hold')
    expect(lanesOf(tl)[0]!.points).toEqual([{ beat: 1, value: 1, curve: 'smooth' }, { beat: 4, value: 0.6, curve: 'hold' }])
    tl = moveWorldLanePoint(tl, 'wl-1', 4, 6, 0.1); expect(lanesOf(tl)[0]!.points[1]).toEqual({ beat: 6, value: 0.1, curve: 'hold' })
    tl = removeWorldLanePoint(tl, 'wl-1', 1); expect(lanesOf(tl)[0]!.points).toHaveLength(1)
    tl = addWorldLane(tl, lane([], { id: 'wl-9' })); expect(lanesOf(tl).map((l) => l.id)).toEqual(['wl-9'])
    tl = removeWorldLane(tl, 'wl-9'); expect('lanes' in tl).toBe(false); expect(timelineProblem(tl)).toBeNull()
  })
  it('적용: 그 박의 값으로 노드 값이 바뀐 사본 — 원본 작품은 그대로 · 노드 범위 안으로 · 레인이 없으면 같은 객체 · 작품에는 timeline.set 한 칸(실행 취소)', () => {
    const store = createDocumentStore(exampleProject()), p0 = store.getSnapshot().document
    const n = Object.values(p0.composition.nodes).find((x) => x.params.length)!, q = n.params[0]!
    expect(applyWorldLanes(p0, 3)).toBe(p0)
    const tl = addWorldLane(defaultTimeline(p0), { id: 'wl-1', node: n.id, param: q.id, min: q.min, max: q.max, points: [{ beat: 0, value: 0, curve: 'linear' }, { beat: 8, value: 1, curve: 'linear' }] })
    const r = store.dispatch({ id: 'tx-lane', label: '레인', origin: 'user', ops: [{ type: 'timeline.set', args: { timeline: tl } }] })
    expect(r.ok).toBe(true)
    const p = store.getSnapshot().document
    const at4 = applyWorldLanes(p, 4), at8 = applyWorldLanes(p, 8)
    expect(at4.composition.nodes[n.id]!.params[0]!.base).toBeCloseTo(q.min + (q.max - q.min) / 2, 6)
    expect(at8.composition.nodes[n.id]!.params[0]!.base).toBe(q.max)
    expect(p.composition.nodes[n.id]!.params[0]!.base).toBe(q.base) // 원본 그대로
    expect(applyWorldLanes({ ...p, timeline: { ...tl, lanes: [{ ...tl.lanes![0]!, min: q.min - 100, max: q.max + 100 }] } }, 8).composition.nodes[n.id]!.params[0]!.base).toBe(q.max)
    store.undo(); expect(store.getSnapshot().document.timeline).toBeUndefined()
  })
  it('ART-TIDEWELL-01 고리 5: 레인이 앱 안 Pd 트랙의 [r 이름]을 겨눔(node pd:<트랙> · param 받는 이름) — 검사·재생기에 실을 목록·패치의 받는 이름 · 그래프 노드 결과는 건드리지 않음', () => {
    const pd = lane([{ beat: 0, value: 0.1, curve: 'linear' }, { beat: 48, value: 0.9, curve: 'hold' }], { node: pdLaneNode('tw-pd5'), param: 'cw_growth', min: 0, max: 1 })
    expect(worldLanesProblem([pd])).toBeNull()
    expect(pdLaneTarget(pd)).toEqual({ trackId: 'tw-pd5', name: 'cw_growth' })
    expect(worldLanesProblem([{ ...pd, param: 'cw_beat' }])).toMatch(/Pd lane/) // 재생기가 늘 덮는 시계 이름은 못 겨눔
    expect(worldLanesProblem([{ ...pd, param: '1bad' }])).toMatch(/Pd lane/)
    expect(worldLanesProblem([{ ...pd, node: 'pd:' }])).toMatch(/Pd lane/)
    const tl = { ...defaultTimeline(exampleProject()), lanes: [pd, { ...pd, id: 'wl-2', param: 'cw_area', off: true as const }, { ...pd, id: 'wl-3', param: 'cw_x', points: [] }] }
    expect(timelineProblem(tl)).toBeNull()
    expect(pdLanesOf(tl)).toEqual([{ track: 'tw-pd5', name: 'cw_growth', min: 0, max: 1, points: pd.points }]) // 쉬는 레인·점 없는 레인은 안 실음
    expect(worldLaneParamAt(pdLanesOf(tl)[0]!, 24)).toBeCloseTo(0.5, 9)
    const p = exampleProject(); expect(applyWorldLanes({ ...p, timeline: tl }, 24).composition).toBe(p.composition) // 그래프 노드가 아님 — 결과 계산 작품은 그대로
    expect(pdLaneNames('obj 10 10 r cw_area;\nobj 1 1 receive cw_growth;\nobj 1 1 r cw_beat;\nobj 1 1 r cw_area;\nobj 1 1 s cw_out;\nobj 1 1 r~ sig;')).toEqual(['cw_area', 'cw_growth'])
  })
})
