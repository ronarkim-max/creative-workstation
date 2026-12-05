/**
 * RT-VIEW-01 RT2(2026-11-22 사용자 "결과물도 좋으면서 시간도 짧게 걸리면서 실시간으로 편집 가능하게"): 장면 빛 실시간 렌더러의 **계산**(화면·GL 없음 — 시험: blend-rt-scene.test.ts).
 * 계약: docs/working/RT_VIEW_CONTRACT_20261122.md(RtMaterial·RtLight·RtWorld — 사이드카 evaluate 답에 실려 옴, 정본 RT1). 칸이 없으면 null → 지금 스튜디오 빛 그대로.
 *
 * Blender 와트 → 복사 휘도(radiance) 대응 — **VM 진짜 Cycles로 잼**(흰 확산 판 · Standard 보기 · 64샘플, 이 파일의 lightScale 시험이 같은 수):
 *  - 해(SUN) 세기 S: 받는 조도 E = S(W/m²) → 흰 판 휘도 E/π (잰 값 0.321 = 1/π)
 *  - 점(POINT)·스폿(SPOT) P 와트: 세기 I = P/(4π) W/sr → E = I/d² (1000 W · 1 m → 잰 휘도 25.47 = 80/π) · 스폿은 원뿔로 **자르기만**(빛을 모으지 않음 — Blender 규칙)
 *  - 면(AREA) P 와트(한쪽 면 람베르트): 축 세기 I = P/π · cosθ(빛의 −Z 쪽만) (100 W · 1 m → 잰 휘도 10.15 = 31.8/π)
 *  화면 휘도 = 이 값 × 2^노출 → AgX 근사(blend-rt-shaders.ts).
 * 행렬: 사이드카의 물체·빛·카메라 matrix는 **행 우선 16**(bpy matrix_world 줄 순서 — 카메라와 같음). 빛은 자기 −Z를 비춤.
 */
import type { EvaluatedMesh } from '../loop/blend-sidecar.ts'
import { faceMaterialBytes } from '../loop/blend-rt.ts'
import { reliefOf, type RtRelief } from './blend-rt-relief.ts'
import { viewLutOf, type RtViewLut } from './blend-rt-tone.ts'
import { bounceOf, type RtBounce } from './blend-rt-bounce.ts'

export type V3 = [number, number, number]
export interface RtMaterial { name: string; baseColor: number[]; metallic: number; roughness: number; ior: number; transmission: number
  dispersion?: number; emission: number[]; emissionStrength: number; alpha: number; subsurface?: number; subsurfaceColor?: number[]
  /** RT1 정의(loop/blend-rt.ts): density = 산란(Principled·Scatter) 밀도 합 · color = 산란색 · absorption = 채널마다 흡수 계수(밀도 × (1 − 색)) */
  volume?: { density: number; color: number[]; anisotropy: number; absorption?: number[] }
  volumeOnly?: boolean; thinFilm?: { thickness: number; ior: number }; coat?: number; coatRoughness?: number
  /** RT-Q2: Principled Thin Wall(얇은 벽 — 굴절 없이 지나감: 균열 막·비눗방울) */ thinWall?: boolean
  maps?: { baseColor?: string; roughness?: string; normal?: string; height?: string }
  /** RT1: Normal에 이어진 범프 노드 이름(있으면 범프 근사 — 이름이 무엇이든) */ bump?: string[]
  /** TIDE-SKILLS2-01: 화소마다 따라 하는 겉면 층(사이드카 blender_rt.surface_layers — 이름 붙은 노드의 값) */ surfaceLayers?: RtSurfaceLayer[]
  /** TIDE-ROCK-01: 바위 잔 모양(변위·Bump 사슬)·바탕색 무늬(색 띠·알갱이) — 노드 값 그대로(사이드카 rock_relief) */ relief?: RtRelief
  approx?: string[] }
/** TIDE-SKILLS2-01 겉면 층(계약 RT_VIEW_CONTRACT TIDE-SKILLS2-01). crystal = 성장 줄·뿌리 흐림·얼룩(점 속성 축 높이) · wetbloom = 젖은 선(물체 속성 높이)·흘러내린 줄·소금꽃(점 속성 볼록 × 물체 속성)·틈 때 */
export interface RtSurfaceLayer { kind: 'crystal' | 'wetbloom'; attr?: string; comp?: number
  bandFreq?: number; bandRough?: number; milky?: number[]; smudge?: number[]
  wetTop?: number; wetBottom?: number; wetProp?: string; wetDark?: number; wetRough?: number; wetCoat?: number; drip?: number[]; dripScale?: number
  ridge?: number[]; bloomProp?: string; bloomColor?: number[]; bloomRough?: number; crevice?: number[]
  /** TIDE-SALT-01 흘러내린 줄은 가파른 면에만: 'Drip Slope' |법선 z| from, to → to min, to max */ dripSlope?: number[]
  /** TIDE-SALT-01 소금 결정 피복('Bloom Crust' 잡음 · 'Bloom Crust Mask' 문턱 · 'Bloom Spread' · 'Bloom Opacity' · 'Bloom Film' · 'Damp Salt' · 틈 가장자리 rim [lo, mid, hi, 무게]) */
  crust?: { scale?: number; detail?: number; rough?: number; lacunarity?: number; from?: number; to?: number; spread?: number; opacity?: number; film?: number; damp?: number; rim?: number[] } }
