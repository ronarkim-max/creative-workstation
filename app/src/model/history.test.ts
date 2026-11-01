import fc from 'fast-check'
import { describe, expect, it, vi } from 'vitest'
import type { Op, Transaction, TransactionOrigin } from './commands.ts'
import { createDocumentStore, createWorkspaceStore, type DocumentStore, type DocumentStoreOptions } from './history.ts'
import { createSeedProject } from './seed.ts'
import type { GraphNode, Project } from './types.ts'
import { validateProject } from './validate.ts'

let seq = 0
const tx = (ops: Op[], label = 'Edit', origin: TransactionOrigin = 'user'): Transaction => ({
  id: `tx-${++seq}`,
  label,
  origin,
  ops,
})
const move = (x: number, nodeId = 'node-mapper', y = 120): Op => ({ type: 'node.move', args: { nodeId, x, y } })
const setParam = (base: number, paramId = 'amount'): Op => ({
  type: 'param.set',
  args: { nodeId: 'node-mapper', paramId, base },
})
const rename = (label: string, nodeId = 'node-mapper'): Op => ({ type: 'node.rename', args: { nodeId, label } })

function ok<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new Error(`expected success: ${JSON.stringify(result)}`)
  return result as Extract<T, { ok: true }>
}

function setup(options: DocumentStoreOptions = {}) {
  let time = 1000
  const store = createDocumentStore(createSeedProject(), { now: () => time, ...options })
  return {
    store,
    initial: store.getSnapshot().document,
    advance: (ms: number) => {
      time += ms
    },
  }
}

const mapperX = (store: DocumentStore) => store.getSnapshot().document.layout.nodes['node-mapper']?.x

