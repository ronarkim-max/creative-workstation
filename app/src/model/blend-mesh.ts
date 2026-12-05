/**
 * D8-B·C(승인 명세 docs/working/spec/D1-D9_APPROVED_20261202.html D8 · 사용자 2026-12-03 "명세상 막힌 것은 적용해"): 앱 3D 뷰포트에서 실제 Blender 메시의
 * 점·변·면을 고르고 바꾸는 편집의 작품 쪽 모양. 사이드카 정본은 integrations/blender_mesh_edit.py(bmesh) — Blender를 다시 만들지 않는다.
 *  - 점 옮기기(G·R·S) = `mesh-verts`: 바뀐 점만, 절대 값(로컬). 되돌리기 = 같은 점의 이전 값(사이드카가 읽어 준 float32 그대로 → 비트까지 같음).
 *  - 위상 연산(Extrude·Merge·Subdivide) = `mesh-op`. 되돌리기 = `mesh-restore`(그 메시만의 체크포인트 — 전체 .blend 복제 아님).
 *    결과는 관리 폴더 mesh/<ckpt>.mesh.blend에 한 번 써 두고, 다시 열면 그것을 씀(bmesh 결과 차례가 실행마다 달라서 — 5.3 실측).
 *  - D8-OPS(사용자 승인 12-03 21:52 — 21시 'Bevel만'을 넓힘): 깎기·안쪽 면·거리로/처음/마지막 점으로 합치기 = `mesh-op` + params — 연산 표 하나(blend-mesh-ops.ts)
 *  - 점 번호는 영구 ID가 아님: 편집마다 고른 때의 위상 지문(topo)을 싣고, 위상이 바뀌었으면 사이드카가 거절.
 * 층 규칙: model은 아래층(loop·app을 보지 않음). 사이드카 계약(loop/blend-sidecar.ts)은 이 형식을 가져다 씀.
 */

export type MeshMode = 'vert' | 'edge' | 'face'
export type MeshOpKind = 'extrude' | 'merge' | 'subdivide' | MeshTableKind
export type MeshEdit =
  | { op: 'mesh-verts'; object: string; topo: string; verts: number[]; co: number[] }
  | { op: 'mesh-op'; object: string; topo: string; kind: MeshOpKind; mode: MeshMode; verts: number[]; offset?: [number, number, number]; /** 연산 표의 연산만: 표의 매개변수(빠진 것은 표 기본값) */ params?: MeshParams; ckpt: string }
  | { op: 'mesh-restore'; object: string; ckpt: string }

/** 상한(ASSUMPTION D8-BC-LIMITS): 편집 하나가 실을 점 수 · 앱 편집 모드로 읽는 점 수(넘으면 이유와 함께 Blender 창으로 — D8-A) */
export const MESH_LIMITS = { pick: 20000, verts: 65536 } as const
import { isTableKind, MESH_TABLE_KINDS, tableProblem, type MeshParams, type MeshTableKind } from './blend-mesh-ops.ts'
const MESH_OPS: readonly string[] = ['mesh-verts', 'mesh-op', 'mesh-restore']
export const isMeshEdit = (e: unknown): e is MeshEdit => !!e && typeof e === 'object' && MESH_OPS.includes((e as { op?: string }).op ?? '')

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const topoOk = (t: unknown) => typeof t === 'string' && /^[0-9a-f]{40}$/.test(t)
const ckptOk = (c: unknown) => typeof c === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(c)
const idsOk = (v: unknown): v is number[] => Array.isArray(v) && v.length > 0 && v.length <= MESH_LIMITS.pick && v.every((i) => Number.isInteger(i) && i >= 0 && i < MESH_LIMITS.verts * 16) && new Set(v).size === v.length

