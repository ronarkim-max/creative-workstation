/**
 * BLEND-EMBED-01(GitHub #112, 사용자 2026-11-17 08:52) — 앱에 넣은 Blender 실행기(헤드리스 사이드카)와 앱 사이의 **공통 계약**.
 * 세 갈래가 함께 쓴다: 사이드카(묶기·실행·Python 어댑터) · 앱(가져오기·뷰포트·GN 편집·Undo·저장) · 매체 잇기(박 → GN 입력 · 3D 값 → 신스, 세대·지연).
 * - Blender는 `--background --factory-startup --disable-autoexec`로만(첨부 .blend 안 Python 자동 실행 끔) · 사용자 Blender 프로필·설치에 기대지 않음.
 * - 원본 .blend는 읽기만 — 앱이 관리하는 **사본**(작품 폴더)만 바꿈 · 원본 지문(sha256) 기록.
 * - 메시지는 JSON 한 줄씩(줄바꿈 구분) stdin/stdout 또는 127.0.0.1 TCP — 사이드카 갈래가 정하고 이 형식을 지킴.
 */

import type { CurvePoint, KeyRow, RampState, StructEdit } from '../model/blend-struct.ts'
import type { MeshEdit, MeshRead } from '../model/blend-mesh.ts'
import type { BakeReplyBody, BakeRequestBody, RtMeshFields, RtSceneFields, TracksReplyBody, TracksRequestBody } from './blend-rt.ts'
export type * from './blend-rt.ts'

/** 모든 요청에 붙는 세대 — 늦게 온 답이 최신 장면을 덮지 않게(작품 id + 요청 번호) */
export interface Gen { work: string; seq: number }

/** GN 소켓·노드 참조 — 저장·재열기 뒤에도 같은 것을 가리켜야 함(이름 + 그룹 + 안정 id) */
export interface GnRef { object: string; modifier: string; group: string; /** MAT-NODES-01(더하기만): 있으면 그 재질의 셰이더 노드 트리(물체의 수정자가 아님 — modifier는 '') · group = 재질 이름(안쪽 그룹이면 그 이름) */ material?: string }
export interface GnSocketRef { node: string; socket: string; dir: 'in' | 'out'; index: number }

export interface GnSocket { name: string; index: number; dir: 'in' | 'out'; type: string; value?: number | number[] | boolean | string | null; linked: boolean; editable: boolean; /** MAT-NODES-01(더하기만): Blender가 이 노드 설정에서는 쓰지 않아 안 보이는 소켓 */ off?: boolean }
/** MAT-NODES-02(더하기만 — 옛 답에는 없음): 재질 노드의 숫자·참거짓 설정 */
export interface GnNodeProp { kind: 'BOOLEAN' | 'INT' | 'FLOAT'; value: number | boolean; min?: number; max?: number }
export interface GnNode { /** BLEND-ALL-01(더하기만): 노드 설정과 고를 수 있는 값 · 꺼짐 */ settings?: Partial<Record<string, { value: string; choices: string[] }>>; /** MAT-NODES-02(더하기만): 숫자·참거짓 설정(재질 노드) · 색 램프 · 곡선 점과 자르는 상자(없으면 null) */ props?: Partial<Record<string, GnNodeProp>>; ramp?: RampState; curves?: { curves: CurvePoint[][]; clip: [number, number, number, number] | null }; mute?: boolean; operation?: string; clamped?: boolean; name: string; type: string; label: string; location: [number, number]; /** GN-NODES-01(더하기만 — 옛 답에는 없음): 캔버스 절대 자리(Frame 안이어도) — 노드 그래프 배치가 씀 */ at?: [number, number]; inputs: GnSocket[]; outputs: GnSocket[]; group?: string; /** ISOLATE-01: 사람이 넣어 둔 Frame의 이름(라벨) — 원리 이름으로 고를 때 씀 */ frame?: string; /** VIEW3D-05(더하기만 — 옛 답에는 없음): 존 입력 노드면 존 종류와 짝 출력 노드 이름(Blender paired_output) */ zone?: { kind: GnZoneKind; output: string } }
export type GnZoneKind = 'simulation' | 'repeat' | 'foreach'
export interface GnLink { from: GnSocketRef; to: GnSocketRef }
export interface GnGroupInterface { /** I119-B: Blender 소켓 identifier(저장·이름 바꿈에도 같음 — 옛 사이드카 답에는 없음) */ id?: string; name: string; index: number; type: string; dir: 'in' | 'out'; value?: number | number[] | boolean | null; min?: number; max?: number; /** ART-TIDEWELL-01(더하기만): 키프레임이 이 수정자 입력을 쥠 — 고친 값은 프레임이 바뀌면 키 값으로 돌아감 */ animated?: boolean }
export interface GnGroup { name: string; nodes: GnNode[]; links: GnLink[]; interface: GnGroupInterface[]; /** MAT-NODES-01: 재질의 셰이더 노드 트리면 그 재질 이름 · 그 재질을 쓰는 물체들 */ material?: string; users?: string[] }

