/**
 * BLEND-ALL-01(사용자 2026-11-18 22:07 "그럼 앞으로는 기본적으로 블렌더를 실행하지 않고 우리 앱 안에 있는 블렌더로 전부 다 하는 걸로 하자"):
 * 내장 Blender 장면의 **구조 편집**(노드 더하기·빼기·끄기·설정 · 수정자 더하기·빼기·켜고 끄기·차례 · 재질 · 앱이 더한 기본 도형 · 숨김 · 부모).
 *
 * - 사이드카 정본: integrations/blender_struct_edit.py — 편집마다 **보내기 전에** 지금 장면에서 정확한 되돌리기를 묻는다(`invert` 요청, 장면은 그대로).
 *   작품 기록(blend.edit)에는 편집 + 그 되돌리기가 한 칸으로 들어간다 → 실행 취소·다시 하기·다시 열기 재생이 모두 정확(값 편집과 같은 규칙).
 * - 한계(정직하게): 그룹 입출력·그룹 노드·영역(Simulation·Repeat·For Each) 노드는 더하거나 빼지 않음 · 목록 밖 수정자는 더하지 않음 ·
 *   사람이 만든 메시 물체는 빼지 않음(정점 자료를 정확히 되살릴 수 없음) · 노드 설정을 바꿔 연결이 끊기면 거절.
 * - 이 파일은 model 층(아래층) — 사이드카 계약(loop/blend-sidecar.ts)과 작품 형식(model/blend.ts)이 같은 형식을 여기서 가져다 쓴다.
 */
import type { GnRef, GnSocketRef } from './blend.ts'

export type StructValue = number | number[] | boolean
/** MAT-NODES-02: 색 램프 전체(사이드카 read_ramp와 같은 모양) — 점 = 자리 0~1 · 선형 RGBA */
export interface RampPoint { pos: number; color: number[] }
export interface RampState { interp: string; mode: string; hue: string; points: RampPoint[] }
/** MAT-NODES-02: 곡선 점(사이드카 read_curves) — h = Blender 손잡이 종류 */
export interface CurvePoint { x: number; y: number; h: string }
export const RAMP_INTERP = ['EASE', 'CARDINAL', 'LINEAR', 'B_SPLINE', 'CONSTANT'] as const
export const RAMP_MODE = ['RGB', 'HSV', 'HSL'] as const
export const RAMP_HUE = ['NEAR', 'FAR', 'CW', 'CCW'] as const
export const CURVE_HANDLES = ['AUTO', 'AUTO_CLAMPED', 'VECTOR'] as const
export const MAX_RAMP = 32, MAX_CURVE = 64
export type StructEdit =
  | { op: 'node-add'; ref: GnRef; type: string; name: string; location?: [number, number]; settings?: Record<string, string>; inputs?: { index: number; value: StructValue }[]; /** MAT-NODES-01: 출력 소켓에 든 값(Value·RGB 노드) */ outputs?: { index: number; value: StructValue }[]; links?: { from: GnSocketRef; to: GnSocketRef }[]; mute?: boolean }
  | { op: 'node-remove'; ref: GnRef; node: string }
  | { op: 'node-mute'; ref: GnRef; node: string; mute: boolean }
  | { op: 'node-setting'; ref: GnRef; node: string; /** GN: operation·data_type·domain · 재질 노드: 그 노드의 고르는 설정 이름(사이드카가 읽어 준 것) */ prop: string; value: string }
  /** MAT-NODES-02: 재질 노드의 숫자·참거짓 설정(예: Mix clamp_factor) — 사이드카가 읽어 준 이름만 */
  | { op: 'node-prop'; ref: GnRef; node: string; prop: string; value: number | boolean }
  /** MAT-NODES-02: 색 램프를 통째로(점 더하기·빼기·옮기기·색·보간 모두 이 하나) — 되돌리기 = 그 전 램프 통째 */
  | { op: 'ramp-set'; ref: GnRef; node: string; ramp: RampState }
  /** MAT-NODES-02: 곡선 노드의 점을 곡선마다 통째로 — 되돌리기 = 그 전 점 전부 */
  | { op: 'curve-set'; ref: GnRef; node: string; curves: CurvePoint[][] }
  | { op: 'mod-add'; object: string; type: string; name: string; index?: number; props?: Record<string, unknown>; group?: string; inputs?: Record<string, StructValue>; viewport?: boolean; render?: boolean }
  | { op: 'mod-remove'; object: string; modifier: string }
  | { op: 'mod-on'; object: string; modifier: string; viewport: boolean; render: boolean }
  | { op: 'mod-move'; object: string; modifier: string; index: number }
  | { op: 'set-material'; object: string; slot: number; material: string | null }
  | { op: 'obj-add'; kind: ObjKind; name: string; location?: [number, number, number]; rotation?: [number, number, number]; scale?: [number, number, number] }
  | { op: 'obj-remove'; object: string }
  | { op: 'set-hidden'; object: string; viewport: boolean; render: boolean }
  | { op: 'set-parent'; object: string; parent: string | null; parentInverse?: number[]; basis?: { location: number[]; rotation: number[]; scale: number[] } }
  /** EXT-EDIT-IN-01: 노드 자리(캔버스) — 되돌리기 = 그 전 자리 */
  | { op: 'node-move'; ref: GnRef; node: string; location: [number, number] }
  /** EXT-EDIT-IN-01: 수정자의 평문 설정 여럿(예: SUBSURF levels · ARRAY count) — 되돌리기 = 그 설정들의 그 전 값 */
  | { op: 'mod-set'; object: string; modifier: string; props: Record<string, unknown> }
  /** EXT-EDIT-IN-01: 키프레임 곡선 하나를 통째로(keys null = 곡선 없앰) — 되돌리기 = 그 전 곡선 통째 또는 null */
  | { op: 'fcurve-set'; owner: AnimOwner; path: string; index: number; keys: KeyRow[] | null; extrap?: 'CONSTANT' | 'LINEAR' }

