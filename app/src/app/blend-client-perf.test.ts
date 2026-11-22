/**
 * PERF-LINK-01(ART-TIDEWELL-01 결함 2 — 재생 중 잇기 한 바퀴 3~9초 · 화면 멈춤 7.6초): 잇기 한 바퀴가 **바뀐 것만** 주고받는가.
 * - 잇기가 모는 동안: 장면 읽기(read)를 미룸 · 메시는 바뀐 물체만(같은 물체는 지문 '같음'만 오고, 화면은 그 메시 객체를 그대로 씀)
 * - 잇기가 멈추면 미룬 읽기를 함 · 작품 편집은 모는 중에도 꼭 읽음 · AI 고침(refresh)도 꼭 읽음
 * - 지문을 모르는 옛 사이드카(가짜 기본값)는 예전처럼 다 받음
 * 등급: unit + 가짜 사이드카(모양만 — 진짜 Blender 지문·재기는 integrations/tests/test_blender_perf_link.py, 진짜 종단은 e2e/artwork-tidewell-real.spec.ts).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { installFakeBlend, type FakeBlendOptions } from '../test/fake-blend-sidecar.ts'
import { blendSync, dispatchBlendEdit, importBlendScene, mergeMeshes } from './blend-client.ts'

type Req = { type: string; known?: unknown }
const log = () => (globalThis as unknown as { __fakeBlend: { log: Req[] } }).__fakeBlend.log
const settle = async (id: string) => { for (let i = 0; i < 400; i++) { await blendSync.idle(id); const l = blendSync.live(id); if (l?.state === 'ready' && !blendSync.busy(id)) return l; if (l?.state === 'ready' && blendSync.busy(id) && !l.sceneBehind) return l; await new Promise((r) => setTimeout(r, 5)) } return blendSync.live(id) }
const ref = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }

async function imported(opts: FakeBlendOptions): Promise<{ store: DocumentStore; id: string }> {
  installFakeBlend(opts)
  // 답 바이트를 셈(화면 스레드가 풀어야 하는 양)
  const g = globalThis as unknown as { creativeConnections: { blendRequest: (r: unknown) => Promise<unknown> }; __bytes: Record<string, number> }
  const real = g.creativeConnections.blendRequest; g.__bytes = {}
  g.creativeConnections.blendRequest = async (r: unknown) => { const a = await real(r); const t = (r as Req).type; g.__bytes[t] = (g.__bytes[t] ?? 0) + JSON.stringify(a).length; return a }
  const store = createDocumentStore(createSeedProject())
  const r = await importBlendScene(store)
  if (r.ok !== true) throw new Error(JSON.stringify(r))
  blendSync.update(store.getSnapshot().document)
  await settle(r.nodeId)
  return { store, id: r.nodeId }
}
const bytes = () => ({ ...(globalThis as unknown as { __bytes: Record<string, number> }).__bytes })
const since = (n: number) => log().slice(n).map((r) => r.type)

describe('PERF-LINK-01 잇기 한 바퀴 — 바뀐 것만', () => {
  beforeEach(() => blendSync.reset())
  afterEach(() => { delete (globalThis as { creativeConnections?: unknown }).creativeConnections })

  it('잇기가 모는 동안: 읽기 없음 · 바뀐 물체(Tree)만 메시 · 같은 물체(Rock)는 같은 객체 그대로 · 재기는 그 평가의 값 · 멈추면 미룬 읽기', async () => {
    const { store, id } = await imported({ two: true, fingerprints: true })
    const p = store.getSnapshot().document
    const rock0 = blendSync.live(id)!.meshes.find((m) => m.object === 'Rock')!
    expect(rock0.fp).toBeTruthy(); expect(rock0.positions).toBeInstanceOf(Float32Array) // 형식 배열로 한 번만 바꿈
    const n0 = log().length, b0 = bytes()
    const got: number[] = []
    for (const v of [0.6, 0.9, 1.3]) {
      const r = await blendSync.driveEval(p, id, new Map([['gn:Tree:Spread', v]]))
      expect(r).not.toBeNull()
      got.push(r!.measures.find((m) => m.name === 'bbox-height')!.value)
    }
    const sent = since(n0)
    expect(sent.filter((t) => t === 'read')).toEqual([]) // 모는 동안 읽기를 미룸
    expect(sent.filter((t) => t === 'evaluate')).toHaveLength(3)
    // 지문을 보냈고, Rock은 '같음'만 옴
    const evs = log().slice(n0).filter((r) => r.type === 'evaluate')
    expect(evs.every((r) => r.known && typeof r.known === 'object' && 'Rock' in (r.known as object))).toBe(true)
    const live = blendSync.live(id)!
    expect(live.meshes.find((m) => m.object === 'Rock')).toBe(rock0) // 같은 객체 — 뷰포트가 GPU 버퍼를 다시 올리지 않음
    expect(live.sceneBehind).toBe(true)
    // 꼭대기 높이 = Offset Z 0.3 + Spread (진짜 값이 따라옴 — 추정 아님)
    expect(got.map((x) => Math.round(x * 100) / 100)).toEqual([0.9, 1.2, 1.6])
    const perRound = ((bytes().evaluate ?? 0) - (b0.evaluate ?? 0)) / 3
    // 이 가짜에서 Rock 메시는 Tree 메시보다 큼 — 한 바퀴 바이트가 '둘 다 보낼 때'보다 확실히 작아야 함
    const both = JSON.stringify(live.meshes.map((m) => ({ ...m, positions: [...m.positions], indices: [...m.indices] }))).length
    expect(perRound).toBeLessThan(both * 0.8)
    // 멈추면(실시간 값을 뗌) 미룬 읽기를 함
    const n1 = log().length
    blendSync.release(p, id); await settle(id)
    expect(since(n1)).toContain('read')
    expect(blendSync.live(id)!.sceneBehind).toBe(false)
  })

  it('모는 중에도 작품 편집(값·연결)이 오면 꼭 읽음 · AI 고침(refresh)도 꼭 읽음 · 장면이 같으면 read는 "같음"만(장면 객체 그대로)', async () => {
    const { store, id } = await imported({ two: true, fingerprints: true })
    const p = store.getSnapshot().document
    await blendSync.driveEval(p, id, new Map([['gn:Tree:Spread', 0.8]]))
    const n0 = log().length
    expect(dispatchBlendEdit(store, id, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 4 }, { op: 'set-input', ref, node: 'Grid', socket: 0, value: 2 }, 'v').ok).toBe(true)
    blendSync.update(store.getSnapshot().document); await settle(id)
    expect(since(n0)).toEqual(expect.arrayContaining(['edit', 'read', 'evaluate']))
    expect(blendSync.live(id)!.scene!.groups[0]!.nodes.find((n) => n.name === 'Grid')!.inputs[0]!.value).toBe(4) // 읽은 장면에 편집이 들어감
    blendSync.release(store.getSnapshot().document, id); await settle(id)
    const scene = blendSync.live(id)!.scene, n1 = log().length
    expect(blendSync.refresh(id)).toBe(true); await settle(id)
    const reads = log().slice(n1).filter((r) => r.type === 'read')
    expect(reads).toHaveLength(1); expect(typeof reads[0]!.known).toBe('string') // 가진 장면 지문을 보냄
    expect(blendSync.live(id)!.scene).toBe(scene) // 같음 → 장면 객체 그대로(화면이 GN 편집 칸을 다시 그리지 않음)
  })

  it('잇기가 도는 중에 온 월드 프레임은 다음 바퀴 첫머리에 들어감(쉴 때까지 기다리지 않음 — 재생 중에도 장면 프레임이 따라감) · 마지막 것 하나만', async () => {
    const { store, id } = await imported({ two: true, fingerprints: true, evalDelayMs: 20 })
    const p = store.getSnapshot().document
    const n0 = log().length
    const drive = blendSync.driveEval(p, id, new Map([['gn:Tree:Spread', 0.6]]))
    expect(blendSync.busy(id)).toBe(true)
    const f1 = blendSync.frame(id, 1), f2 = blendSync.frame(id, 2) // 도는 중 — 둘째가 이김
    await drive
    const [a, b] = await Promise.all([f1, f2])
    expect(a).toEqual({ frame: 49, fps: 24 }); expect(b).toEqual({ frame: 49, fps: 24 })
    const sent = since(n0)
    expect(sent.filter((t) => t === 'frame')).toHaveLength(1)
    const i = sent.indexOf('frame'); expect(sent.slice(i + 1)).toContain('evaluate') // 그 프레임이 들어간 평가가 뒤따름
    await settle(id)
    expect(blendSync.live(id)!.sceneBehind).toBe(true) // 잇기가 아직 값을 쥐고 있음 — 읽기는 멈출 때
  })

  it('지문을 모르는 옛 사이드카: 예전처럼 매번 읽기 + 전부(늘 맞음)', async () => {
    const { store, id } = await imported({ two: true })
    const p = store.getSnapshot().document
    const n0 = log().length
    await blendSync.driveEval(p, id, new Map([['gn:Tree:Spread', 0.6]]))
    await blendSync.driveEval(p, id, new Map([['gn:Tree:Spread', 0.7]]))
    expect(blendSync.live(id)!.meshes.map((m) => m.object)).toEqual(['Tree', 'Rock'])
    expect(since(n0).filter((t) => t === 'evaluate')).toHaveLength(2)
  })

  it('mergeMeshes: 같다는 물체가 없거나 지문이 다르면 null(전부 다시 받게) · 새 메시는 형식 배열', () => {
    const a = { object: 'A', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], fp: 'x' }
    const m = mergeMeshes([a], new Map())!
    expect(m[0]!.positions).toBeInstanceOf(Float32Array); expect(m[0]!.indices).toBeInstanceOf(Uint32Array)
    expect(mergeMeshes([{ object: 'A', fp: 'x', same: true }], new Map([['A', m[0]!]]))![0]).toBe(m[0])
    expect(mergeMeshes([{ object: 'A', fp: 'y', same: true }], new Map([['A', m[0]!]]))).toBeNull()
    expect(mergeMeshes([{ object: 'B', fp: 'x', same: true }], new Map([['A', m[0]!]]))).toBeNull()
  })
})
