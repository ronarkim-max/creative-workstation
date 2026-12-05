/** BLEND-EMBED-01(#112) 앱 ↔ 사이드카 동기화: 가져오기·편집·Undo 역적용·늦은 답 버리기·다시 열기. 등급: unit + 가짜 사이드카(진짜 Blender 아님). */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { isBlendNode } from '../model/blend.ts'
import { installFakeBlend } from '../test/fake-blend-sidecar.ts'
import { blendAvailability, blendSync, dispatchBlendEdit, dispatchStructEdit, importBlendScene } from './blend-client.ts'
import { meshHash, pickObject, projectMeshes } from './blend-view.ts'
import { shownBlendNode } from './blend-tab.ts'

type Fake = { log: { type: string; edits?: unknown[] }[] }
const fake = () => (globalThis as unknown as { __fakeBlend: Fake }).__fakeBlend
const settle = async (id: string) => { for (let i = 0; i < 200; i++) { const l = blendSync.live(id); if (l?.state === 'ready' || l?.state === 'error') { await new Promise((r) => setTimeout(r, 0)); const again = blendSync.live(id); if (again?.state === 'ready' || again?.state === 'error') return again } await new Promise((r) => setTimeout(r, 5)) } return blendSync.live(id) }
const ref = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
const grid = { node: 'Grid', socket: 'Mesh', dir: 'out' as const, index: 0 }, setPos = { node: 'Set Position', socket: 'Geometry', dir: 'in' as const, index: 0 }

async function imported(opts = {}): Promise<{ store: DocumentStore; id: string }> {
  installFakeBlend(opts)
  const store = createDocumentStore(createSeedProject())
  const r = await importBlendScene(store)
  if (r.ok !== true) throw new Error(JSON.stringify(r))
  blendSync.update(store.getSnapshot().document)
  await settle(r.nodeId)
  return { store, id: r.nodeId }
}
const sync = async (store: DocumentStore, id: string) => { blendSync.update(store.getSnapshot().document); return settle(id) }

