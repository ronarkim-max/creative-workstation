/**
 * D8-A Blender 창에서 정점을 고쳐 저장한 파일 → 그대로 작품 장면 사본(가짜 사이드카 · 가짜 데스크톱 사본 — 진짜 Blender는 [PC] FC-17).
 * T01 작품 사본이 그 파일(지문) · T04 실행 취소 한 칸 = 예전 사본 · T05 원본 지문 그대로 · T07 근사·제거 없음(파일 통째).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { installFakeBlend } from '../test/fake-blend-sidecar.ts'
import { blendSync, dispatchBlendEdit, importBlendScene } from './blend-client.ts'
import { adoptWholeFile } from './blend-moments-panel.tsx'

const SHA = 'a'.repeat(64)
describe('D8-A 고친 파일 그대로', () => {
  beforeEach(() => blendSync.reset())
  afterEach(() => { delete (globalThis as { creativeConnections?: unknown }).creativeConnections })
  it('사본 = 그 파일 · 원본 지문 그대로 · 실행 취소 한 칸', async () => {
    installFakeBlend()
    const seen: unknown[] = []
    const g = globalThis as unknown as { creativeConnections: Record<string, unknown> }
    g.creativeConnections = { ...g.creativeConnections, blendAdoptFile: async (a: unknown) => { seen.push(a); return { status: 'ok', copy: `${SHA}.blend`, sha256: SHA } } }
    const store = createDocumentStore(createSeedProject())
    const r = await importBlendScene(store); if (r.ok !== true) throw new Error(JSON.stringify(r))
    const ref = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
    expect(dispatchBlendEdit(store, r.nodeId, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 4 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'v').ok).toBe(true) // 앞서 한 작품 편집
    const blend0 = structuredClone(store.getSnapshot().document.composition.nodes[r.nodeId]!.blend!)
    const before = blend0.asset
    expect(blend0.edits).toHaveLength(1)
    const said = await adoptWholeFile(store, r.nodeId, 'C:/work/edited.blend')
    expect(said).toContain('이 파일 그대로 작품 장면이 됐어요'); expect(seen).toEqual([{ path: 'C:/work/edited.blend' }])
    const after = store.getSnapshot().document.composition.nodes[r.nodeId]!.blend!.asset
    expect(after.copy).toBe(`${SHA}.blend`); expect(after.source).toEqual(before.source) // 원본 지문 그대로
    expect(store.getSnapshot().document.composition.nodes[r.nodeId]!.blend!.edits).toEqual([]) // 파일이 장면 전부를 대신함
    store.undo(); expect(store.getSnapshot().document.composition.nodes[r.nodeId]!.blend!).toEqual(blend0) // 예전 사본 + 예전 편집 기록 그대로
  })
  it('데스크톱이 거절하면 작품은 그대로 · 이유를 보임', async () => {
    installFakeBlend()
    const g = globalThis as unknown as { creativeConnections: Record<string, unknown> }
    g.creativeConnections = { ...g.creativeConnections, blendAdoptFile: async () => ({ status: 'error', why: '파일이 아니에요' }) }
    const store = createDocumentStore(createSeedProject())
    const r = await importBlendScene(store); if (r.ok !== true) throw new Error('import')
    const rev = store.getSnapshot().committedRevision
    expect(await adoptWholeFile(store, r.nodeId, 'C:/x.blend')).toContain('파일이 아니에요')
    expect(store.getSnapshot().committedRevision).toBe(rev)
  })
})
