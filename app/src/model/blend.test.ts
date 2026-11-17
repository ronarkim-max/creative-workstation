/** BLEND-EMBED-01(#112) 작품 쪽: 편집 기록·되돌리는 짝·동기화 계획·저장/열기. 등급: unit(진짜 Blender 아님 — 사이드카는 갈래 A). */
import { describe, expect, it } from 'vitest'
import type { BlendAsset, GnRef, SidecarEdit } from './blend.ts'
import { blendProblem, blendSceneNode, inverseProblem, measurePort, syncPlan, type BlendJournalEntry } from './blend.ts'
import { parseProject, serializeProject } from './format.ts'
import { createDocumentStore } from './history.ts'
import { createSeedProject } from './seed.ts'

const ref: GnRef = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
const asset: BlendAsset = { copy: 'blend/tree-1234.blend', source: { name: 'tree.blend', sha256: 'a'.repeat(64) }, blenderVersion: '4.2.3' }
const node = () => blendSceneNode('node-blend-t', asset, [{ ref, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Tree'])
const setIn = (v: number): SidecarEdit => ({ op: 'set-input', ref, node: 'Math', socket: 1, value: v })
const sock = { from: { node: 'Grid', socket: 'Mesh', dir: 'out' as const, index: 0 }, to: { node: 'Set Position', socket: 'Geometry', dir: 'in' as const, index: 0 } }

describe('blend model', () => {
  it('scene node exposes interface values as params and measures as out ports', () => {
    const n = node()
    expect(n.params.map((p) => p.id)).toEqual(['gn:Tree:Spread'])
    expect(n.params[0]).toMatchObject({ base: 0.5, min: 0, max: 2 })
    expect(n.ports.some((p) => p.id === measurePort('Tree', 'area') && p.direction === 'out')).toBe(true)
    expect(n.blend?.exposed).toEqual([{ param: 'gn:Tree:Spread', ref, input: 'Spread' }])
  })
  it('inverse must undo exactly the same target', () => {
    expect(inverseProblem(setIn(0.7), setIn(0.2))).toBeNull()
    expect(inverseProblem(setIn(0.7), { ...setIn(0.2), socket: 2 } as SidecarEdit)).not.toBeNull()
    expect(inverseProblem({ op: 'unlink', ref, ...sock }, { op: 'link', ref, ...sock })).toBeNull()
    expect(inverseProblem({ op: 'unlink', ref, ...sock }, { op: 'unlink', ref, ...sock })).not.toBeNull()
  })
  it('asset copy must be an app-relative path and sha a real digest', () => {
    expect(blendProblem(node().blend)).toBeNull()
    expect(blendProblem({ ...node().blend, asset: { ...asset, copy: 'C:\\Users\\x\\tree.blend' } })).not.toBeNull()
    expect(blendProblem({ ...node().blend, asset: { ...asset, copy: '/home/x/tree.blend' } })).not.toBeNull()
    expect(blendProblem({ ...node().blend, asset: { ...asset, source: { name: 'x', sha256: 'zz' } } })).not.toBeNull()
  })
  it('syncPlan: append → apply new, undo → inverses reversed, diverge → reopen', () => {
    const a: BlendJournalEntry = { edit: setIn(0.7), inverse: setIn(0.2) }, b: BlendJournalEntry = { edit: { op: 'unlink', ref, ...sock }, inverse: { op: 'link', ref, ...sock } }
    expect(syncPlan([a], [a])).toEqual({ kind: 'none' })
    expect(syncPlan([a], [a, b])).toEqual({ kind: 'apply', edits: [b.edit] })
    expect(syncPlan([a, b], [])).toEqual({ kind: 'apply', edits: [b.inverse, a.inverse] })
    const c: BlendJournalEntry = { edit: setIn(0.9), inverse: setIn(0.7) }
    expect(syncPlan([a, b], [a, c])).toEqual({ kind: 'reopen', edits: [a.edit, c.edit] })
  })
  it('blend.edit is one undo step each, redo restores, and save/reopen keeps the journal', () => {
    const store = createDocumentStore(createSeedProject())
    expect(store.dispatch({ id: 'add', label: 'add', origin: 'user', ops: [{ type: 'node.add', args: { node: node(), position: { x: 0, y: 0 } } }] }).ok).toBe(true)
    const e1 = store.dispatch({ id: 'e1', label: 'v', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: 'node-blend-t', edit: setIn(0.7), inverse: setIn(0.2) } }] })
    const e2 = store.dispatch({ id: 'e2', label: 'u', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: 'node-blend-t', edit: { op: 'unlink', ref, ...sock }, inverse: { op: 'link', ref, ...sock } } }] })
    expect(e1.ok && e2.ok).toBe(true)
    const edits = () => store.getSnapshot().document.composition.nodes['node-blend-t']!.blend!.edits
    expect(edits()).toHaveLength(2)
    const text = serializeProject(store.getSnapshot().document), back = parseProject(text)
    expect(back.ok).toBe(true)
    if (back.ok) expect(back.document.composition.nodes['node-blend-t']!.blend).toEqual(store.getSnapshot().document.composition.nodes['node-blend-t']!.blend)
    store.undo(); expect(edits()).toHaveLength(1)
    store.undo(); expect(edits()).toHaveLength(0)
    store.redo(); expect(edits()).toEqual([{ edit: setIn(0.7), inverse: setIn(0.2) }])
  })
  it('refuses a mismatched inverse and edits on a non-blend node', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch({ id: 'add', label: 'add', origin: 'user', ops: [{ type: 'node.add', args: { node: node(), position: { x: 0, y: 0 } } }] })
    const bad = store.dispatch({ id: 'b', label: 'b', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: 'node-blend-t', edit: setIn(0.7), inverse: { op: 'set-input', ref, node: 'Other', socket: 1, value: 0 } } }] })
    expect(bad.ok).toBe(false)
    const other = store.getSnapshot().document.composition.nodeOrder.find((id) => id !== 'node-blend-t')!
    expect(store.dispatch({ id: 'c', label: 'c', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: other, edit: setIn(0.7), inverse: setIn(0.2) } }] }).ok).toBe(false)
  })
})