export type RenderEngine = 'WORKBENCH' | 'EEVEE' | 'CYCLES'
export interface BlendObject { name: string; type: string; modifiers: { name: string; type: string; group?: string; /** I119-B: persistent_uid */ uid?: number; /** BLEND-ALL-01(더하기만) */ on?: boolean; render?: boolean }[]; location: [number, number, number]
  /** BLEND-ALL-01(더하기만 — 옛 답에는 없음): 부모·숨김·재질 칸 · 앱이 더한 기본 도형이면 그 종류 */
  parent?: string | null; hidden?: boolean; hiddenRender?: boolean; materials?: (string | null)[]; added?: string }

/** 읽은 장면(가져오기·#111 근거·구조 보기) */
export interface BlendScene {
  file: { name: string; sha256: string; blenderVersion: string }
  objects: BlendObject[]
  groups: GnGroup[]
  /** MAT-NODES-01(더하기만 — 옛 답에는 없음): 장면 물체가 쓰는 재질마다 실제 셰이더 노드 트리(name = 재질 이름) · 그 안의 노드 그룹(읽기만) · 너무 많아 안 읽은 재질 수 */
  matTrees?: GnGroup[]; matGroups?: GnGroup[]; matSkipped?: number
  /** 실제로 확인한 범위 밖: 없는 이미지·외부 라이브러리·지원 안 하는 소켓 등 — 사람에게 보임 */
  missing: string[]
  unsupported: string[]
  /** PRINCIPLE-MAP-01: 파일이 가리키는 바깥 파일(이름만 — 경로 없음): 이미지·라이브러리·폰트·소리·영상·캐시. 옛 사이드카 답에는 없음 */
  externals?: { kind: 'image' | 'library' | 'font' | 'sample' | 'file'; name: string; found: boolean; packed: boolean }[]
  /** BLEND-ALL-01(더하기만): 장면에 있는 재질·GN 그룹 이름(고르기 칸) */
  materials?: string[]; nodeGroups?: string[]
}

/** 평가된 메시(앱 뷰포트용) — 세계 좌표, 삼각형 */
/** RT-VIEW-01(더하기만 — RtMeshFields): 재질 칸 이름 · 삼각형마다 칸 번호 */
export interface EvaluatedMesh extends RtMeshFields { object: string; positions: Float32Array | number[]; indices: Uint32Array | number[]; normals?: Float32Array | number[]
  /** TRACE-01: 인스턴스로 찍힌 부분이 어느 원본 물체에서 왔는가(삼각형 범위 [from, to)) — 평가가 알려 줄 때만(측정) */
  sources?: { source: string; from: number; to: number }[]
  /** VIEW3D-01(더하기만 — 옛 답에는 없음): 면이 부드러운가 · 첫 재질의 실제 값(approx = 이어진 입력의 기본값) · 물체 변환(blend-orbit.ts ObjXform) */
  smooth?: boolean
  material?: { name: string; color: number[]; metallic: number; roughness: number; alpha: number; transmission?: number; emission?: number[]; approx?: boolean; /** TIDE-ANIM-01: 체적만 있는 재질(안개 상자 — 겉면 없음) */ volume?: boolean }
  xform?: { location: number[]; rotation: number[]; scale: number[]; mode: string; matrix: number[]; basis: number[]; animated?: boolean; parents?: string[] }
  /** PERF-LINK-01(더하기만 — known을 보낸 evaluate의 답에만): 이 물체의 평가된 메시 자료(점·법선·삼각형·부드러움·세계 행렬·인스턴스 출처·재질·변환) 지문 */
  fp?: string }
