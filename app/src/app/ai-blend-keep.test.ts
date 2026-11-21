/**
 * AI-BLEND-KEEP-01(R4 남은 일 5번): AI가 Blender MCP로 고친 장면이 작품에 남는가 — 떠 두기 → 작품 명령 한 칸 → 저장 형식 → 다시 열기 · 실행 취소.
 * 등급: unit + 가짜 사이드카(진짜 Blender 아님 · 진짜는 integrations/tests/test_blender_keep.py와 e2e/ai-blend-keep-real.spec.ts).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { isBlendNode } from '../model/blend.ts'
import { blendProblem } from '../model/blend.ts'
import { installFakeBlend } from '../test/fake-blend-sidecar.ts'
import { blendSync, dispatchBlendEdit, importBlendScene } from './blend-client.ts'
import { keepAiScene } from './ai-blend-keep.ts'

type Fake = { log: { type: string; path?: string }[]; mcpAdd(name: string): void; restart(): void }
const fake = () => (globalThis as unknown as { __fakeBlend: Fake }).__fakeBlend
const settle = async (id: string) => { for (let i = 0; i < 200; i++) { const l = blendSync.live(id); if (l?.state === 'ready' || l?.state === 'error') { await new Promise((r) => setTimeout(r, 0)); const again = blendSync.live(id); if (again?.state === 'ready' || again?.state === 'error') return again } await new Promise((r) => setTimeout(r, 5)) } return blendSync.live(id) }
const sync = async (store: DocumentStore, id: string) => { blendSync.update(store.getSnapshot().document); await blendSync.idle(id); return settle(id) }
const names = (id: string) => blendSync.live(id)?.scene?.objects.map((o) => o.name) ?? []
const ref = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }

async function imported(): Promise<{ store: DocumentStore; id: string }> {
  installFakeBlend()
  const store = createDocumentStore(createSeedProject())
  const r = await importBlendScene(store)
  if (r.ok !== true) throw new Error(JSON.stringify(r))
  await sync(store, r.nodeId)
  return { store, id: r.nodeId }
}

describe('AI-BLEND-KEEP-01 keepAiScene', () => {
  beforeEach(() => blendSync.reset())
  afterEach(() => { delete (globalThis as { creativeConnections?: unknown }).creativeConnections })

  it('재현(고침 없이 일어나던 일): MCP 고침은 메모리에만 — 사본을 다시 열면 사라짐', async () => {
    const { store, id } = await imported()
    fake().mcpAdd('AI_Tower'); blendSync.refresh(id); await sync(store, id)
    expect(names(id)).toContain('AI_Tower')
    fake().restart(); await sync(store, id) // 다시 켜짐 = 사본 다시 열고 기록 다시 적용
    expect(names(id)).not.toContain('AI_Tower')
  })

  it('MCP 고침 → 새 사본으로 떠 둠 → 작품 한 칸(사본 바뀜·기록 비움·원본 지문 그대로) → 다시 켜져도 남음 · 저장 형식 통과 · 실행 취소 = 예전 사본·기록(장면도 처음)', async () => {
    const { store, id } = await imported()
    expect(dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 4 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'v').ok).toBe(true)
    await sync(store, id)
    const before = store.getSnapshot().document.composition.nodes[id]!
    if (!isBlendNode(before)) throw new Error('blend')
    const oldCopy = before.blend.asset.copy, revs = store.getHistory().past.length
    fake().mcpAdd('AI_Tower')
    const k = await keepAiScene(store)
    expect(k).toMatchObject({ kept: true, nodeId: id })
    expect(store.getHistory().past.length).toBe(revs + 1)
    const n = store.getSnapshot().document.composition.nodes[id]!
    if (!isBlendNode(n)) throw new Error('blend')
    expect(n.blend.asset.copy).not.toBe(oldCopy); expect(n.blend.asset.copy).toMatch(/^[0-9a-f]{64}\.blend$/)
    expect(n.blend.asset.kept).toEqual({ sha256: n.blend.asset.copy.slice(0, 64), from: oldCopy })
    expect(n.blend.asset.source).toEqual(before.blend.asset.source) // 원본 지문은 그대로
    expect(n.blend.edits).toEqual([]) // 편집은 떠 둔 사본에 들어 있음(두 번 적용하지 않음)
    expect(blendProblem(n.blend)).toBeNull()
    expect(JSON.parse(JSON.stringify(n.blend)).asset.copy).toBe(n.blend.asset.copy)
    // 작품이 바뀐 사본을 열고 → AI 것 · 앞 편집(Grid 4)이 그대로 · 원본 지문 같음(떠 둔 사본 기준)
    const l = (await sync(store, id))!
    expect(fake().log.filter((r) => r.type === 'open').at(-1)?.path).toBe(n.blend.asset.copy)
    expect(names(id)).toContain('AI_Tower'); expect(l.shaMatches).toBe(true)
    expect(l.scene!.groups[0]!.nodes.find((q) => q.name === 'Grid')!.inputs[0]!.value).toBe(4)
    fake().restart(); await sync(store, id)
    expect(names(id)).toContain('AI_Tower') // 다시 켜져도(= 다시 열어도) 남음
    // 고칠 것이 더 없으면 아무것도 안 함
    expect(await keepAiScene(store)).toBeNull(); expect(store.getHistory().past.length).toBe(revs + 1)
    // 실행 취소 한 칸 = 예전 사본 + 예전 기록 → 장면도 MCP 고침 전(앞 편집은 남음)
    store.undo()
    const u = store.getSnapshot().document.composition.nodes[id]!
    if (!isBlendNode(u)) throw new Error('blend')
    expect(u.blend.asset.copy).toBe(oldCopy); expect(u.blend.edits).toHaveLength(1)
    const lu = (await sync(store, id))!
    expect(names(id)).not.toContain('AI_Tower'); expect(lu.scene!.groups[0]!.nodes.find((q) => q.name === 'Grid')!.inputs[0]!.value).toBe(4)
    store.redo(); await sync(store, id); expect(names(id)).toContain('AI_Tower')
  })

  it('MCP 고침이 없으면·장면이 없으면 아무것도 안 함 · 명령은 잘못된 이름·같은 사본을 거절', async () => {
    const { store, id } = await imported()
    const revs = store.getHistory().past.length
    expect(await keepAiScene(store)).toBeNull(); expect(store.getHistory().past.length).toBe(revs)
    for (const copy of ['../x.blend', '/abs/x.blend', 'a/b.blend', 'x.txt']) expect(store.dispatch({ id: `k-${copy}`, label: 'k', origin: 'ai', ops: [{ type: 'blend.keep', args: { nodeId: id, copy, sha256: 'a'.repeat(64) } }] }).ok).toBe(false)
    const n = store.getSnapshot().document.composition.nodes[id]!
    if (!isBlendNode(n)) throw new Error('blend')
    expect(store.dispatch({ id: 'k-same', label: 'k', origin: 'ai', ops: [{ type: 'blend.keep', args: { nodeId: id, copy: n.blend.asset.copy, sha256: 'a'.repeat(64) } }] }).ok).toBe(false)
    blendSync.reset()
    expect(await keepAiScene(createDocumentStore(createSeedProject()))).toBeNull()
  })
})
