import { applyPatches } from 'immer'
import { describe, expect, it } from 'vitest'
import {
  executeTransaction,
  resourceKey,
  type CommandErrorCode,
  type CommandResult,
  type CommandState,
  type CommandSuccess,
  type Op,
  type Transaction,
} from './commands.ts'
import { createSeedProject } from './seed.ts'
import type { Edge, GraphNode } from './types.ts'

const seedState = (): CommandState => ({ document: createSeedProject(), revision: 0 })
const tx = (...ops: Op[]): Transaction => ({ id: 'tx-1', label: 'test', origin: 'user', ops })
const codeOf = (result: CommandResult): string => (result.ok ? 'ok' : result.error.code)

const lfo = (): GraphNode => ({
  id: 'node-lfo',
  kind: 'source',
  label: 'LFO',
  mock: true,
  ports: [{ id: 'out', label: 'Out', direction: 'out', domain: 'control' }],
  params: [{ id: 'rate', label: 'Rate', base: 1, min: 0, max: 10 }],
  feedthrough: [],
})

const edge = (id: string, fromNode: string, fromPort: string, toNode: string, toPort: string): Edge => ({
  id,
  source: { nodeId: fromNode, portId: fromPort },
  target: { nodeId: toNode, portId: toPort },
})

const add = (node: GraphNode, x = 0, y = 300): Op => ({ type: 'node.add', args: { node, position: { x, y } } })
const remove = (nodeId: string): Op => ({ type: 'node.remove', args: { nodeId } })
const move = (nodeId: string, x: number, y: number): Op => ({ type: 'node.move', args: { nodeId, x, y } })
const rename = (nodeId: string, label: string): Op => ({ type: 'node.rename', args: { nodeId, label } })
const connect = (e: Edge, replace?: boolean): Op =>
  replace === undefined ? { type: 'edge.connect', args: { edge: e } } : { type: 'edge.connect', args: { edge: e, replace } }
const disconnect = (edgeId: string): Op => ({ type: 'edge.disconnect', args: { edgeId } })
const setParam = (nodeId: string, paramId: string, base: number): Op => ({ type: 'param.set', args: { nodeId, paramId, base } })

const lfoToAudio = (): Edge => edge('edge-lfo-audio', 'node-lfo', 'out', 'node-audio-fm', 'mod')

/** Commits and checks the Immer history invariant: forward and inverse patches reproduce both documents. */
function commit(state: CommandState, ...ops: Op[]): CommandSuccess {
  const result = executeTransaction(state, tx(...ops))
  if (!result.ok) throw new Error(`expected commit, got ${result.error.code}: ${result.error.message}`)
  const { entry } = result
  expect(applyPatches(entry.beforeDocument, entry.patches)).toEqual(entry.afterDocument)
  expect(applyPatches(entry.afterDocument, entry.inversePatches)).toEqual(entry.beforeDocument)
  return result
}

/** Expects a failure with `code` and that the input state is completely untouched. */
function reject(code: CommandErrorCode, ops: Op[], state: CommandState = seedState()): void {
  const { document, revision } = state
  const snapshot: unknown = JSON.parse(JSON.stringify(document))
  const result = executeTransaction(state, tx(...ops))
  expect(codeOf(result)).toBe(code)
  expect(state.document).toBe(document)
  expect(state.document).toEqual(snapshot)
  expect(state.revision).toBe(revision)
}

