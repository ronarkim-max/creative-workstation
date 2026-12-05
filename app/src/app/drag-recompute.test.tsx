/**
 * FX-17(E-07 · E-D1 — 1000노드 구조 끌기 한 걸음 0.9~3.9 s): 끌기는 걸음마다 node.move(작품의 layout만 바뀜)를 넣는다.
 * 프로파일(12-02, VM 부하 2, 1000노드 20걸음): 노드 자리와 상관없는 분석(속성 Reach = plan · Cause = soundEffectOf · 원리 지도 = mapOfProject·splitProject)이
 * 걸음마다 작품 전체로 다시 계산됐다. 지표(부하에 안 흔들림): 끌기 20걸음 동안 그 분석이 다시 도는 **횟수** = 0.
 */
import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const calls = { plan: 0, sound: 0, map: 0, split: 0 }
vi.mock('../loop/plan.ts', async (orig) => { const m = await orig<typeof import('../loop/plan.ts')>(); return { ...m, plan: (p: never) => { calls.plan++; return m.plan(p) } } })
vi.mock('../loop/control-graph.ts', async (orig) => { const m = await orig<typeof import('../loop/control-graph.ts')>(); return { ...m, soundEffectOf: (...a: Parameters<typeof m.soundEffectOf>) => { calls.sound++; return m.soundEffectOf(...a) } } })
vi.mock('../loop/principle-map.ts', async (orig) => { const m = await orig<typeof import('../loop/principle-map.ts')>(); return { ...m, mapOfProject: (p: never) => { calls.map++; return m.mapOfProject(p) } } })
vi.mock('../loop/principle-split.ts', async (orig) => { const m = await orig<typeof import('../loop/principle-split.ts')>(); return { ...m, splitProject: (p: never) => { calls.split++; return m.splitProject(p) } } })

const { createDocumentStore } = await import('../model/history.ts')
const { bigGraphProject } = await import('../test/big-graph.ts')
const { transaction } = await import('./editing.ts')
const { Inspector } = await import('./inspector.tsx')
const { PrincipleMapPanel } = await import('./principle-map-panel.tsx')
const { mapOfProject } = await import('../loop/principle-map.ts')
const { useSansLayout } = await import('./sans-layout.ts')
const { useSyncExternalStore, useMemo } = await import('react')
import type { DocumentStore } from '../model/history.ts'

/** skill-tools.tsx와 같은 모양(원리 지도 + 패널) */
function MapHost({ store }: { store: DocumentStore }) {
  const doc = useSansLayout(useSyncExternalStore(store.subscribe, store.getSnapshot).document)
  const map = useMemo(() => mapOfProject(doc), [doc])
  return <PrincipleMapPanel map={map} project={doc} />
}

function drag(store: DocumentStore, nodeId: string, steps: number) {
  store.beginGesture(`move-${nodeId}`, '노드 이동')
  for (let i = 1; i <= steps; i++) act(() => { store.updateGesture(transaction([{ type: 'node.move', args: { nodeId: nodeId as never, x: 10 * i, y: 5 * i } }], '노드 이동')) })
  act(() => { store.commitGesture() })
}

describe('FX-17 끌기(layout만 바뀜) 동안 자리와 무관한 분석을 다시 안 함', () => {
  it('속성(Reach·Cause)과 원리 지도: 20걸음 동안 다시 계산 0번 · 값을 바꾸면 다시 계산(낡은 값을 보이지 않음)', () => {
    const p = bigGraphProject(60, 'light'), store = createDocumentStore(p)
    const id = p.composition.nodeOrder.find((n) => p.composition.nodes[n]!.kind === 'mapper')!
    render(<><Inspector project={store.getSnapshot().document} store={store} selectedId={id} onError={() => undefined} /><MapHost store={store} /></>)
    const Live = () => { const d = useSyncExternalStore(store.subscribe, store.getSnapshot).document; return <Inspector project={d} store={store} selectedId={id} onError={() => undefined} /> }
    const r = render(<Live />)
    const before = { ...calls }
    drag(store, id, 20)
    expect(store.getSnapshot().document.layout.nodes[id]).toEqual({ x: 200, y: 100 }) // 끌기는 실제로 들어감
    expect({ plan: calls.plan - before.plan, sound: calls.sound - before.sound, map: calls.map - before.map, split: calls.split - before.split }).toEqual({ plan: 0, sound: 0, map: 0, split: 0 })
    // 자리 말고 다른 것이 바뀌면 다시 계산
    const node = store.getSnapshot().document.composition.nodes[id]!, param = node.params[0]!
    act(() => { const ok = store.dispatch(transaction([{ type: 'param.set', args: { nodeId: id as never, paramId: param.id, base: (param.min + param.max) / 2 } }], '값')); expect(ok.ok).toBe(true) })
    expect(calls.plan - before.plan).toBeGreaterThan(0); expect(calls.map - before.map).toBeGreaterThan(0)
    r.unmount()
  })
})

describe('FX-17 값 바꾸기: 닫힌 원리 지도는 조각·식 사슬을 계산하지 않음 · plan은 작품 하나에 한 번', () => {
  it('값을 10번 바꿔도 닫힌 원리 지도의 splitProject 0번 · 열면 그때 한 번', () => {
    const p = bigGraphProject(60, 'light'), store = createDocumentStore(p)
    const id = p.composition.nodeOrder.find((n) => p.composition.nodes[n]!.kind === 'mapper')!
    const r = render(<MapHost store={store} />)
    const s0 = calls.split
    for (let i = 1; i <= 10; i++) act(() => { const node = store.getSnapshot().document.composition.nodes[id]!, q = node.params[0]!; store.dispatch(transaction([{ type: 'param.set', args: { nodeId: id as never, paramId: q.id, base: q.min + (q.max - q.min) * i / 20 } }], '값')) })
    expect(calls.split - s0, '닫혀 있으면 조각을 안 셈').toBe(0)
    const d = r.container.querySelector('details.principle-map') as HTMLDetailsElement
    act(() => { d.open = true; d.dispatchEvent(new Event('toggle')) })
    expect(calls.split - s0, '열면 지금 작품으로 한 번').toBe(1)
    expect(r.container.querySelectorAll('table.principle-map-roles tbody tr').length).toBeGreaterThan(2)
    r.unmount()
  })
  it('같은 작품의 plan은 한 번(구조 화면·속성 Reach가 함께 씀) · 작품이 바뀌면 새로', async () => {
    const { planOf } = await import('./plan-memo.ts')
    const p = bigGraphProject(30, 'light'), c0 = calls.plan
    const a = planOf(p), b = planOf(p)
    expect(a).toBe(b); expect(calls.plan - c0).toBe(1)
    const q = { ...p, composition: { ...p.composition } }
    expect(planOf(q)).not.toBe(a); expect(calls.plan - c0).toBe(2)
  })
})
