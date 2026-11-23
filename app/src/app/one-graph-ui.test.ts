/** ONE-GRAPH-UI: 하나로 보기의 자리 잡기·손짓 → 편집. 등급: unit(화면 없이 순수 함수). */
import { describe, expect, it } from 'vitest'
import type { OneGraph, OneNode } from './one-graph-model.ts'
import { layoutOneGraph, layered, NODE_W, nodeH } from './one-graph-layout.ts'
import { edgePan, keyStep, KEY0, retargetEdit } from './one-graph-interact.ts'

const node = (id: string, program: OneNode['program'], extra: Partial<OneNode> = {}): OneNode => ({ id, program, label: id, type: 'x', path: id, editable: program === 'app', ports: [{ id: 'i', name: 'in', dir: 'in', kind: 'value' }, { id: 'o', name: 'out', dir: 'out', kind: 'value' }], ...extra })
const edge = (id: string, a: string, b: string, program: OneGraph['edges'][number]['program'] = 'app') => ({ id, from: { node: a, port: 'o' }, to: { node: b, port: 'i' }, program, via: '', editable: program === 'app' })
const overlap = (g: OneGraph, pos: Map<string, { x: number; y: number }>) => {
  for (const a of g.nodes) for (const b of g.nodes) {
    if (a.id >= b.id) continue
    const p = pos.get(a.id)!, q = pos.get(b.id)!
    if (p.x < q.x + NODE_W && q.x < p.x + NODE_W && p.y < q.y + nodeH(b) && q.y < p.y + nodeH(a)) return `${a.id}~${b.id}`
  }
  return null
}

describe('ONE-GRAPH-UI 자리 잡기', () => {
  it('프로그램마다 한 틀, 왼쪽→오른쪽 순서(우리 앱 · TD · Max · Blender · Pd · Live), 노드는 자기 틀 안', () => {
    const g: OneGraph = { nodes: [node('b1', 'blender'), node('a1', 'app'), node('t1', 'td'), node('t2', 'td'), node('m1', 'max')], edges: [edge('e', 't1', 't2', 'td'), edge('x', 't2', 'a1', 'cross')], flows: [], missing: [{ program: 'live', why: '안 이어짐' }] }
    const { pos, frames } = layoutOneGraph(g)
    expect(frames.map((f) => f.program)).toEqual(['app', 'td', 'max', 'blender', 'pd', 'live'])
    expect(frames.find((f) => f.program === 'pd')!.missing).toContain('없어요')
    for (let i = 1; i < frames.length; i++) expect(frames[i]!.x).toBeGreaterThan(frames[i - 1]!.x + frames[i - 1]!.w)
    for (const n of g.nodes) {
      const f = frames.find((x) => x.program === n.program)!, p = pos.get(n.id)!
      expect(p.x).toBeGreaterThanOrEqual(f.x); expect(p.x + NODE_W).toBeLessThanOrEqual(f.x + f.w)
      expect(p.y + nodeH(n)).toBeLessThanOrEqual(f.y + f.h)
    }
    expect(frames.find((f) => f.program === 'live')).toMatchObject({ count: 0, missing: '안 이어짐' })
    expect(pos.get('t2')!.x).toBeGreaterThan(pos.get('t1')!.x) // 층 배치: 입력 쪽이 왼쪽
  })
  it('알려진 자리(우리 작품 자리·연산자 자리)를 쓰되 겹치지 않게 넓히고 민다', () => {
    const g: OneGraph = { nodes: [node('a', 'app'), node('b', 'app'), node('c', 'app'), node('d', 'app')], edges: [], flows: [], missing: [] }
    const at: Record<string, { x: number; y: number }> = { a: { x: 0, y: 0 }, b: { x: 50, y: 0 }, c: { x: 0, y: 5 }, d: { x: 900, y: -40 } }
    const { pos } = layoutOneGraph(g, (n) => at[n.id])
    expect(overlap(g, pos)).toBeNull()
    expect(pos.get('d')!.x).toBeGreaterThan(pos.get('b')!.x) // 오른쪽 차례 그대로
    expect(pos.get('d')!.x - pos.get('a')!.x).toBeLessThan(900) // 빈 거리는 줄임
  })
  it('수백 노드 · 고리가 있어도 끝나고 겹치지 않음', () => {
    const nodes = Array.from({ length: 400 }, (_, i) => node(`n${i}`, i % 2 ? 'td' : 'max'))
    const edges = nodes.slice(1).map((n, i) => edge(`e${i}`, nodes[i]!.id, n.id, 'td')).concat([edge('loop', 'n399', 'n0', 'td')])
    const g: OneGraph = { nodes, edges, flows: [], missing: [] }
    const t = performance.now(), { pos } = layoutOneGraph(g)
    expect(performance.now() - t).toBeLessThan(500)
    expect(pos.size).toBe(400)
    expect(overlap({ ...g, nodes: nodes.filter((n) => n.program === 'td') }, pos)).toBeNull()
    expect(layered(nodes.slice(0, 3), [edge('a', 'n0', 'n1'), edge('b', 'n1', 'n2'), edge('c', 'n2', 'n0')]).size).toBe(3)
  })
})

