/** D8-CKPT-LIFE 화면 쪽 참조 모으기: 열린 작품 + 실행 취소·다시 하기 기록 + 실험·저장 판 + 이 컴퓨터 저장소(글 속 JSON) · 출처를 모르면 complete 아님. 등급: unit. */
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { blendSceneNode, type BlendAsset, type SidecarEdit } from '../model/blend.ts'
import { collectMeshRefs, HOLD_RECENT_MS, keepMeshHold, meshRefsOf, MESH_HOLD_KEY, registerMeshRefSource } from './mesh-refs.ts'

const asset: BlendAsset = { copy: 'blend/t.blend', source: { name: 't.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }
const op = (ckpt: string) => ({ edit: { op: 'mesh-op', object: 'Tree', topo: 'a'.repeat(40), kind: 'merge', mode: 'vert', verts: [0, 1], ckpt } as SidecarEdit, inverse: { op: 'mesh-restore', object: 'Tree', ckpt } as SidecarEdit })
const mem = (o: Record<string, string>) => ({ get length() { return Object.keys(o).length }, key: (i: number) => Object.keys(o)[i] ?? null, getItem: (k: string) => o[k] ?? null })
let off: (() => void)[] = []
afterEach(() => { off.forEach((f) => f()); off = [] })

describe('D8-CKPT-LIFE 화면 참조', () => {
  it('작품 문서 + 실행 취소한 것(다시 하기 기록) + 기록 속 옛 문서 · 글 속 JSON(이스케이프)도', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch({ id: 'a', label: 'a', origin: 'user', ops: [{ type: 'node.add', args: { node: blendSceneNode('node-b', asset, [], ['Tree']), position: { x: 0, y: 0 } } }] })
    for (const c of ['ck-1', 'ck-2', 'ck-3']) expect(store.dispatch({ id: c, label: c, origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: 'node-b', ...op(c) } }] }).ok).toBe(true)
    store.undo() // ck-3 = 다시 하기 기록에만
    expect([...meshRefsOf([store])].sort()).toEqual(['ck-1', 'ck-2', 'ck-3'])
    expect([...meshRefsOf([JSON.stringify({ project: JSON.stringify({ edits: [{ ckpt: 'ck-9' }] }) })])]).toEqual(['ck-9'])
  })
  it('출처가 없거나 이 컴퓨터 저장소를 못 읽으면 complete 아님 · 있으면 저장소의 자동 저장 기록까지', () => {
    expect(collectMeshRefs(mem({})).complete).toBe(false)
    off.push(registerMeshRefSource(() => [{ ckpt: 'ck-a' }]))
    expect(collectMeshRefs(null).complete).toBe(false)
    expect(collectMeshRefs(mem({ 'cw.autosave': '{"project":"{\\"ckpt\\":\\"ck-b\\"}"}' }))).toEqual({ refs: ['ck-a', 'ck-b'], complete: true })
    off.push(registerMeshRefSource(() => { throw new Error('x') }))
    expect(collectMeshRefs(mem({})).complete).toBe(false)
  })
  it('2차 검토: 데스크톱이 장부·표식을 둘 다 못 씀(held:false) → 그 체크포인트를 이 컴퓨터 저장소에 → 다시 켜도(새 출처) 30일은 정리 멈춤 · 그 뒤에도 늘 참조', () => {
    const o: Record<string, string> = {}
    const st = { ...mem(o), setItem: (k: string, v: string) => { o[k] = v } }
    keepMeshHold(['ck-lost', '../bad'], st, 1000)
    keepMeshHold(['ck-two'], st, 2000)
    expect(JSON.parse(o[MESH_HOLD_KEY]!).refs).toEqual([{ ckpt: 'ck-lost' }, { ckpt: 'ck-two' }])
    off.push(registerMeshRefSource(() => [])) // 다시 켬: 화면 작품에는 그 체크포인트가 없음
    expect(collectMeshRefs(mem(o), 2000 + HOLD_RECENT_MS - 1).complete).toBe(false)
    expect(collectMeshRefs(mem(o), 2000 + HOLD_RECENT_MS)).toEqual({ refs: ['ck-lost', 'ck-two'], complete: true })
    expect(collectMeshRefs(mem({ [MESH_HOLD_KEY]: '{"at":"x"}' })).complete).toBe(false) // 깨진 표식 = 멈춤
  })
})
