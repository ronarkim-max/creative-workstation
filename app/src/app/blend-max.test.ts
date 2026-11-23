/**
 * BLEND-MAX-01(사용자 결정 11-23 08:12 ①(가) "그물이 Blender 값 읽기"): 내장 Blender 장면 노드의 잰 값 포트(m:<물체>:<값>)를
 * 그물 계산이 사이드카의 **지금 값**으로 읽어, 기존 '앱 → Max 보내기' 노드로 계속 보낸다. 등급: unit(실제 명령·실제 그물 한 바퀴 · 가짜 사이드카 값).
 * 확인하는 뜻: 구조 탭 "하나로"의 같은 잇기 명령으로 이어짐 · 값이 안 왔으면 안 보냄 · 사이에 식을 끼우면 식대로 · Undo 한 칸 = 끊김 ·
 * 저장·다시 열기 그대로 · 소리 쪽 판정(이 값은 소리 엔진이 못 받음)은 전과 같음 · 그물은 실시간 값을 몰지 않음(RT-PLAYGEO 열쇠 그대로).
 */
import { describe, expect, it } from 'vitest'
import { blendMeasuresNow } from './mesh-runner.ts'
import type { BlendLive } from './blend-client.ts'
import { isMeshWrite, meshFeedGap, meshStep, parseMeasurePort, upstreamBlendMeasures } from '../loop/mesh.ts'
import { controlSupport } from '../loop/control-graph.ts'
import { buildOneGraph, type OneGraphInput } from '../loop/one-graph.ts'
import { planOneEdit } from '../loop/one-graph-edit.ts'
import { aiCanvasProject, exprNode } from '../loop/templates.ts'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { blendSceneNode } from '../model/blend.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { TdStructure } from '../loop/td-structure.ts'
import type { Op } from '../model/commands.ts'