export interface RtLight { name: string; type: 'POINT' | 'SUN' | 'SPOT' | 'AREA'; color: number[]; energy: number; radius: number; spotSize?: number; spotBlend?: number; size?: number[]; matrix: number[]; /** false = 그림자 끔(Blender 빛 설정) */ shadow?: boolean; /** 면 빛 모양(SQUARE·RECTANGLE·DISK·ELLIPSE) */ shape?: string
  /** RT-Q2: Cycles 빛 광선 보임(없으면 다 보임) — camera = 빛 겉면이 화면에 보임 · volume_scatter = 부피 산란 */ visible?: Partial<Record<'camera' | 'diffuse' | 'glossy' | 'transmission' | 'volume_scatter', boolean>> }
export interface RtFogBox { box: number[][]; density: number; color: number[]; anisotropy: number; absorption?: number[] }
export interface RtWorld { color: number[]; strength: number; /** TIDE-LIGHT-01: 세계 빛이 장면 안(카메라 자리)에서 보이는 몫 0..1(사이드카 BVH 광선 · 닫힌 동굴 0) — 겉면 세계 빛에 곱함 */ visibility?: number; fog?: { density: number; color: number[]; anisotropy: number; height?: number; source?: string }; /** RT1: 겉면 없는 부피 상자(안개 'Mist') — 세계 상자 [최소, 최대] */ fogVolumes?: RtFogBox[] }
/** 렌더러가 받는 장면 빛 묶음(+ 보기 설정 — 칸이 없으면 노출 0) */
export interface RtScene { materials: RtMaterial[]; lights: RtLight[]; world: RtWorld; exposure?: number; /** Blender 보기 Look(예: 'AgX - Medium High Contrast') — 표가 없을 때 대비만 근사 */ look?: string
  /** TIDE-LIGHT-01: 장면 보기 변환 그대로(Blender OCIO 3D 표 — 사이드카 view.lut) · 없으면 AgX 근사 */ viewLut?: RtViewLut
  /** TIDE-LIGHT-01: 간접광 점(사이드카 bounce — 빛마다 처음 맞는 겉면 덩이) · 없으면 예전 한 번 튐 근사 */ bounce?: RtBounce
  /** RT-CAUSTIC-01: Cycles 굴절 커스틱 켬(사이드카 render.causticsRefractive) — 켜면 투과 물체가 그 통과율만큼 그림자에 구멍(blend-rt-caustic) */ causticsRefractive?: boolean }

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const vec = (v: unknown, n: number, d: number[]): number[] => (Array.isArray(v) && v.length >= n && v.slice(0, n).every(fin) ? v.slice(0, n) as number[] : d)
const num = (v: unknown, d: number, lo = -Infinity, hi = Infinity) => (fin(v) ? Math.max(lo, Math.min(hi, v)) : d)

