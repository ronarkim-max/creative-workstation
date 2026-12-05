/** D8-B·C 작품 쪽: 메시 편집의 모양·되돌리는 짝·한 칸 실행 취소. 등급: unit(진짜 Blender 아님 — 진짜 bmesh는 integrations/tests/test_blender_mesh_edit.py). */
import { describe, expect, it } from 'vitest'
import { blendSceneNode, editProblem, inverseProblem, syncPlan, type BlendAsset, type SidecarEdit } from './blend.ts'
import { meshBinding, type MeshEdit } from './blend-mesh.ts'
import { createDocumentStore } from './history.ts'
import { createSeedProject } from './seed.ts'
import { parseProject, serializeProject } from './format.ts'

const T = 'a'.repeat(40)
const asset: BlendAsset = { copy: 'blend/tree-1234.blend', source: { name: 'tree.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.3.0' }
const mv = (co: number[]): MeshEdit => ({ op: 'mesh-verts', object: 'Tree', topo: T, verts: [0, 3], co })
const ext: MeshEdit = { op: 'mesh-op', object: 'Tree', topo: T, kind: 'extrude', mode: 'face', verts: [0, 1, 2, 3], offset: [0, 0, 0.5], ckpt: 'ck-1' }
const res: MeshEdit = { op: 'mesh-restore', object: 'Tree', ckpt: 'ck-1' }

describe('D8-B·C 메시 편집 모양', () => {
  it('점 편집: 점마다 x·y·z · 되돌리기 = 같은 위상·같은 점의 mesh-verts', () => {
    expect(editProblem(mv([1, 2, 3, 4, 5, 6]))).toBeNull()
    expect(editProblem(mv([1, 2, 3]))).not.toBeNull()
    expect(editProblem({ ...mv([1, 2, 3, 4, 5, 6]), verts: [0, 0] })).not.toBeNull() // 같은 점 두 번
    expect(editProblem({ ...mv([1, 2, 3, 4, 5, 6]), topo: 'x' })).not.toBeNull() // 위상 지문 없음 = 번호 뜻을 못 지킴
    expect(inverseProblem(mv([1, 2, 3, 4, 5, 6]) as SidecarEdit, mv([0, 0, 0, 0, 0, 0]) as SidecarEdit)).toBeNull()
    expect(inverseProblem(mv([1, 2, 3, 4, 5, 6]) as SidecarEdit, { ...mv([0, 0, 0, 0, 0, 0]), verts: [0, 4] } as SidecarEdit)).not.toBeNull()
    expect(inverseProblem(mv([1, 2, 3, 4, 5, 6]) as SidecarEdit, { op: 'set-transform', object: 'Tree', what: 'location', value: [0, 0, 0] })).not.toBeNull()
  })
  it('위상 연산: 되돌리기 = 같은 체크포인트의 mesh-restore · mesh-restore는 앞 편집으로 못 씀 · meshDir은 화면이 못 정함', () => {
    expect(editProblem(ext)).toBeNull()
    expect(inverseProblem(ext as SidecarEdit, res as SidecarEdit)).toBeNull()
    expect(inverseProblem(ext as SidecarEdit, { ...res, ckpt: 'ck-2' } as SidecarEdit)).not.toBeNull()
    expect(inverseProblem(res as SidecarEdit, res as SidecarEdit)).not.toBeNull()
    expect(editProblem({ ...ext, kind: 'bevel' } as unknown as SidecarEdit)).not.toBeNull() // 모르는 연산 = 거절(근사 없음)
    expect(editProblem({ ...ext, meshDir: '/tmp' } as unknown as SidecarEdit)).not.toBeNull()
    expect(editProblem({ ...ext, ckpt: '../x' } as SidecarEdit)).not.toBeNull()
  })
  it('D8-OPS 표 연산(깎기·안쪽 면·합치기): params는 표대로(범위 밖·모르는 이름·면 모드 깎기 거절) · 다른 연산에는 params 없음 · 되돌리기 = 같은 체크포인트', () => {
    const bev: MeshEdit = { op: 'mesh-op', object: 'Tree', topo: T, kind: 'bevel', mode: 'edge', verts: [0, 1], params: { width: 0.1, segments: 2 }, ckpt: 'ck-b' }
    expect(editProblem(bev)).toBeNull()
    expect(editProblem({ ...bev, mode: 'vert', verts: [0] } as MeshEdit)).toBeNull()
    expect(editProblem({ ...bev, params: undefined } as MeshEdit)).toBeNull() // 빠지면 표 기본값
    expect(editProblem({ op: 'mesh-op', object: 'Tree', topo: T, kind: 'inset', mode: 'face', verts: [0, 1, 2, 3], params: { thickness: 0.1 }, ckpt: 'ck-i' })).toBeNull()
    expect(editProblem({ op: 'mesh-op', object: 'Tree', topo: T, kind: 'merge-last', mode: 'vert', verts: [3, 1], params: { at: 1 }, ckpt: 'ck-l' })).toBeNull()
    expect(inverseProblem(bev as SidecarEdit, { op: 'mesh-restore', object: 'Tree', ckpt: 'ck-b' })).toBeNull()
    for (const bad of [{ params: { width: 0 } }, { params: { width: -1 } }, { params: { width: Number.NaN } }, { params: { segments: 0 } }, { params: { segments: 65 } }, { params: { segments: 1.5 } }, { params: { nope: 1 } }, { mode: 'face' }, { offset: [0, 0, 1] }, { kind: 'knife' }])
      expect(editProblem({ ...bev, ...bad } as unknown as SidecarEdit), JSON.stringify(bad)).not.toBeNull()
    expect(editProblem({ ...ext, params: { width: 0.1 } } as unknown as SidecarEdit)).not.toBeNull()
  })
  it('편집 확정 = 작품 명령 한 칸 · 실행 취소 한 번 = 그 편집의 되돌리기만 사이드카로 · 저장·열기에도 기록 그대로', () => {
    const store = createDocumentStore(createSeedProject())
    const node = blendSceneNode('node-blend-m', asset, [], ['Tree'])
    expect(store.dispatch({ id: 'add', label: 'add', origin: 'user', ops: [{ type: 'node.add', args: { node, position: { x: 0, y: 0 } } }] }).ok).toBe(true)
    const a = { edit: mv([1, 2, 3, 4, 5, 6]) as SidecarEdit, inverse: mv([0, 0, 0, 0, 0, 0]) as SidecarEdit }, b = { edit: ext as SidecarEdit, inverse: res as SidecarEdit }
    expect(store.dispatch({ id: 'e1', label: '메시 옮기기', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: 'node-blend-m', ...a } }] }).ok).toBe(true)
    expect(store.dispatch({ id: 'e2', label: '메시 밀어내기', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: 'node-blend-m', ...b } }] }).ok).toBe(true)
    const edits = () => store.getSnapshot().document.composition.nodes['node-blend-m']!.blend!.edits
    expect(edits()).toHaveLength(2)
    const sent = structuredClone(edits())
    store.undo()
    expect(edits()).toHaveLength(1)
    expect(syncPlan(sent, edits())).toEqual({ kind: 'apply', edits: [res] }) // 한 칸 = 체크포인트로
    store.undo()
    expect(syncPlan(sent.slice(0, 1), edits())).toEqual({ kind: 'apply', edits: [mv([0, 0, 0, 0, 0, 0])] }) // 한 칸 = 이전 값
    store.redo(); store.redo()
    const back = parseProject(serializeProject(store.getSnapshot().document))
    expect(back.ok && back.document.composition.nodes['node-blend-m']!.blend!.edits).toEqual(sent)
    // mesh-restore를 앞 편집으로 넣으려 하면 명령이 거절(기록에 안 들어감)
    expect(store.dispatch({ id: 'bad', label: 'x', origin: 'user', ops: [{ type: 'blend.edit', args: { nodeId: 'node-blend-m', edit: res as SidecarEdit, inverse: res as SidecarEdit } }] }).ok).toBe(false)
  })
  it('MeshBinding = 사이드카가 읽어 준 것(물체·메시 이름·위상·속성·정점 그룹) — 모르면 null', () => {
    expect(meshBinding({ object: 'Tree', unsupported: [], mesh: 'TreeMesh', topo: T, attributes: [['heat', 'POINT', 'FLOAT']], groups: ['Top'] })).toEqual({ objectId: 'Tree', meshAssetRef: 'TreeMesh', topologyRevision: T, attributeBindings: ['heat(POINT·FLOAT)'], selectionSets: ['Top'] })
    expect(meshBinding({ object: 'Tree', unsupported: ['x'] })).toBeNull()
  })
})
