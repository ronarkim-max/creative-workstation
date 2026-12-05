/**
 * D7 AI 카드 되돌리기 길(등급: unit — 진짜 작품 기록). 첫 짓기 칸(AI) 뒤 사람 편집이 있을 때 AI 칸만 되돌리고, 부딪히면 이유 · 함께 되돌리기는 고를 때만.
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { firstBuildEntries, revertFirstBuild } from './ai-first-build.ts'
import { groupTxStatus, makeGroup } from '../loop/external-group.ts'
import type { GraphNode } from '../model/types.ts'

describe('D7 AI 카드 되돌리기 = 같은 작품 기록', () => {
  const setup = () => {
    const store = createDocumentStore(createSeedProject())
    const d0 = store.getSnapshot().document, n0 = d0.composition.nodes[d0.composition.nodeOrder[0]!]!
    const node = (id: string): GraphNode => ({ ...structuredClone(n0), id, label: id })
    const add = (id: string, origin: 'ai' | 'user') => { const r = store.dispatch({ id: `tx-${id}`, label: id, origin, ops: [{ type: 'node.add', args: { node: node(id), position: { x: 0, y: 0 } } }] }); if (!r.ok) throw new Error(r.error.message) }
    return { store, start: { doc: d0 as unknown }, add }
  }
  it('D7-T02 첫 짓기(AI 두 칸) 뒤 사람 편집 → AI 칸만 되돌림 · 사람 노드 남음 · 새 칸 하나 · D7-T04 Ctrl+Z로 다시', () => {
    const s = setup()
    s.add('ai1', 'ai'); s.add('ai2', 'ai')
    const build = s.store.getSnapshot().committedRevision
    s.add('human', 'user')
    const ids = firstBuildEntries(s.store, s.start, build)
    expect(ids).toEqual(['tx-ai1', 'tx-ai2'])
    const r = revertFirstBuild(s.store, ids)
    expect(r.ok).toBe(true)
    const d = s.store.getSnapshot().document.composition.nodes
    expect(d.ai1).toBeUndefined(); expect(d.ai2).toBeUndefined(); expect(d.human).toBeDefined()
    expect(s.store.undo().ok).toBe(true)
    expect(s.store.getSnapshot().document.composition.nodes.ai1).toBeDefined()
  })
  it('D7-T03 사람이 AI 노드를 고쳤으면 넣지 않고 이유(카드에 그대로) · 함께 되돌리기는 고를 때만', () => {
    const s = setup()
    s.add('ai1', 'ai')
    const build = s.store.getSnapshot().committedRevision
    expect(s.store.dispatch({ id: 'h', label: '사람이 AI 노드 이름 고침', origin: 'user', ops: [{ type: 'node.rename', args: { nodeId: 'ai1', label: '내 것' } }] }).ok).toBe(true)
    const ids = firstBuildEntries(s.store, s.start, build)
    const r = revertFirstBuild(s.store, ids)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.plan?.conflicts[0]!.why).toMatch(/사람이 AI 노드 이름 고침/)
    expect(s.store.getSnapshot().document.composition.nodes.ai1!.label).toBe('내 것') // 그대로
    expect(revertFirstBuild(s.store, ids, true).ok).toBe(true)
    expect(s.store.getSnapshot().document.composition.nodes.ai1).toBeUndefined()
  })
  it('D7 상태 말: 외부 묶음 상태 → prepared/committed/rolled-back/unknown/partial', () => {
    const g = makeGroup('g', 'x', [{ id: 'a', engine: 'td', label: 'a', where: {}, before: 0, after: 1 }, { id: 'b', engine: 'max', label: 'b', where: {}, before: 0, after: 1 }], 'run')
    expect(groupTxStatus(g)).toBe('prepared')
    g.state = ['applied', 'sending']; expect(groupTxStatus(g)).toBe('unknown')
    g.state = ['applied', 'applied']; g.phase = 'committed'; expect(groupTxStatus(g)).toBe('committed')
    g.left = [1]; expect(groupTxStatus(g)).toBe('partial')
    g.left = []; g.phase = 'needs-person'; g.state = ['undone', 'undo-conflict']; expect(groupTxStatus(g)).toBe('partial')
    g.state = ['undone', 'undo-unknown']; expect(groupTxStatus(g)).toBe('unknown')
    g.phase = 'rolled-back'; g.state = ['undone', 'not-applied']; expect(groupTxStatus(g)).toBe('rolled-back')
  })
})