function material(x: unknown): RtMaterial | null {
  const m = x as Partial<RtMaterial> | null
  if (!m || typeof m.name !== 'string') return null
  const vol = m.volume && fin(m.volume.density) ? { density: Math.max(0, m.volume.density), color: vec(m.volume.color, 3, [1, 1, 1]), anisotropy: num(m.volume.anisotropy, 0, -0.95, 0.95), ...(m.volume.absorption ? { absorption: vec(m.volume.absorption, 3, [0, 0, 0]).map((x) => Math.max(0, x)) } : {}) } : undefined
  return { name: m.name, baseColor: vec(m.baseColor, 3, [0.8, 0.8, 0.8]).concat(num((m.baseColor as number[] | undefined)?.[3], 1, 0, 1)), metallic: num(m.metallic, 0, 0, 1), roughness: num(m.roughness, 0.5, 0, 1),
    ior: num(m.ior, 1.45, 1, 3), transmission: num(m.transmission, 0, 0, 1), dispersion: num(m.dispersion, 0, 0, 1), emission: vec(m.emission, 3, [0, 0, 0]), emissionStrength: num(m.emissionStrength, 0, 0),
    ...(m.volumeOnly ? { volumeOnly: true } : {}), ...(m.thinWall ? { thinWall: true } : {}), ...(m.thinFilm && fin(m.thinFilm.thickness) ? { thinFilm: { thickness: Math.max(0, m.thinFilm.thickness), ior: num(m.thinFilm.ior, 1.33, 1, 3) } } : {}), coat: num(m.coat, 0, 0, 1), coatRoughness: num(m.coatRoughness, 0.03, 0, 1),
    alpha: num(m.alpha, 1, 0, 1), subsurface: num(m.subsurface, 0, 0, 1), subsurfaceColor: vec(m.subsurfaceColor, 3, [1, 1, 1]), ...(vol ? { volume: vol } : {}), ...(m.maps ? { maps: m.maps } : {}), ...(Array.isArray(m.approx) ? { approx: m.approx.filter((s) => typeof s === 'string') } : {}), ...(Array.isArray(m.bump) && m.bump.length ? { bump: m.bump.filter((s) => typeof s === 'string') } : {}),
    ...((() => { const r = reliefOf(m.relief); return r ? { relief: r } : {} })()),
    ...(Array.isArray(m.surfaceLayers) ? (() => { const l = m.surfaceLayers.filter((x) => x && (x.kind === 'crystal' || x.kind === 'wetbloom')); return l.length ? { surfaceLayers: l } : {} })() : {}) }
}
function light(x: unknown): RtLight | null {
  const l = x as Partial<RtLight> | null
  if (!l || typeof l.name !== 'string' || !['POINT', 'SUN', 'SPOT', 'AREA'].includes(String(l.type)) || !Array.isArray(l.matrix) || l.matrix.length !== 16 || !l.matrix.every(fin)) return null
  return { name: l.name, type: l.type!, color: vec(l.color, 3, [1, 1, 1]), energy: num(l.energy, 0, 0), radius: num(l.radius, 0, 0), spotSize: num(l.spotSize, Math.PI / 4, 0.01, Math.PI), spotBlend: num(l.spotBlend, 0.15, 0, 1), size: vec(l.size, 2, [num(l.radius, 0.25, 0), num(l.radius, 0.25, 0)]), matrix: l.matrix.slice(), ...(l.shadow === false ? { shadow: false } : {}), ...(typeof l.shape === 'string' ? { shape: l.shape } : {}), ...(l.visible && typeof l.visible === 'object' ? { visible: Object.fromEntries(Object.entries(l.visible).filter(([, v]) => typeof v === 'boolean')) } : {}) }
}
/**
 * evaluate 답(또는 그것을 담은 BlendLive)에서 장면 빛 묶음을 읽음 — materials·lights·world 셋 중 world·lights가 없으면 null(옛 답 = 스튜디오 빛).
 * 모양이 틀린 칸은 버림(지어내지 않음). `rt` 칸에 이미 묶여 있어도 읽음.
 */
export function rtSceneOf(x: unknown): RtScene | null {
  const o = x as { rt?: unknown; materials?: unknown; lights?: unknown; world?: unknown; view?: { exposure?: unknown } } | null
  if (!o || typeof o !== 'object') return null
  if (o.rt && o.rt !== x) return rtSceneOf(o.rt)
  const w = o.world as Partial<RtWorld> | undefined
  if (!w || !Array.isArray(o.lights)) return null
  const fog = w.fog && fin(w.fog.density) ? { density: Math.max(0, w.fog.density), color: vec(w.fog.color, 3, [1, 1, 1]), anisotropy: num(w.fog.anisotropy, 0, -0.95, 0.95), ...(fin(w.fog.height) ? { height: Math.max(0.01, w.fog.height) } : {}), ...(typeof w.fog.source === 'string' ? { source: w.fog.source } : {}) } : undefined
  const fogVolumes = (Array.isArray(w.fogVolumes) ? w.fogVolumes : []).filter((f) => f && Array.isArray(f.box) && f.box.length === 2 && fin(f.density)).map((f) => ({ box: [vec(f.box[0], 3, [0, 0, 0]), vec(f.box[1], 3, [0, 0, 0])], density: Math.max(0, f.density), color: vec(f.color, 3, [1, 1, 1]), anisotropy: num(f.anisotropy, 0, -0.95, 0.95), ...(f.absorption ? { absorption: vec(f.absorption, 3, [0, 0, 0]) } : {}) }))
  const exposure = fin((o as { exposure?: unknown }).exposure) ? (o as { exposure: number }).exposure : fin(o.view?.exposure) ? o.view!.exposure as number : 0
  const look = typeof (o as { look?: unknown }).look === 'string' ? (o as { look: string }).look : typeof (o.view as { look?: unknown } | undefined)?.look === 'string' ? (o.view as { look: string }).look : undefined
  const viewLut = viewLutOf((o.view as { lut?: unknown } | undefined)?.lut), bounce = bounceOf((o as { bounce?: unknown }).bounce)
  return { materials: (Array.isArray(o.materials) ? o.materials : []).map(material).filter((m): m is RtMaterial => !!m), lights: o.lights.map(light).filter((l): l is RtLight => !!l),
    world: { color: vec(w.color, 3, [0.05, 0.05, 0.05]), strength: num(w.strength, 1, 0), ...(fin(w.visibility) ? { visibility: Math.min(1, Math.max(0, w.visibility)) } : {}), ...(fog ? { fog } : {}), ...(fogVolumes.length ? { fogVolumes } : {}) }, exposure, ...(look ? { look } : {}), ...(viewLut ? { viewLut } : {}), ...(bounce ? { bounce } : {}), ...(typeof (o as { render?: { causticsRefractive?: unknown } }).render?.causticsRefractive === 'boolean' ? { causticsRefractive: (o as { render: { causticsRefractive: boolean } }).render.causticsRefractive } : {}) }
}

