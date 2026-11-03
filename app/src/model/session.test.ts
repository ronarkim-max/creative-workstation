import { describe, expect, it } from 'vitest'
import { executeTransaction, resourceKey, type Op, type Transaction } from './commands.ts'
import { createDocumentStore, type DocumentStore } from './history.ts'
import { createSeedProject } from './seed.ts'
import {
  applyProposal,
  createProposal,
  dryRun,
  forkExperiment,
  parseProject,
  ProjectFormatException,
  proposalFromExperiment,
  serializeProject,
  type Proposal,
} from './session.ts'
import type { Edge, GraphNode, Project } from './types.ts'

const MAPPER = 'node-mapper'
const AUDIO = 'node-audio-fm'
const PARTICLES = 'node-particle-motion'
const SENSOR = 'node-sensor-noise'

const pv = (nodeId: string, paramId: string) => resourceKey(['param.value', nodeId, paramId])

let txSeq = 0
const tx = (label: string, ops: Op[]): Transaction => ({ id: `tx-${++txSeq}`, label, origin: 'user', ops })
const setOp = (nodeId: string, paramId: string, base: number): Op => ({ type: 'param.set', args: { nodeId, paramId, base } })
const setParam = (nodeId: string, paramId: string, base: number) => tx(`Set ${paramId}`, [setOp(nodeId, paramId, base)])
const edge = (id: string, from: string, fromPort: string, to: string, toPort: string): Edge => ({
  id,
  source: { nodeId: from, portId: fromPort },
  target: { nodeId: to, portId: toPort },
})
const connect = (e: Edge) => tx(`Connect ${e.id}`, [{ type: 'edge.connect', args: { edge: e, replace: true } }])

const valueOf = (doc: Project, nodeId: string, paramId: string) =>
  doc.composition.nodes[nodeId]?.params.find((p) => p.id === paramId)?.base

const newStore = (options?: Parameters<typeof createDocumentStore>[1]) => createDocumentStore(createSeedProject(), options)

function commit(store: DocumentStore, t: Transaction): void {
  const result = store.dispatch(t)
  if (!result.ok) throw new Error(result.error.message)
}

/** Simulates an approved scope: exactly the keys the transaction writes at the current revision. */
function propose(store: DocumentStore, t: Transaction, readKeys: readonly string[] = []): Proposal {
  const base = store.getCommittedState()
  const probe = executeTransaction(base, structuredClone(t))
  if (!probe.ok) throw new Error(probe.error.message)
  const result = createProposal(base, t, { readKeys, scope: probe.entry.writeKeys })
  if (!result.ok) throw new Error(result.error.message)
  return result.proposal
}

function expectStatus<R extends { status: string }, S extends R['status']>(result: R, status: S): Extract<R, { status: S }> {
  if (result.status !== status) {
    throw new Error(`expected ${status}, got ${JSON.stringify((result as { error?: unknown }).error ?? result.status)}`)
  }
  return result as Extract<R, { status: S }>
}