export const STRUCT_OPS = ['node-add', 'node-remove', 'node-mute', 'node-setting', 'node-prop', 'ramp-set', 'curve-set', 'mod-add', 'mod-remove', 'mod-on', 'mod-move', 'set-material', 'obj-add', 'obj-remove', 'set-hidden', 'set-parent', 'mod-set', 'fcurve-set', 'node-move'] as const
/** EXT-EDIT-IN-01: 키프레임 곡선의 주인(물체 · GN 그룹 · 재질의 노드 트리) — 하나만 */
export type AnimOwner = { object: string } | { group: string } | { material: string }
/** EXT-EDIT-IN-01: 키프레임 한 점 = [프레임, 값, 보간, easing, 왼손잡이 종류, 오른손잡이 종류, 왼손 x, 왼손 y, 오른손 x, 오른손 y](사이드카 read_keys) */
export type KeyRow = [number, number, string, string, string, string, number, number, number, number]
export const KEY_INTERP = ['CONSTANT', 'LINEAR', 'BEZIER', 'SINE', 'QUAD', 'CUBIC', 'QUART', 'QUINT', 'EXPO', 'CIRC', 'BACK', 'BOUNCE', 'ELASTIC'] as const
const KEY_EASING = ['AUTO', 'EASE_IN', 'EASE_OUT', 'EASE_IN_OUT'], KEY_HANDLES = ['FREE', 'ALIGNED', 'VECTOR', 'AUTO', 'AUTO_CLAMPED']
export const MAX_KEYS = 4096
export const OBJ_KINDS = ['cube', 'uv-sphere', 'ico-sphere', 'plane', 'cylinder', 'cone', 'empty'] as const
export type ObjKind = typeof OBJ_KINDS[number]
export const OBJ_KIND_LABEL: Record<ObjKind, string> = { cube: '정육면체', 'uv-sphere': '구', 'ico-sphere': '다면체 구', plane: '평면', cylinder: '원기둥', cone: '원뿔', empty: '빈 물체' }
/** 사이드카 MOD_TYPES와 같은 목록 — 더할 수 있는 수정자(화면 고르기 칸) */
export const MOD_KINDS: { type: string; label: string }[] = [
  { type: 'SUBSURF', label: '표면 나누기(Subdivision)' }, { type: 'BEVEL', label: '모서리 깎기(Bevel)' }, { type: 'ARRAY', label: '배열(Array)' },
  { type: 'SOLIDIFY', label: '두께(Solidify)' }, { type: 'DISPLACE', label: '밀어내기(Displace)' }, { type: 'SMOOTH', label: '매끄럽게(Smooth)' },
  { type: 'MIRROR', label: '거울(Mirror)' }, { type: 'DECIMATE', label: '면 줄이기(Decimate)' }, { type: 'WIREFRAME', label: '철사(Wireframe)' },
  { type: 'TRIANGULATE', label: '삼각형으로(Triangulate)' }, { type: 'SIMPLE_DEFORM', label: '비틀기·휘기(Simple Deform)' }, { type: 'CAST', label: '공 모양으로(Cast)' },
  { type: 'WAVE', label: '물결(Wave)' }, { type: 'REMESH', label: '다시 짜기(Remesh)' }, { type: 'NODES', label: 'Geometry Nodes' },
]
/** 더할 수 있는 노드(화면 고르기 칸 — 사이드카는 접두어 규칙으로 더 넓게 받지만 자주 쓰는 것만 목록으로) */
export const NODE_KINDS: { type: string; label: string }[] = [
  { type: 'ShaderNodeMath', label: '수학(Math)' }, { type: 'ShaderNodeVectorMath', label: '벡터 수학' }, { type: 'ShaderNodeMapRange', label: '범위 바꾸기(Map Range)' },
  { type: 'ShaderNodeClamp', label: '가두기(Clamp)' }, { type: 'ShaderNodeValue', label: '값(Value)' }, { type: 'ShaderNodeCombineXYZ', label: 'XYZ 합치기' },
  { type: 'ShaderNodeSeparateXYZ', label: 'XYZ 나누기' }, { type: 'FunctionNodeRandomValue', label: '무작위 값' }, { type: 'GeometryNodeInputPosition', label: '위치(Position)' },
  { type: 'GeometryNodeInputNormal', label: '법선(Normal)' }, { type: 'GeometryNodeInputSceneTime', label: '장면 시간' }, { type: 'GeometryNodeSetPosition', label: '위치 정하기(Set Position)' },
  { type: 'GeometryNodeTransform', label: '변환(Transform)' }, { type: 'GeometryNodeJoinGeometry', label: '합치기(Join)' }, { type: 'GeometryNodeSubdivisionSurface', label: '표면 나누기' },
  { type: 'GeometryNodeMeshCube', label: '정육면체 메시' }, { type: 'GeometryNodeMeshUVSphere', label: '구 메시' }, { type: 'GeometryNodeMeshCone', label: '원뿔 메시' },
  { type: 'GeometryNodeDistributePointsOnFaces', label: '면에 점 뿌리기' }, { type: 'GeometryNodeInstanceOnPoints', label: '점에 복제(Instance)' }, { type: 'GeometryNodeRealizeInstances', label: '복제 실체화' },
]
const NODE_PREFIXES = ['GeometryNode', 'FunctionNode', 'ShaderNodeMath', 'ShaderNodeVectorMath', 'ShaderNodeMapRange', 'ShaderNodeClamp', 'ShaderNodeValue', 'ShaderNodeCombineXYZ', 'ShaderNodeSeparateXYZ', 'ShaderNodeMix', 'ShaderNodeFloatCurve', 'NodeReroute']
const NODE_REFUSED = ['GeometryNodeGroup', 'GeometryNodeSimulationInput', 'GeometryNodeSimulationOutput', 'GeometryNodeRepeatInput', 'GeometryNodeRepeatOutput', 'GeometryNodeForeachGeometryElementInput', 'GeometryNodeForeachGeometryElementOutput', 'GeometryNodeBake', 'GeometryNodeMenuSwitch', 'GeometryNodeCaptureAttribute']
/** 이 노드 종류를 더하거나 뺄 수 있나(사이드카와 같은 규칙 — 화면이 미리 막음) */
/** MAT-NODES-01: 재질(셰이더) 노드 트리 — ShaderNode 전부에서, 값만으로 되살릴 수 없는 것(이미지·색 램프·곡선·스크립트·안쪽 그룹)을 뺀 것(사이드카 SHADER_REFUSED와 같은 목록) */
const SHADER_REFUSED = ['ShaderNodeGroup', 'ShaderNodeCustomGroup', 'ShaderNodeTexImage', 'ShaderNodeTexEnvironment', 'ShaderNodeValToRGB', 'ShaderNodeRGBCurve', 'ShaderNodeVectorCurve', 'ShaderNodeFloatCurve', 'ShaderNodeScript', 'ShaderNodeTexIES', 'ShaderNodeTexPointDensity', 'ShaderNodeOutputAOV', 'ShaderNodeAttribute']
/** 재질 그래프의 '노드 더하기' 고르기 칸(자주 쓰는 것 — 사이드카는 위 규칙으로 더 넓게 받음) */
export const SHADER_KINDS: { type: string; label: string }[] = [
  { type: 'ShaderNodeBsdfPrincipled', label: 'Principled BSDF' }, { type: 'ShaderNodeEmission', label: '빛 내기(Emission)' }, { type: 'ShaderNodeBsdfDiffuse', label: 'Diffuse BSDF' },
  { type: 'ShaderNodeBsdfGlossy', label: 'Glossy BSDF' }, { type: 'ShaderNodeBsdfGlass', label: '유리(Glass BSDF)' }, { type: 'ShaderNodeBsdfTransparent', label: '투명(Transparent)' },
  { type: 'ShaderNodeMixShader', label: '셰이더 섞기(Mix Shader)' }, { type: 'ShaderNodeAddShader', label: '셰이더 더하기(Add Shader)' }, { type: 'ShaderNodeRGB', label: '색(RGB)' },
  { type: 'ShaderNodeValue', label: '값(Value)' }, { type: 'ShaderNodeMix', label: '섞기(Mix)' }, { type: 'ShaderNodeMath', label: '수학(Math)' }, { type: 'ShaderNodeInvert', label: '뒤집기(Invert)' },
  { type: 'ShaderNodeHueSaturation', label: '색조·채도(Hue/Saturation)' }, { type: 'ShaderNodeBrightContrast', label: '밝기·대비' }, { type: 'ShaderNodeTexNoise', label: '노이즈 무늬(Noise)' },
  { type: 'ShaderNodeTexVoronoi', label: '보로노이 무늬(Voronoi)' }, { type: 'ShaderNodeTexChecker', label: '체크 무늬(Checker)' }, { type: 'ShaderNodeTexGradient', label: '그라디언트 무늬' },
  { type: 'ShaderNodeTexCoord', label: '무늬 좌표(Texture Coordinate)' }, { type: 'ShaderNodeMapping', label: '매핑(Mapping)' }, { type: 'ShaderNodeFresnel', label: '프레넬(Fresnel)' },
  { type: 'ShaderNodeLayerWeight', label: 'Layer Weight' }, { type: 'ShaderNodeBump', label: '요철(Bump)' }, { type: 'ShaderNodeSeparateXYZ', label: 'XYZ 나누기' }, { type: 'ShaderNodeCombineXYZ', label: 'XYZ 합치기' },
]
/** 이 노드 종류를 더하거나 뺄 수 있나(사이드카와 같은 규칙 — 화면이 미리 막음). material = 재질 노드 트리 */
export const nodeAddable = (type: string, material = false) => material ? (type.startsWith('ShaderNode') || type === 'NodeReroute') && !SHADER_REFUSED.includes(type) : NODE_PREFIXES.some((p) => type.startsWith(p)) && !NODE_REFUSED.includes(type)

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isText = (v: unknown, max = 128): v is string => typeof v === 'string' && v.length > 0 && v.length <= max
const vec = (v: unknown, n: number) => Array.isArray(v) && v.length === n && v.every(isNum)
const isMat = (r: GnRef) => r.material !== undefined
const refOk = (r: unknown) => !!r && typeof r === 'object' && isText((r as GnRef).object) && isText((r as GnRef).group) && (isMat(r as GnRef) ? isText((r as GnRef).material) && (r as GnRef).modifier === '' : isText((r as GnRef).modifier))
const valueOk = (v: unknown) => typeof v === 'boolean' || isNum(v) || (Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every(isNum))
const sockOk = (s: unknown) => !!s && typeof s === 'object' && isText((s as GnSocketRef).node) && typeof (s as GnSocketRef).socket === 'string' && Number.isInteger((s as GnSocketRef).index)
const rampOk = (r: unknown): r is RampState => { const x = r as RampState
  return !!x && typeof x === 'object' && (RAMP_INTERP as readonly string[]).includes(x.interp) && (RAMP_MODE as readonly string[]).includes(x.mode) && (RAMP_HUE as readonly string[]).includes(x.hue)
    && Array.isArray(x.points) && x.points.length >= 1 && x.points.length <= MAX_RAMP && x.points.every((p) => !!p && isNum(p.pos) && p.pos >= 0 && p.pos <= 1 && vec(p.color, 4)) }
