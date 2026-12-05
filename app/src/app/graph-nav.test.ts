/** GRAPH-NAV-01 노드 찾기·바로 가기·자동 정리. 등급: unit(진짜 작품 저장소·명령·실행 취소 · 바깥 구조는 손으로 만든 스냅숏) */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { defaultTimeline } from '../model/timeline.ts'
import { addWorldLane } from '../model/world-lanes.ts'
import { structureTabRequest, type TdStructure } from '../loop/td-structure.ts'
import { transaction } from './editing.ts'
import { findNodes, overlaps, searchableNodes, tidyOps, NODE_W } from './graph-nav.ts'
import { graphNavCommands, type GraphNavArgs } from './graph-nav-commands.tsx'
import { laneFocus } from './world-lane-touch.ts'

const td: TdStructure = { v: 1, root: '/project1', ops: [{ path: '/project1/noise1', name: 'noise1', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'period', label: 'Period', value: 4.25, mode: 'constant' }] }] }

describe('GRAPH-NAV-01 노드 찾기', () => {
  const p = createSeedProject(), first = p.composition.nodes[p.composition.nodeOrder[0]!]!
  const all = searchableNodes(p, { td })
  it('작품 노드를 이름·종류·값으로 찾는다', () => {
    expect(findNodes(all, first.label).some((f) => f.id === first.id)).toBe(true)
    expect(findNodes(all, first.kind).some((f) => f.id === first.id)).toBe(true)
    const q = first.params[0]
    if (q) expect(findNodes(all, `${q.label}`).some((f) => f.id === first.id)).toBe(true)
  })
  it('바깥 프로그램 연산자도 이름·종류·값으로 찾고, 고르면 그 구조 탭의 그 경로를 연다', () => {
    expect(findNodes(all, 'noisetop')[0]?.id).toBe('/project1/noise1')
    expect(findNodes(all, '4.25')[0]?.source).toBe('td')
    expect(findNodes(all, '없는이름zz')).toEqual([])
    const views: string[] = []
    const cmds = graphNavCommands(args(p, null, views), { td })
    cmds.find((c) => c.id === 'find-td-/project1/noise1')!.run()
    expect(structureTabRequest.get()).toMatchObject({ source: 'td', path: '/project1/noise1' })
    expect(views).toEqual(['structure'])
  })
  it('수천 노드도 한 번 훑기', () => {
    const big: TdStructure = { v: 1, root: '/', ops: Array.from({ length: 3000 }, (_, i) => ({ path: `/p/op${i}`, name: `op${i}`, type: 'constantCHOP', family: 'CHOP', x: i, y: 0, inputs: [], refs: [], pars: [] })) }
    const t = performance.now(), f = findNodes(searchableNodes(p, { td: big }), 'op2999')
    expect(f.map((x) => x.id)).toContain('/p/op2999'); expect(performance.now() - t).toBeLessThan(500)
  })
})

function args(p: ReturnType<typeof createSeedProject>, selected: string | null, views: string[], store = createDocumentStore(p), picked: string[] = []): GraphNavArgs {
  return { project: p, store, selected, select: (id) => picked.push(id), setView: (v) => views.push(v), notify: () => undefined, setError: (m) => { throw Error(m) } }
}

describe('GRAPH-NAV-01 고른 노드에서 바로 가기', () => {
  it('고른 노드 → 나란히(결과+구조) · 구조 · 값 레인이 있으면 그 레인으로', () => {
    const p0 = createSeedProject(), node = Object.values(p0.composition.nodes).find((n) => n.params.length)!, q = node.params[0]!
    const p = { ...p0, timeline: addWorldLane(defaultTimeline(p0), { id: 'wl-n', node: node.id, param: q.id, min: q.min, max: q.max, points: [] }) }
    const views: string[] = [], picked: string[] = []
    const cmds = graphNavCommands(args(p, node.id, views, createDocumentStore(p), picked), {})
    cmds.find((c) => c.id === 'jump-split')!.run()
    expect(views).toEqual(['split']); expect(picked).toEqual([node.id])
    const before = laneFocus.get()?.n ?? 0
    cmds.find((c) => c.id === `jump-lane-${q.id}`)!.run()
    expect(laneFocus.get()).toMatchObject({ node: node.id, param: q.id, n: before + 1 })
    expect(graphNavCommands(args(p, null, []), {}).some((c) => c.group === '고른 노드에서')).toBe(false)
  })
})

describe('GRAPH-NAV-01 구조 자동 정리', () => {
  it('모든 노드를 한 자리로 몰아도 정리하면 겹침 0 · 연결 차례(원천이 왼쪽) · 실행 취소 한 칸으로 원래 자리', () => {
    const store = createDocumentStore(createSeedProject()), doc = store.getSnapshot().document
    const pile = doc.composition.nodeOrder.map((id) => ({ type: 'node.move' as const, args: { nodeId: id, x: 5, y: 5 } }))
    expect(store.dispatch(transaction(pile, '몰기')).ok).toBe(true)
    const piled = store.getCommittedState().document
    const ops = tidyOps(piled, () => 200)
    expect(ops.length).toBeGreaterThan(1)
    expect(store.dispatch(transaction(ops, '정리')).ok).toBe(true)
    const after = store.getCommittedState().document
    const boxes = after.composition.nodeOrder.map((id) => ({ ...after.layout.nodes[id]!, w: NODE_W, h: 200 }))
    expect(overlaps(boxes)).toBe(0)
    for (const e of Object.values(after.composition.edges)) expect(after.layout.nodes[e.source.nodeId]!.x).toBeLessThanOrEqual(after.layout.nodes[e.target.nodeId]!.x)
    expect(tidyOps(after, () => 200)).toEqual([]) // 다시 하면 할 일 없음
    expect(store.undo().ok).toBe(true)
    expect(store.getCommittedState().document.layout).toEqual(piled.layout)
  })
  it('잰 높이를 쓰면 같은 열 노드가 그 높이 + 틈만큼 떨어진다', () => {
    const p = createSeedProject(), ops = tidyOps(p, () => 300)
    const pos = new Map(p.composition.nodeOrder.map((id) => [id, p.layout.nodes[id]!]))
    for (const o of ops) if (o.type === 'node.move') pos.set(o.args.nodeId, { x: o.args.x, y: o.args.y })
    expect(overlaps([...pos.values()].map((q) => ({ ...q, w: NODE_W, h: 300 })))).toBe(0)
  })
})
