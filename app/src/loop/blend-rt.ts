/**
 * RT-VIEW-01(사용자 11-22 22:54 "최선의 방법으로") — 실시간 실사 화면이 쓰는 장면 자료의 형식. 정본 계약: docs/working/RT_VIEW_CONTRACT_20261122.md.
 * 사이드카(integrations/blender_rt.py)가 Blender 평가값 그대로 보냄 — 한 숫자로 못 옮긴 노드는 approx에 이름(화면은 "근사"라고 보임).
 * 모두 더하기만: 옛 사이드카 답에는 이 칸들이 없음(없으면 지금처럼 스튜디오 빛).
 */

export type Rgb = [number, number, number]
export type Rgba = [number, number, number, number]

export interface RtVolume { density: number; color: Rgb | number[]; anisotropy: number; /** 채널마다 흡수 계수 = 밀도 × (1 − 색) — Blender 정의 */ absorption?: number[]; emission?: number[] }
export interface RtMaterial {
  name: string; baseColor: Rgba | number[]; metallic: number; roughness: number; ior: number; transmission: number
  dispersion?: number; emission: Rgb | number[]; emissionStrength: number; alpha: number; subsurface?: number; subsurfaceColor?: number[]
  /** 체적(Principled Volume · Volume Absorption · Volume Scatter 합) */
  volume?: RtVolume
  /** 겉면이 없는 체적 재질(안개 상자) — 겉면으로 그리지 않음 */
  volumeOnly?: boolean
  coat?: number; coatRoughness?: number; thinFilm?: { thickness: number; ior: number }
  /** Normal에 이어진 범프 노드 이름(실시간은 구운 normal 지도로 — bake) */
  bump?: string[]
  /** 여러 BSDF가 Mix로 섞임 — 가장 큰 무게 것을 위 값으로, 나머지는 approx */
  layers?: { node: string; type: string; weight: number }[]
  /** 계약 변경 1: 구운 그림은 재질이 아니라 물체마다(같은 재질도 물체마다 UV가 다름) — BakeResult.maps. 이 칸은 비워 둠 */
  maps?: { baseColor?: string; roughness?: string; normal?: string; height?: string }
  approx?: string[]
}
export interface RtLight { name: string; type: 'POINT' | 'SUN' | 'SPOT' | 'AREA'; color: number[]; energy: number; radius: number; spotSize?: number; spotBlend?: number; size?: [number, number]; shape?: string; angle?: number; shadow?: boolean; matrix: number[]; approx?: string[] }
export interface RtFogVolume extends RtVolume { object: string; material: string; /** 세계 좌표 [최소, 최대] */ box: [number[], number[]]; approx?: string[] }
export interface RtWorld { color: number[]; strength: number; fog?: { density: number; color: number[]; anisotropy: number; height?: number; /** 'world' | 'object:<이름>' */ source?: string }; fogVolumes?: RtFogVolume[]; approx?: string[] }

/** 경로: matrix(16) · energy(1) · color(3) · spot(2) · frame(카메라 네 귀 12) · lens(1) · node:<RNA 경로>(빛 노드 값) ·
 *  material:<이름>:<칸>(칸 = baseColor·roughness·…·volume.density 등, 또는 node:<RNA 경로>) · world:<칸> · geometry(값 없음 — 그 프레임 evaluate) */
export interface RtTrack { target: string; path: string; frames: [number, number]; step?: number; /** 한 프레임 값 개수 */ size?: number; values: number[]; /** geometry: 왜 시간에 따라 바뀌는지(구조에서 읽음) */ why?: string[] }

export interface TracksRequestBody { type: 'tracks'; frames?: [number, number]; step?: number }
export interface TracksReplyBody { type: 'tracks'; fps: number; frames: [number, number]; step: number; tracks: RtTrack[]; ms: number }

export type BakeChannel = 'baseColor' | 'roughness' | 'normal'
export interface BakeRequestBody { type: 'bake'; /** 데스크톱이 앱 관리 폴더(bake/)로 바꿈 — 화면이 보낸 값은 쓰지 않음 */ dir?: string; objects?: string[]; size?: number; samples?: number; channels?: BakeChannel[]; cpu?: boolean }
/** 물체 하나의 구운 결과. maps = 관리 폴더 안 그림 이름(renderImage로 받음) · mesh = 그 UV 메시(점·법선 세계 좌표, normal 지도는 물체 공간 — xform.matrix로 돌림).
 *  fp = 구울 때 그 물체의 평가 메시 지문 — 지금 evaluate의 fp와 같을 때만 그림이 그 메시에 맞음(geometryChanges가 있으면 다른 프레임에서는 근사) */