const SCENE = 'node-blend-x'
const box = (path: string) => ({ path, name: 'flonum', type: 'flonum', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: 0, mode: 'constant' as const }] })
const max: TdStructure = { v: 1, root: '/max', ops: [box('/max/area_in')] }
const tx = (store: DocumentStore, ops: Op[], label = 't') => { const r = store.dispatch({ id: `tx-${Math.random()}`, label, origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r }
function withScene() {
  const store = createDocumentStore(aiCanvasProject('blend-max'))
  const n = blendSceneNode(SCENE, { copy: 'x.blend', source: { name: 'x.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }, [], ['Crystal Cluster'])
  tx(store, [{ type: 'node.add', args: { node: n, position: { x: 0, y: 900 } } }])
  return store
}
const live = (measures: BlendLive['measures'], state: BlendLive['state'] = 'ready', evalSeq = 3): BlendLive => ({ nodeId: SCENE, state, scene: null, meshes: [], measures, cameras: [], evalMs: 10, shaMatches: true, error: null, stale: 0, evalSeq, render: null })
const PORT = 'm:Crystal Cluster:area'

describe('BLEND-MAX-01 내장 Blender 잰 값 → 그물 → Max', () => {
  it('구조 탭 "하나로"에서 잰 값 포트 → Max 숫자 상자를 이으면 기존 보내기 노드 한 거래 · 값이 오면 보냄 · 안 오면 안 보냄 · Undo 한 칸 = 끊김', () => {
    const store = withScene(), input = (): OneGraphInput => ({ project: store.getSnapshot().document, max })
    const g = buildOneGraph(input())
    const plan = planOneEdit(g, { type: 'connect', from: { node: `app:${SCENE}`, port: PORT }, to: { node: 'max:/max/area_in', port: 'par:value' } }, input())
    if (!plan.ok) throw new Error(plan.why)
    tx(store, plan.ops, plan.note)
    const doc = store.getSnapshot().document, w = Object.values(doc.composition.nodes).find(isMeshWrite)!
    expect(w.external).toMatchObject({ program: 'max', path: '/max/area_in', par: 'value' })
    expect(upstreamBlendMeasures(doc, w.id)).toEqual([{ nodeId: SCENE, port: PORT }])
    expect(meshFeedGap(doc, w.id)).toBeNull()
    // 하나로 보기에 그 선이 보임(장면 노드 → 보내기 노드 · 보내기 노드 → Max 상자) — 사람이 보고 끊고 옮길 수 있는 같은 선
    const g2 = buildOneGraph(input())
    expect(g2.edges.some((e) => e.from.node === `app:${SCENE}` && e.from.port === PORT && e.to.node === `app:${w.id}` && e.editable)).toBe(true)
    // 값이 아직 안 옴 → 보내지 않음(0을 지어내지 않음)
    expect(meshStep(doc, new Map(), 1)).toEqual([])
    expect(meshStep(doc, new Map(), 1, undefined, new Map())).toEqual([])
    // 사이드카 평가 값이 옴 → 그 값 그대로
    expect(meshStep(doc, new Map(), 1, undefined, new Map([[`${SCENE}:${PORT}`, 2.75]]))).toEqual([{ nodeId: w.id, binding: w.external, value: 2.75 }])
    store.undo()
    const after = store.getSnapshot().document
    expect(Object.values(after.composition.nodes).some(isMeshWrite)).toBe(false)
    expect(meshStep(after, new Map(), 1, undefined, new Map([[`${SCENE}:${PORT}`, 2.75]]))).toEqual([])
  })

  it('사이에 식을 끼우면 식대로(사람이 고친 법칙) · 그 선을 끊으면(edge.disconnect) 쉼 · 저장·다시 열기 그대로 보냄', () => {
    const store = withScene()
    const lawId = 'node-law'
    tx(store, [{ type: 'node.add', args: { node: exprNode(lawId, 'x * 0.5 + 1'), position: { x: 300, y: 900 } } }], 'law')
    const input = (): OneGraphInput => ({ project: store.getSnapshot().document, max })
    let plan = planOneEdit(buildOneGraph(input()), { type: 'connect', from: { node: `app:${SCENE}`, port: PORT }, to: { node: `app:${lawId}`, port: 'in' } }, input())
    if (!plan.ok) throw new Error(plan.why)
    tx(store, plan.ops)
    const outPort = store.getSnapshot().document.composition.nodes[lawId]!.ports.find((p) => p.direction === 'out')!.id
    plan = planOneEdit(buildOneGraph(input()), { type: 'connect', from: { node: `app:${lawId}`, port: outPort }, to: { node: 'max:/max/area_in', port: 'par:value' } }, input())
    if (!plan.ok) throw new Error(plan.why)
    tx(store, plan.ops)
    const doc = store.getSnapshot().document, w = Object.values(doc.composition.nodes).find(isMeshWrite)!, vals = new Map([[`${SCENE}:${PORT}`, 4]])
    expect(meshStep(doc, new Map(), 1, undefined, vals)).toEqual([{ nodeId: w.id, binding: w.external, value: 3 }])
    // 저장 → 다시 열기: 같은 잇기 · 같은 값
    const back = parseProject(serializeProject(doc))
    if (!back.ok) throw new Error(back.error.message)
    expect(meshStep(back.document, new Map(), 1, undefined, vals)).toEqual([{ nodeId: w.id, binding: w.external, value: 3 }])
    // 장면 → 식 선을 끊음 → 쉼
    const e = Object.values(doc.composition.edges).find((x) => x.source.nodeId === SCENE)!
    tx(store, [{ type: 'edge.disconnect', args: { edgeId: e.id } }])
    expect(meshStep(store.getSnapshot().document, new Map(), 1, undefined, vals)).toEqual([])
  })

  it('소리 쪽 판정은 그대로(장면 노드는 소리 조절로 계산 못 함) · 장면 말고 계산 못 하는 노드가 사이에 끼면 그물도 쉼(0을 섞지 않음)', () => {
    const store = withScene()
    expect(controlSupport(store.getSnapshot().document, SCENE).ok).toBe(false)
    expect(parseMeasurePort('m:a:b:area')).toEqual({ object: 'a:b', measure: 'area' })
    expect(parseMeasurePort('image')).toBeNull()
    // 계산 못 하는 지연(단위 samples)을 사이에 — 이유가 나오고 보내지 않음
    const delay = { id: 'node-dl', kind: 'delay' as const, label: '지연', mock: false, delay: { unit: 'samples' as const, amount: 10 }, ports: [{ id: 'in', label: 'in', direction: 'in' as const, domain: 'control' as const, accepts: 'single' as const }, { id: 'out', label: 'out', direction: 'out' as const, domain: 'control' as const }], params: [], feedthrough: [] as [string, string][] }
    const input = (): OneGraphInput => ({ project: store.getSnapshot().document, max })
    tx(store, [{ type: 'node.add', args: { node: delay as never, position: { x: 300, y: 900 } } }, { type: 'edge.connect', args: { edge: { id: 'e-dl', source: { nodeId: SCENE, portId: PORT }, target: { nodeId: 'node-dl', portId: 'in' } } } }])
    const plan = planOneEdit(buildOneGraph(input()), { type: 'connect', from: { node: 'app:node-dl', port: 'out' }, to: { node: 'max:/max/area_in', port: 'par:value' } }, input())
    if (!plan.ok) throw new Error(plan.why)
    tx(store, plan.ops)
    const doc = store.getSnapshot().document, w = Object.values(doc.composition.nodes).find(isMeshWrite)!
    expect(meshFeedGap(doc, w.id)).toMatch(/지연 단위/)
    expect(meshStep(doc, new Map(), 1, undefined, new Map([[`${SCENE}:${PORT}`, 2]]))).toEqual([])
  })

  it('지금 값 모으기: 장면 평가 전·여는 중·오류면 이유와 함께 쉼 · 준비/평가 중이면 사이드카의 마지막 평가 값(그물은 장면 실시간 값을 몰지 않음)', () => {
    const store = withScene(), input = (): OneGraphInput => ({ project: store.getSnapshot().document, max })
    const plan = planOneEdit(buildOneGraph(input()), { type: 'connect', from: { node: `app:${SCENE}`, port: PORT }, to: { node: 'max:/max/area_in', port: 'par:value' } }, input())
    if (!plan.ok) throw new Error(plan.why)
    tx(store, plan.ops)
    const doc = store.getSnapshot().document, w = Object.values(doc.composition.nodes).find(isMeshWrite)!
    const area = { name: 'area' as const, object: 'Crystal Cluster', value: 1.5 }
    expect(blendMeasuresNow(doc, () => null).waiting.get(w.id)).toMatch(/아직 안 왔어요/)
    expect(blendMeasuresNow(doc, () => live([area], 'opening')).values.size).toBe(0)
    expect(blendMeasuresNow(doc, () => live([area], 'ready', 0)).values.size).toBe(0)
    expect(blendMeasuresNow(doc, () => ({ ...live([area], 'error'), error: 'boom' })).waiting.get(w.id)).toMatch(/오류/)
    expect(blendMeasuresNow(doc, () => live([{ ...area, object: 'Other' }])).waiting.get(w.id)).toMatch(/값이 없어요/)
    const ok = blendMeasuresNow(doc, () => live([area], 'busy'))
    expect(ok.fed).toEqual([w.id]); expect(ok.waiting.size).toBe(0)
    expect(meshStep(doc, new Map(), 1, undefined, ok.values)).toEqual([{ nodeId: w.id, binding: w.external, value: 1.5 }])
  })
})
