/**
 * MESH-EMBED-01(사용자 PC 실측 11-25 · BLEND-ALL-01): 네 프로그램 그물의 Blender 몫 = 앱 안 Blender 장면 노드. 등급: unit(실제 명령·실제 그물 계산 · 가짜 구조·가짜 사이드카 값).
 * 확인하는 뜻: 따로 설치한 Blender가 꺼져 있어도 장면이 있으면 Blender 몫이 붙음 · 장면이 없으면 '아직 못 옮김'이 아니라 무엇을 하면 붙는지 정직하게 ·
 * 쓰기 = 장면 노출 GN 입력 포트로 잇는 선(실시간 값) · 읽기 = 사이드카가 평가한 잰 값 · 값이 없으면 지어내지 않음 · 고리 TD → Max → Blender → TD ·
 * 다단 사건이 앱 안 Blender를 지나 같은 사건으로 이어짐 · 한 거래(실행 취소 한 번) · 저장·다시 열기 · 바깥 Blender 길은 구조가 있으면 그대로(대안).
 */
import { describe, expect, it } from 'vitest'
import { meshChoice, meshLoops, meshOps, meshPlan } from './mesh.ts'
import { EMBEDDED_BLENDER_MISSING, driveId, embeddedChoice, normalizedLaw, parseBlendReadKey, parseDriveId, sceneNodeOf, graphDrivenInputs, type SceneNode } from './mesh-embed.ts'
import { ChainTracker, meshHops } from './mesh-chain.ts'
import { externalBlender } from './external-blender.ts'
import { aiCanvasProject } from './templates.ts'
import { blendSceneNode } from '../model/blend.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import type { TdOp, TdStructure } from './td-structure.ts'

const op = (o: Partial<TdOp> & Pick<TdOp, 'path' | 'name' | 'family'>): TdOp => ({ type: 'x', x: 0, y: 0, inputs: [], refs: [], pars: [], ...o })
const par = (name: string, label: string, value: number) => ({ name, label, value, mode: 'constant' as const })
const td: TdStructure = { v: 1, root: '/cw_probe/out_picture', ops: [
  op({ path: '/cw_probe/motion', name: 'motion', family: 'CHOP', chans: ['motion'], pars: [par('const0value', 'Value', 1)] }),
  op({ path: '/cw_probe/spin', name: 'spin', family: 'CHOP', chans: ['motion'], inputs: ['/cw_probe/motion'] }),
] }
const max: TdStructure = { v: 1, root: '/max', ops: [
  op({ path: '/max/rule_in', name: 'flonum', family: 'BOX', pars: [par('value', '값', 0)] }),
  op({ path: '/max/o16', name: 'scale 0. 1. 48. 84.', family: 'BOX', inputs: ['/max/rule_in'] }), op({ path: '/max/o17', name: 'mtof', family: 'BOX', inputs: ['/max/o16'] }),
  op({ path: '/max/freq', name: 'flonum', family: 'BOX', inputs: ['/max/o17'], pars: [par('value', '값', 220)] }),
] }
const SCENE = 'node-blend-scene'
const scene = blendSceneNode(SCENE, { copy: 's.blend', source: { name: 's.blend', sha256: 'b'.repeat(64) }, blenderVersion: '5.3.0' },
  [{ ref: { object: 'Branches', modifier: 'GeometryNodes', group: 'Grow' }, iface: [{ name: 'Spread', index: 1, type: 'FLOAT', dir: 'in', value: 0.5, min: 0, max: 2 }] }], ['Branches', 'Ground']) as SceneNode
const AREA = 'm:Branches:area', IN = 'gn:Branches:Spread'
const embedded = { node: scene, measures: new Map([[AREA, 1.5]]) }