/** 행 우선 16 → 자리·축(빛은 −Z를 비춤) */
export function lightFrame(l: { matrix: number[] }): { pos: V3; dir: V3; right: V3; up: V3 } {
  const m = l.matrix, col = (c: number): V3 => [m[c]!, m[4 + c]!, m[8 + c]!], nrm = (v: V3): V3 => { const k = Math.hypot(...v) || 1; return [v[0] / k, v[1] / k, v[2] / k] }
  const z = nrm(col(2))
  return { pos: [m[3]!, m[7]!, m[11]!], dir: [-z[0], -z[1], -z[2]], right: nrm(col(0)), up: nrm(col(1)) }
}
/** 와트 → 세기(위 머리글 대응): 점·스폿 P/4π · 면 P/π · 해 S(조도) */
export function lightScale(l: Pick<RtLight, 'type' | 'energy'>): number {
  return l.type === 'SUN' ? l.energy : l.type === 'AREA' ? l.energy / Math.PI : l.energy / (4 * Math.PI)
}
/** Blender 스폿 가장자리: 반각 cos 바깥은 0, 안쪽 blend 몫에서 smoothstep(셰이더와 같은 식) */
export function spotMask(cosAngle: number, spotSize: number, blend: number): number {
  const c = Math.cos(spotSize / 2), t = cosAngle - c
  if (t <= 0) return 0
  const w = Math.max(1e-4, blend * (1 - c))
  const x = Math.min(1, t / w)
  return x * x * (3 - 2 * x)
}
/** GGX 분포 · Smith(높이 상관 근사) · Schlick — 셰이더와 같은 식(시험으로 에너지 보존 확인) */
export function ggxD(nh: number, a: number): number { const a2 = a * a, d = nh * nh * (a2 - 1) + 1; return a2 / (Math.PI * d * d) }
export function smithV(nv: number, nl: number, a: number): number { const a2 = a * a; const gv = nl * Math.sqrt(nv * nv * (1 - a2) + a2), gl = nv * Math.sqrt(nl * nl * (1 - a2) + a2); return 0.5 / Math.max(1e-6, gv + gl) }
export function schlick(f0: number, vh: number): number { return f0 + (1 - f0) * Math.pow(1 - vh, 5) }
export const f0OfIor = (ior: number) => ((ior - 1) / (ior + 1)) ** 2

export const MAX_LIGHTS = 8
export const LIGHT_VEC4 = 4
const TYPE_CODE = { POINT: 0, SPOT: 1, SUN: 2, AREA: 3 } as const
/** 화면에 큰 빛부터(세기 × 색 휘도 · 해는 크게) · 0 W는 뺌 · 최대 MAX_LIGHTS */
export function activeLights(lights: readonly RtLight[]): RtLight[] {
  const lum = (l: RtLight) => lightScale(l) * (0.2126 * l.color[0]! + 0.7152 * l.color[1]! + 0.0722 * l.color[2]!) * (l.type === 'SUN' ? 50 : 1)
  return lights.filter((l) => l.energy > 0 && lum(l) > 0).sort((a, b) => lum(b) - lum(a)).slice(0, MAX_LIGHTS)
}
/**
 * 빛 묶음 → uniform vec4 배열(빛마다 4칸): [자리, 종류] · [비추는 방향, cos(반각)] · [색×세기, 스폿 blend 폭] · [오른쪽 축×폭/2, 반지름] … 마지막 칸 [위 축×높이/2, 그림자 번호(-1 없음)]
 * 그래서 4×vec4가 아니라 5×vec4 — LIGHT_STRIDE. shadow = 빛 이름 → 그림자 지도 번호.
 */
