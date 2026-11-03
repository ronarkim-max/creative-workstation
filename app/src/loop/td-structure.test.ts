import { describe, expect, it } from 'vitest'
import { tdGraph, tdStructureStore, tdUpstream, type TdStructure } from './td-structure.ts'

const op = (name: string, family: string, inputs: string[] = [], refs: string[] = [], y = 0) =>
  ({ path: `/p/${name}`, name, type: `x${family}`, family, x: 0, y, inputs: inputs.map((n) => `/p/${n}`), refs: refs.map((n) => `/p/${n}`), pars: [] })
const sample = (): TdStructure => ({ v: 1, root: '/p/out', ops: [
  op('out', 'TOP', ['turn']), op('turn', 'TOP', ['look'], ['spin'], -260), op('look', 'TOP', [], ['amount']),
  op('spin', 'CHOP', ['motion']), op('amount', 'CHOP'), op('motion', 'CHOP'), op('lonely', 'TOP', ['gone']),
] })

describe('TD structure (read-only)', () => {
  it('turns wires and expression references into separate edge kinds, skipping ops that were not sent', () => {
    const g = tdGraph(sample())
    expect(g.nodes.find((n) => n.isRoot)?.id).toBe('/p/out')
    expect(g.edges.filter((e) => e.kind === 'wire').map((e) => `${e.source}>${e.target}`).sort()).toEqual(['/p/look>/p/turn', '/p/motion>/p/spin', '/p/turn>/p/out'])
    expect(g.edges.filter((e) => e.kind === 'ref').map((e) => `${e.source}>${e.target}`).sort()).toEqual(['/p/amount>/p/look', '/p/spin>/p/turn'])
    expect(g.edges.some((e) => e.source === '/p/gone')).toBe(false)
  })
  it('flips TD y (up) to screen y (down)', () => {
    expect(tdGraph(sample()).nodes.find((n) => n.id === '/p/turn')!.y).toBeGreaterThan(0)
  })
  it('upstream of the result is the whole real generating chain, through references too', () => {
    expect([...tdUpstream(sample(), '/p/out')].sort()).toEqual(['/p/amount', '/p/look', '/p/motion', '/p/out', '/p/spin', '/p/turn'])
    expect([...tdUpstream(sample(), '/p/spin')].sort()).toEqual(['/p/motion', '/p/spin'])
  })
  it('store keeps only the newest snapshot and notifies', () => {
    let calls = 0
    const off = tdStructureStore.subscribe(() => { calls++ })
    tdStructureStore.set(sample()); tdStructureStore.set({ ...sample(), root: '/p/turn' })
    expect(tdStructureStore.get()?.structure.root).toBe('/p/turn')
    off(); tdStructureStore.set(null)
    expect(calls).toBe(2)
    expect(tdStructureStore.get()).toBeNull()
  })
})