function built() {
  const p = aiCanvasProject('네 프로그램 그물'), store = createDocumentStore(p)
  const c = meshChoice({ td, max, blender: null, ableton: null, embedded })
  const { ops, links } = meshOps(p, c, 'e1')
  const r = store.dispatch({ id: 'mesh', label: '그물', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message)
  return { p, store, c, links, doc: store.getSnapshot().document }
}

describe('MESH-EMBED-01 그물의 Blender 몫 = 앱 안 Blender', () => {
  it('장면이 없고 따로 설치한 Blender가 꺼져 있으면: 무엇을 하면 붙는지 정직하게(예전 "아직 옮기지 못했어요" 아님) · 켜져 있으면 예전 글', () => {
    expect(externalBlender.get()).toBe(false)
    const c = meshChoice({ td, max, blender: null, ableton: null })
    expect(c.missing.blender).toBe(EMBEDDED_BLENDER_MISSING)
    expect(c.missing.blender).not.toContain('옮기지 못했어요')
    expect(c.embedded).toBeUndefined()
    externalBlender.set(true)
    try { expect(meshChoice({ td, max, blender: null, ableton: null }).missing.blender).toContain('Blender 켜기') } finally { externalBlender.set(false) }
  })

  it('장면이 있으면 고르기: 같은 물체의 노출 GN 입력(쓰기) + 그 물체의 평가 면적(읽기) · 범위는 지금 값으로(0..2v) · 바깥 Blender보다 먼저', () => {
    const blender: TdStructure = { v: 1, root: '/CW_Probe', ops: [op({ path: '/CW_Probe', name: 'CW_Probe', family: 'OBJ', pars: [par('rotation_euler_z', 'Z', 0)] })] }
    const c = meshChoice({ td, max, blender, ableton: null, embedded })
    expect(c.missing.blender).toBeUndefined()
    expect(c.writes.blender).toBeUndefined(); expect(c.reads.blender).toBeUndefined() // 바깥 Blender(CW_Probe)는 대안 — 장면이 있으면 안 씀
    expect(c.embedded?.write).toMatchObject({ port: IN, lo: 0, hi: 2 })
    expect(c.embedded?.read).toMatchObject({ port: AREA, lo: 0, hi: 3 })
    // 잰 값이 아직 없으면 범위 0..1 + 이유(지어내지 않음)
    const r = embeddedChoice({ node: scene, measures: new Map() })
    expect(r.choice?.read).toMatchObject({ port: AREA, hi: 1 }); expect(r.why).toContain('아직 안 왔어요')
    // 노출 입력이 없는 장면 → 받기만 + 이유
    const bare = blendSceneNode('node-bare', scene.blend.asset, [], ['Rock']) as SceneNode
    const r2 = embeddedChoice({ node: bare, measures: new Map([['m:Rock:area', 2]]) })
    expect(r2.choice?.write).toBeUndefined(); expect(r2.choice?.read?.port).toBe('m:Rock:area'); expect(r2.why).toContain('받기만')
    // 바깥 Blender 길은 장면이 없을 때 그대로(구조가 왔으면 — 켰을 때만 옴)
    expect(meshChoice({ td, max, blender, ableton: null }).writes.blender?.b.path).toBe('/CW_Probe')
  })

  it('작품: 장면 노드를 같은 거래에 · Max → 장면 입력 선 · 장면 면적 → TD 선 · 고리 TD → Max → Blender · 검증 0 · 저장·다시 열기 · 실행 취소 한 번', () => {
    const { p, store, links, doc } = built()
    expect(links).toEqual([['td', 'max'], ['max', 'blender'], ['blender', 'td']])
    expect(validateProject(doc)).toEqual([])
    expect(doc.composition.nodes[SCENE]?.blend?.asset.copy).toBe('s.blend')
    const edges = Object.values(doc.composition.edges)
    const into = edges.find((e) => e.target.nodeId === SCENE)!, outOf = edges.find((e) => e.source.nodeId === SCENE)!
    expect(into.target.portId).toBe(IN); expect(outOf.source.portId).toBe(AREA)
    expect(doc.composition.nodes[into.source.nodeId]!.code?.source).toBe('0 + 2 * (x)')
    expect(doc.composition.nodes[outOf.target.nodeId]!.code?.source).toBe(normalizedLaw('0.2 + 1.8 * x', 0, 3))
    expect(meshLoops(doc).map((l) => l.join('>'))).toEqual(['blender>td>max']) // 고리 하나 · 장면 노드를 건너 Max → TD로 잘못 잇지 않음(장면에서 멈춤)
    const back = parseProject(serializeProject(doc)); expect(back.ok && serializeProject(back.document)).toBe(serializeProject(doc))
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p))
    // 장면이 이미 작품에 있으면 다시 넣지 않음(같은 노드에 잇기만)
    const withScene = createDocumentStore(aiCanvasProject('x')); withScene.dispatch({ id: 's', label: 's', origin: 'user', ops: [{ type: 'node.add', args: { node: structuredClone(scene), position: { x: 0, y: 0 } } }] })
    const { ops } = meshOps(withScene.getSnapshot().document, meshChoice({ td, max, blender: null, ableton: null, embedded }), 'e2')
    expect(ops.filter((o) => o.type === 'node.add' && (o.args as { node: { id: string } }).node.id === SCENE)).toEqual([])
    expect(withScene.dispatch({ id: 'm', label: 'm', origin: 'user', ops }).ok).toBe(true)
  })

  it('한 바퀴: Max가 계산한 값 → 장면 입력을 법칙대로 몲 · 사이드카 평가 면적 → TD로 · 값이 없으면 둘 다 쉼(0을 지어내지 않음)', () => {
    const { doc } = built()
    const rMax = doc.composition.nodeOrder.find((id) => doc.composition.nodes[id]!.external?.path === '/max/freq')!
    const tdW = doc.composition.nodeOrder.find((id) => doc.composition.nodes[id]!.external?.path === '/cw_probe/motion')!
    const none = meshPlan(doc, () => undefined, 1)
    expect(none.drives).toEqual([]); expect(none.sends.some((s) => s.nodeId === tdW)).toBe(false)
    expect(none.rests.get(driveId(SCENE, IN))?.why).toContain('값이 안 옴')
    expect(none.rests.get(tdW)?.why).toContain('area')
    // Max freq 588.655 = (130.81..1046.5의) 0.5 → Spread 0 + 2 × 0.5 = 1
    const plan = meshPlan(doc, (id) => (id === rMax ? 588.655 : undefined), 1, undefined, new Map([[`${SCENE}:${AREA}`, 1.5]]))
    expect(plan.drives).toHaveLength(1)
    expect(plan.drives[0]).toMatchObject({ nodeId: SCENE, port: IN, from: [rMax] }); expect(plan.drives[0]!.value).toBeCloseTo(1, 4)
    const s = plan.sends.find((x) => x.nodeId === tdW)!
    expect(s.value).toBeCloseTo(0.2 + 1.8 * 0.5, 6) // 면적 1.5 / 3 = 0.5
    expect(s.from).toEqual([`${SCENE}:${AREA}`]) // 잰 값이 이 값의 받기(사건이 이어짐)
  })

  it('다단 사건: Max 받기 → 장면 입력(단계) → 평가 면적이 바뀜(관찰 · 같은 물체 = 구조) → TD로(같은 사건 id)', () => {
    const { doc } = built()
    const hops = meshHops(doc, { td, max, blender: null, ableton: null })
    const drive = hops.find((h) => h.write === driveId(SCENE, IN))!
    expect(drive.program).toBe('blender')
    expect(drive.reads).toEqual([{ read: `${SCENE}:${AREA}`, via: 'structure', why: expect.stringContaining('Branches') }])
    const tdHop = hops.find((h) => h.program === 'td')!
    expect(tdHop.feeds).toContain(`${SCENE}:${AREA}`)
    const rMax = doc.composition.nodeOrder.find((id) => doc.composition.nodes[id]!.external?.path === '/max/freq')!
    const t = new ChainTracker(); t.setHops(hops, 'g')
    t.observe(rMax, 220, 0); t.observe(rMax, 440, 10) // 새 사건(Max 값이 바뀜)
    const st = t.send(driveId(SCENE, IN), 'blender', 0.6, 20, [rMax])
    t.result(st, 'applied', 200)
    const key = `${SCENE}:${AREA}`
    t.observe(key, 1.5, 5); t.observe(key, 1.9, 260) // 사이드카 평가 면적이 바뀜 → 그 단계 관찰
    expect(st.state).toBe('seen'); expect(st.seenBy?.read).toBe(key)
    const st2 = t.send(tdHop.write, 'td', 1.3, 300, [key])
    expect(st2.event).toBe(st.event)
    expect(t.event(st.event)!.steps.map((x) => x.program)).toEqual(['blender', 'td'])
  })

  it('작은 도우미: 장면 고르기(사이드카 주인 먼저) · id 풀기', () => {
    const { doc } = built()
    expect(sceneNodeOf(doc, null)?.id).toBe(SCENE); expect(sceneNodeOf(doc, 'nope')?.id).toBe(SCENE); expect(sceneNodeOf(aiCanvasProject('x'), null)).toBeNull()
    expect(parseDriveId(driveId(SCENE, IN))).toEqual({ scene: SCENE, port: IN })
    expect(parseBlendReadKey(`${SCENE}:${AREA}`)).toEqual({ scene: SCENE, port: AREA })
    expect(normalizedLaw('x % 1 + max(x, 0)', 1, 3)).toBe('((x - 1) / 2) % 1 + max(((x - 1) / 2), 0)')
  })
})

describe('AIX-3 그래프 선도 모는 노출 입력', () => {
  it('장면 노드의 gn:<물체>:<입력> 포트로 들어오는 선만 · 다른 노드·다른 포트는 빼고', () => {
    const p = { composition: { edgeOrder: ['e1', 'e2', 'e3'], edges: {
      e1: { id: 'e1', source: { nodeId: 'r', portId: 'value' }, target: { nodeId: 'S', portId: 'gn:Branches:Spread' } },
      e2: { id: 'e2', source: { nodeId: 'r', portId: 'value' }, target: { nodeId: 'X', portId: 'gn:Branches:Spread' } },
      e3: { id: 'e3', source: { nodeId: 'r', portId: 'value' }, target: { nodeId: 'S', portId: 'image' } } } } } as unknown as Project
    expect([...graphDrivenInputs(p, 'S')]).toEqual(['Branches\u0000Spread'])
  })
})
