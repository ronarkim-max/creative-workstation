/**
 * BLEND-EMBED-01(GitHub #112, 사용자 2026-11-17 08:52) — 앱에 넣은 Blender 실행기(헤드리스 사이드카)와 앱 사이의 **공통 계약**.
 * 세 갈래가 함께 쓴다: 사이드카(묶기·실행·Python 어댑터) · 앱(가져오기·뷰포트·GN 편집·Undo·저장) · 매체 잇기(박 → GN 입력 · 3D 값 → 신스, 세대·지연).
 * - Blender는 `--background --factory-startup --disable-autoexec`로만(첨부 .blend 안 Python 자동 실행 끔) · 사용자 Blender 프로필·설치에 기대지 않음.
 * - 원본 .blend는 읽기만 — 앱이 관리하는 **사본**(작품 폴더)만 바꿈 · 원본 지문(sha256) 기록.
 * - 메시지는 JSON 한 줄씩(줄바꿈 구분) stdin/stdout 또는 127.0.0.1 TCP — 사이드카 갈래가 정하고 이 형식을 지킴.
 */

/** 모든 요청에 붙는 세대 — 늦게 온 답이 최신 장면을 덮지 않게(작품 id + 요청 번호) */
export interface Gen { work: string; seq: number }

/** GN 소켓·노드 참조 — 저장·재열기 뒤에도 같은 것을 가리켜야 함(이름 + 그룹 + 안정 id) */
export interface GnRef { object: string; modifier: string; group: string }
export interface GnSocketRef { node: string; socket: string; dir: 'in' | 'out'; index: number }

export interface GnSocket { name: string; index: number; dir: 'in' | 'out'; type: string; value?: number | number[] | boolean | string | null; linked: boolean; editable: boolean }
export interface GnNode { operation?: string; clamped?: boolean; name: string; type: string; label: string; location: [number, number]; inputs: GnSocket[]; outputs: GnSocket[]; group?: string }
export interface GnLink { from: GnSocketRef; to: GnSocketRef }
export interface GnGroupInterface { name: string; index: number; type: string; dir: 'in' | 'out'; value?: number | number[] | boolean | null; min?: number; max?: number }
export interface GnGroup { name: string; nodes: GnNode[]; links: GnLink[]; interface: GnGroupInterface[] }

export interface BlendObject { name: string; type: string; modifiers: { name: string; type: string; group?: string }[]; location: [number, number, number] }

/** 읽은 장면(가져오기·#111 근거·구조 보기) */
export interface BlendScene {
  file: { name: string; sha256: string; blenderVersion: string }
  objects: BlendObject[]
  groups: GnGroup[]
  /** 실제로 확인한 범위 밖: 없는 이미지·외부 라이브러리·지원 안 하는 소켓 등 — 사람에게 보임 */
  missing: string[]
  unsupported: string[]
  /** PRINCIPLE-MAP-01: 파일이 가리키는 바깥 파일(이름만 — 경로 없음): 이미지·라이브러리·폰트·소리·영상·캐시. 옛 사이드카 답에는 없음 */
  externals?: { kind: 'image' | 'library' | 'font' | 'sample' | 'file'; name: string; found: boolean; packed: boolean }[]
}

/** 평가된 메시(앱 뷰포트용) — 세계 좌표, 삼각형 */
export interface EvaluatedMesh { object: string; positions: Float32Array | number[]; indices: Uint32Array | number[]; normals?: Float32Array | number[] }

/** 3D에서 실제로 계산한 대표 값 — 음악 파라미터로 보낼 것(예: 평가 메시 면적·물체 위치 y·정점 수) */
export interface Measure { name: 'area' | 'volume' | 'vertex-count' | 'bbox-height' | 'location-x' | 'location-y' | 'location-z'; object: string; value: number }

/** 앱 → 사이드카 편집 명령(Undo는 앱 쪽 명령 기록; 사이드카는 역명령을 받아 적용) */
export type SidecarEdit =
  | { op: 'set-input'; ref: GnRef; node: string; socket: number; value: number | number[] | boolean }
  | { op: 'set-interface'; ref: GnRef; input: string; value: number | number[] | boolean }
  | { op: 'link'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }
  | { op: 'unlink'; ref: GnRef; from: GnSocketRef; to: GnSocketRef }

export type SidecarRequest =
  | { id: number; gen: Gen; type: 'open'; path: string /* 사본 경로 */ }
  | { id: number; gen: Gen; type: 'read' }
  | { id: number; gen: Gen; type: 'edit'; edits: SidecarEdit[] }
  | { id: number; gen: Gen; type: 'evaluate'; objects?: string[]; measures?: Measure['name'][] }
  | { id: number; gen: Gen; type: 'render'; out: string; width: number; height: number; samples?: number }
  | { id: number; gen: Gen; type: 'save'; path: string }
  | { id: number; gen: Gen; type: 'ping' }

export type SidecarReply =
  | { id: number; gen: Gen; ok: true; type: 'scene'; scene: BlendScene }
  | { id: number; gen: Gen; ok: true; type: 'evaluated'; meshes: EvaluatedMesh[]; measures: Measure[]; ms: number }
  | { id: number; gen: Gen; ok: true; type: 'done'; note?: string }
  | { id: number; gen: Gen; ok: true; type: 'rendered'; out: string; ms: number }
  | { id: number; gen: Gen; ok: false; error: string; code: 'not-found' | 'unsupported' | 'bad-request' | 'blender-error' | 'stale' }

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
}