export const LIGHT_STRIDE = 5
export function packLights(lights: readonly RtLight[], shadow: ReadonlyMap<string, number> = new Map()): { data: Float32Array; count: number } {
  const act = activeLights(lights), data = new Float32Array(MAX_LIGHTS * LIGHT_STRIDE * 4)
  act.forEach((l, i) => {
    const f = lightFrame(l), s = lightScale(l), o = i * LIGHT_STRIDE * 4, c = Math.cos((l.spotSize ?? Math.PI) / 2)
    const w = (l.size?.[0] ?? 0) / 2, h = (l.size?.[1] ?? l.size?.[0] ?? 0) / 2
    data.set([...f.pos, TYPE_CODE[l.type]], o)
    data.set([...f.dir, l.type === 'SPOT' ? c : -2], o + 4)
    data.set([l.color[0]! * s, l.color[1]! * s, l.color[2]! * s, l.type === 'SPOT' ? Math.max(1e-4, (l.spotBlend ?? 0) * (1 - c)) : 1], o + 8)
    // RT-Q2: 면 빛은 '반지름' 칸 = 같은 넓이 원판 반지름 √(A/π) → 셰이더 1/(d² + R²) = 원판 축 위 조도 식 그대로(가까이서 점처럼 터지지 않음 — 물속 PoolGlow)
    const R = l.type === 'AREA' ? Math.sqrt(((l as { shape?: string }).shape === 'DISK' || (l as { shape?: string }).shape === 'ELLIPSE' ? Math.PI / 4 : 1) * (2 * w) * (2 * h) / Math.PI) : l.radius
    data.set([f.right[0] * w, f.right[1] * w, f.right[2] * w, R], o + 12)
    data.set([f.up[0] * h, f.up[1] * h, f.up[2] * h, shadow.get(l.name) ?? -1], o + 16)
  })
  return { data, count: act.length }
}
/** 그림자 지도를 줄 빛(품질 단계마다 개수) — 가장 센 것부터 · 점 빛은 장면 가운데 쪽 한 방향만(큐브 지도 아님 — 근사 표) */
export function shadowCasters(lights: readonly RtLight[], n: number, fit?: { c: number[]; r: number }): RtLight[] {
  // 장면 가운데에서 본 세기(빛 가까이 있는 약한 빛이 먼 센 빛보다 그림자가 중요할 수 있음 — 조수정 CoreGlow)
  const at = (l: RtLight) => { if (!fit || l.type === 'SUN') return lightScale(l) * 50; const p = lightFrame(l).pos, d2 = (p[0] - fit.c[0]!) ** 2 + (p[1] - fit.c[1]!) ** 2 + (p[2] - fit.c[2]!) ** 2; return lightScale(l) / Math.max(d2, (fit.r * 0.1) ** 2) }
  return activeLights(lights).filter((l) => l.shadow !== false).sort((a, b) => at(b) - at(a)).slice(0, Math.max(0, Math.min(n, SHADOW_MAX)))
}
export const SHADOW_MAX = 8

/** 재질 묶음 → vec4 8칸: [바탕색 rgb, 알파] · [금속, 거칠기, ior, 투과] · [방출 rgb×세기, 분산] · [표면 아래 색, 표면 아래] · [부피 흡수 계수 rgb, 1] · [플래그: 물, 범프 근사, 부피 산란 g, 0] · [부피 산란색, 산란 밀도]
 *  · RT-Q2 [얇은 벽(1/0), 얇은 막 두께 nm, 막 ior, 코트] */
export const MAT_VEC4 = 8
export const isWater = (m: Pick<RtMaterial, 'name' | 'transmission'>) => m.transmission > 0.5 && /brine|water|sea|pool|ocean|lake|물|바다/i.test(m.name)
/** Blender 재질에 범프·노이즈 노드가 있는데 실시간으로 못 옮김(approx에 이름) → 일반 잡음 범프로 근사(근사 표) */
export const wantsBump = (m: Pick<RtMaterial, 'approx' | 'maps' | 'bump'>) => !m.maps?.normal && (!!m.bump?.length || !!m.approx?.some((a) => /bump|noise|voronoi|wave|displace|normal/i.test(a)))
export function packMaterial(m: RtMaterial): Float32Array {
  const e = m.emissionStrength, v = m.volume
  const abs = v?.absorption ?? [0, 0, 0] // 흡수 계수(1/m)
  return new Float32Array([
    m.baseColor[0]!, m.baseColor[1]!, m.baseColor[2]!, m.alpha,
    m.metallic, Math.max(0.02, m.roughness), m.ior, m.transmission,
    m.emission[0]! * e, m.emission[1]! * e, m.emission[2]! * e, m.dispersion ?? 0,
    ...(m.subsurfaceColor ?? [1, 1, 1]).slice(0, 3), m.subsurface ?? 0,
    abs[0]!, abs[1]!, abs[2]!, 1,
    isWater(m) ? 1 : 0, wantsBump(m) ? 1 : 0, v?.anisotropy ?? 0, 0,
    ...(v ? v.color.slice(0, 3) : [0, 0, 0]), v ? v.density : 0,
    m.thinWall ? 1 : 0, m.thinFilm?.thickness ?? 0, m.thinFilm?.ior ?? 1.33, m.coat ?? 0,
  ])
}
/** 계약의 재질이 없을 때 지금 평가 메시의 재질 값(VIEW3D-01 material)으로 — 장면 빛 그림에서도 회색이 되지 않게 */
export function materialFromMesh(m: EvaluatedMesh): RtMaterial {
  const x = (m as { material?: { name?: string; color?: number[]; metallic?: number; roughness?: number; alpha?: number; transmission?: number; emission?: number[] } }).material
  const o = x && typeof x === 'object' ? x : {}
  return material({ name: o.name ?? m.object, baseColor: o.color ?? [0.8, 0.8, 0.8], metallic: o.metallic, roughness: o.roughness, ior: 1.45, transmission: o.transmission ?? 0, emission: o.emission ?? [0, 0, 0], emissionStrength: o.emission ? 1 : 0, alpha: o.alpha ?? 1 })!
}