/** 모양 검사(그 점·물체가 장면에 정말 있는지는 사이드카가 답함) */
export function meshEditProblem(e: MeshEdit): string | null {
  if (!isText(e.object)) return `${e.op}: object`
  if (e.op === 'mesh-restore') return ckptOk(e.ckpt) ? null : 'mesh-restore: ckpt'
  if (!topoOk(e.topo)) return `${e.op}: topo(고른 때의 위상 지문)`
  if (!idsOk(e.verts)) return `${e.op}: verts(서로 다른 점 번호 1~${MESH_LIMITS.pick}개)`
  if (e.op === 'mesh-verts') return Array.isArray(e.co) && e.co.length === e.verts.length * 3 && e.co.every(isNum) ? null : 'mesh-verts: co(점마다 x·y·z)'
  if (!(['extrude', 'merge', 'subdivide'].includes(e.kind) || isTableKind(e.kind)) || !['vert', 'edge', 'face'].includes(e.mode)) return `mesh-op: kind(extrude·merge·subdivide·${MESH_TABLE_KINDS.join('·')})·mode(vert·edge·face)`
  if (isTableKind(e.kind)) {
    const bad = tableProblem(e.kind, e.mode, e.params, e.verts); if (bad) return `mesh-op ${bad}`
    if (e.offset !== undefined) return `mesh-op ${e.kind}: offset 없음`
  } else if (e.params !== undefined) return 'mesh-op: params는 연산 표의 연산만'
  if (e.offset !== undefined && !(Array.isArray(e.offset) && e.offset.length === 3 && e.offset.every(isNum))) return 'mesh-op: offset[3]'
  if ('meshDir' in e) return 'mesh-op: meshDir는 데스크톱만 정함'
  return ckptOk(e.ckpt) ? null : 'mesh-op: ckpt'
}

/** 되돌리기 짝: 점 = 같은 물체·같은 위상·같은 점들의 값 · 위상 연산 = 같은 체크포인트의 mesh-restore. mesh-restore는 되돌리기로만 */
export function meshInverseProblem(edit: MeshEdit, inverse: unknown): string | null {
  if (!isMeshEdit(inverse)) return '되돌리기가 메시 편집이 아님'
  const bad = meshEditProblem(edit) ?? meshEditProblem(inverse); if (bad) return bad
  if (inverse.object !== edit.object) return '되돌리기가 다른 물체'
  if (edit.op === 'mesh-restore') return 'mesh-restore는 되돌리기로만 씀'
  if (edit.op === 'mesh-verts') return inverse.op === 'mesh-verts' && inverse.topo === edit.topo && inverse.verts.length === edit.verts.length && inverse.verts.every((v, i) => v === edit.verts[i]) ? null : '되돌리기는 같은 점들의 mesh-verts'
  return inverse.op === 'mesh-restore' && inverse.ckpt === edit.ckpt ? null : '되돌리기는 같은 체크포인트의 mesh-restore'
}

/** 사이드카 `mesh` 답(물체 하나의 기본 메시 — 수정자 전) */
export interface MeshRead {
  object: string; unsupported: string[]
  mesh?: string; users?: number; topo?: string; counts?: [number, number, number]
  /** 메시 상태 전체 지문(위상 + 모든 속성 값 + 정점 가중치 — 사이드카 state_fp) */
  fp?: string
  attributes?: [string, string, string][]; groups?: string[]; materials?: (string | null)[]
  /** 세계 행렬(행 우선 16) */
  matrix?: number[]
  /** 로컬 점(x·y·z 차례) · 변(양 끝) · 면 모서리 점(차례대로) · 면마다 모서리 수 — 점이 많으면(MESH_LIMITS.verts 넘음) 없음 */
  co?: number[]; edges?: number[]; faces?: number[]; sizes?: number[]
}

/**
 * 명세 D8 MeshBinding(objectId, meshAssetRef, topologyRevision, attributeBindings, selectionSets) — 사이드카가 읽어 준 것으로 만든다(지어내지 않음).
 * selectionSets = 그 물체의 정점 그룹 이름(Blender가 이름으로 지킴) · 앱의 고르기(번호)는 위상이 바뀌면 다시 고름.
 */
export interface MeshBinding { objectId: string; meshAssetRef: string; topologyRevision: string; attributeBindings: string[]; selectionSets: string[] }
export function meshBinding(r: MeshRead): MeshBinding | null {
  if (!r.mesh || !r.topo) return null
  return { objectId: r.object, meshAssetRef: r.mesh, topologyRevision: r.topo, attributeBindings: (r.attributes ?? []).map((a) => `${a[0]}(${a[1]}·${a[2]})`), selectionSets: [...(r.groups ?? [])] }
}