describe('history change log', () => {
  it('records undo, redo and A-B-A changes even when the document returns to its old value', () => {
    const store = newStore()
    commit(store, setParam(MAPPER, 'amount', 0.7))
    expect(store.undo().ok).toBe(true)
    expect(valueOf(store.getCommittedState().document, MAPPER, 'amount')).toBe(0.6)
    expect(store.getChangesSince(0)).toContain(pv(MAPPER, 'amount'))
    expect(store.getChangesSince(1)).toContain(pv(MAPPER, 'amount'))
    expect(store.redo().ok).toBe(true)
    expect(store.getChangesSince(2)).toEqual([pv(MAPPER, 'amount')].filter((k) => store.getChangesSince(2)?.includes(k)))
    expect(store.getChangesSince(2)).toContain(pv(MAPPER, 'amount'))
    expect(store.getChangesSince(3)).toEqual([])
    expect(Object.isFrozen(store.getChangesSince(0))).toBe(true)
  })

  it('records coalesced dispatches as new revisions', () => {
    let time = 1000
    const store = newStore({ now: () => time })
    commit(store, setParam(MAPPER, 'amount', 0.7))
    const second = store.dispatch(setParam(MAPPER, 'amount', 0.8), { coalesceKey: 'drag' })
    time += 100
    const third = store.dispatch(setParam(MAPPER, 'amount', 0.9), { coalesceKey: 'drag' })
    expect(second.ok && third.ok && third.coalesced).toBe(true)
    expect(store.getCommittedState().revision).toBe(3)
    expect(store.getChangesSince(2)).toContain(pv(MAPPER, 'amount'))
  })

  it('ignores gesture previews and cancels but logs gesture commits', () => {
    const store = newStore()
    expect(store.beginGesture('drag').ok).toBe(true)
    expect(store.updateGesture(setParam(MAPPER, 'amount', 0.3)).ok).toBe(true)
    expect(store.cancelGesture().ok).toBe(true)
    expect(store.getChangesSince(0)).toEqual([])
    store.beginGesture('drag')
    store.updateGesture(setParam(MAPPER, 'amount', 0.3))
    expect(store.commitGesture().ok).toBe(true)
    expect(store.getChangesSince(0)).toContain(pv(MAPPER, 'amount'))
  })

  it('fails closed for invalid, future and expired revisions', () => {
    const store = newStore({ changeLogLimit: 2 })
    for (const v of [0.1, 0.2, 0.3]) commit(store, setParam(MAPPER, 'amount', v))
    expect(store.getChangesSince(0)).toBeNull()
    expect(store.getChangesSince(1)).toContain(pv(MAPPER, 'amount'))
    expect(store.getChangesSince(4)).toBeNull()
    expect(store.getChangesSince(-1)).toBeNull()
    expect(store.getChangesSince(1.5)).toBeNull()
  })
})