describe('blend client', () => {
  beforeEach(() => blendSync.reset())
  afterEach(() => { delete (globalThis as { creativeConnections?: unknown }).creativeConnections })

  it('import adds one scene node (one undo step) with exposed params and evaluates the real mesh', async () => {
    const { store, id } = await imported({ withMissing: true })
    const n = store.getSnapshot().document.composition.nodes[id]
    expect(isBlendNode(n) && n.blend.asset).toMatchObject({ copy: 'blend/tree-bbbbbbbb.blend', source: { name: 'tree.blend' } })
    expect(n?.params.map((p) => p.id)).toEqual(['gn:Tree:Spread'])
    const live = blendSync.live(id)!
    expect(live.state).toBe('ready'); expect(live.shaMatches).toBe(true); expect(live.scene?.missing).toEqual(['textures/bark.png'])
    expect(live.meshes[0]!.indices).toHaveLength(18)
    store.undo(); expect(store.getSnapshot().document.composition.nodes[id]).toBeUndefined()
  })

  it('LIVE-BUILD-01 refresh: 쉴 때만 다시 읽고 평가(다시 열지 않음 — 그사이 MCP로 고친 장면 보존) · 도는 중이면 건너뜀 · nextGen은 세대를 올림', async () => {
    const { id } = await imported()
    const before = fake().log.length, seq0 = blendSync.live(id)!.evalSeq
    expect(blendSync.refresh(id)).toBe(true)
    expect(blendSync.refresh(id)).toBe(false) // 도는 중
    await blendSync.idle(id)
    const sent = fake().log.slice(before).map((r) => r.type)
    expect(sent).toEqual(['read', 'evaluate'])
    expect(blendSync.live(id)!.evalSeq).toBe(seq0 + 1)
    expect(blendSync.refresh('node-none')).toBe(false)
    const g1 = blendSync.nextGen(id)!, g2 = blendSync.nextGen(id)!
    expect(g2.seq).toBeGreaterThan(g1.seq); expect(g1.work).toBe(id)
  })

  it('value edit, unlink, then Undo×2 sends exact inverses in reverse and the mesh comes back', async () => {
    const { store, id } = await imported()
    const h0 = meshHash(blendSync.live(id)!.meshes)
    expect(dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 4 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'v').ok).toBe(true)
    const h1 = meshHash((await sync(store, id))!.meshes); expect(h1).not.toBe(h0)
    expect(dispatchBlendEdit(store, id, { op: 'unlink', ref, from: grid, to: setPos }, { op: 'link', ref, from: grid, to: setPos }, 'u').ok).toBe(true)
    const l2 = (await sync(store, id))!; expect(meshHash(l2.meshes)).not.toBe(h1); expect(l2.meshes[0]!.indices).toHaveLength(3)
    const before = fake().log.length
    store.undo(); await sync(store, id); store.undo()
    const back = (await sync(store, id))!
    expect(meshHash(back.meshes)).toBe(h0)
    const edits = fake().log.slice(before).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []) as { op: string }[]
    expect(edits.filter((e) => e.op !== 'set-interface').map((e) => e.op)).toEqual(['link', 'set-input'])
    expect(fake().log.slice(before).some((r) => r.type === 'open')).toBe(false) // 되돌리기는 다시 열기 없이 역명령만
  })

  it('BLEND-ALL-01: 구조 편집은 되돌리기를 먼저 묻고(장면 그대로) 한 칸으로 — 노드 끄기·수정자 빼기 → Undo×2 → 처음 메시 · 되돌리기는 사이드카가 만든 것', async () => {
    const { store, id } = await imported()
    const h0 = meshHash(blendSync.live(id)!.meshes)
    const mute = await dispatchStructEdit(store, id, { op: 'node-mute', ref, node: 'Set Position', mute: true }, 'mute')
    expect(mute).toEqual({ ok: true })
    const h1 = meshHash((await sync(store, id))!.meshes); expect(h1).not.toBe(h0)
    const rm = await dispatchStructEdit(store, id, { op: 'mod-remove', object: 'Tree', modifier: 'GeometryNodes' }, 'rm')
    expect(rm).toEqual({ ok: true })
    const l2 = (await sync(store, id))!; expect(l2.scene!.objects[0]!.modifiers).toEqual([]); expect(l2.meshes[0]!.positions).toHaveLength(0)
    const n = store.getSnapshot().document.composition.nodes[id]
    expect(isBlendNode(n) && n.blend.edits.map((e) => [e.edit.op, e.inverse.op])).toEqual([['node-mute', 'node-mute'], ['mod-remove', 'mod-add']])
    expect(isBlendNode(n) && n.blend.edits[1]!.inverse).toMatchObject({ op: 'mod-add', type: 'NODES', group: 'Branch', index: 0 })
    store.undo(); await sync(store, id); store.undo()
    const back = (await sync(store, id))!
    expect(meshHash(back.meshes)).toBe(h0); expect(back.scene!.objects[0]!.modifiers.map((m) => m.name)).toEqual(['GeometryNodes'])
    // 되돌릴 수 없는 것은 묻는 단계에서 거절 — 작품 기록은 그대로
    const before = store.getSnapshot().document
    const bad = await dispatchStructEdit(store, id, { op: 'obj-remove', object: 'Tree' }, 'bad')
    expect(bad.ok).toBe(false); expect(store.getSnapshot().document).toBe(before)
  })

  it('exposed input (param.set) is sent as set-interface, not journaled', async () => {
    const { store, id } = await imported()
    const h0 = meshHash(blendSync.live(id)!.meshes)
    store.dispatch({ id: 'p', label: 'p', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: id, paramId: 'gn:Tree:Spread', base: 1.5 } }] })
    expect(meshHash((await sync(store, id))!.meshes)).not.toBe(h0)
    const n = store.getSnapshot().document.composition.nodes[id]
    expect(isBlendNode(n) && n.blend.edits).toEqual([])
  })

  it('drops a late (older generation) reply and re-syncs by reopening', async () => {
    const { store, id } = await imported({ staleOnce: true })
    const live = blendSync.live(id)!
    expect(live.stale).toBe(1); expect(live.state).toBe('ready'); expect(live.meshes[0]!.indices).toHaveLength(18)
    expect(fake().log.filter((r) => r.type === 'open').length).toBeGreaterThanOrEqual(2)
    const rendering = blendSync.render(id)
    const next = blendSync.driveEval(store.getSnapshot().document, id, new Map([['gn:Tree:Spread', 0.6]]))
    expect((await rendering)?.url).toMatch(/^data:image\/png/)
    expect(await next).not.toBeNull()
    expect(await blendSync.driveEval(store.getSnapshot().document, id, new Map([['gn:Tree:Spread', 0.7]]))).not.toBeNull()
    expect(blendSync.live(id)?.stale).toBe(1)
    const outdated = blendSync.render(id)
    dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 3 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'edit')
    blendSync.update(store.getSnapshot().document)
    expect(await outdated).toBeNull()
    await settle(id)
  })

  it('BLEND-QUALITY-01: 저절로 보기(keep=false)는 view- 이름 · 엔진·시점을 실어 보내고, 구조 보기의 최종 렌더 칸은 건드리지 않음 · 렌더가 나가 있으면 busy', async () => {
    const { id } = await imported()
    expect(blendSync.busy(id)).toBe(false)
    const p = blendSync.render(id, 1920, 1080, { engine: 'WORKBENCH', samples: 8, fit: { c: [0, 0, 0], r: 2 }, keep: false })
    expect(blendSync.busy(id)).toBe(true) // 다른 렌더를 끊지 않게 저절로 보기는 쉼
    const shot = await p
    expect(shot).toMatchObject({ width: 1920, height: 1080, engine: 'BLENDER_WORKBENCH', view: 'Camera', gpu: 'SOFTWARE' }) // 실제로 그린 엔진(사이드카 답) 그대로
    const req = fake().log.filter((r) => r.type === 'render').at(-1) as unknown as { out: string; engine: string; fit: unknown; width: number }
    expect(req).toMatchObject({ engine: 'WORKBENCH', fit: { c: [0, 0, 0], r: 2 }, width: 1920 }); expect(req.out).toMatch(/^view-/)
    expect(blendSync.live(id)!.render).toBeNull()
    expect(blendSync.busy(id)).toBe(false)
    const kept = await blendSync.render(id, 960, 540, { engine: 'CYCLES', samples: 128 })
    expect(blendSync.live(id)!.render?.url).toBe(kept!.url)
    expect((fake().log.filter((r) => r.type === 'render').at(-1) as unknown as { out: string }).out).toMatch(/^render-/)
    await settle(id)
  })

  it('reopened document (fresh client) replays the journal on the pristine copy', async () => {
    const { store, id } = await imported()
    dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 4 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'v')
    const h1 = meshHash((await sync(store, id))!.meshes)
    blendSync.reset()
    const again = createDocumentStore(store.getSnapshot().document)
    expect(meshHash((await sync(again, id))!.meshes)).toBe(h1)
    const last = fake().log.filter((r) => r.type === 'open' || r.type === 'edit').slice(-2).map((r) => r.type)
    expect(last).toEqual(['open', 'edit'])
  })

  it('sidecar restart (edits lost over there): reopens the copy and re-sends the whole journal — the edited mesh comes back', async () => {
    const { store, id } = await imported()
    const h0 = meshHash(blendSync.live(id)!.meshes)
    dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 4 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'v')
    dispatchBlendEdit(store, id, { op: 'unlink', ref, from: grid, to: setPos }, { op: 'link', ref, from: grid, to: setPos }, 'u')
    const edited = meshHash((await sync(store, id))!.meshes); expect(edited).not.toBe(h0)
    const before = fake().log.length, n0 = blendSync.restarts()
    ;(fake() as unknown as { restart(): void }).restart()
    await new Promise((r) => setTimeout(r, 0))
    const back = (await settle(id))!
    expect(blendSync.restarts()).toBe(n0 + 1)
    expect(meshHash(back.meshes)).toBe(edited)
    const sent = fake().log.slice(before)
    expect(sent[0]!.type).toBe('open')
    expect((sent.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []) as { op: string }[]).filter((e) => e.op !== 'set-interface').map((e) => e.op)).toEqual(['set-input', 'unlink'])
  })

  it('two scenes share one sidecar: touching the first after the second was imported reopens its copy and replays its journal first', async () => {
    const { store, id } = await imported()
    dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 4 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'v')
    const edited = meshHash((await sync(store, id))!.meshes)
    await new Promise((r) => setTimeout(r, 2)) // 노드 id에 시각이 들어감
    const second = await importBlendScene(store); if (second.ok !== true) throw new Error('import 2')
    expect(second.nodeId).not.toBe(id)
    await sync(store, second.nodeId)
    const before = fake().log.length
    dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Set Position', socket: 1, value: 0.9 }, { op: 'set-input', ref, node: 'Set Position', socket: 1, value: 0.3 }, 'z')
    const back = (await sync(store, id))!
    const sent = fake().log.slice(before)
    expect(sent[0]!.type).toBe('open')
    expect((sent.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []) as { op: string; node?: string }[]).filter((e) => e.op === 'set-input').map((e) => e.node)).toEqual(['Grid', 'Set Position'])
    expect(meshHash(back.meshes)).not.toBe(edited)
  })

  it('PK-02: 둘째 장면 가져오기를 실행 취소하면 남은(보이는) 장면이 제 사본을 다시 열고 주인이 됨 · 그림·구조가 보는 장면 = 마지막 장면 노드', async () => {
    const { store, id } = await imported()
    expect(shownBlendNode(store.getSnapshot().document)).toBe(id)
    await new Promise((r) => setTimeout(r, 2))
    const second = await importBlendScene(store); if (second.ok !== true) throw new Error('import 2')
    await sync(store, second.nodeId)
    expect(shownBlendNode(store.getSnapshot().document)).toBe(second.nodeId); expect(blendSync.owner()).toBe(second.nodeId)
    const before = fake().log.length
    store.undo()
    expect(shownBlendNode(store.getSnapshot().document)).toBe(id)
    blendSync.update(store.getSnapshot().document)
    for (let i = 0; i < 200 && blendSync.owner() !== id; i++) await new Promise((r) => setTimeout(r, 5))
    await settle(id)
    const sent = fake().log.slice(before)
    expect(sent.map((r) => r.type)).toContain('open') // 고치기 전: 아무것도 안 보냄(빠진 둘째 사본이 열린 채 · 주인 없음)
    expect(sent.some((r) => r.type === 'close')).toBe(false) // 남은 장면이 있으니 닫지 않음
    expect(blendSync.owner()).toBe(id); expect(blendSync.live(id)?.state).toBe('ready')
  })

  it('blendAvailability maps the desktop manager status to what the screen shows (off = usable, none = missing with the reason)', () => {
    expect(blendAvailability({ state: 'off', kind: 'embedded', detail: '', blenderVersion: '' })).toEqual({ state: 'starting' })
    expect(blendAvailability({ state: 'ready', kind: 'bpy-python', blenderVersion: '5.3.0' })).toEqual({ state: 'ready', version: '5.3.0' })
    expect(blendAvailability({ state: 'missing', kind: 'none', detail: '내장 Blender 없음 — x' })).toEqual({ state: 'missing', why: '내장 Blender 없음 — x' })
    expect(blendAvailability({ state: 'failed', kind: 'embedded', detail: '세 번 죽음' })).toEqual({ state: 'error', why: '세 번 죽음' })
    expect(blendAvailability(null).state).toBe('missing')
  })

  it('TRACE-01 trace: 맞춤이 끝난 장면에서만 답 · 작품·편집 기록을 바꾸지 않음 · 모르는 답·다른 노드는 null(지어내지 않음)', async () => {
    const { store, id } = await imported()
    const before = store.getSnapshot(), editsBefore = fake().log.filter((r) => r.type === 'edit').length
    const obj = await blendSync.trace(id, { type: 'trace', what: 'object', object: 'Tree' })
    expect(obj).toMatchObject({ what: 'object', trace: { object: 'Tree', rows: [{ kind: 'modifier', grade: 'structure' }] } })
    const ab = await blendSync.trace(id, { type: 'trace', what: 'ablate', ref, only: ['node:Grid'] })
    expect(ab).toMatchObject({ what: 'ablate', ablation: { restored: true, results: [{ id: 'node:Grid', changed: true }] } })
    expect(store.getSnapshot()).toBe(before) // 명령 없음 — Undo 기록도 그대로
    expect(fake().log.filter((r) => r.type === 'edit')).toHaveLength(editsBefore) // 추적은 편집을 보내지 않음
    expect(await blendSync.trace('node-nope', { type: 'trace', what: 'object', object: 'Tree' })).toBeNull()
    expect(await blendSync.trace(id, { type: 'trace', what: 'nope' as never, object: 'Tree' })).toBeNull()
  })
  it('viewport: projects triangles back-to-front and picks the object under a point', () => {
    const m = { object: 'Tree', positions: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, 0, 0, 1], indices: [0, 2, 1, 0, 3, 2, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4] }
    const tris = projectMeshes([m], 360, 240)
    expect(tris).toHaveLength(6)
    for (let i = 1; i < tris.length; i++) expect(tris[i - 1]!.depth).toBeGreaterThanOrEqual(tris[i]!.depth)
    expect(pickObject(tris, 180, 120)).toBe('Tree')
    expect(pickObject(tris, 2, 2)).toBeNull()
  })
})