describe('node ops', () => {
  it('node.add inserts node, order and layout and bumps revision once', () => {
    const state = seedState()
    const { state: next, entry } = commit(state, add(lfo(), 10, 300))
    const doc = next.document
    expect(doc.composition.nodes['node-lfo']).toEqual(lfo())
    expect(doc.composition.nodeOrder.slice(-1)).toEqual(['node-lfo'])
    expect(doc.layout.nodes['node-lfo']).toEqual({ x: 10, y: 300 })
    expect(next.revision).toBe(1)
    expect(entry).toMatchObject({ transactionId: 'tx-1', label: 'test', origin: 'user', revisionBefore: 0, revisionAfter: 1 })
    expect(entry.beforeDocument).toBe(state.document)
    expect(entry.afterDocument).toBe(next.document)
    expect(entry.writeKeys).toEqual(
      expect.arrayContaining([
        resourceKey(['node', 'node-lfo']),
        resourceKey(['layout', 'node-lfo']),
        resourceKey(['param.value', 'node-lfo', 'rate']),
      ]),
    )
  })

  it('node.add rejects duplicate, reserved and out-of-range nodes', () => {
    reject('duplicate-id', [add({ ...lfo(), id: 'node-mapper' })])
    reject('duplicate-id', [add(lfo()), add(lfo())])
    reject('invalid-id', [add({ ...lfo(), id: '__proto__' })])
    reject('invalid-id', [add({ ...lfo(), id: '' })])
    reject('out-of-range', [add({ ...lfo(), params: [{ id: 'rate', label: 'Rate', base: 11, min: 0, max: 10 }] })])
  })

  it('node.remove explicitly disconnects incident edges and its inverse restores them', () => {
    const state = seedState()
    const original: unknown = JSON.parse(JSON.stringify(state.document))
    const { state: next, entry } = commit(state, remove('node-mapper'))
    expect(entry.ops).toEqual([
      disconnect('edge-sensor-mapper'),
      disconnect('edge-mapper-audio'),
      disconnect('edge-mapper-particle'),
      remove('node-mapper'),
    ])
    const doc = next.document
    expect(doc.composition.nodeOrder).not.toContain('node-mapper')
    expect(doc.composition.edgeOrder).toEqual(['edge-audio-result', 'edge-particle-result'])
    expect(doc.layout.nodes).not.toHaveProperty('node-mapper')
    const restored = applyPatches(doc, entry.inversePatches)
    expect(restored).toEqual(original)
    expect(restored.composition.edgeOrder).toEqual(state.document.composition.edgeOrder)
    expect(entry.writeKeys).toEqual(
      expect.arrayContaining([
        resourceKey(['occupancy', 'node-audio-fm', 'mod']),
        resourceKey(['incidence', 'node-sensor-noise']),
        resourceKey(['layout', 'node-mapper']),
      ]),
    )
    reject('not-found', [remove('node-ghost')])
  })

  it('node.move changes only layout and never clamps', () => {
    const { state, entry } = commit(seedState(), move('node-mapper', -1e6, 12.5))
    expect(state.document.layout.nodes['node-mapper']).toEqual({ x: -1e6, y: 12.5 })
    expect(state.document.composition).toBe(entry.beforeDocument.composition)
    expect(entry.writeKeys).toEqual([resourceKey(['layout', 'node-mapper'])])
    reject('not-found', [move('node-ghost', 0, 0)])
    reject('invalid-json', [move('node-mapper', Number.NaN, 0)])
    reject('invalid-op', [move('node-mapper', '1' as unknown as number, 0)])
  })

  it('node.rename changes only the label', () => {
    const { state, entry } = commit(seedState(), rename('node-mapper', 'Shaper'))
    expect(state.document.composition.nodes['node-mapper']?.label).toBe('Shaper')
    expect(entry.readKeys).toContain(resourceKey(['node', 'node-mapper']))
    expect(entry.writeKeys).toEqual([resourceKey(['node.label', 'node-mapper'])])
    reject('not-found', [rename('node-ghost', 'x')])
    reject('invalid-op', [rename('node-mapper', 42 as unknown as string)])
  })
})

