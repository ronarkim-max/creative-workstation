import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { extractRule } from './object.ts'
import { buildRulePaste } from './paste.ts'

describe('뜯은 규칙 붙이기', () => {
  it('규칙 노드·안쪽 연결을 새 ID로 붙이고(두 번 붙여도 안 겹침), 원래 노드는 그대로, 실행 취소 1번', () => {
    const store = createDocumentStore(createSeedProject())
    const rule = extractRule(store.getSnapshot().document, ['node-sensor-noise', 'node-mapper', 'node-particle-motion'])
    for (const suffix of ['a1', 'b2']) {
      const plan = buildRulePaste(store.getSnapshot().document, rule, suffix)
      expect(plan.ops.map((o) => o.type)).toEqual(['node.add', 'node.add', 'node.add', 'edge.connect', 'edge.connect'])
      expect(store.dispatch({ id: suffix, label: 'x', origin: 'user', ops: plan.ops }).ok).toBe(true)
    }
    const doc = store.getSnapshot().document
    expect(doc.composition.nodes['node-mapper-a1']?.label).toBe('Mapper · 붙임')
    expect(doc.composition.edges['edge-sensor-mapper-b2']).toMatchObject({ source: { nodeId: 'node-sensor-noise-b2' }, target: { nodeId: 'node-mapper-b2' } })
    expect(doc.composition.nodeOrder).toHaveLength(5 + 6)
    expect(doc.composition.edges['edge-sensor-mapper']).toBeDefined() // 원래 그대로
    store.undo()
    expect(store.getSnapshot().document.composition.nodes['node-mapper-b2']).toBeUndefined()
    expect(store.getSnapshot().document.composition.nodes['node-mapper-a1']).toBeDefined()
  })
  it('깨진 규칙·빈 규칙·겹치는 ID는 거절하고, 잘못된 노드 모양은 작품 파일 규칙으로 통째로 거절', () => {
    const p = createSeedProject()
    expect(() => buildRulePaste(p, '{', 'a')).toThrow('읽을 수 없어요')
    expect(() => buildRulePaste(p, JSON.stringify({ nodes: [], edges: [] }), 'a')).toThrow('노드가 없어요')
    expect(() => buildRulePaste(p, JSON.stringify({ nodes: [{ id: 'x' }, { id: 'x' }], edges: [] }), 'a')).toThrow('겹쳐요')
    expect(() => buildRulePaste(p, JSON.stringify({ nodes: [{ id: 'x', kind: 'nope', label: 'X', ports: [], params: [], feedthrough: [] }], edges: [] }), 'a')).toThrow('작품 규칙과 맞지 않아요')
  })
})
