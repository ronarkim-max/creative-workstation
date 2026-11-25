/**
 * MESH-EMBED-01: 시작 카드 그물이 지금 작품의 앱 안 Blender 장면과 사이드카 평가 값을 읽음 · 사건 장부가 잰 값을 읽음. 등급: unit(가짜 사이드카 상태).
 */
import { describe, expect, it } from 'vitest'
import { embeddedSceneOf } from './mesh-start.ts'
import { blendReadNow } from './mesh-runner.ts'
import type { BlendLive } from './blend-client.ts'
import { aiCanvasProject } from '../loop/templates.ts'
import { blendSceneNode } from '../model/blend.ts'
import { createDocumentStore } from '../model/history.ts'

const S = 'node-blend-s'
const live = (state: BlendLive['state'], evalSeq: number): BlendLive => ({ nodeId: S, state, scene: null, meshes: [], measures: [{ object: 'Branches', name: 'area', value: 1.25 }], cameras: [], evalMs: 5, shaMatches: true, error: null, stale: 0, evalSeq, render: null })

describe('MESH-EMBED-01 지금 장면 읽기', () => {
  it('장면 노드 + 평가가 끝난 잰 값만(여는 중·평가 전은 없음) · 장면이 없으면 null', () => {
    const store = createDocumentStore(aiCanvasProject('x'))
    expect(embeddedSceneOf(store.getSnapshot().document, () => null, null)).toBeNull()
    const n = blendSceneNode(S, { copy: 'a.blend', source: { name: 'a.blend', sha256: 'c'.repeat(64) }, blenderVersion: '5.3.0' }, [], ['Branches'])
    store.dispatch({ id: 'a', label: 'a', origin: 'user', ops: [{ type: 'node.add', args: { node: n, position: { x: 0, y: 0 } } }] })
    const doc = store.getSnapshot().document
    expect(embeddedSceneOf(doc, () => live('ready', 2), S)?.measures.get('m:Branches:area')).toBe(1.25)
    expect(embeddedSceneOf(doc, () => live('opening', 0), S)?.measures.size).toBe(0)
    expect(blendReadNow(`${S}:m:Branches:area`, () => live('busy', 3))).toBe(1.25)
    expect(blendReadNow(`${S}:m:Branches:area`, () => live('error', 3))).toBeNull()
    expect(blendReadNow(`${S}:m:Branches:volume`, () => live('ready', 3))).toBeNull()
  })
})
