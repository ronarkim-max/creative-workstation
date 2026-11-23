/**
 * BLEND-EMBED-01(#112) 합침 — 잇기 실행기: 박 → 노출 GN 입력(실시간 값) → 그 값의 평가 → 음악 연주 값. 작품 문서는 그대로.
 * 등급: unit + 가짜 사이드카(진짜 Blender 아님) + 재생기는 상태만 흉내(소리 엔진 없음 — 진짜 소리·진짜 Blender는 e2e blend-embed-real).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { isBlendNode, type BlendLinkSpec } from '../model/blend.ts'
import { beatAreaExample, GN_SCENE_SHAPE } from '../loop/beat-area-example.ts'
import { blendSceneNode } from '../model/blend.ts'
import { installFakeBlend } from '../test/fake-blend-sidecar.ts'
import { blendSync, importBlendScene } from './blend-client.ts'
import { beatAreaOps } from './blend-example.ts'
import { blendLinkRun, usableLinks, playMusicOf } from './blend-link-run.ts'
import { musicTransport } from './music-shared.ts'

type T = { state: string; heardTick: () => number; emit: () => void }
const t = musicTransport as unknown as T
const ref = { object: 'Tree', modifier: 'GeometryNodes', group: 'Branch' }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let n = 0
const newId = (p: string) => `${p}-${++n}`

async function work(): Promise<{ store: DocumentStore; id: string; links: BlendLinkSpec }> {
  installFakeBlend()
  const store = createDocumentStore(createSeedProject())
  let links!: BlendLinkSpec
  const r = await importBlendScene(store, undefined, { prepare: (node) => {
    const ex = beatAreaExample(newId)
    links = { inputs: [{ ...ex.links.inputs[0]!, ref, input: 'Spread', map: { inMin: 0, inMax: 1, outMin: 0.2, outMax: 1.2 } }], outputs: [{ ...ex.links.outputs[0]!, measure: 'bbox-height', object: 'Tree', map: { inMin: 0, inMax: 2, outMin: 1, outMax: 9 } }] }
    return [{ type: 'music.set', args: { music: ex.music } }, { type: 'blend.links', args: { nodeId: node.id, links } }]
  } })
  if (r.ok !== true) throw new Error(JSON.stringify(r))
  return { store, id: r.nodeId, links }
}
const fmIndex = (m: ReturnType<typeof playMusicOf>, l: BlendLinkSpec) => m.tracks.find((x) => x.id === l.outputs[0]!.target.trackId)!.chain.find((x) => x.id === l.outputs[0]!.target.moduleId)!.params.index

describe('blend link runner', () => {
  const real = { heardTick: t.heardTick }
  beforeEach(() => { blendSync.reset(); blendLinkRun.dispose() })
  afterEach(() => { t.state = 'off'; t.emit(); t.heardTick = real.heardTick; blendLinkRun.dispose(); delete (globalThis as { creativeConnections?: unknown }).creativeConnections })

  it('import + music + links is one undo step; undo removes all three', async () => {
    const { store, id } = await work()
    const d = store.getSnapshot().document
    expect(isBlendNode(d.composition.nodes[id]) && d.composition.nodes[id].blend.links?.inputs).toHaveLength(1)
    expect(d.music?.tracks).toHaveLength(3)
    store.undo()
    const u = store.getSnapshot().document
    expect(u.composition.nodes[id]).toBeUndefined(); expect(u.music).toBeUndefined()
  })

  it('while playing: kick beat drives Spread (really evaluated) and the measured height drives the FM index as a performance value — document unchanged', async () => {
    const { store, id, links } = await work()
    const doc = store.getSnapshot().document
    musicTransport.update(playMusicOf(doc)) // 재생기에 지금 음악(엔진 없음 — 상태만)
    t.heardTick = () => 0 // 킥 스텝 0 바로 위 → 봉우리 꼭대기
    blendLinkRun.setProject(doc)
    expect(blendLinkRun.view.running).toBe(false)
    t.state = 'playing'; t.emit()
    expect(blendLinkRun.view.running).toBe(true)
    for (let i = 0; i < 100 && !blendLinkRun.now().stats?.musicSent; i++) await wait(20)
    const v = blendLinkRun.now()
    const kick = doc.music!.tracks.find((x) => x.id === (links.inputs[0]!.source as { trackId: string }).trackId)!
    const spread = 0.2 + Math.min(1, kick.velocity / 127) // 봉우리 = 그 트랙 세기 비율(강조 스텝이면 1)
    expect(spread).toBeGreaterThan(0.6)
    expect(v.inputs[links.inputs[0]!.id]).toBeCloseTo(spread, 6)
    // 가짜 장면: 높이 = Offset Z(0.3) + Spread → 0..2 → 1..9
    const height = 0.3 + spread, index = 1 + 8 * height / 2
    expect(v.outputs[links.outputs[0]!.id]!.measured).toBeCloseTo(height, 6)
    expect(v.outputs[links.outputs[0]!.id]!.value).toBeCloseTo(index, 6)
    expect(fmIndex(musicTransport.current!, links)).toBeCloseTo(index, 6)
    expect(fmIndex(playMusicOf(store.getSnapshot().document), links)).toBe(2.5) // 작품은 그대로
    expect(store.getSnapshot().document).toBe(doc) // 명령 없음(Undo 기록을 늘리지 않음)
    expect(blendSync.live(id)!.measures.find((m) => m.name === 'bbox-height')!.value).toBeCloseTo(height, 6) // 뷰포트도 같은 평가
    // 멈추면 실시간 값을 떼고 작품 값으로 — 멈추는 순간 날아가 있던 요청의 늦은 답이 와도 그대로
    t.heardTick = () => 240; await wait(40) // 다른 값 하나를 날려 둠
    t.state = 'off'; t.emit()
    await wait(120)
    expect(blendLinkRun.view.running).toBe(false)
    expect(fmIndex(musicTransport.current!, links)).toBe(2.5)
    for (let i = 0; i < 100 && blendSync.live(id)!.measures.find((m) => m.name === 'bbox-height')!.value !== 0.8; i++) await wait(10)
    expect(blendSync.live(id)!.measures.find((m) => m.name === 'bbox-height')!.value).toBeCloseTo(0.8, 6) // Offset Z 0.3 + 작품 Spread 0.5
  })

  it('a link line that points at something missing rests with a reason (nothing invented); removing all links stops the runner', async () => {
    const { store, id, links } = await work()
    const node = store.getSnapshot().document.composition.nodes[id]!
    if (!isBlendNode(node)) throw new Error('no blend')
    const broken: BlendLinkSpec = { inputs: [{ ...links.inputs[0]!, input: 'Nope' }], outputs: [{ ...links.outputs[0]!, object: 'Ghost' }, { ...links.outputs[0]!, id: 'o2', target: { ...links.outputs[0]!.target, moduleId: 'gone' } }] }
    const u = usableLinks({ ...node, blend: { ...node.blend, links: broken } }, playMusicOf(store.getSnapshot().document))
    expect(u.links).toEqual({ inputs: [], outputs: [] })
    expect(Object.keys(u.idle).sort()).toEqual([links.inputs[0]!.id, links.outputs[0]!.id, 'o2'].sort())
    blendLinkRun.setProject(store.getSnapshot().document); expect(blendLinkRun.view.nodeId).toBe(id)
    expect(store.dispatch({ id: 'x', label: '잇기 없앰', origin: 'user', ops: [{ type: 'blend.links', args: { nodeId: id, links: null } }] }).ok).toBe(true)
    blendLinkRun.setProject(store.getSnapshot().document); expect(blendLinkRun.view.nodeId).toBeNull()
    store.undo(); blendLinkRun.setProject(store.getSnapshot().document); expect(blendLinkRun.view.nodeId).toBe(id)
  })

  it('I119-B: 읽은 장면과 대조 — 같은 소켓 ID면 이름이 바뀌어도 새 이름으로 · 같은 이름이 다른 소켓이면 그 줄만 쉬고 미해결(고르지 않음)', async () => {
    const { store, id, links } = await work()
    const node = store.getSnapshot().document.composition.nodes[id]!
    if (!isBlendNode(node)) throw new Error('no blend')
    const withId: BlendLinkSpec = { ...links, inputs: [{ ...links.inputs[0]!, inputId: 'Socket_2' }] }
    const n2 = { ...node, blend: { ...node.blend, links: withId } }, music = playMusicOf(store.getSnapshot().document)
    const scene = (name: string, sid: string) => ({ groups: [{ name: 'Branch', nodes: [], links: [], interface: [{ id: sid, name, index: 0, type: 'NodeSocketFloat', dir: 'in' as const }] }] }) as unknown as Parameters<typeof usableLinks>[2]
    const moved = usableLinks(n2, music, scene('Opening', 'Socket_2'))
    expect(moved.links.inputs[0]?.input).toBe('Opening')
    expect(moved.idle[links.inputs[0]!.id]).toBeUndefined()
    const other = usableLinks(n2, music, scene('Spread', 'Socket_9'))
    expect(other.links.inputs).toEqual([])
    expect(other.idle[links.inputs[0]!.id]).toMatch(/^미해결 — .*다른 소켓/)
    expect(usableLinks(n2, music, null).links.inputs[0]?.input).toBe('Spread') // 장면을 아직 안 읽었으면 예전처럼
  })
  it('beatAreaOps: builds music + links only when the read scene really has Branches / CW_Branches / Spread / area', () => {
    const sc = GN_SCENE_SHAPE, g = sc.groups[0]!
    const node = blendSceneNode('n', { copy: 'a.blend', source: { name: 'a.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }, [{ ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }, iface: g.interface }], ['Branches'])
    if (!isBlendNode(node)) throw new Error('no blend')
    const ops = beatAreaOps(node, sc, newId)
    expect(ops.map((o) => o.type)).toEqual(['music.set', 'blend.links'])
    expect(() => beatAreaOps(node, { ...sc, objects: [] }, newId)).toThrow(/Branches/)
    const noInput = blendSceneNode('n', node.blend.asset, [{ ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'CW_Branches' }, iface: [] }], ['Branches'])
    expect(() => beatAreaOps(noInput as typeof node, sc, newId)).toThrow(/Spread/)
  })
})