describe('proposals', () => {
  it('dryRun leaves store identity, revision and history untouched', () => {
    const store = newStore()
    const proposal = propose(store, setParam(MAPPER, 'amount', 0.9))
    const snapshot = store.getSnapshot()
    const committed = store.getCommittedState()
    const history = store.getHistory()
    const ready = expectStatus(dryRun(store, proposal), 'ready')
    expect(valueOf(ready.preview.document, MAPPER, 'amount')).toBe(0.9)
    expect(ready.preview.ops).toHaveLength(1)
    expect(store.getSnapshot()).toBe(snapshot)
    expect(store.getCommittedState()).toBe(committed)
    expect(store.getHistory()).toBe(history)
    expect(committed.revision).toBe(0)
  })

  it('flags a stale declared read even when the write itself is unrelated', () => {
    const store = newStore()
    const proposal = propose(store, setParam(AUDIO, 'carrier', 300), [pv(MAPPER, 'amount')])
    commit(store, setParam(MAPPER, 'amount', 0.1))
    const review = expectStatus(dryRun(store, proposal), 'needs-confirmation')
    expect(review.conflicts).toContain(pv(MAPPER, 'amount'))
    expect(review.revision).toBe(1)
    expect(valueOf(review.preview.document, MAPPER, 'amount')).toBe(0.1)
    expect(valueOf(review.preview.document, AUDIO, 'carrier')).toBe(300)
  })

  it('rejects proposals whose referenced node was deleted', () => {
    const store = newStore()
    const proposal = propose(store, setParam(AUDIO, 'carrier', 300))
    commit(store, tx('Remove audio', [{ type: 'node.remove', args: { nodeId: AUDIO } }]))
    expect(expectStatus(dryRun(store, proposal), 'failed').error.code).toBe('structurally-invalid')
    const applied = expectStatus(applyProposal(store, proposal, { confirmRevision: 1 }), 'failed')
    expect(applied.error.code).toBe('structurally-invalid')
    expect(store.getCommittedState().revision).toBe(1)
  })

  it('detects a concurrent different edge into the same single input (replace)', () => {
    const store = newStore()
    const proposal = propose(store, connect(edge('edge-ai', SENSOR, 'out', AUDIO, 'mod')))
    commit(store, connect(edge('edge-user', SENSOR, 'out', AUDIO, 'mod')))
    const before = store.getCommittedState()
    const result = expectStatus(dryRun(store, proposal), 'failed')
    expect(result.error.code).toBe('out-of-scope')
    expect(result.error.keys).toContain(resourceKey(['edge', 'edge-user']))
    expectStatus(applyProposal(store, proposal, { confirmRevision: before.revision }), 'failed')
    expect(store.getCommittedState()).toBe(before)
  })

  it('detects a new incident edge on a node the proposal removes', () => {
    const store = newStore()
    const proposal = propose(store, tx('Remove particles', [{ type: 'node.remove', args: { nodeId: PARTICLES } }]))
    commit(store, connect(edge('edge-user', SENSOR, 'out', PARTICLES, 'force')))
    const before = store.getCommittedState()
    const result = expectStatus(dryRun(store, proposal), 'failed')
    expect(result.error.code).toBe('out-of-scope')
    expect(result.error.keys).toContain(resourceKey(['edge', 'edge-user']))
    expectStatus(applyProposal(store, proposal, { confirmRevision: before.revision }), 'failed')
    expect(store.getCommittedState()).toBe(before)
  })

  it('rejects the whole proposal when any write is outside scope, and rejects wildcards', () => {
    const base = newStore().getCommittedState()
    const t = tx('Two params', [setOp(MAPPER, 'amount', 0.9), setOp(MAPPER, 'offset', 0.1)])
    const outside = createProposal(base, t, { readKeys: [], scope: [pv(MAPPER, 'amount')] })
    expect(outside.ok).toBe(false)
    if (!outside.ok) {
      expect(outside.error.code).toBe('out-of-scope')
      expect(outside.error.keys).toContain(pv(MAPPER, 'offset'))
    }
    const wildcard = createProposal(base, t, { readKeys: [], scope: ['["param.value","node-mapper","*"]'] })
    expect(!wildcard.ok && wildcard.error.code).toBe('invalid-key')
    expect(!createProposal(base, t, { readKeys: ['*'], scope: [pv(MAPPER, 'amount')] }).ok).toBe(true)
    const empty = createProposal(base, t, { readKeys: [], scope: [] })
    expect(!empty.ok && empty.error.code).toBe('empty-scope')
  })

  it('re-executes over unrelated edits and undoes as one ai entry', () => {
    const store = newStore()
    const proposal = propose(store, setParam(MAPPER, 'amount', 0.9))
    commit(store, setParam(AUDIO, 'carrier', 300))
    expectStatus(dryRun(store, proposal), 'ready')
    const applied = expectStatus(applyProposal(store, proposal), 'applied')
    expect(applied.entry.origin).toBe('ai')
    const doc = store.getCommittedState().document
    expect(valueOf(doc, MAPPER, 'amount')).toBe(0.9)
    expect(valueOf(doc, AUDIO, 'carrier')).toBe(300)
    expect(store.getHistory().past).toHaveLength(2)
    expect(store.undo().ok).toBe(true)
    const undone = store.getCommittedState().document
    expect(valueOf(undone, MAPPER, 'amount')).toBe(0.6)
    expect(valueOf(undone, AUDIO, 'carrier')).toBe(300)
  })

  it('fails closed when the change log no longer covers the base revision', () => {
    const store = newStore({ changeLogLimit: 2 })
    const proposal = propose(store, setParam(MAPPER, 'amount', 0.9))
    for (const v of [100, 200, 300]) commit(store, setParam(AUDIO, 'carrier', v))
    expect(expectStatus(dryRun(store, proposal), 'failed').error.code).toBe('history-expired')
    const applied = expectStatus(applyProposal(store, proposal, { confirmRevision: 3 }), 'failed')
    expect(applied.error.code).toBe('history-expired')
    expect(valueOf(store.getCommittedState().document, MAPPER, 'amount')).toBe(0.6)
  })

  it('defers every proposal while a gesture is open', () => {
    const store = newStore()
    const proposal = propose(store, setParam(AUDIO, 'carrier', 300))
    store.beginGesture('drag')
    store.updateGesture(setParam(MAPPER, 'amount', 0.2))
    expectStatus(dryRun(store, proposal), 'deferred')
    expectStatus(applyProposal(store, proposal, { confirmRevision: 0 }), 'deferred')
    expect(store.getCommittedState().revision).toBe(0)
    store.cancelGesture()
    expectStatus(dryRun(store, proposal), 'ready')
  })

  it('requires confirmation for edges newly blocked by unrelated graph changes', () => {
    const store = newStore()
    const proposal = propose(store, setParam(PARTICLES, 'speed', 2))
    const loop: GraphNode = {
      id: 'node-loop',
      kind: 'mapper',
      label: 'Loop',
      mock: true,
      ports: [
        { id: 'in', label: 'In', direction: 'in', domain: 'control', accepts: 'single' },
        { id: 'out', label: 'Out', direction: 'out', domain: 'control' },
      ],
      params: [],
      feedthrough: [['in', 'out']],
    }
    commit(store, tx('Add loop', [{ type: 'node.add', args: { node: loop, position: { x: 400, y: 400 } } }]))
    commit(store, connect(edge('edge-to-loop', MAPPER, 'out', 'node-loop', 'in')))
    commit(store, connect(edge('edge-from-loop', 'node-loop', 'out', MAPPER, 'in')))
    const review = expectStatus(dryRun(store, proposal), 'needs-confirmation')
    expect(review.conflicts).toEqual([])
    expect(review.newBlocked.length).toBeGreaterThan(0)
    expectStatus(applyProposal(store, proposal), 'needs-confirmation')
    expect(valueOf(store.getCommittedState().document, PARTICLES, 'speed')).toBe(1)
    expectStatus(applyProposal(store, proposal, { confirmRevision: review.revision }), 'applied')
    expect(valueOf(store.getCommittedState().document, PARTICLES, 'speed')).toBe(2)
  })

  it('invalidates confirmation after a further revision', () => {
    const store = newStore()
    const proposal = propose(store, setParam(AUDIO, 'carrier', 300), [pv(MAPPER, 'amount')])
    commit(store, setParam(MAPPER, 'amount', 0.1))
    const review = expectStatus(dryRun(store, proposal), 'needs-confirmation')
    commit(store, setParam(PARTICLES, 'speed', 2))
    const stale = expectStatus(applyProposal(store, proposal, { confirmRevision: review.revision }), 'needs-confirmation')
    expect(stale.staleConfirmation).toBe(true)
    expect(stale.revision).toBe(2)
    expect(valueOf(store.getCommittedState().document, AUDIO, 'carrier')).toBe(220)
    const applied = expectStatus(applyProposal(store, proposal, { confirmRevision: stale.revision }), 'applied')
    expect(applied.confirmed.conflicts).toContain(pv(MAPPER, 'amount'))
    expect(valueOf(store.getCommittedState().document, AUDIO, 'carrier')).toBe(300)
  })

  it('detaches and deep-freezes proposal data', () => {
    const ops: Op[] = [setOp(MAPPER, 'amount', 0.9)]
    const reads = [pv(MAPPER, 'offset')]
    const base = { document: createSeedProject(), revision: 0 }
    const result = createProposal(base, tx('Set amount', ops), { readKeys: reads, scope: [pv(MAPPER, 'amount')] })
    if (!result.ok) throw new Error(result.error.message)
    const { proposal } = result
    const first = ops[0]
    if (first?.type === 'param.set') first.args.base = 0.1
    reads.push(pv(MAPPER, 'smoothing'))
    base.document.name = 'mutated'
    expect(proposal.transaction.ops).toEqual([setOp(MAPPER, 'amount', 0.9)])
    expect(proposal.transaction.origin).toBe('ai')
    expect(proposal.intent).toBe('Set amount')
    expect(proposal.readKeys).toContain(pv(MAPPER, 'offset'))
    expect(proposal.readKeys).not.toContain(pv(MAPPER, 'smoothing'))
    expect(proposal.writeKeys).toContain(pv(MAPPER, 'amount'))
    expect(proposal.baseDocument.name).toBe(createSeedProject().name)
    expect(Object.isFrozen(proposal.baseDocument.composition.nodes)).toBe(true)
    expect(Object.isFrozen(proposal.transaction.ops[0])).toBe(true)
  })

  it('applies a proposal at most once per store', () => {
    const store = newStore()
    const proposal = propose(store, setParam(MAPPER, 'amount', 0.9))
    expectStatus(applyProposal(store, proposal), 'applied')
    expect(expectStatus(applyProposal(store, proposal), 'failed').error.code).toBe('already-applied')
    expect(expectStatus(dryRun(store, proposal), 'failed').error.code).toBe('already-applied')
    expect(store.getHistory().past).toHaveLength(1)
  })
})