/** PERF-LINK-01: known으로 보낸 지문과 같은 물체 — 메시를 다시 보내지 않음(앱이 가진 그 물체의 메시가 지금 평가와 같다는 뜻). 재기는 measures에 진짜 평가값으로 옴 */
export interface SameMesh { object: string; fp: string; same: true }
export const isSameMesh = (m: EvaluatedMesh | SameMesh): m is SameMesh => (m as SameMesh).same === true

/** TRACE-01(더하기만 — 옛 요청·답은 그대로): 장면 카메라(세계 행렬 16 · 카메라 공간 그림 틀 네 귀: 오른쪽 위·오른쪽 아래·왼쪽 아래·왼쪽 위) */
export interface BlendCamera { name: string; active: boolean; type: 'PERSP' | 'ORTHO' | string; matrix: number[]; frame: number[][]
  /** RT-VIEW-01(더하기만): 렌즈 mm · 센서 [w, h] mm · 맞춤 · 자르는 거리 [가까이, 멀리] */
  lens?: number; sensor?: number[]; sensorFit?: string; clip?: number[] }
/** 근거 등급 — #111 ref-evidence와 같은 낱말: structure = 구조에서 직접 읽음(확정) · measured = 실제로 평가·꺼 보기로 잼 · estimated = 이름·상관만(추정) */
export type TraceGrade = 'structure' | 'measured' | 'estimated'
export interface ObjectTraceRow { kind: 'data' | 'parent' | 'instance-collection' | 'modifier' | 'modifier-ref' | 'material' | 'animation' | 'driver' | 'instance-source' | 'instanced-by' | 'instance-geometry'
  name: string; grade: TraceGrade; why: string; index?: number; modType?: string; on?: boolean; group?: string; groups?: string[]; nodes?: number; modifier?: string; idType?: string
  objects?: string[]; sharedWith?: string[]; nodeTypes?: string[]; users?: number; count?: number }
export interface ObjectTrace { object: string; type: string; visible: boolean; rows: ObjectTraceRow[]; cameras: BlendCamera[] }
export interface PickReply { hit: boolean; camera: string; object?: string; source?: string; location?: number[]; distance?: number }
export interface AblationEffect { object: string; gone?: boolean; appeared?: boolean; vertsFrom?: number; vertsTo?: number; rms?: number; max?: number; rmsRel?: number }
export interface AblationResult { id: string; kind: 'input-default' | 'node-mute' | 'link-mute'; label: string; nodeType?: string; onPath?: boolean; from?: unknown; to?: unknown
  skipped?: string; changed?: boolean; effects?: AblationEffect[]; measures?: Measure[]; meshes?: EvaluatedMesh[] }
export interface Ablation { ref: GnRef; base: { measures: Measure[]; hash: string }; results: AblationResult[]; restored: boolean; truncated?: boolean }
export type TraceBody =
  | { type: 'trace'; what: 'object'; object: string }
  | { type: 'trace'; what: 'pick'; camera?: string; x: number; y: number }
  | { type: 'trace'; what: 'ablate'; ref: GnRef; measures?: Measure['name'][]; only?: string[]; limit?: number; budgetMs?: number; withMeshes?: boolean }