describe('document store history', () => {
  const nodeIds = Object.keys(createSeedProject().composition.nodes)
  const opArb: fc.Arbitrary<Op> = fc.oneof(
    fc
      .record({
        nodeId: fc.constantFrom(...nodeIds),
        x: fc.integer({ min: -400, max: 400 }),
        y: fc.integer({ min: -400, max: 400 }),
      })
      .map(({ nodeId, x, y }) => move(x, nodeId, y)),
    fc
      .record({
        paramId: fc.constantFrom('amount', 'offset', 'smoothing'),
        base: fc.integer({ min: -15, max: 15 }).map((n) => n / 10),
      })
      .map(({ paramId, base }) => setParam(base, paramId)),
    fc
      .record({ nodeId: fc.constantFrom(...nodeIds), label: fc.string({ maxLength: 8 }) })
      .map(({ nodeId, label }) => rename(label, nodeId)),
  )
  const commandArb = fc.record({
    ops: fc.array(opArb, { minLength: 1, maxLength: 3 }),
    key: fc.constantFrom(undefined, 'drag', 'type'),
    dt: fc.integer({ min: 0, max: 700 }),
  })

  it('keeps every step valid and round-trips undo-all / redo-all exactly', () => {
    fc.assert(
      fc.property(fc.array(commandArb, { maxLength: 20 }), (commands) => {
        const { store, initial, advance } = setup({ limit: 64 })
        for (const command of commands) {
          advance(command.dt)
          const before = store.getSnapshot()
          const result = store.dispatch(tx(command.ops), { coalesceKey: command.key })
          const after = store.getSnapshot()
          if (result.ok) {
            expect(validateProject(after.document)).toEqual([])
            expect(after.committedRevision).toBe(before.committedRevision + 1)
            expect(after.document).toBe(result.entry.afterDocument)
            expect(after.canRedo).toBe(false)
          } else {
            expect(after).toBe(before)
          }
        }
        const final = store.getSnapshot().document
        while (store.getSnapshot().canUndo) ok(store.undo())
        expect(store.getSnapshot().document).toBe(initial)
        expect(initial).toEqual(createSeedProject())
        while (store.getSnapshot().canRedo) ok(store.redo())
        expect(store.getSnapshot().document).toBe(final)
      }),
      { numRuns: 1000 },
    )
  }, 120_000)

  it('restores removed and added nodes exactly through undo/redo', () => {
    const { store, initial } = setup()
    const extra: GraphNode = { ...structuredClone(initial.composition.nodes['node-mapper']!), id: 'node-extra', label: 'Extra' }
    const removed = ok(store.dispatch(tx([{ type: 'node.remove', args: { nodeId: 'node-mapper' } }]))).entry.afterDocument
    expect(removed.composition.nodes['node-mapper']).toBeUndefined()
    const added = ok(store.dispatch(tx([{ type: 'node.add', args: { node: extra, position: { x: 5, y: 6 } } }])))
      .entry.afterDocument
    expect(added.layout.nodes['node-extra']).toEqual({ x: 5, y: 6 })

    ok(store.undo())
    expect(store.getSnapshot().document).toBe(removed)
    ok(store.undo())
    expect(store.getSnapshot().document).toBe(initial)
    expect(initial).toEqual(createSeedProject())
    ok(store.redo())
    ok(store.redo())
    expect(store.getSnapshot().document).toBe(added)
    expect(validateProject(added)).toEqual([])
  })

  it('rejects an invalid transaction without publishing or touching history', () => {
    const { store } = setup()
    ok(store.dispatch(tx([move(10)])))
    const listener = vi.fn()
    store.subscribe(listener)
    const snapshot = store.getSnapshot()
    const history = store.getHistory()
    const state = store.getCommittedState()

    const result = store.dispatch(tx([move(20), setParam(5)]))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).not.toBe('')
    expect(store.getSnapshot()).toBe(snapshot)
    expect(store.getHistory()).toBe(history)
    expect(store.getCommittedState()).toBe(state)
    expect(snapshot.committedRevision).toBe(1)
    expect(listener).not.toHaveBeenCalled()
  })

  it('clears redo after a new commit', () => {
    const { store } = setup()
    ok(store.dispatch(tx([move(1)])))
    ok(store.dispatch(tx([move(2)])))
    ok(store.undo())
    expect(store.getSnapshot().canRedo).toBe(true)
    ok(store.dispatch(tx([setParam(0.5)])))
    expect(store.getSnapshot().canRedo).toBe(false)
    const redo = store.redo()
    expect(redo.ok ? null : redo.error.code).toBe('nothing-to-redo')
  })

  it('enforces the history limit and keeps revisions monotonic', () => {
    const { store } = setup({ limit: 3 })
    for (let i = 1; i <= 5; i++) ok(store.dispatch(tx([move(i * 10)])))
    expect(store.getHistory().past).toHaveLength(3)
    for (let i = 0; i < 3; i++) ok(store.undo())
    expect(store.undo().ok).toBe(false)
    expect(mapperX(store)).toBe(20)
    expect(store.getSnapshot().committedRevision).toBe(8)
  })

  it('exposes labels and restores selection metadata on undo/redo', () => {
    const onRestoreSelection = vi.fn()
    const { store } = setup({ onRestoreSelection })
    ok(store.dispatch(tx([move(1)], 'Move'), { selectionBefore: ['node-audio-fm'], selectionAfter: ['node-mapper'] }))
    ok(store.dispatch(tx([rename('M')], 'Rename')))
    expect(store.getSnapshot().undoLabels).toEqual(['Rename', 'Move'])

    ok(store.undo())
    expect(onRestoreSelection).not.toHaveBeenCalled()
    expect(store.getSnapshot().redoLabels).toEqual(['Rename'])
    ok(store.undo())
    expect(onRestoreSelection).toHaveBeenLastCalledWith(['node-audio-fm'])
    expect(store.getSnapshot().redoLabels).toEqual(['Move', 'Rename'])
    ok(store.redo())
    expect(onRestoreSelection).toHaveBeenLastCalledWith(['node-mapper'])
  })

  it('freezes snapshots, documents and stored entries against caller mutation', () => {
    const project = createSeedProject()
    const store = createDocumentStore(project)
    project.name = 'mutated'
    const snapshot = store.getSnapshot()
    expect(snapshot.document.name).not.toBe('mutated')
    expect(Object.isFrozen(snapshot)).toBe(true)
    expect(Object.isFrozen(snapshot.document.composition.nodes)).toBe(true)

    const op = move(42)
    const entry = ok(store.dispatch(tx([op]), { selectionAfter: ['node-mapper'] })).entry
    if (op.type === 'node.move') op.args.x = 999
    expect(entry.ops[0]).toEqual(move(42))
    expect(Object.isFrozen(entry.ops[0])).toBe(true)
    expect(Object.isFrozen(entry.patches)).toBe(true)
    expect(Object.isFrozen(entry.selectionAfter)).toBe(true)
  })
})

