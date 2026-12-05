import { describe, expect, it } from 'vitest'
import { meshTopologyNote, topologyNote } from './blend-topology.ts'
import type { SceneState } from './blend-sidecar.ts'
import type { Project } from '../model/types.ts'

const obj = (name: string, verts: number, faces: number) => ({ name, mesh: { verts, faces, hash: `${verts}` } })
const S = (...objects: object[]) => ({ objects }) as unknown as SceneState
const edge = (id: string, sn: string, sp: string, tn: string, tp: string) => ({ id, source: { nodeId: sn, portId: sp }, target: { nodeId: tn, portId: tp } })
const P = { composition: { edges: { e1: edge('e1', 'scene', 'm:Tree:vertex-count', 'law', 'in'), e2: edge('e2', 'law', 'out', 'scene', 'gn:Rock:Size'), e3: edge('e3', 'law', 'out', 'scene', 'gn:Keep:Size') } } } as unknown as Project

describe('D8-T06 위상 바뀜 → 걸린 잇기 보이기(저절로 고치지 않음)', () => {
  it('점·면 수가 바뀐 물체의 잇기는 다시 확인 · 없어진 물체의 잇기는 끊김 · 그대로인 것은 없음', () => {
    const n = topologyNote(P, 'scene', S(obj('Tree', 8, 6), obj('Rock', 8, 6), obj('Keep', 8, 6)), S(obj('Tree', 12, 10), obj('Keep', 8, 6)))
    expect(n.changed).toEqual(['Tree (점 8→12 · 면 6→10)']); expect(n.gone).toEqual(['Rock'])
    expect(n.review).toEqual(['scene.m:Tree:vertex-count → law.in']); expect(n.broken).toEqual(['law.out → scene.gn:Rock:Size'])
  })
})

describe('D8-T06 앱 편집 모드의 위상 연산 → MeshBinding 전·후', () => {
  const b = (topo: string, attrs = ['heat(POINT·FLOAT)'], sets = ['Top']) => ({ objectId: 'Tree', meshAssetRef: 'TreeMesh', topologyRevision: topo, attributeBindings: attrs, selectionSets: sets })
  it('위상이 바뀌면 그 물체 포트의 잇기만 다시 확인 · 고른 번호 무효를 알림 · 같으면 아무것도 없음', () => {
    const n = meshTopologyNote(P, 'scene', b('a'.repeat(40)), b('b'.repeat(40)), { before: [8, 12, 6], after: [12, 20, 10] })
    expect(n.changed).toBe(true); expect(n.review).toEqual(['scene.m:Tree:vertex-count → law.in']); expect(n.lost).toEqual([])
    expect(n.text).toContain('점 8→12'); expect(n.text).toContain('무효')
    expect(meshTopologyNote(P, 'scene', b('a'.repeat(40)), b('a'.repeat(40))).text).toBeNull()
  })
  it('속성·정점 그룹을 잃었으면(사이드카가 거절하므로 보통 없음) 그것도 보임', () => {
    const n = meshTopologyNote(P, 'scene', b('a'.repeat(40)), b('b'.repeat(40), [], []))
    expect(n.lost).toEqual(['속성 heat(POINT·FLOAT)', '정점 그룹 Top'])
  })
})