export type TraceRequest = TraceBody & { id: number; gen: Gen }
export type TraceReply =
  | { id: number; gen: Gen; ok: true; type: 'traced'; what: 'object'; trace: ObjectTrace }
  | { id: number; gen: Gen; ok: true; type: 'traced'; what: 'pick'; pick: PickReply }
  | { id: number; gen: Gen; ok: true; type: 'traced'; what: 'ablate'; ablation: Ablation }

/** 3D에서 실제로 계산한 대표 값 — 음악 파라미터로 보낼 것(예: 평가 메시 면적·물체 위치 y·정점 수) */
export interface Measure { name: 'area' | 'volume' | 'vertex-count' | 'bbox-height' | 'location-x' | 'location-y' | 'location-z'; object: string; value: number }

/** 앱 → 사이드카 편집 명령(Undo는 앱 쪽 명령 기록; 사이드카는 역명령을 받아 적용) */
export type SidecarEdit =
  | { op: 'set-input'; ref: GnRef; node: string; socket: number; value: number | number[] | boolean; /** TXN-GROUP-01: 그 값이 지금 이것일 때만(아니면 code 'conflict') */ expect?: number | number[] | boolean; /** MAT-NODES-01: 출력 소켓의 값(Value·RGB 노드는 값이 출력에 있음) */ out?: true }
  | { op: 'set-interface'; ref: GnRef; input: string; value: number | number[] | boolean; /** TXN-GROUP-01 CAS */ expect?: number | number[] | boolean }
  | { op: 'link'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }
  | { op: 'unlink'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }
  /** MOMENT-01(더하기만): 물체 위치·회전(오일러, 라디안)·크기 — GN 참조 없이 물체 이름으로 */
  | { op: 'set-transform'; object: string; what: 'location' | 'rotation' | 'scale'; value: [number, number, number] }
  /** BLEND-ALL-01(더하기만): 구조 편집 — 정본 integrations/blender_struct_edit.py · 형식 model/blend-struct.ts. 보내기 전에 `invert`로 되돌리기를 받음 */
  | StructEdit
  /** D8-B·C(더하기만): 메시 점·위상 편집 — 정본 integrations/blender_mesh_edit.py · 형식 model/blend-mesh.ts */
  | MeshEdit

/**
 * MOMENT-01(더하기만): 사람이 고칠 수 있는 장면 상태 전체(평문 · 이름순 · 1e-6 반올림) — 사이드카 `state` 답.
 * 물체(위치·회전·크기·부모·숨김·재질·모디파이어 차례와 GN 입력 값)와 GN 모디파이어에서 닿는 노드 트리(노드·꺼짐·연산·입력 값(연결이 들어온 것은 linked)·연결·그룹 입력).
 * 들어가지 않는 것은 notIncluded에 적혀 옴(애니메이션 곡선·드라이버·셰이더 노드·메시 정점 자료 — 메시 결과는 평가 해시가 덮음).
 */
export type StateValue = number | boolean | number[]
export interface StateModifier { name: string; type: string; on: boolean; group?: string; inputs?: Record<string, StateValue>
  /** EXT-EDIT-IN-01(더하기만): 렌더 켜기 · 평문 설정(사이드카 _simple_props — 읽지 못하면 null + 이유) */ render?: boolean; props?: Record<string, unknown> | null; propsWhy?: string }
export interface StateObject { name: string; type: string; parent: string | null; location: number[]; rotation: number[]; scale: number[]; hidden: boolean; hiddenRender: boolean; materials: (string | null)[]; modifiers: StateModifier[]
  /** EXT-EDIT-IN-01(더하기만): 부모 역행렬(16) · 앱이 더한 기본 도형 표 · 메시 점 지문 · 꼭 맞는 기본 도형 · 모양 열쇠 수 */
  parentInverse?: number[]; added?: string; mesh?: { verts: number; faces: number; hash: string }; primitive?: string; shapeKeys?: number }