/** 한 메시의 재질 이름들 + 삼각형마다 재질 번호(계약: material 이름 하나 · 또는 materials + faceMaterial) */
export function meshMaterialNames(m: EvaluatedMesh): { names: string[]; face: ArrayLike<number> | null } {
  const x = m as { material?: unknown; materials?: unknown; faceMaterial?: unknown }
  if (Array.isArray(x.materials) && x.materials.every((s) => typeof s === 'string' || s === null) && x.materials.length) {
    const f = faceMaterialBytes(x.faceMaterial as Uint8Array | string | undefined) ?? (x.faceMaterial as ArrayLike<number> | undefined)
    return { names: (x.materials as (string | null)[]).map((n) => n ?? ''), face: f && typeof f.length === 'number' && f.length === m.indices.length / 3 ? f : null }
  }
  if (typeof x.material === 'string') return { names: [x.material], face: null }
  const n = (x.material as { name?: unknown } | undefined)?.name
  return { names: typeof n === 'string' ? [n] : [], face: null }
}
/** 삼각형을 재질 번호로 모아 다시 놓음 → 그리기 묶음 [처음, 개수(번호 수), 재질 칸]. 재질이 하나면 그대로 */
export function groupByMaterial(indices: Uint32Array, face: ArrayLike<number> | null, n: number): { indices: Uint32Array; groups: { first: number; count: number; slot: number }[] } {
  if (!face || n <= 1) return { indices, groups: [{ first: 0, count: indices.length, slot: 0 }] }
  const tris = indices.length / 3, counts = new Array<number>(n).fill(0)
  for (let t = 0; t < tris; t++) counts[Math.min(n - 1, Math.max(0, Number(face[t]) | 0))]!++
  const start: number[] = [], groups: { first: number; count: number; slot: number }[] = []
  let acc = 0
  for (let s = 0; s < n; s++) { start.push(acc); if (counts[s]) groups.push({ first: acc * 3, count: counts[s]! * 3, slot: s }); acc += counts[s]! }
  const out = new Uint32Array(indices.length), at = start.slice()
  for (let t = 0; t < tris; t++) { const s = Math.min(n - 1, Math.max(0, Number(face[t]) | 0)), d = at[s]!++ * 3; out[d] = indices[t * 3]!; out[d + 1] = indices[t * 3 + 1]!; out[d + 2] = indices[t * 3 + 2]! }
  return { indices: out, groups }
}

/** 품질 단계: 그림 배율 · 그림자 크기·개수 · 안개 걸음 · 반사 걸음 · 블룸 단 */
export interface RtTier { name: 'high' | 'mid' | 'low'; scale: number; shadowSize: number; /** TIDE-LIGHT-01: 모든 단계에서 그림자 켠 빛은 다(Blender 빛마다 그림자 — 빠진 빛이 동굴 벽을 가림 없이 비췄음) · 단계는 지도 크기·PCF 탭으로만 */ shadows: number; pcf: number; fogSteps: number; ssrSteps: number; bloom: number; /** RT-Q2 바위 잔 모양 세기(1 = 다) */ detail: number }
/** RT-Q2(PC 11-23 '낮은 품질'): 낮은 단계도 굴절·분산·반사(SSR 8)·그림자 셋은 남김 — 줄이는 것은 해상도·걸음 수 위주. 그림 크기는 단계 배율 × 화소 상한(MAX_PX) */
export const TIERS: readonly RtTier[] = [
  { name: 'high', scale: 1, shadowSize: 2048, shadows: 8, pcf: 12, fogSteps: 32, ssrSteps: 24, bloom: 5, detail: 1 },
  { name: 'mid', scale: 0.8, shadowSize: 1024, shadows: 8, pcf: 8, fogSteps: 20, ssrSteps: 16, bloom: 4, detail: 1 },
  { name: 'low', scale: 0.6, shadowSize: 1024, shadows: 8, pcf: 6, fogSteps: 12, ssrSteps: 8, bloom: 3, detail: 0.7 },
]
/** RT-Q2: 내부 그림 화소 상한(약 1080p — 고해상도 화면(PC 2858×1789 등)에서 화면 전체 화소로 그리면 GPU 시간이 넘쳐 '낮음'으로 떨어졌음) · 넘으면 비율대로 줄여 그리고 FXAA·늘림으로 화면에 */
export const MAX_PX = 1920 * 1088
export function renderSize(cw: number, ch: number, scale: number, maxPx = MAX_PX): { w: number; h: number; k: number } {
  const k = scale * Math.min(1, Math.sqrt(maxPx / Math.max(1, cw * ch)))
  return { w: Math.max(16, Math.round(cw * k)), h: Math.max(16, Math.round(ch * k)), k }
}
/**
 * 자동 단계(33 ms = 30 fps 넘으면 내림): 최근 GPU 시간(ms) 묶음 → 다음 단계 번호. 셋 연달아 > 33 ms면 한 단 내림 · 마흔 장 내내 < 14 ms면 한 단 올림(오락가락 막기).
 * 사람이 단계를 고정하면(auto = false) 그대로.
 */
