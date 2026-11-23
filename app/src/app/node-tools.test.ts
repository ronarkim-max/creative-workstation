import { describe, expect, it } from 'vitest'
import { buildNodeAdd, buildNodeClone, type CatalogKind } from './node-tools.tsx'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore } from '../model/history.ts'
import { transaction } from './editing.ts'
import { parseProject, serializeProject } from '../model/session.ts'

describe('structure construction', () => {
  it.each(['source', 'mapper', 'audio', 'sim', 'output'] as const)('adds a valid independent %s through history', kind => {
    const project = createSeedProject(), before = structuredClone(project), store = createDocumentStore(project)
    const op = buildNodeAdd(project, kind, 'new-node')
    expect(store.dispatch(transaction([op], 'add')).ok).toBe(true)
    expect(store.getSnapshot().document.composition.nodeOrder).toHaveLength(6)
    expect(parseProject(serializeProject(store.getSnapshot().document)).ok).toBe(true)
    expect(project).toEqual(before)
    expect(store.undo().ok).toBe(true)
    expect(store.getSnapshot().document).toEqual(before)
    expect(store.redo().ok).toBe(true)
    expect(store.getSnapshot().document.composition.nodes['new-node']?.kind).toBe(kind === 'sim' ? 'visual' : kind)
  })
  it('NODE-ADD-OVERLAP: 새 노드는 지금 노드들 아래 빈 줄에 놓여 어느 노드와도 같은 자리가 아니다', () => {
    const project = createSeedProject()
    const op = buildNodeAdd(project, 'source', 'new-node')
    const ys = project.composition.nodeOrder.map((id) => project.layout.nodes[id]!.y)
    expect(op.args.position.y).toBeGreaterThanOrEqual(Math.max(...ys) + 160)
    expect(op.args.position.x).toBe(Math.min(...project.composition.nodeOrder.map((id) => project.layout.nodes[id]!.x)))
  })
  it('NODE-ADD-OVERLAP: 복제본은 원래 노드 아래 빈 자리에(원래·다른 노드와 겹치지 않음)', () => {
    const project = createSeedProject()
    const op = buildNodeClone(project, 'node-mapper', 'clone')
    const src = project.layout.nodes['node-mapper']!
    expect(op.args.position.x).toBe(src.x)
    expect(op.args.position.y).toBeGreaterThan(src.y)
    for (const id of project.composition.nodeOrder) { const p = project.layout.nodes[id]!; expect(Math.abs(p.x - op.args.position.x) < 220 && Math.abs(p.y - op.args.position.y) < 130).toBe(false) }
  })
  it('deep copies params, ports and feedthrough without edges or source mutation', () => {
    const project = createSeedProject(), before = structuredClone(project)
    const op = buildNodeClone(project, 'node-mapper', 'clone')
    op.args.node.params[0]!.base = 0.9
    op.args.node.ports[0]!.label = 'changed'
    op.args.node.feedthrough![0]![0] = 'changed'
    expect(project).toEqual(before)
    const store = createDocumentStore(project)
    expect(store.dispatch(transaction([buildNodeClone(project, 'node-mapper', 'clone')], 'clone')).ok).toBe(true)
    expect(store.getSnapshot().document.composition.edges).toEqual(before.composition.edges)
  })
  it('deletes incident edges and restores them together on Undo', () => {
    const project = createSeedProject(), store = createDocumentStore(project)
    expect(store.dispatch(transaction([{ type: 'node.remove', args: { nodeId: 'node-mapper' } }], 'remove')).ok).toBe(true)
    const edges = Object.values(store.getSnapshot().document.composition.edges)
    expect(edges.every(edge => edge.source.nodeId !== 'node-mapper' && edge.target.nodeId !== 'node-mapper')).toBe(true)
    expect(store.undo().ok).toBe(true)
    expect(store.getSnapshot().document).toEqual(project)
  })
  it('rejects invalid kinds, IDs and missing sources', () => {
    const project = createSeedProject()
    for (const id of ['', '__proto__', 'constructor', 'prototype', 'node-mapper', 'bad/id']) {
      expect(() => buildNodeAdd(project, 'mapper', id)).toThrow()
      expect(() => buildNodeClone(project, 'node-mapper', id)).toThrow()
    }
    expect(() => buildNodeAdd(project, 'no-such-kind' as CatalogKind, 'new')).toThrow()
    expect(() => buildNodeClone(project, '__proto__', 'new')).toThrow()
    expect(() => buildNodeClone(project, 'missing', 'new')).toThrow()
  })
})