export interface StateNode { name: string; type: string; mute: boolean; inputs: { index: number; name: string; value: StateValue; linked: boolean }[]; operation?: string; data_type?: string; domain?: string; group?: string
  /** EXT-EDIT-IN-01(더하기만): 자리 · 그 노드의 설정 전부(글) · 설정 종류 · 색 램프 · 곡선 점 · 값/색 노드의 출력 값 */
  location?: [number, number]; settings?: Record<string, string>; settingKinds?: Record<string, string>; ramp?: RampState; curves?: CurvePoint[][]; outputs?: { index: number; value: StateValue }[] }
export interface StateGroup { name: string; nodes: StateNode[]; links: { from: GnSocketRef; to: GnSocketRef; muted: boolean }[]; interface: { name: string; dir: 'in' | 'out'; type: string }[]; /** EXT-EDIT-IN-01: 재질의 셰이더 트리면 그 재질 이름 */ material?: string; noNodes?: boolean }
/** EXT-EDIT-IN-01: 키프레임 곡선 하나(주인 · 속성 경로 · 점 전부) · 드라이버 하나(식) */
export interface StateCurve { owner: 'object' | 'group' | 'material'; name: string; path: string; index: number; keys: KeyRow[]; extrap: string; modifiers?: string[] }
export interface StateDriver { owner: 'object' | 'group' | 'material'; name: string; path: string; index: number; type: string; expr: string; vars: number }
export interface SceneState { frame: number; objects: StateObject[]; groups: StateGroup[]; notIncluded: string[]; /** EXT-EDIT-IN-01(더하기만) */ shaders?: StateGroup[]; animation?: StateCurve[]; drivers?: StateDriver[] }