export interface BakeResult { object: string; key?: string; reused?: boolean; maps?: Partial<Record<BakeChannel, string>>; mesh?: { positions: Float32Array | number[]; normals: Float32Array | number[]; uvs: Float32Array | number[]; indices: Uint32Array | number[]; faceMaterial?: Uint8Array }; meshFile?: string | null
  fp?: string; ms?: number; materials?: (string | null)[]; device?: string; geometryChanges?: string[]; skipped?: string; error?: string }
export interface BakeReplyBody { type: 'baked'; bakes: BakeResult[]; ms: number; device: string }

/** 평가 답에 더해지는 칸(RT-VIEW-01) */
/** 장면 색 관리(Blender view_settings — RT2 요청 ①) · 실시간 톤이 같은 노출·Look으로 */
export interface RtView { transform?: string; look?: string; exposure?: number; gamma?: number; display?: string }
export interface RtSceneFields { materials?: RtMaterial[]; lights?: RtLight[]; world?: RtWorld; view?: RtView; /** 이 답을 계산한 장면 프레임 */ frame?: number; rtMs?: number; /** TIDE-LIGHT-01 간접광 점(blend-rt-bounce) */ bounce?: unknown
  /** RT-CAUSTIC-01 최종 렌더 설정(커스틱 켬) */ render?: { causticsRefractive?: boolean; causticsReflective?: boolean } }
/** 평가 메시에 더해지는 칸: 재질 칸 이름(차례 = faceMaterial 값) · 삼각형마다 칸 번호(재질이 둘 이상일 때만; 데스크톱은 Uint8Array, 사이드카 원문은 base64) */
export interface RtMeshFields { materials?: (string | null)[]; faceMaterial?: Uint8Array | string
  /** RT-Q2: 점마다 방출 rgb(× 세기 · 선형) — 재질 방출이 점 속성(Attribute 노드 — 예 조수정 tw_age → Age Glow 색 띠)으로만 정해질 때 사이드카가 점마다 계산(텍스처는 평균). 그 재질 칸(\`vertexEmissionMaterial\`)에만 씀. 데스크톱은 Float32Array, 원문은 base64 */
  vertexEmission?: Float32Array | string | number[]; vertexEmissionMaterial?: string
  /** TIDE-SKILLS2-01: 겉면 층이 읽는 점 속성 하나(점마다 · 예 결정 tw_local.2 · 동굴 tw_convex.0) — 데스크톱은 Float32Array, 원문은 base64 */
  vertexScalar?: Float32Array | string | number[]; vertexScalarName?: string
  /** TIDE-SKILLS2-01: 재질이 읽는 물체 속성(Attribute OBJECT)의 이 프레임 값 — 시간 변화는 tracks 'prop:<이름>' */
  props?: Record<string, number>
  /** 삼각형(+점 개수) 지문 — knownTopo를 보낸 evaluate에서(빈 {}도 '지문 주세요') · topoSame = 보낸 knownTopo와 같아 indices를 뺌(앱이 가진 삼각형을 그대로 씀, 점·법선만 새로) */
  topo?: string; topoSame?: true }

/** 트랙의 프레임 f 값(표본 사이는 지어내지 않음 — 가장 가까운 아래 표본. 구간 밖은 끝 값) */
export function trackAt(t: RtTrack, frame: number): number[] | null {
  const size = t.size ?? (t.path === 'matrix' ? 16 : 1)
  const n = Math.floor(t.values.length / size)
  if (!n) return null
  const step = t.step ?? 1
  const i = Math.max(0, Math.min(n - 1, Math.floor((frame - t.frames[0]) / step)))
  return t.values.slice(i * size, i * size + size)
}

/** faceMaterial(base64 또는 Uint8Array) → Uint8Array */
export function faceMaterialBytes(v: Uint8Array | string | undefined): Uint8Array | null {
  if (v === undefined) return null
  if (v instanceof Uint8Array) return v
  const bin = atob(v)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** 트랙 목록에서 시간에 따라 지오메트리가 바뀌는 물체 이름(그 프레임 evaluate를 늦은 것-이김으로 부를 물체) */
export const geometryTargets = (ts: RtTrack[]): string[] => ts.filter((t) => t.path === 'geometry').map((t) => t.target)
