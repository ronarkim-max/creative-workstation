/**
 * D8-BEVEL(사용자 2026-12-03 21시 승인) 모서리 깎기 계산 + 사이드카 길(가짜 사이드카 — 진짜 Blender가 아님 · 진짜 bmesh.ops.bevel은
 * integrations/tests/test_blender_mesh_edit.py test_bevel_*). 시작 조건 · 폭(끈 거리 → 로컬 · 숫자 입력) · 분할(휠·PageUp/Down·S 숫자) · V 변/점 ·
 * 확정 짝(mesh-op bevel + mesh-restore) · 근사 미리 보기 · 끄는 동안 사이드카 0 · 확정 = 기록 한 칸 · 실행 취소 = 정확히 전 케이지.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { editProblem } from '../model/blend.ts'
import { installFakeBlend } from '../test/fake-blend-sidecar.ts'
import { installFakeBlendMesh } from '../test/fake-blend-mesh.ts'
import { blendSync, dispatchBlendEdits, importBlendScene } from './blend-client.ts'
import { meshReads, readMesh } from './blend-mesh-client.ts'
import { cageOf, type Cage } from './blend-mesh-edit.ts'
import { bevelKey, bevelPair, bevelPreview, bevelSegments, bevelStart, bevelWheel, bevelWidth, meanScale, worldPerPixel, type BevelModal } from './blend-mesh-bevel.ts'
import type { OrbitView } from './blend-orbit.ts'
import type { MeshRead } from '../model/blend-mesh.ts'

const T = 'c'.repeat(40)
const read = (): MeshRead => ({ object: 'Box', unsupported: [], mesh: 'Box', topo: T, matrix: [2, 0, 0, 2, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1],
  co: [-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1].map((v) => v * 0.5),
  edges: [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7], faces: [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7], sizes: [4, 4, 4, 4, 4, 4] })
const cage = () => cageOf(read()) as Cage
const view: OrbitView = { target: [2, 0, 0], yaw: 0, pitch: 0, dist: 8 } as OrbitView
const step = (m: BevelModal, keys: string[]) => keys.reduce<BevelModal>((a, k) => { const r = bevelKey(a, k); if (!r || typeof r === 'string') throw new Error(k); return r }, m)

describe('D8-BEVEL 계산', () => {
  it('시작: 고른 것 없음 = 이유 · 변이 있으면 변 깎기 · 점만이면 점 깎기', () => {
    const c = cage()
    expect(bevelStart(c, new Set(), { x: 0, y: 0 })).toHaveProperty('why')
    expect((bevelStart(c, new Set([0, 1]), { x: 1, y: 2 }) as BevelModal).affect).toBe('edge')
    expect((bevelStart(c, new Set([0, 6]), { x: 1, y: 2 }) as BevelModal).affect).toBe('vert')
  })
  it('폭: 중심에서 멀어진 화면 거리 × 그 깊이의 세계 길이 ÷ 물체 크기(로컬) · 다가오면 0 · 숫자 입력이 이김', () => {
    const c = cage(), pv: [number, number, number] = [2, -1, -1] // 점 0·1 중심(세계)
    expect(meanScale(c.matrix)).toBeCloseTo(2, 12)
    const wpp = worldPerPixel(view, pv, 400, 300)!
    const m = bevelStart(c, new Set([0, 1]), { x: 210, y: 150 }) as BevelModal
    const far = bevelWidth(c, { ...m, now: { x: 260, y: m.start.y } }, view, pv, 400, 300)
    const near = bevelWidth(c, { ...m, now: { ...m.start } }, view, pv, 400, 300)
    expect(near).toBe(0)
    expect(far).toBeGreaterThan(0)
    expect(far).toBeLessThanOrEqual(50 * wpp / 2 + 1e-9) // 50px 넘게는 멀어지지 않음 → 로컬 폭 ≤ 50px × 세계/px ÷ 크기 2
    expect(bevelWidth(c, step(m, ['0', '.', '2', '5']), view, pv, 400, 300)).toBe(0.25)
    expect(bevelWidth(c, step(m, ['.', '5', 'Backspace']), view, pv, 400, 300)).toBe(0)
  })
  it('분할: 휠 위 = +1 · 아래 = −1(1~64) · PageUp/Down · S 뒤 숫자 · V = 변/점 바꾸기 · Enter·Esc · 모르는 글쇠 = null', () => {
    const m = bevelStart(cage(), new Set([0, 1]), { x: 0, y: 0 }) as BevelModal
    expect(bevelSegments(bevelWheel(bevelWheel(m, -1), -1))).toBe(3)
    expect(bevelSegments(bevelWheel(m, 1))).toBe(1)
    expect(bevelSegments(step(m, ['PageUp', 'PageUp', 'PageDown']))).toBe(2)
    const s = step(m, ['s', '1', '2'])
    expect(s.field).toBe('segments'); expect(bevelSegments(s)).toBe(12); expect(s.typed).toBe('')
    expect(bevelSegments(step(m, ['s', '9', '9']))).toBe(64)
    expect(step(m, ['v']).affect).toBe('vert'); expect(step(m, ['v', 'v']).affect).toBe('edge')
    expect(bevelKey(m, 'Enter')).toBe('confirm'); expect(bevelKey(m, 'Escape')).toBe('cancel'); expect(bevelKey(m, 'q')).toBeNull()
  })
  it('확정 짝: 연산 표의 mesh-op bevel(고른 차례 · params 폭·분할 · 같은 위상) + 같은 체크포인트의 mesh-restore · 작품 검사 통과 · 폭 0·변 없음 = 이유', () => {
    const c = cage()
    const pr = bevelPair(c, new Set([1, 0]), 'edge', 0.1, 3, 'ck-b')
    expect(pr).toEqual({ edit: { op: 'mesh-op', object: 'Box', topo: T, kind: 'bevel', mode: 'edge', verts: [1, 0], params: { width: 0.1, segments: 3 }, ckpt: 'ck-b' }, inverse: { op: 'mesh-restore', object: 'Box', ckpt: 'ck-b' } })
    expect(editProblem((pr as { edit: unknown }).edit)).toBeNull()
    expect(bevelPair(c, new Set([0, 1]), 'edge', 0, 3)).toHaveProperty('why')
    expect(bevelPair(c, new Set([0, 6]), 'edge', 0.1, 3)).toHaveProperty('why') // 0·6은 변이 아님
    expect(bevelPair(c, new Set([0, 6]), 'vert', 0.1, 1)).not.toHaveProperty('why')
    expect(bevelPair(c, new Set([0, 1]), 'edge', 0.1, 65)).toHaveProperty('why')
  })
  it('근사 미리 보기: 변 하나 = 그 변을 낀 면 둘 → 선 둘(폭만큼 안쪽) · 점 하나(이웃 셋) = 선 셋 · 폭 0 = 없음', () => {
    const c = cage()
    const l = bevelPreview(c, new Set([0, 1]), 'edge', 0.1)
    expect(l).toHaveLength(2)
    for (const [a, b] of l) expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeCloseTo(2, 9) // 변 길이(세계 2) 그대로 평행 이동
    expect(bevelPreview(c, new Set([0]), 'vert', 0.1)).toHaveLength(3)
    expect(bevelPreview(c, new Set([0, 1]), 'edge', 0)).toEqual([])
  })
})

type Req = { type: string; edits?: { op: string; params?: Record<string, unknown> }[]; try?: unknown }
const log = () => (globalThis as unknown as { __fakeBlend: { log: Req[] } }).__fakeBlend.log
const settle = async (id: string) => { for (let i = 0; i < 400; i++) { await blendSync.idle(id); const l = blendSync.live(id); if (l?.state === 'ready' && !blendSync.busy(id)) return l; await new Promise((r) => setTimeout(r, 5)) } return blendSync.live(id) }
async function opened() {
  installFakeBlend(); installFakeBlendMesh({})
  const store = createDocumentStore(createSeedProject())
  const r = await importBlendScene(store); if (r.ok !== true) throw new Error(JSON.stringify(r))
  const sync = () => blendSync.update(store.getSnapshot().document)
  sync(); await settle(r.nodeId)
  return { store, id: r.nodeId, sync }
}
const readCage = async (id: string) => { const r = await readMesh(id as never, 'Tree'); if (!r.ok || !('mesh' in r)) throw new Error(JSON.stringify(r)); return cageOf(r.mesh) as Cage }

describe('D8-BEVEL 사이드카 길(가짜 사이드카)', () => {
  beforeEach(() => blendSync.reset())
  afterEach(() => { delete (globalThis as { creativeConnections?: unknown }).creativeConnections })

  it('미리 시험(읽기 1번) → 확정 = 기록 한 칸 · 편집 1번(폭·분할 그대로) · 실행 취소 한 번 = 정확히 전 케이지(mesh-restore)', async () => {
    const { store, id, sync } = await opened()
    const c0 = await readCage(id)
    const pr = bevelPair(c0, new Set([0, 1]), 'edge', 0.1, 2); if ('why' in pr || pr.edit.op !== 'mesh-op') throw new Error('no pair')
    const reads0 = meshReads()
    const t = await readMesh(id as never, 'Tree', pr.edit)
    expect(meshReads() - reads0).toBe(1)
    expect(t.ok && 'try' in t && t.try.ok).toBe(true)
    const past0 = store.getHistory().past.length, n0 = log().length
    expect(dispatchBlendEdits(store, id as never, [pr], '메시 모서리 깎기').ok).toBe(true)
    expect(store.getHistory().past.length).toBe(past0 + 1)
    sync(); await settle(id)
    const sent = log().slice(n0).filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? [])
    expect(sent.map((e) => [e.op, e.params])).toEqual([['mesh-op', { width: 0.1, segments: 2 }]])
    const c1 = await readCage(id)
    expect(c1.co.length / 3).toBeGreaterThan(8); expect(c1.topo).not.toBe(c0.topo)
    store.undo(); sync(); await settle(id)
    expect(log().filter((r) => r.type === 'edit').flatMap((r) => r.edits ?? []).at(-1)!.op).toBe('mesh-restore')
    expect(await readCage(id)).toEqual(c0)
  })
})