export function nextTier(now: number, recentMs: readonly number[], auto = true): number {
  if (!auto) return now
  const last3 = recentMs.slice(-3)
  if (last3.length === 3 && last3.every((x) => x > 33) && now < TIERS.length - 1) return now + 1
  const last40 = recentMs.slice(-40)
  if (last40.length === 40 && last40.every((x) => x < 14) && now > 0) return now - 1
  return now
}

/**
 * RT3 트랙 표본(blend-rt-time.ts RtSample — 그 프레임에 사이드카가 실제로 평가한 값)을 장면 빛 묶음에 얹음: 빛 행렬·세기·색·스폿 · 재질 칸 · 세계 칸.
 * 표본에 없는 값은 평가 답 그대로(지어내지 않음). 칸 이름은 RT1 트랙 경로(material:<이름>:<칸> — baseColor·roughness·volume.density …).
 */
export interface RtSampleLike { frame: number; matrices: Map<string, number[]>; energy: Map<string, number>; color: Map<string, number[]>; materials: Map<string, Record<string, number | number[]>>; world: Record<string, number | number[]>; other: Map<string, number[]> }
export function applyTrack(s: RtScene, t: RtSampleLike | null | undefined): RtScene {
  if (!t) return s
  const lights = s.lights.map((l) => {
    const m = t.matrices.get(l.name), e = t.energy.get(l.name), c = t.color.get(l.name), sp = t.other.get(`${l.name}|spot`)
    if (!m && e === undefined && !c && !sp) return l
    return { ...l, ...(m && m.length === 16 ? { matrix: m } : {}), ...(e !== undefined ? { energy: Math.max(0, e) } : {}), ...(c && c.length >= 3 ? { color: c.slice(0, 3) } : {}), ...(sp && sp.length >= 2 ? { spotSize: sp[0]!, spotBlend: sp[1]! } : {}) }
  })
  const materials = s.materials.map((m) => {
    const f = t.materials.get(m.name); if (!f) return m
    const o: RtMaterial = { ...m, ...(m.volume ? { volume: { ...m.volume } } : {}) }
    for (const [k, v] of Object.entries(f)) {
      if (k.startsWith('node:')) continue // 절차 노드 값 — 실시간 셰이더가 따라 하지 않음(근사 표)
      if (k.startsWith('volume.') && o.volume) { (o.volume as unknown as Record<string, unknown>)[k.slice(7)] = v; continue }
      if (k in o) (o as unknown as Record<string, unknown>)[k] = v
    }
    return o
  })
  let world = s.world
  if (Object.keys(t.world).length) {
    world = { ...s.world, ...(s.world.fog ? { fog: { ...s.world.fog } } : {}) }
    for (const [k, v] of Object.entries(t.world)) {
      if (k === 'color' && Array.isArray(v)) world.color = v.slice(0, 3)
      else if (k === 'strength' && typeof v === 'number') world.strength = v
      else if (k.startsWith('fog.') && world.fog) (world.fog as unknown as Record<string, unknown>)[k.slice(4)] = v
      else if (k.startsWith('fogVolume:') && world.fogVolumes) { /* fogVolume:<물체>.<칸> — 상자 순서대로라 이름이 없어 첫 상자에 */ const f = k.split('.').pop()!; if (world.fogVolumes[0] && f in world.fogVolumes[0]) world = { ...world, fogVolumes: [{ ...world.fogVolumes[0], [f]: v } as RtFogBox, ...world.fogVolumes.slice(1)] } }
    }
  }
  return { ...s, lights, materials, world }
}