export type SidecarRequest =
  | { id: number; gen: Gen; type: 'open'; path: string /* 사본 경로 */ }
  | { id: number; gen: Gen; type: 'close' } /* AI-FIRST-SCENE-01: 연 사본을 닫음(빈 장면 · 디스크 파일 그대로) — 답은 done */
  /** PERF-LINK-01(더하기만): known = 앱이 가진 장면의 지문(지난 답의 hash) — 같으면 답이 { same: true, hash }(장면을 다시 안 보냄) */
  | { id: number; gen: Gen; type: 'read'; known?: string }
  | { id: number; gen: Gen; type: 'edit'; edits: SidecarEdit[] }
  /** PERF-LINK-01(더하기만): known = { 물체: 앱이 가진 메시 지문 } — 있으면 답의 meshes에 지문(fp)이 붙고, 같은 물체는 SameMesh로만 옴(빈 {}도 '지문 주세요') */
  | { id: number; gen: Gen; type: 'evaluate'; objects?: string[]; measures?: Measure['name'][]; known?: Record<string, string>; /** RT-VIEW-01: { 물체: 가진 삼각형 지문(topo) } — 같으면 그 물체 답에 indices 없음(topoSame) */ knownTopo?: Record<string, string>; /** RT-VIEW-01: false면 재질·빛·세계 칸을 빼고 · 'b64'면 메시를 base64 바이트로(데스크톱이 저절로 붙이고 형식 배열로 풂) */ rt?: boolean; enc?: 'b64'; /** TIDE-LIGHT-01: 가진 보기 변환 표 키 — 같으면 답 view에 lut 없이 lutKey만 */ knownLut?: string }
  /** RT-VIEW-01: 애니메이션을 프레임마다 실제로 평가한 값(blend-rt.ts) */
  | ({ id: number; gen: Gen } & TracksRequestBody)
  /** RT-VIEW-01: 절차 질감 굽기(Cycles · 같은 열쇠면 다시 쓰기) */
  | ({ id: number; gen: Gen } & BakeRequestBody)
  | { id: number; gen: Gen; type: 'render'; out: string; width: number; height: number; samples?: number; /** BLEND-QUALITY-01: WORKBENCH(Solid 보기)·EEVEE(재질 보기)·CYCLES(최종) */ engine?: RenderEngine; /** 카메라 없는 장면: 앱 고정 시점(중심·반지름) — 사이드카가 같은 시점의 임시 카메라로 그림 */ fit?: { c: number[]; r: number }; /** VIEW3D-01: 앱 자유 시점 — 그 자리의 임시 원근 카메라로(세계 행렬 행 우선 16 · 세로 화각 라디안) */ view?: { matrix: number[]; fov: number; near?: number; far?: number }; /** VIEW3D-01: 세계가 검은 장면의 미리보기에 임시 스튜디오 세계(장면은 그대로) */ studio?: boolean; /** TIDE-ANIM-01: 이 프레임의 장면으로 그림(그린 뒤 지금 프레임은 되돌림 · 장면 모양 그대로) */ frame?: number; /** RT-VIEW-01: false = 이 한 장만 움직임 흐림 끔(약 2배 빠름 · 답 look에 적힘) */ motionBlur?: false }
  | { id: number; gen: Gen; type: 'save'; path: string; /** AI-BLEND-KEEP-01: 새 파일에 떠 둠(열린 파일 그대로) */ copy?: true }
  /** AI-BLEND-KEEP-01: 지금 장면을 새 앱 관리 사본(<sha256>.blend)으로 떠 둠 — 데스크톱(blend-store)이 이름을 정함 · 답은 kept */
  | { id: number; gen: Gen; type: 'save'; snapshot: true }
  /** AI-MCP-01 기록 읽기(화면이 보낼 수 있는 것: status·log·revert) — AI-BLEND-KEEP-01: dirty = 작품 기록에 없는 MCP 고침이 장면에 있음 */
  | { id: number; gen: Gen; type: 'mcp'; action: 'log' }
  /** CM-03: Code Mode run의 Blender 쓰기를 실행 전 장면으로(화면이 보낼 수 있는 revert — 실행 취소 한 칸의 Blender 걸음) */
  | { id: number; gen: Gen; type: 'mcp'; action: 'revert'; entry: number }
  /** CMO-BTX: 채택한 Code Mode run을 run 시작 장면으로(체크포인트 pin — 화면은 채택한 것만, 관리자가 only_kept를 붙임) */
  | { id: number; gen: Gen; type: 'mcp'; action: 'restore'; pin: number }
  | { id: number; gen: Gen; type: 'ping' }
  /** MOMENT-01: 장면 상태 전체(path 없음 = 지금 연 장면 · path = 사람이 Blender 창에서 고친 넘김 사본 등 — 읽기만, 연 장면은 그대로) */
  | { id: number; gen: Gen; type: 'state'; path?: string }
  /** BLEND-ALL-01: 구조 편집의 정확한 되돌리기를 지금 장면에서(장면은 안 바뀜) */
  | { id: number; gen: Gen; type: 'invert'; edits: StructEdit[]; /** EXT-EDIT-IN-01: 편집마다 따로 답(거절은 errors · 최대 256) */ partial?: true }
  /** WORLD-TIME-01: 월드 타임라인 → 장면 프레임(frame_start + 초 × fps) — 보는 자리(편집 아님) */
  | { id: number; gen: Gen; type: 'frame'; seconds: number }
  /** D8-B·C: 물체 하나의 실제 기본 메시(수정자 전) · try = 위상 연산을 버릴 사본에서 미리 시험(장면은 그대로) */
  | { id: number; gen: Gen; type: 'mesh'; object: string; try?: Extract<MeshEdit, { op: 'mesh-op' }>; /** D8-OPS 미리 보기: 버릴 사본의 결과 점·변도 */ geometry?: true }

