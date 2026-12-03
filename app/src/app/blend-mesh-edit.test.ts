/**
 * D8-B·C 편집 모드 계산 + 사이드카 길(가짜 사이드카 — 진짜 Blender가 아님 · 진짜 bmesh는 integrations/tests/test_blender_mesh_edit.py).
 * 고르기(점·변·면·상자) · G·R·S 값 · 확정 짝(되돌리기 = 읽은 값 그대로) · E/M/나누기 조건 · 위상 뒤 고르기 · 못 고치는 메시 거절(T07) ·
 * 메시 읽기는 부를 때만 · 편집 하나 = 기록 한 칸 · 실행 취소 = 정확히 전 케이지(T04).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { installFakeBlend } from '../test/fake-blend-sidecar.ts'
import { installFakeBlendMesh, type FakeBlendMeshOptions } from '../test/fake-blend-mesh.ts'
import { blendSync, dispatchBlendEdits, importBlendScene } from './blend-client.ts'
import { meshReads, readMesh } from './blend-mesh-client.ts'
import { applyT, boxAt, cageOf, commitVerts, opPair, pickAt, pivotOfSel, project, selEdges, selFaces, selectionAfter, toggle, worldAt, type Cage } from './blend-mesh-edit.ts'
import type { OrbitView, TransformNow } from './blend-orbit.ts'
import type { MeshRead } from '../model/blend-mesh.ts'

const T = 'c'.repeat(40)
// 상자(반 변 0.5) · 세계 = x+2 옮김 · 크기 2
const read = (): MeshRead => ({ object: 'Box', unsupported: [], mesh: 'Box', topo: T, matrix: [2, 0, 0, 2, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1],
  co: [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1].map((v) => v * 0.5),
  edges: [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7], faces: [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7], sizes: [4, 4, 4, 4, 4, 4] })
const cage = () => cageOf(read()) as Cage
const view: OrbitView = { target: [2, 0, 0], yaw: 0, pitch: 0, dist: 8 } as OrbitView
const move = (d: [number, number, number]): TransformNow => ({ kind: 'move', axis: null, delta: d, angle: 0, factor: 1, rotAxis: [0, 0, 1] })

describe('D8-B 편집 모드 계산', () => {
  it('못 고치는 메시는 이유와 거절(셰이프 키 등 — 일부만 보여 주지 않음)', () => {
    expect(cageOf({ ...read(), unsupported: ['셰이프 키 2개가 있어요'] })).toEqual({ why: '셰이프 키 2개가 있어요' })
    expect('why' in cageOf({ ...read(), co: undefined })).toBe(true)
  })
  it('세계 자리 = 행렬 × 로컬 · 중심 = 고른 점 평균', () => {
    const c = cage()
    expect(worldAt(c, 6)).toEqual([3, 1, 1])
    expect(pivotOfSel(c, new Set([0, 6]))).toEqual([2, 0, 0])
  })
  it('누르기: 점 모드 = 가장 가까운 점 · 변 모드 = 양 끝 · 면 모드 = 그 면의 네 점 · Shift는 더하기/빼기', () => {
    const c = cage(), s = project(c, view, 400, 300)
    const p6 = s[6]!
    expect(pickAt(c, 'vert', s, p6.x + 3, p6.y)).toEqual([6])
    expect(pickAt(c, 'vert', s, p6.x + 40, p6.y + 40)).toBeNull()
    const a = s[c.edges[0]!]!, b = s[c.edges[1]!]!
    expect(pickAt(c, 'edge', s, (a.x + b.x) / 2, (a.y + b.y) / 2)?.sort()).toEqual([c.edges[0], c.edges[1]].sort())
    const f = pickAt(c, 'face', s, 200, 150)
    expect(f).toHaveLength(4)
    const sel = toggle(new Set(), f, false)
    expect(selFaces(c, sel)).toHaveLength(1); expect(selEdges(c, sel)).toHaveLength(4)
    expect(toggle(sel, f, true).size).toBe(0) // 다 골라진 것을 Shift = 빼기
    expect(toggle(sel, [6], true).has(6)).toBe(true)
  })
  it('상자: 점 = 안의 점 · 면 = 모든 점이 안인 면', () => {
    const c = cage(), s = project(c, view, 400, 300)
    expect(boxAt(c, 'vert', s, { x0: 0, y0: 0, x1: 400, y1: 300 })).toHaveLength(8)
    expect(boxAt(c, 'face', s, { x0: 0, y0: 0, x1: 1, y1: 1 })).toEqual([])
  })
  it('G 확정 = 바뀐 점만 mesh-verts(세계 → 로컬) · 되돌리기 = 읽은 값 그대로 · 안 바뀌면 없음', () => {
    const c = cage(), sel = new Set([6, 7]), pv = pivotOfSel(c, sel)!
    const r = commitVerts(c, sel, move([0, 0, 1]), pv)
    expect(r && !('why' in r)).toBe(true)
    if (!r || 'why' in r) return
    expect(r.edit).toEqual({ op: 'mesh-verts', object: 'Box', topo: T, verts: [6, 7], co: [0.5, 0.5, 1, -0.5, 0.5, 1] }) // 세계 z+1 = 로컬 z+0.5(크기 2)
    expect(r.inverse).toEqual({ op: 'mesh-verts', object: 'Box', topo: T, verts: [6, 7], co: [0.5, 0.5, 0.5, -0.5, 0.5, 0.5] })
    expect(commitVerts(c, sel, move([0, 0, 0]), pv)).toBeNull()
  })
  it('R·S = 중심 둘레(세계 축)', () => {
    const p = applyT([1, 0, 0], { kind: 'rotate', axis: 'z', delta: [0, 0, 0], angle: Math.PI / 2, factor: 1, rotAxis: [0, 0, 1] }, [0, 0, 0])
    expect(p[0]).toBeCloseTo(0); expect(p[1]).toBeCloseTo(1)
    expect(applyT([1, 1, 1], { kind: 'scale', axis: 'x', delta: [0, 0, 0], angle: 0, factor: 3, rotAxis: [0, 0, 1] }, [0, 0, 0])).toEqual([3, 1, 1])
  })
  it('E·M·나누기 조건(아니면 이유) · 짝 = mesh-op + 같은 체크포인트 mesh-restore · 밀어낸 거리는 로컬로', () => {
    const c = cage()
    expect(opPair(c, new Set(), 'extrude', 'vert')).toHaveProperty('why')
    expect(opPair(c, new Set([0]), 'merge', 'vert')).toHaveProperty('why')
    expect(opPair(c, new Set([0, 6]), 'subdivide', 'edge')).toHaveProperty('why') // 양 끝이 골라진 변이 없음
    expect(opPair(c, new Set([0, 1]), 'extrude', 'face')).toHaveProperty('why')
    const r = opPair(c, new Set([4, 5, 6, 7]), 'extrude', 'face', [0, 0, 1], 'ck-x')
    expect(r).toEqual({ edit: { op: 'mesh-op', object: 'Box', topo: T, kind: 'extrude', mode: 'face', verts: [4, 5, 6, 7], offset: [0, 0, 0.5], ckpt: 'ck-x' }, inverse: { op: 'mesh-restore', object: 'Box', ckpt: 'ck-x' } })
  })
  it('위상 뒤 고르기: 밀어내기 = 새 점 · 나누기 = 예전 + 새 점 · 합치기·실행 취소 = 없음', () => {
    const a = cage(), b = cageOf({ ...read(), topo: 'd'.repeat(40), co: [...read().co!, 0, 0, 1, 1, 1, 1] }) as Cage
    expect([...selectionAfter(a, b, new Set([1]), 'extrude')]).toEqual([8, 9])
    expect([...selectionAfter(a, b, new Set([1]), 'subdivide')].sort()).toEqual([1, 8, 9])
    expect(selectionAfter(a, b, new Set([1]), 'merge').size).toBe(0)
    expect(selectionAfter(a, b, new Set([1]), null).size).toBe(0)
  })
})

type Req = { type: string; edits?: { op: string }[]; try?: unknown }
const log = () => (globalThis as unknown as { __fakeBlend: { log: Req[] } }).__fakeBlend.log
const settle = async (id: string) => { for (let i = 0; i < 400; i++) { await blendSync.idle(id); const l = blendSync.live(id); if (l?.state === 'ready' && !blendSync.busy(id)) return l; await new Promise((r) => setTimeout(r, 5)) } return blendSync.live(id) }
async function opened(opts: FakeBlendMeshOptions = {}) {
  installFakeBlend(); installFakeBlendMesh(opts)
  const store = createDocumentStore(createSeedProject())
  const r = await importBlendScene(store); if (r.ok !== true) throw new Error(JSON.stringify(r))
  const sync = () => blendSync.update(store.getSnapshot().document)
  sync(); await settle(r.nodeId)
  return { store, id: r.nodeId, sync }
}
const readCage = async (id: string) => { const r = await readMesh(id as never, 'Tree'); if (!r.ok || !('mesh' in r)) throw new Error(JSON.stringify(r)); return cageOf(r.mesh) }

describe('D8-B·C 사이드카 길(가짜 사이드카)', () => {
  beforeEach(() => blendSync.reset())
  afterEach(() => { delete (globalThis as { creativeConnections?: unknown }).creativeConnections })

  it('T02·T04: 점 편집 확정 → 다시 읽기 = 보낸 값 · 실행 취소 한 번 = 정확히 전 케이지 · 요청은 편집 1번 + 읽기(부를 때만)', async () => {
    const { store, id, sync } = await opened()
    const c0 = await readCage(id) as Cage
    const n0 = log().length, reads0 = meshReads()
    const sel = new Set([4, 5, 6, 7]), pair = commitVerts(c0, sel, move([0, 0, 0.25]), pivotOfSel(c0, sel)!)
    if (!pair || 'why' in pair) throw new Error('no pair')
    expect(dispatchBlendEdits(store, id as never, [pair], '메시 옮기기').ok).toBe(true)
    sync(); await settle(id)
    const sent = log().slice(n0)
    expect(sent.filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).map((e) => e.op)).toEqual(['mesh-verts']) // T08: 확정 쓰기 1번
    expect(sent.filter((r) => r.type === 'mesh')).toHaveLength(0) // 읽기는 화면이 부를 때만
    const c1 = await readCage(id) as Cage
    expect(meshReads() - reads0).toBe(1)
    expect(c1.co.slice(12)).toEqual((pair.edit as { co: number[] }).co) // T02: 사이드카가 가진 값
    expect(c1.topo).toBe(c0.topo)
    store.undo(); sync(); await settle(id)
    const c2 = await readCage(id) as Cage
    expect(c2.co).toEqual(c0.co) // T04
    expect(store.getSnapshot().document.composition.nodes[id]!.blend!.edits).toHaveLength(0)
  })
  it('C: 밀어내기 = 미리 시험 → 기록 한 칸 · 위상이 바뀌고 옛 번호 편집은 거절 · 실행 취소 = 체크포인트로 정확히 전 메시', async () => {
    const { store, id, sync } = await opened()
    const c0 = await readCage(id) as Cage
    const pair = opPair(c0, new Set([4, 5, 6, 7]), 'extrude', 'face', [0, 0, 0.5])
    if ('why' in pair || pair.edit.op !== 'mesh-op') throw new Error('no pair')
    const t = await readMesh(id as never, 'Tree', pair.edit)
    expect(t.ok && 'try' in t && t.try.ok).toBe(true)
    expect(dispatchBlendEdits(store, id as never, [pair], '메시 밀어내기').ok).toBe(true)
    sync(); await settle(id)
    const c1 = await readCage(id) as Cage
    expect(c1.co.length / 3).toBe(12); expect(c1.topo).not.toBe(c0.topo)
    store.undo(); sync(); await settle(id)
    const c2 = await readCage(id) as Cage
    expect(c2).toEqual(c0)
  })
  it('T07: 셰이프 키 메시 = 케이지 없이 이유 · 속성을 잃는 연산 = 미리 시험이 이유와 거절(기록에 안 넣음)', async () => {
    const a = await opened({ meshShapeKeys: true })
    const r = await readMesh(a.id as never, 'Tree')
    expect(r.ok && 'mesh' in r && cageOf(r.mesh)).toEqual({ why: expect.stringContaining('셰이프 키') })
    blendSync.reset(); delete (globalThis as { creativeConnections?: unknown }).creativeConnections
    const b = await opened({ meshLosesAttr: true })
    const c0 = await readCage(b.id) as Cage
    const pair = opPair(c0, new Set([0, 1, 2, 3]), 'subdivide', 'edge')
    if ('why' in pair || pair.edit.op !== 'mesh-op') throw new Error('no pair')
    const t = await readMesh(b.id as never, 'Tree', pair.edit)
    expect(t.ok && 'try' in t && !t.try.ok && t.try.why).toContain('잃어요')
  })
})