const curvesOk = (c: unknown): c is CurvePoint[][] => Array.isArray(c) && c.length >= 1 && c.length <= 4
  && c.every((k) => Array.isArray(k) && k.length >= 2 && k.length <= MAX_CURVE && k.every((p: CurvePoint) => !!p && isNum(p.x) && isNum(p.y) && (CURVE_HANDLES as readonly string[]).includes(p.h)))
const ownerOk = (o: unknown) => !!o && typeof o === 'object' && Object.keys(o).length === 1 && ['object', 'group', 'material'].includes(Object.keys(o)[0]!) && isText(Object.values(o)[0])
const keyOk = (k: unknown) => Array.isArray(k) && k.length === 10 && isNum(k[0]) && isNum(k[1]) && (KEY_INTERP as readonly unknown[]).includes(k[2]) && KEY_EASING.includes(k[3]) && KEY_HANDLES.includes(k[4]) && KEY_HANDLES.includes(k[5]) && k.slice(6).every(isNum)
const isStruct = (op: unknown): op is StructEdit['op'] => (STRUCT_OPS as readonly unknown[]).includes(op)
export const isStructEdit = (e: unknown): e is StructEdit => !!e && typeof e === 'object' && isStruct((e as { op?: unknown }).op)

/** 모양 검사(그 노드·수정자·물체가 장면에 정말 있는지는 사이드카가 답함) */
export function structProblem(e: StructEdit): string | null {
  switch (e.op) {
    case 'node-add': return refOk(e.ref) && nodeAddable(e.type, isMat(e.ref)) && isText(e.name) && (e.location === undefined || vec(e.location, 2)) && [...(e.inputs ?? []), ...(e.outputs ?? [])].every((i) => Number.isInteger(i?.index) && valueOk(i.value)) && (e.outputs === undefined || isMat(e.ref)) && (e.links ?? []).every((l) => sockOk(l?.from) && sockOk(l?.to)) && (e.settings === undefined || Object.values(e.settings).every((v) => isText(v, 64))) ? null : 'node-add: ref·더할 수 있는 종류·이름'
    case 'node-remove': return refOk(e.ref) && isText(e.node) ? null : 'node-remove: ref·node'
    case 'node-mute': return refOk(e.ref) && isText(e.node) && typeof e.mute === 'boolean' ? null : 'node-mute: ref·node·mute'
    case 'node-setting': return refOk(e.ref) && isText(e.node) && (isMat(e.ref) ? isText(e.prop, 64) && /^[a-z][a-z0-9_]*$/.test(e.prop) : ['operation', 'data_type', 'domain'].includes(e.prop)) && isText(e.value, 64) ? null : 'node-setting: ref·node·prop·value'
    case 'node-prop': return refOk(e.ref) && isMat(e.ref) && isText(e.node) && isText(e.prop, 64) && /^[a-z][a-z0-9_]*$/.test(e.prop) && (typeof e.value === 'boolean' || isNum(e.value)) ? null : 'node-prop: 재질 ref·node·prop·value(숫자 또는 참/거짓)'
    case 'ramp-set': return refOk(e.ref) && isText(e.node) && rampOk(e.ramp) ? null : `ramp-set: ref·node·ramp(보간·점 1~${MAX_RAMP}개 · 자리 0~1 · 색 넷)`
    case 'curve-set': return refOk(e.ref) && isText(e.node) && curvesOk(e.curves) ? null : `curve-set: ref·node·curves(곡선마다 점 2~${MAX_CURVE}개)`
    case 'mod-add': return isText(e.object) && MOD_KINDS.some((m) => m.type === e.type) && isText(e.name) && (e.type !== 'NODES' || isText(e.group)) ? null : 'mod-add: object·더할 수 있는 종류·이름(GN이면 그룹)'
    case 'mod-remove': return isText(e.object) && isText(e.modifier) ? null : 'mod-remove: object·modifier'
    case 'mod-on': return isText(e.object) && isText(e.modifier) && typeof e.viewport === 'boolean' && typeof e.render === 'boolean' ? null : 'mod-on: object·modifier·viewport·render'
    case 'mod-move': return isText(e.object) && isText(e.modifier) && Number.isInteger(e.index) && e.index >= 0 ? null : 'mod-move: object·modifier·index'
    case 'set-material': return isText(e.object) && Number.isInteger(e.slot) && e.slot >= 0 && (e.material === null || isText(e.material)) ? null : 'set-material: object·slot·material'
    case 'obj-add': return (OBJ_KINDS as readonly string[]).includes(e.kind) && isText(e.name) && [e.location, e.rotation, e.scale].every((v) => v === undefined || vec(v, 3)) ? null : 'obj-add: kind·name'
    case 'obj-remove': return isText(e.object) ? null : 'obj-remove: object'
    case 'set-hidden': return isText(e.object) && typeof e.viewport === 'boolean' && typeof e.render === 'boolean' ? null : 'set-hidden: object·viewport·render'
    case 'set-parent': return isText(e.object) && (e.parent === null || isText(e.parent)) && (e.parentInverse === undefined || vec(e.parentInverse, 16)) && (e.basis === undefined || (vec(e.basis.location, 3) && vec(e.basis.rotation, 3) && vec(e.basis.scale, 3))) ? null : 'set-parent: object·parent'
    case 'node-move': return refOk(e.ref) && isText(e.node) && vec(e.location, 2) ? null : 'node-move: ref·node·location[2]'
    case 'mod-set': return isText(e.object) && isText(e.modifier) && !!e.props && typeof e.props === 'object' && !Array.isArray(e.props) && Object.keys(e.props).length >= 1 && Object.keys(e.props).length <= 64 ? null : 'mod-set: object·modifier·props(1~64)'
    case 'fcurve-set': return ownerOk(e.owner) && isText(e.path, 256) && Number.isInteger(e.index) && e.index >= 0 && e.index < 64 && (e.extrap === undefined || e.extrap === 'CONSTANT' || e.extrap === 'LINEAR')
      && (e.keys === null || (Array.isArray(e.keys) && e.keys.length >= 1 && e.keys.length <= MAX_KEYS && e.keys.every(keyOk))) ? null : 'fcurve-set: owner·path·index·keys(점 1~4096 또는 null)'
  }
}

