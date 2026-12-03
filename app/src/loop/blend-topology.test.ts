import { describe, expect, it } from 'vitest'
import { topologyNote } from './blend-topology.ts'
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