describe('coalescing', () => {
  it('merges same-key edits within 500ms into one entry recomputed from the first base', () => {
    const { store, initial, advance } = setup()
    ok(store.dispatch(tx([move(1)]), { coalesceKey: 'drag', selectionBefore: ['s0'], selectionAfter: ['s1'] }))
    const firstSnapshot = store.getSnapshot()
    advance(500)
    ok(store.dispatch(tx([move(2)]), { coalesceKey: 'drag', selectionAfter: ['s2'] }))
    const last = ok(store.dispatch(tx([move(3)]), { coalesceKey: 'drag', selectionAfter: ['s3'] }))

    expect(last.coalesced).toBe(true)
    const [entry] = store.getHistory().past
    expect(store.getHistory().past).toHaveLength(1)
    expect(entry).toMatchObject({ revisionBefore: 0, revisionAfter: 3, mergedCount: 3 })
    expect(entry?.ops).toEqual([move(1), move(2), move(3)])
    expect(entry?.selectionBefore).toEqual(['s0'])
    expect(entry?.selectionAfter).toEqual(['s3'])
    expect(entry?.beforeDocument).toBe(initial)
    expect(entry?.afterDocument).toBe(store.getSnapshot().document)
    expect(store.getSnapshot().committedRevision).toBe(3)
    expect(mapperX(store)).toBe(3)
    expect(firstSnapshot.document.layout.nodes['node-mapper']?.x).toBe(1)

    ok(store.undo())
    expect(store.getSnapshot().document).toBe(initial)
    ok(store.redo())
    expect(mapperX(store)).toBe(3)
  })

  interface BreakCase {
    dt?: number
    origin?: TransactionOrigin
    op?: Op
    key?: string
    between?: (store: DocumentStore) => void
  }
  const cases: [string, BreakCase][] = [
    ['a time gap over 500ms', { dt: 501 }],
    ['a different origin', { origin: 'ai' }],
    ['a different target', { op: move(2, 'node-audio-fm') }],
    ['a different op type', { op: rename('Mapper 2') }],
    ['a different key', { key: 'other' }],
    ['an empty key', { key: '' }],
    ['an intervening undo/redo', { between: (s) => (ok(s.undo()), ok(s.redo())) }],
    ['an intervening gesture', { between: (s) => (ok(s.beginGesture('g')), ok(s.cancelGesture())) }],
  ]

  it.each(cases)('does not merge across %s', (_name, c) => {
    const { store, advance } = setup()
    ok(store.dispatch(tx([move(1)]), { coalesceKey: 'drag' }))
    c.between?.(store)
    advance(c.dt ?? 100)
    const second = ok(store.dispatch(tx([c.op ?? move(2)], 'Edit', c.origin ?? 'user'), { coalesceKey: c.key ?? 'drag' }))
    expect(second.coalesced).toBe(false)
    expect(store.getHistory().past).toHaveLength(2)
  })
})