describe('edge ops', () => {
  it('multi-op transaction commits atomically with a single revision bump', () => {
    const { state, entry } = commit(seedState(), add(lfo()), disconnect('edge-mapper-audio'), connect(lfoToAudio()))
    expect(state.revision).toBe(1)
    expect(entry.ops.map((op) => op.type)).toEqual(['node.add', 'edge.disconnect', 'edge.connect'])
    expect(state.document.composition.edges['edge-lfo-audio']).toEqual(lfoToAudio())
    expect(entry.writeKeys).toEqual(
      expect.arrayContaining([
        resourceKey(['edge', 'edge-lfo-audio']),
        resourceKey(['occupancy', 'node-audio-fm', 'mod']),
        resourceKey(['incidence', 'node-lfo']),
        resourceKey(['incidence', 'node-audio-fm']),
      ]),
    )
  })

  it('a failing op discards all earlier ops of the transaction', () => {
    reject('input-occupied', [add(lfo()), setParam('node-mapper', 'amount', 0.9), connect(lfoToAudio())])
  })

  it('replace swaps the occupant in one transaction and the inverse restores exact IDs and order', () => {
    const added = commit(seedState(), add(lfo()))
    const original = added.state.document
    const { state, entry } = commit(added.state, connect(lfoToAudio(), true))
    expect(entry.ops).toEqual([disconnect('edge-mapper-audio'), connect(lfoToAudio())])
    expect(state.revision).toBe(2)
    expect(state.document.composition.edgeOrder).toEqual([
      'edge-sensor-mapper',
      'edge-mapper-particle',
      'edge-audio-result',
      'edge-particle-result',
      'edge-lfo-audio',
    ])
    const restored = applyPatches(state.document, entry.inversePatches)
    expect(restored.composition.edgeOrder).toEqual(original.composition.edgeOrder)
    expect(restored.composition.edges['edge-mapper-audio']).toEqual(original.composition.edges['edge-mapper-audio'])
    expect(restored).toEqual(original)
  })

  it.each<[CommandErrorCode, Edge]>([
    ['duplicate-id', edge('edge-sensor-mapper', 'node-sensor-noise', 'out', 'node-result', 'audio')],
    ['not-found', edge('edge-x', 'node-ghost', 'out', 'node-mapper', 'in')],
    ['unknown-port', edge('edge-x', 'node-mapper', 'nope', 'node-result', 'audio')],
    ['port-direction', edge('edge-x', 'node-mapper', 'in', 'node-result', 'audio')],
    ['port-direction', edge('edge-x', 'node-sensor-noise', 'out', 'node-mapper', 'out')],
    ['input-occupied', edge('edge-x', 'node-sensor-noise', 'out', 'node-mapper', 'in')],
    ['invalid-id', edge('', 'node-sensor-noise', 'out', 'node-mapper', 'in')],
  ])('edge.connect rejects with %s', (code, e) => {
    reject(code, [connect(e)])
  })

  it('edge.disconnect removes the edge and fails on missing IDs', () => {
    const { state } = commit(seedState(), disconnect('edge-mapper-audio'))
    expect(state.document.composition.edges).not.toHaveProperty('edge-mapper-audio')
    expect(state.document.composition.edgeOrder).toEqual([
      'edge-sensor-mapper',
      'edge-mapper-particle',
      'edge-audio-result',
      'edge-particle-result',
    ])
    reject('not-found', [disconnect('edge-ghost')])
    reject('not-found', [disconnect('edge-mapper-audio'), disconnect('edge-mapper-audio')])
  })

  it('a domain-mismatched (blocked) graph still commits', () => {
    const probe: GraphNode = {
      id: 'node-probe',
      kind: 'visual',
      label: 'Probe',
      mock: true,
      ports: [
        { id: 'force', label: 'Force', direction: 'in', domain: 'control', accepts: 'single' },
        { id: 'out', label: 'Image', direction: 'out', domain: 'image' },
      ],
      params: [],
      feedthrough: [['force', 'out']],
    }
    const result = commit(seedState(), add(probe), connect(edge('edge-audio-probe', 'node-audio-fm', 'out', 'node-probe', 'force')))
    expect(result.state.revision).toBe(1)
    if (!result.execution.ok) throw new Error('expected structurally valid graph')
    expect(result.execution.executable).toBe(false)
    expect(result.execution.edges.find((e) => e.edgeId === 'edge-audio-probe')?.status).toBe('blocked')
  })
})