/** 되돌리는 짝이 맞는 종류·같은 대상인가(내용은 사이드카가 지금 장면에서 만든 것) */
const PAIR: Record<StructEdit['op'], StructEdit['op']> = { 'node-add': 'node-remove', 'node-remove': 'node-add', 'node-mute': 'node-mute', 'node-setting': 'node-setting', 'node-prop': 'node-prop', 'ramp-set': 'ramp-set', 'curve-set': 'curve-set', 'mod-add': 'mod-remove', 'mod-remove': 'mod-add', 'mod-on': 'mod-on', 'mod-move': 'mod-move', 'set-material': 'set-material', 'obj-add': 'obj-remove', 'obj-remove': 'obj-add', 'set-hidden': 'set-hidden', 'set-parent': 'set-parent', 'mod-set': 'mod-set', 'fcurve-set': 'fcurve-set', 'node-move': 'node-move' }
const target = (e: StructEdit): string => {
  switch (e.op) {
    case 'node-add': return `${e.ref.material !== undefined ? `재질 ${e.ref.material}` : e.ref.object}/${e.ref.group}/${e.name}`
    case 'node-remove': case 'node-mute': case 'node-move': return `${e.ref.material !== undefined ? `재질 ${e.ref.material}` : e.ref.object}/${e.ref.group}/${e.node}`
    case 'node-setting': case 'node-prop': return `${e.ref.material !== undefined ? `재질 ${e.ref.material}` : e.ref.object}/${e.ref.group}/${e.node}/${e.prop}`
    case 'ramp-set': return `${e.ref.material !== undefined ? `재질 ${e.ref.material}` : e.ref.object}/${e.ref.group}/${e.node}/램프`
    case 'curve-set': return `${e.ref.material !== undefined ? `재질 ${e.ref.material}` : e.ref.object}/${e.ref.group}/${e.node}/곡선`
    case 'mod-add': return `${e.object}/${e.name}`
    case 'mod-remove': case 'mod-on': case 'mod-move': return `${e.object}/${e.modifier}`
    case 'set-material': return `${e.object}/${e.slot}`
    case 'obj-add': return e.name
    case 'obj-remove': case 'set-hidden': case 'set-parent': return e.object
    case 'mod-set': return `${e.object}/${e.modifier}/설정`
    case 'fcurve-set': return `${Object.entries(e.owner)[0]!.join(' ')}/${e.path}[${e.index}]`
  }
}
export function structInverseProblem(edit: StructEdit, inverse: unknown): string | null {
  if (!isStructEdit(inverse)) return '되돌리기가 구조 편집이 아님'
  const bad = structProblem(inverse); if (bad) return `되돌리기: ${bad}`
  if (inverse.op !== PAIR[edit.op]) return `되돌리기는 ${PAIR[edit.op]}`
  return target(inverse) === target(edit) ? null : '되돌리기가 다른 대상을 가리킴'
}