export type SidecarReply =
  | { id: number; gen: Gen; ok: true; type: 'scene'; scene: BlendScene; /** PERF-LINK-01(더하기만): 읽은 장면의 지문 */ hash?: string; same?: undefined }
  /** PERF-LINK-01: read known이 지금 장면 지문과 같음 — 앱이 가진 장면이 지금 장면 */
  | { id: number; gen: Gen; ok: true; type: 'scene'; same: true; hash: string; scene?: undefined }
  /** PERF-LINK-01: known을 보낸 요청이면 meshes에 SameMesh가 섞일 수 있음(바뀐 물체는 메시 전부) · sent = 메시를 다시 보낸 물체 수 */
  | ({ id: number; gen: Gen; ok: true; type: 'evaluated'; meshes: (EvaluatedMesh | SameMesh)[]; measures: Measure[]; ms: number; cameras?: BlendCamera[]; sent?: number } & RtSceneFields)
  | ({ id: number; gen: Gen; ok: true } & TracksReplyBody)
  | ({ id: number; gen: Gen; ok: true } & BakeReplyBody)
  | { id: number; gen: Gen; ok: true; type: 'done'; note?: string }
  | { id: number; gen: Gen; ok: true; type: 'rendered'; out: string; ms: number; /** 실제로 그린 엔진(EEVEE가 안 되면 CYCLES) */ engine?: string; /** 카메라 이름 · 'temp' = 카메라 없는 장면을 앱 고정 시점 임시 카메라로 */ view?: string | null; gpu?: { backend: string; device: string; renderer: string }; fallback?: string; /** VIEW3D-01: 미리보기 조명(임시 스튜디오 세계)을 썼음 */ studio?: boolean; /** TIDE-ANIM-01: 그린 프레임 */ frame?: number; /** RENDER-GPU-01 */ render_device?: string
    /** RT-VIEW-01 측정: 단계별 ms(frameSet = 그 프레임으로 옮김 · render = 엔진 그리기 + PNG 쓰기 · restore = 지금 프레임으로 되돌림) · 한 장 값을 키우는 장면 설정 */
    timing?: { frameSet?: number; render?: number; restore?: number }; look?: { motionBlur: boolean; mbSteps: number; volumeSamples: number; volumeTile: string; volumeShadows: boolean; raytracing: boolean; shadowLights: number } }
  | { id: number; gen: Gen; ok: true; type: 'state'; state: SceneState; hash: string }
  | { id: number; gen: Gen; ok: true; type: 'kept'; copy: string; sha256: string }
  | { id: number; gen: Gen; ok: true; type: 'mcp'; entries?: unknown[]; hash?: string; dirty?: boolean; /** CM-03 revert 답 */ reverted?: number; expected?: string; /** CMO-BTX restore 답 */ restored?: number; pins?: unknown[] }
  | { id: number; gen: Gen; ok: true; type: 'inverted'; inverses: (StructEdit | null)[]; /** partial일 때: 편집마다 거절 이유(null = 됨) */ errors?: (string | null)[] }
  | ({ id: number; gen: Gen; ok: true; type: 'mesh'; try?: undefined } & MeshRead)
  | { id: number; gen: Gen; ok: true; type: 'mesh'; object: string; try: { ok: true; note: string; counts: [number, number, number]; /** geometry일 때: 결과 로컬 점·변 */ co?: number[]; edges?: number[] } | { ok: false; why: string } }
  | { id: number; gen: Gen; ok: true; type: 'framed'; frame: number; fps: number; start: number; end: number }
  | { id: number; gen: Gen; ok: false; error: string; code: 'not-found' | 'unsupported' | 'bad-request' | 'blender-error' | 'stale' | 'conflict' }

/** 답이 지금 장면의 것인가(늦은 답 버리기) */
export function isCurrent(reply: { gen: Gen }, now: Gen): boolean {
  return reply.gen.work === now.work && reply.gen.seq >= now.seq
}

/** 원본은 그대로·사본만 바꾼다는 것을 기록하는 작품 쪽 칸(저장·재열기) */
export interface BlendAsset {
  /** 작품 안 사본(작품 폴더 기준 상대 경로) */
  copy: string
  /** 원본 이름·지문(경로는 저장하지 않음 — 개인 정보) */
  source: { name: string; sha256: string }
  blenderVersion: string
  /** AI-BLEND-KEEP-01: 이 사본은 AI가 Blender MCP로 고친 장면을 앱이 새로 떠 둔 것 — sha256 = 이 사본의 지문 · from = 그 전 사본 이름(원본 지문은 source 그대로) */
  kept?: { sha256: string; from: string }
}
