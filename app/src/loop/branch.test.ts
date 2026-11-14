import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { applyProposal, forkExperiment } from '../model/session.ts'
import type { Op } from '../model/commands.ts'
import { objectDiff, proposalFromPicks, versionTree, type Version } from './branch.ts'

let n = 0
const tx = (ops: Op[]) => ({ id: `t${++n}`, label: 'test', origin: 'user' as const, ops })

function setup() {
  const original = createDocumentStore(createSeedProject())
  const experiment = forkExperiment(original)
  const v: Version = { id: 'v1', name: '다시', experiment, startT: 0, sourceId: null, parentId: null }
  const doc = experiment.store.getCommittedState().document
  const sensor2 = { ...structuredClone(doc.composition.nodes['node-sensor-noise']!), id: 'node-sensor-2', label: 'Sensor 2' }
  // 버전에서: 입자를 움직이는 규칙의 입력을 새 센서로 바꾸고, Mapper 값을 바꾸고, 입자와 상관없는 소리 값도 바꿈
  expect(experiment.store.dispatch(tx([
    { type: 'node.add', args: { node: sensor2, position: { x: 10, y: 20 } } },
    { type: 'edge.disconnect', args: { edgeId: 'edge-sensor-mapper' } },
    { type: 'edge.connect', args: { edge: { id: 'edge-s2-mapper', source: { nodeId: 'node-sensor-2', portId: 'out' }, target: { nodeId: 'node-mapper', portId: 'in' } } } },
    { type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.2 } },
    { type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: doc.composition.nodes['node-audio-fm']!.params[0]!.id, base: doc.composition.nodes['node-audio-fm']!.params[0]!.min } },
  ])).ok).toBe(true)
  return { original, v }
}

describe('결과에서 이것만 가져오기(구조까지)', () => {
  it('고른 물체를 만드는 범위의 값·더한 노드·더한/뺀 연결만 찾는다(상관없는 소리 값은 뺌)', () => {
    const { v } = setup()
    const items = objectDiff(v, ['node-particle-motion'])
    expect(items.map((i) => `${i.kind}:${i.label}`).sort()).toEqual([
      'edge-add:Sensor 2.out → Mapper.in', 'edge-remove:Sensor/Noise.out → Mapper.in', 'node-add:Sensor 2', 'param:Mapper · Amount',
    ].sort())
  })
  it('고른 것을 원래 작품에 한 번에 넣고(자리 그대로), 실행 취소 1번에 모두 되돌린다', () => {
    const { original, v } = setup()
    const made = proposalFromPicks(v, objectDiff(v, ['node-particle-motion']), '이것만 가져오기')
    expect(made.ok).toBe(true)
    if (!made.ok || !('proposal' in made)) return
    expect(applyProposal(original, made.proposal).status).toBe('applied')
    const d = original.getCommittedState().document
    expect(d.composition.nodes['node-sensor-2']?.label).toBe('Sensor 2')
    expect(d.layout.nodes['node-sensor-2']).toEqual({ x: 10, y: 20 })
    expect(d.composition.edges['edge-s2-mapper']).toBeDefined()
    expect(d.composition.edges['edge-sensor-mapper']).toBeUndefined()
    expect(d.composition.nodes['node-mapper']!.params.find((p) => p.id === 'amount')!.base).toBe(0.2)
    original.undo()
    const back = original.getCommittedState().document
    expect(back.composition.nodes['node-sensor-2']).toBeUndefined()
    expect(back.composition.edges['edge-sensor-mapper']).toBeDefined()
  })
  it('새 노드 없이 그 노드를 쓰는 연결만 고르면 지어내지 않고 이유를 돌려준다', () => {
    const { v } = setup()
    const only = objectDiff(v, ['node-particle-motion']).filter((i) => i.kind === 'edge-add')
    const made = proposalFromPicks(v, only, 'x')
    expect(made.ok).toBe(false)
    expect(!made.ok && made.error.message).toContain('새 노드 "Sensor 2"가 필요해요')
  })
  it('빼기만 골라도 된다: 연결 빼기 → 원래에서 그 연결만 사라짐', () => {
    const { original, v } = setup()
    const made = proposalFromPicks(v, objectDiff(v, ['node-particle-motion']).filter((i) => i.kind === 'edge-remove'), 'x')
    expect(made.ok && 'proposal' in made && applyProposal(original, made.proposal).status).toBe('applied')
    expect(original.getCommittedState().document.composition.edges['edge-sensor-mapper']).toBeUndefined()
  })
})

describe('버전 나무', () => {
  it('부모를 따라 가지를 만들고, 없어진 부모·모름·순환은 따로 모은다', () => {
    const { v } = setup()
    const mk = (id: string, parentId: Version['parentId']): Version => ({ ...v, id, parentId })
    const t = versionTree([mk('a', null), mk('b', 'a'), mk('c', 'b'), mk('d', 'unknown'), mk('e', 'gone'), mk('x', 'y'), mk('y', 'x')])
    expect(t.roots.map((r) => r.version.id)).toEqual(['a'])
    expect(t.roots[0]!.children[0]!.version.id).toBe('b')
    expect(t.roots[0]!.children[0]!.children[0]!.version.id).toBe('c')
    expect(t.unknown.map((r) => r.version.id).sort()).toEqual(['d', 'e', 'x'])
  })
})