describe('ONE-GRAPH-UI 손짓 → 편집(키보드 대안 CW-906)', () => {
  const g: OneGraph = { nodes: [node('a', 'app'), node('b', 'app'), node('c', 'app')], edges: [edge('ab', 'a', 'b')], flows: [], missing: [] }
  it('출력 Enter → 입력 Enter = 잇기 · 반대 순서도 같음 · 같은 단자 다시 = 놓기 · Esc', () => {
    let r = keyStep(g, KEY0, { type: 'port', end: { node: 'a', port: 'o' }, dir: 'out' })
    expect(r.state.pick?.end).toEqual({ node: 'a', port: 'o' }); expect(r.edit).toBeUndefined()
    r = keyStep(g, r.state, { type: 'port', end: { node: 'c', port: 'i' }, dir: 'in' })
    expect(r.edit).toEqual({ type: 'connect', from: { node: 'a', port: 'o' }, to: { node: 'c', port: 'i' } }); expect(r.state).toEqual(KEY0)
    r = keyStep(g, KEY0, { type: 'port', end: { node: 'c', port: 'i' }, dir: 'in' })
    expect(keyStep(g, r.state, { type: 'port', end: { node: 'b', port: 'o' }, dir: 'out' }).edit).toEqual({ type: 'connect', from: { node: 'b', port: 'o' }, to: { node: 'c', port: 'i' } })
    expect(keyStep(g, r.state, { type: 'port', end: { node: 'c', port: 'i' }, dir: 'in' }).state).toEqual(KEY0)
    expect(keyStep(g, r.state, { type: 'escape' }).state).toEqual(KEY0)
  })
  it('선 고름 → Delete = 끊기 · 단자 Enter = 그 쪽 끝 옮기기', () => {
    const s = keyStep(g, KEY0, { type: 'edge', edge: 'ab' }).state
    expect(keyStep(g, s, { type: 'delete' }).edit).toEqual({ type: 'disconnect', edge: 'ab' })
    expect(keyStep(g, s, { type: 'port', end: { node: 'c', port: 'i' }, dir: 'in' }).edit).toEqual({ type: 'retarget', edge: 'ab', end: 'to', to: { node: 'c', port: 'i' } })
    expect(keyStep(g, KEY0, { type: 'delete' }).edit).toBeUndefined()
  })
  it('끌어 옮기기: 같은 자리면 편집 없음', () => {
    expect(retargetEdit(g, 'ab', { node: 'a', port: 'o' }, { node: 'b', port: 'i' })).toBeNull()
    expect(retargetEdit(g, 'ab', { node: 'a', port: 'o' }, { node: 'c', port: 'i' })).toEqual({ type: 'retarget', edge: 'ab', end: 'to', to: { node: 'c', port: 'i' } })
    expect(retargetEdit(g, 'ab', { node: 'c', port: 'o' }, { node: 'b', port: 'i' })).toEqual({ type: 'retarget', edge: 'ab', end: 'from', to: { node: 'c', port: 'o' } })
  })
})

describe('ONE-GRAPH-FIX 잇는 중 가장자리 밀기', () => {
  it('캔버스 안 가장자리 띠에서만 그쪽으로 밀고(가까울수록 빠름), 가운데·캔버스 밖(놓아 취소)에서는 안 민다', () => {
    expect(edgePan(400, 300, 800, 600)).toEqual([0, 0]) // 가운데
    expect(edgePan(400, -50, 800, 600)).toEqual([0, 0]) // 위 밖 = 취소하려는 곳: 화면이 밀려 있으면 안 됨(회귀: e2e one-graph 2단계 엇나감)
    expect(edgePan(900, 300, 800, 600)).toEqual([0, 0]) // 오른쪽 밖
    expect(edgePan(400, 0, 800, 600)).toEqual([0, 15]) // 위 끝 = 가장 빠르게 아래로(내용이 내려옴)
    expect(edgePan(400, 20, 800, 600)).toEqual([0, 7.5])
    expect(edgePan(800, 600, 800, 600)).toEqual([-15, -15]) // 오른쪽 아래 모서리
    const [, dy] = edgePan(400, 590, 800, 600); expect(dy).toBeLessThan(0)
    expect(edgePan(10, 300, 800, 600, 30)[0]).toBeCloseTo(22.5) // 속도는 React Flow autoPanSpeed를 따름
  })
})