describe('param.set', () => {
  it('writes the exact value as a single Immer patch', () => {
    const { state, entry } = commit(seedState(), setParam('node-mapper', 'amount', 1))
    const path = ['composition', 'nodes', 'node-mapper', 'params', 0, 'base']
    expect(state.document.composition.nodes['node-mapper']?.params[0]?.base).toBe(1)
    expect(entry.patches).toEqual([{ op: 'replace', path, value: 1 }])
    expect(entry.inversePatches).toEqual([{ op: 'replace', path, value: 0.6 }])
    expect(entry.readKeys).toContain(resourceKey(['param.def', 'node-mapper', 'amount']))
    expect(entry.writeKeys).toEqual([resourceKey(['param.value', 'node-mapper', 'amount'])])
  })

  it('never clamps or coerces invalid values', () => {
    reject('out-of-range', [setParam('node-mapper', 'amount', 1.0001)])
    reject('out-of-range', [setParam('node-mapper', 'offset', -1.5)])
    reject('invalid-json', [setParam('node-mapper', 'amount', Number.NaN)])
    reject('invalid-json', [setParam('node-mapper', 'amount', Number.POSITIVE_INFINITY)])
    reject('invalid-op', [setParam('node-mapper', 'amount', '0.5' as unknown as number)])
    reject('not-found', [setParam('node-mapper', 'ghost', 0)])
    reject('not-found', [setParam('node-ghost', 'amount', 0)])
  })
})

describe('input safety', () => {
  class Box {
    value = 1
  }
  const cyclic = (): unknown => {
    const o: Record<string, unknown> = {}
    o['self'] = o
    return o
  }

  it.each<[string, () => unknown]>([
    ['function', () => () => 1],
    ['Map', () => new Map()],
    ['Set', () => new Set()],
    ['Date', () => new Date(0)],
    ['class instance', () => new Box()],
    ['undefined', () => undefined],
    ['NaN', () => Number.NaN],
    ['Infinity', () => Number.POSITIVE_INFINITY],
    ['-0', () => -0],
    ['cycle', cyclic],
    ['sparse array', () => new Array(2)],
    ['symbol key', () => ({ [Symbol('k')]: 1 })],
    ['accessor', () => Object.defineProperty({}, 'x', { get: () => 1, enumerable: true })],
    ['__proto__ key', () => JSON.parse('{"__proto__":1}') as unknown],
  ])('rejects non-JSON payload: %s', (_name, make) => {
    reject('invalid-json', [add({ ...lfo(), extra: make() } as unknown as GraphNode)])
  })

  it('caller mutation after commit cannot alter the document or the log', () => {
    const node = lfo()
    const position = { x: 1, y: 2 }
    const { state, entry } = commit(seedState(), { type: 'node.add', args: { node, position } })
    node.label = 'mutated'
    node.params.forEach((p) => {
      p.base = 9
    })
    node.ports.length = 0
    position.x = 99
    expect(state.document.composition.nodes['node-lfo']).toEqual(lfo())
    expect(state.document.layout.nodes['node-lfo']).toEqual({ x: 1, y: 2 })
    expect(entry.ops).toEqual([add(lfo(), 1, 2)])
    expect(Object.isFrozen(entry.ops[0])).toBe(true)
  })

  it('rejects malformed state and transactions with explicit errors', () => {
    const state = seedState()
    const op = move('node-mapper', 1, 2)
    for (const revision of [-1, 1.5, Number.NaN]) {
      expect(codeOf(executeTransaction({ ...state, revision }, tx(op)))).toBe('invalid-state')
    }
    const document = createSeedProject()
    ;(document as unknown as Record<string, unknown>)['savedAt'] = new Date(0)
    expect(codeOf(executeTransaction({ document, revision: 0 }, tx(op)))).toBe('invalid-state')
    expect(codeOf(executeTransaction(state, tx()))).toBe('empty-transaction')
    expect(codeOf(executeTransaction(state, { ...tx(op), origin: 'robot' as never }))).toBe('invalid-transaction')
    expect(codeOf(executeTransaction(state, { ...tx(op), id: '' }))).toBe('invalid-transaction')
    expect(codeOf(executeTransaction(state, tx({ type: 'node.explode', args: {} } as unknown as Op)))).toBe('invalid-op')
    expect(state.revision).toBe(0)
  })

  it('resource keys are collision-safe JSON tuples', () => {
    const a = resourceKey(['occupancy', 'a,b', 'c'])
    const b = resourceKey(['occupancy', 'a', 'b,c'])
    expect(a).not.toBe(b)
    expect(JSON.parse(a)).toEqual(['occupancy', 'a,b', 'c'])
  })
})
