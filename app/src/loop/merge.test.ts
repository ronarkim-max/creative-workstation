import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Op } from '../model/commands.ts'
import { mergeOps, mergePlan } from './merge.ts'

let n = 0
const tx = (ops: Op[]) => ({ id: `m${++n}`, label: 'x', origin: 'user' as const, ops })
const p = (nodeId: string, paramId: string, base: number): Op => ({ type: 'param.set', args: { nodeId, paramId, base } })

function setup() {
  const base = createSeedProject()
  const ours = createDocumentStore(structuredClone(base)), theirs = createDocumentStore(structuredClone(base))
  const fm = base.composition.nodes['node-audio-fm']!.params[0]!
  ours.dispatch(tx([p('node-mapper', 'offset', 0.3), p('node-audio-fm', fm.id, fm.min)])) // 원래에서만 / 둘 다
  const s2 = { ...structuredClone(base.composition.nodes['node-sensor-noise']!), id: 'node-s2', label: 'Sensor 2' }
  expect(theirs.dispatch(tx([
    p('node-mapper', 'amount', 0.1), p('node-audio-fm', fm.id, fm.max),
    { type: 'node.add', args: { node: s2, position: { x: 5, y: 6 } } },
    { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-audio' } },
  ])).ok).toBe(true)
  return { base, ours, theirs, fm }
}
const D = (s: ReturnType<typeof createDocumentStore>) => s.getCommittedState().document
const val = (s: ReturnType<typeof createDocumentStore>, id: string, pid: string) => D(s).composition.nodes[id]!.params.find((x) => x.id === pid)!.base

describe('pull 병합(3-way)', () => {
  it('버전에서만 바뀐 것은 자동, 둘 다 바뀐 것은 충돌, 원래에서만 바뀐 것은 목록에 없음', () => {
    const { base, ours, theirs } = setup()
    const items = mergePlan(base, D(ours), D(theirs))
    expect(items.map((i) => `${i.kind}:${i.label}:${i.conflict}`).sort()).toEqual([
      'edge-remove:Mapper.out → Audio FM (Mock).mod:false', 'node-add:Sensor 2:false', 'param:Audio FM (Mock) · ' + base.composition.nodes['node-audio-fm']!.params[0]!.label + ':true', 'param:Mapper · Amount:false',
    ].sort())
  })
  it('기본(충돌은 원래 유지)으로 합치면 자동 항목만 들어가고 원래 값은 그대로, 실행 취소 1번', () => {
    const { base, ours, theirs, fm } = setup()
    const items = mergePlan(base, D(ours), D(theirs))
    const r = mergeOps(ours.getCommittedState(), D(theirs), items, new Set(items.filter((i) => !i.conflict).map((i) => i.key)), new Set())
    expect(r.ok).toBe(true); if (!r.ok) return
    expect(ours.dispatch(tx(r.ops)).ok).toBe(true)
    expect(val(ours, 'node-mapper', 'amount')).toBe(0.1)
    expect(val(ours, 'node-mapper', 'offset')).toBe(0.3) // 원래에서만 바꾼 것 그대로
    expect(val(ours, 'node-audio-fm', fm.id)).toBe(fm.min) // 충돌 → 원래 유지
    expect(D(ours).layout.nodes['node-s2']).toEqual({ x: 5, y: 6 })
    expect(D(ours).composition.edges['edge-mapper-audio']).toBeUndefined()
    ours.undo()
    expect(val(ours, 'node-mapper', 'amount')).toBe(0.6)
    expect(D(ours).composition.nodes['node-s2']).toBeUndefined()
  })
  it('충돌에서 버전 것을 고르면 버전 값, 노드를 보호하면 그 노드에 닿는 것은 빠짐', () => {
    const { base, ours, theirs, fm } = setup()
    const items = mergePlan(base, D(ours), D(theirs))
    const r = mergeOps(ours.getCommittedState(), D(theirs), items, new Set(items.map((i) => i.key)), new Set(['node-mapper']))
    expect(r.ok && r.skipped).toBe(2) // Mapper 값 + Mapper → Audio 연결 빼기
    if (!r.ok) return
    ours.dispatch(tx(r.ops))
    expect(val(ours, 'node-audio-fm', fm.id)).toBe(fm.max)
    expect(val(ours, 'node-mapper', 'amount')).toBe(0.6)
    expect(D(ours).composition.edges['edge-mapper-audio']).toBeDefined()
  })
  it('원래에서 고친 노드를 버전이 뺐으면 충돌, 다 빼면 합칠 것 없음', () => {
    const base = createSeedProject()
    const ours = createDocumentStore(structuredClone(base)), theirs = createDocumentStore(structuredClone(base))
    const f = base.composition.nodes['node-audio-fm']!.params[0]!
    expect(ours.dispatch(tx([p('node-audio-fm', f.id, f.base === f.max ? f.min : f.max)])).ok).toBe(true)
    theirs.dispatch(tx([{ type: 'node.remove', args: { nodeId: 'node-audio-fm' } }]))
    const items = mergePlan(base, D(ours), D(theirs))
    expect(items.find((i) => i.kind === 'node-remove')?.conflict).toBe(true)
    const r = mergeOps(ours.getCommittedState(), D(theirs), items, new Set(), new Set())
    expect(!r.ok && r.message).toContain('합칠 것이 없어요')
  })
})