describe('experiments', () => {
  function branchWithEdits() {
    const parent = newStore()
    const experiment = forkExperiment(parent)
    commit(experiment.store, setParam(MAPPER, 'amount', 0.95))
    commit(experiment.store, setParam(MAPPER, 'offset', 0.5))
    commit(experiment.store, tx('Move', [{ type: 'node.move', args: { nodeId: MAPPER, x: 999, y: 999 } }]))
    return { parent, experiment }
  }

  it('keeps the parent untouched while the branch is edited', () => {
    const parent = newStore()
    const before = parent.getCommittedState()
    const experiment = forkExperiment(parent)
    commit(experiment.store, setParam(MAPPER, 'amount', 0.95))
    expect(parent.getCommittedState()).toBe(before)
    expect(Object.isFrozen(experiment.base.document)).toBe(true)
    expect(experiment.base.document).not.toBe(before.document)
  })

  it('adopts only selected parameter values, excluding layout and other params', () => {
    const { parent, experiment } = branchWithEdits()
    const result = proposalFromExperiment(experiment, [{ nodeId: MAPPER, paramId: 'amount' }])
    if (!result.ok) throw new Error(result.error.message)
    expect(result.proposal.writeKeys).toEqual([pv(MAPPER, 'amount')])
    expect(result.proposal.scope).toEqual([pv(MAPPER, 'amount')])
    expectStatus(applyProposal(parent, result.proposal), 'applied')
    const doc = parent.getCommittedState().document
    expect(valueOf(doc, MAPPER, 'amount')).toBe(0.95)
    expect(valueOf(doc, MAPPER, 'offset')).toBe(0)
    expect(doc.layout.nodes[MAPPER]).toEqual({ x: 260, y: 120 })
    expect(parent.getHistory().past).toHaveLength(1)
    parent.undo()
    expect(valueOf(parent.getCommittedState().document, MAPPER, 'amount')).toBe(0.6)
  })

  it('routes conflicting parent edits through confirmation', () => {
    const { parent, experiment } = branchWithEdits()
    commit(parent, setParam(MAPPER, 'amount', 0.1))
    const result = proposalFromExperiment(experiment, [{ nodeId: MAPPER, paramId: 'amount' }])
    if (!result.ok) throw new Error(result.error.message)
    const review = expectStatus(applyProposal(parent, result.proposal), 'needs-confirmation')
    expect(review.conflicts).toContain(pv(MAPPER, 'amount'))
    expect(valueOf(parent.getCommittedState().document, MAPPER, 'amount')).toBe(0.1)
    expectStatus(applyProposal(parent, result.proposal, { confirmRevision: review.revision }), 'applied')
    expect(valueOf(parent.getCommittedState().document, MAPPER, 'amount')).toBe(0.95)
  })

  it('rejects empty, missing and unchanged selections', () => {
    const { experiment } = branchWithEdits()
    const empty = proposalFromExperiment(experiment, [])
    expect(!empty.ok && empty.error.code).toBe('empty-selection')
    const missing = proposalFromExperiment(experiment, [{ nodeId: 'node-nope', paramId: 'amount' }])
    expect(!missing.ok && missing.error.code).toBe('not-found')
    const unchanged = proposalFromExperiment(experiment, [{ nodeId: MAPPER, paramId: 'smoothing' }])
    expect(!unchanged.ok && unchanged.error.code).toBe('no-changes')
  })
})

describe('project files', () => {
  const seedText = () => JSON.stringify(createSeedProject())
  const codeOf = (text: string) => {
    const result = parseProject(text)
    return result.ok ? 'ok' : result.error.code
  }
  it('round-trips canonical data and rejects damaged import data', () => {
    const seed = createSeedProject()
    expect(parseProject(serializeProject(seed))).toEqual({ ok: true, document: seed })
    expect(codeOf(seedText())).toBe('ok')
    for (const text of ['null', '[]', '{', '{"__proto__":{}}', '{"schemaVersion":999}', '{"a":1e999}']) {
      expect(codeOf(text)).not.toBe('ok')
    }
  })
  it('rejects non-JSON and dangerous values during serialization', () => {
    const seed = createSeedProject()
    const invalid = { ...seed, bad: Number.NaN } as Project
    expect(() => serializeProject(invalid)).toThrow(ProjectFormatException)
    expect(() => serializeProject(JSON.parse('{"constructor":{}}') as Project)).toThrow()
  })
})