describe('gestures', () => {
  it('turns 100 preview updates into one entry without moving the committed revision', () => {
    const { store, initial } = setup()
    ok(store.beginGesture('drag-node', 'Drag mapper'))
    const previews = new Set<Project>()
    for (let i = 1; i <= 100; i++) {
      const before = store.getSnapshot()
      ok(store.updateGesture(tx([move(i)])))
      const after = store.getSnapshot()
      expect(after).not.toBe(before)
      expect(after.previewSeq).toBe(before.previewSeq + 1)
      expect(after.committedRevision).toBe(0)
      previews.add(after.document)
    }
    expect(previews.size).toBe(100)
    expect(store.getCommittedState().document).toBe(initial)
    expect(store.getSnapshot().gesture).toEqual({ key: 'drag-node', baseRevision: 0 })
    expect(store.getHistory().past).toHaveLength(0)

    const { entry } = ok(store.commitGesture())
    expect(entry?.label).toBe('Drag mapper')
    expect(entry?.ops).toEqual([move(100)])
    expect(entry?.beforeDocument).toBe(initial)
    expect(store.getHistory().past).toHaveLength(1)
    expect(store.getSnapshot()).toMatchObject({ committedRevision: 1, gesture: null })
    expect(mapperX(store)).toBe(100)
    ok(store.undo())
    expect(store.getSnapshot().document).toBe(initial)
  })

  it('cancel restores the base document and records nothing', () => {
    const { store, initial } = setup()
    ok(store.beginGesture('drag'))
    for (let i = 1; i <= 5; i++) ok(store.updateGesture(tx([move(i)])))
    ok(store.cancelGesture())
    expect(store.getSnapshot()).toMatchObject({ document: initial, committedRevision: 0, gesture: null, canUndo: false })
    expect(store.getHistory().past).toHaveLength(0)
  })

  it('ignores an invalid update and commits the latest valid preview', () => {
    const { store } = setup()
    ok(store.beginGesture('drag'))
    ok(store.updateGesture(tx([move(5)])))
    const snapshot = store.getSnapshot()
    expect(store.updateGesture(tx([setParam(9)])).ok).toBe(false)
    expect(store.getSnapshot()).toBe(snapshot)
    expect(ok(store.commitGesture()).entry?.ops).toEqual([move(5)])
  })

  it('ends an empty gesture without an entry', () => {
    const { store } = setup()
    ok(store.beginGesture('drag'))
    expect(ok(store.commitGesture()).entry).toBeNull()
    expect(store.getSnapshot()).toMatchObject({ gesture: null, committedRevision: 0, canUndo: false })
  })

  it('blocks dispatch, undo, redo and nested gestures while open', () => {
    const { store } = setup()
    ok(store.dispatch(tx([move(1)])))
    ok(store.beginGesture('drag'))
    const snapshot = store.getSnapshot()
    for (const result of [store.dispatch(tx([move(2)])), store.undo(), store.redo(), store.beginGesture('again')]) {
      expect(result.ok ? null : result.error.code).toBe('gesture-active')
    }
    expect(store.getSnapshot()).toBe(snapshot)
    ok(store.cancelGesture())
    for (const result of [store.commitGesture(), store.cancelGesture(), store.updateGesture(tx([move(3)]))]) {
      expect(result.ok ? null : result.error.code).toBe('no-gesture')
    }
    expect(store.beginGesture('').ok).toBe(false)
  })
})

describe('subscriptions and workspace', () => {
  it('gives subscribers one stable snapshot and honours unsubscribe', () => {
    const { store } = setup()
    const seenA: unknown[] = []
    const seenB: unknown[] = []
    const unsubscribeA = store.subscribe(() => seenA.push(store.getSnapshot()))
    store.subscribe(() => seenB.push(store.getSnapshot()))
    expect(store.getSnapshot()).toBe(store.getSnapshot())

    ok(store.dispatch(tx([move(1)])))
    expect(seenA).toHaveLength(1)
    expect(seenA[0]).toBe(seenB[0])
    unsubscribeA()
    ok(store.dispatch(tx([move(2)])))
    expect(seenA).toHaveLength(1)
    expect(seenB).toHaveLength(2)
  })

  it('keeps selection changes isolated from the document store', () => {
    const { store } = setup()
    const workspace = createWorkspaceStore()
    const docListener = vi.fn()
    const wsListener = vi.fn()
    store.subscribe(docListener)
    workspace.subscribe(wsListener)
    const docSnapshot = store.getSnapshot()

    workspace.setSelection(['node-mapper'])
    const selected = workspace.getSnapshot()
    expect(selected.selection.nodeIds).toEqual(['node-mapper'])
    expect(Object.isFrozen(selected.selection.nodeIds)).toBe(true)
    workspace.setSelection(['node-mapper'])
    expect(workspace.getSnapshot()).toBe(selected)
    expect(wsListener).toHaveBeenCalledTimes(1)
    expect(docListener).not.toHaveBeenCalled()
    expect(store.getSnapshot()).toBe(docSnapshot)
  })
})