/** TIDE-SKILLS2-01: 겉면 층 → 셰이더 uniform(vec4 × LAYER_VEC4) + 종류(0 없음 · 1 crystal · 2 wetbloom). props = 그 물체 속성의 지금 값(트랙 표본 > evaluate 값 > 노드 기본값).
 *  crystal  [줄 주파수, 줄 거칠기, 흐림 from, 흐림 to] [흐림 거칠기 to min, to max, 0, 0] [얼룩 배율, 얼룩 from, 얼룩 to, 얼룩 거칠기] 0 0 0
 *  wetbloom [젖음 위, 젖음 아래, 젖은 어둡기, 젖은 거칠기] [젖은 코트, 줄 문턱, 줄 최대, 줄 배율] [볼록 from, 볼록 to, 소금꽃 양, 소금꽃 거칠기] [소금꽃 색 rgb, 0] [틈 from, 틈 to, 틈 to min, 틈 to max]
 *           + TIDE-SALT-01 [피복 잡음 배율, 옥타브, 거칠기, 반투명] [문턱 from, to, 번짐, 막] [rim lo, mid, hi, 무게] [젖은 쪽 어둡기, 줄 기울기 from, to, 켬] [줄 기울기 to min, to max, 틈새, 0] */
export const LAYER_VEC4 = 10
export function packLayers(m: Pick<RtMaterial, 'surfaceLayers'>, props: Readonly<Record<string, number>> = {}): { kind: number; data: Float32Array } {
  const d = new Float32Array(LAYER_VEC4 * 4), L = m.surfaceLayers?.[0]
  if (!L) return { kind: 0, data: d }
  const n = (v: unknown, def: number) => (fin(v) ? v : def), a = (v: unknown, k: number, def: number) => (Array.isArray(v) && fin(v[k]) ? v[k] as number : def)
  const prop = (name: string | undefined, def: number) => (name && fin(props[name]) ? props[name]! : def)
  if (L.kind === 'crystal') {
    d.set([n(L.bandFreq, 0), n(L.bandRough, 0), a(L.milky, 0, 0), a(L.milky, 1, 0)], 0)
    d.set([a(L.milky, 2, 0), a(L.milky, 3, 0), 0, 0], 4)
    d.set([a(L.smudge, 0, 0), a(L.smudge, 1, 0.5), a(L.smudge, 2, 0.7), a(L.smudge, 3, 0)], 8)
    return { kind: 1, data: d }
  }
  d.set([prop(L.wetProp, n(L.wetTop, 0)), n(L.wetBottom, 0), n(L.wetDark, 1), n(L.wetRough, 0.12)], 0)
  d.set([n(L.wetCoat, 0), a(L.drip, 0, 1), a(L.drip, 1, 0), n(L.dripScale, 1.6)], 4)
  d.set([a(L.ridge, 0, 0), a(L.ridge, 1, 1), L.bloomProp ? prop(L.bloomProp, 0) : 0, n(L.bloomRough, 0.78)], 8)
  d.set([a(L.bloomColor, 0, 0.84), a(L.bloomColor, 1, 0.85), a(L.bloomColor, 2, 0.86), L.attr ? 1 : 0], 12)
  d.set(L.crevice?.length === 4 && L.crevice.every(fin) ? L.crevice : [0, 0, 1, 1], 16)
  // TIDE-SALT-01(옛 답에는 없음 → 0 = 예전 그대로): [잡음 배율, 옥타브(Detail), 거칠기, 반투명] [문턱 from, to, 번짐, 막] [rim lo, mid, hi, 무게] [젖은 쪽 어둡기, 줄 기울기 from, to, 켬] [줄 기울기 to min, to max, 틈새, 0]
  const c = L.crust
  if (c && fin(c.scale) && c.scale > 0) {
    d.set([c.scale, n(c.detail, 0), n(c.rough, 0.5), n(c.opacity, 1)], 20)
    d.set([n(c.from, 0.75), n(c.to, 0.77), n(c.spread, 0.25), n(c.film, 0)], 24)
    d.set(c.rim?.length === 4 && c.rim.every(fin) ? c.rim : [0, 0, 0, 0], 28)
  }
  d.set([c ? n(c.damp, 1) : 1, a(L.dripSlope, 0, 0), a(L.dripSlope, 1, 0), L.dripSlope?.length === 4 && L.dripSlope.every(fin) ? 1 : 0], 32)
  d.set([a(L.dripSlope, 2, 1), a(L.dripSlope, 3, 0), c ? n(c.lacunarity, 2) : 2, 0], 36)
  return { kind: 2, data: d }
}
/** 그 물체 속성의 지금 값: 트랙 표본(`물체|prop:이름`) > evaluate 메시 props */
export function propsAt(object: string, meshProps: unknown, other?: ReadonlyMap<string, number[]> | null): Record<string, number> {
  const out: Record<string, number> = {}
  if (meshProps && typeof meshProps === 'object') for (const [k, v] of Object.entries(meshProps)) if (fin(v)) out[k] = v
  if (other) for (const [k, v] of other) { const pre = `${object}|prop:`; if (k.startsWith(pre) && fin(v?.[0])) out[k.slice(pre.length)] = v[0]! }
  return out
}
