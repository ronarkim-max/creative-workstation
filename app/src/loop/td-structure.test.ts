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

describe('A5 시간 기록 · 복사본 경로', () => {
  it('받은 구조를 시각과 함께 쌓고 최근 MAX_MOMENTS개만 남긴다', async () => {
    const { structureStores, MAX_MOMENTS } = await import('./td-structure.ts')
    const s = { v: 1 as const, root: '/p/out', ops: [] }
    for (let i = 0; i < MAX_MOMENTS + 5; i++) structureStores.blender.set(s, i)
    const m = structureStores.blender.moments()
    expect(m).toHaveLength(MAX_MOMENTS)
    expect(m[0]!.at).toBe(5)
    expect(m.at(-1)!.at).toBe(MAX_MOMENTS + 4)
    structureStores.blender.set(null)
    expect(structureStores.blender.moments()).toHaveLength(MAX_MOMENTS) // 끊겨도 기록은 남는다
  })
  it('복사본 결과 경로는 TD가 만드는 이름과 같다', async () => {
    const { versionRoot } = await import('./td-structure.ts')
    expect(versionRoot('v1-ab', '/cw_probe/out_picture')).toBe('/cw_versions/v_v1_ab/out_picture')
  })
})

describe('버전 나무: 복사본 순간과 지금의 값 차이', () => {
  it('같은 경로·이름끼리 다른 값, 한쪽에만 있는 값을 센다', async () => {
    const { structureValueDiff } = await import('./td-structure.ts')
    const op = (path: string, pars: { name: string; value: number | string | boolean }[]) => ({ path, name: path, type: 't', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: pars.map((p) => ({ ...p, label: p.name, mode: 'constant' as const })) })
    const a = { v: 1 as const, root: '/a', ops: [op('/a', [{ name: 'r', value: 3 }, { name: 's', value: 1 }, { name: 'only', value: true }])] }
    const b = { v: 1 as const, root: '/a', ops: [op('/a', [{ name: 'r', value: 10 }, { name: 's', value: 1 }]), op('/b', [{ name: 'x', value: 'k' }])] }
    expect(structureValueDiff(a, b)).toBe(3)
    expect(structureValueDiff(a, a)).toBe(0)
  })
})
