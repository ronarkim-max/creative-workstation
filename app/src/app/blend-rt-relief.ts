/**
 * TIDE-ROCK-01 실시간 바위 잔 모양·바탕색 무늬 — 사이드카 `blender_rt.rock_relief`가 읽은 **노드 값 그대로**(계약 RT_VIEW_CONTRACT TIDE-ROCK-01).
 * 예전(RT-Q2) 근사: 이름 없는 값 잡음 세 크기 범프 + 바탕색 ×0.45~1.5 덩어리 흔들기 → 부드럽고 밝은 '구름'(PC P42 · VM 법선 그림으로 잼).
 * 지금: Cycles와 같은 식 — Voronoi F1 거리(해석적 기울기 = 깎인 면) · 잡음 옥타브(값 잡음 + 해석적 미분 · 퍼짐을 Blender Noise에 맞춤 ×0.676) ·
 * 재질 Displacement(배율) → Bump(세기·거리·뒤집기) 사슬을 안쪽부터 · 색 띠(ValToRGB) 입력 = 무게 합 + Wave(띠 · 왜곡 fBM) · 결정 알갱이(Voronoi 칸 색 → Map Range).
 * 대역 제한(RT-STRIPES-01 규칙): 무늬 주파수 × 화소 크기(물체 공간)가 0.25~0.6이면 그 몫의 기울기를 평균(0)으로 — 화소보다 잔 무늬가 되접히지 않게.
 * 정직: 해시가 Blender와 달라 무늬 자리는 다름(같은 크기·같은 몫·같은 기울기 분포) · Wave 왜곡·잡음은 값 잡음 근사 · 반짝 칸(Sparkle Cells)은 안 함.
 */
import type { RtMaterial } from './blend-rt-scene.ts'

export interface RtReliefTex { node?: string; kind: 'voronoi' | 'noise'; scale: number; rand?: number; detail?: number; rough?: number; lacunarity?: number }
export interface RtReliefBump { node?: string; strength: number; distance: number; invert?: boolean; w: Record<string, number> }
export interface RtRelief { textures: RtReliefTex[]; bumps: RtReliefBump[]
  albedo?: { ramp: number[][]; constant?: boolean; fac: { w: Record<string, number>; c?: number; wave?: number }
    wave?: { scale: number; distortion: number; detail: number; dscale: number; drough: number; phase?: number; dir?: number; profile?: number }
    grain?: { tex: number; range: number[] } } }

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
/** 모양이 틀리면 null(예전 근사 길) */
export function reliefOf(x: unknown): RtRelief | null {
  const r = x as Partial<RtRelief> | null
  if (!r || !Array.isArray(r.textures) || !Array.isArray(r.bumps) || r.textures.length > 4 || !r.bumps.length || r.bumps.length > 4) return null
  if (!r.textures.every((t) => t && (t.kind === 'voronoi' || t.kind === 'noise') && fin(t.scale))) return null
  if (!r.bumps.every((b) => b && fin(b.strength) && fin(b.distance) && b.w && typeof b.w === 'object')) return null
  const a = r.albedo
  const albedo = a && Array.isArray(a.ramp) && a.ramp.length >= 1 && a.ramp.length <= 4 && a.ramp.every((s) => Array.isArray(s) && s.length >= 4 && s.slice(0, 4).every(fin)) && a.fac && typeof a.fac.w === 'object' ? a : undefined
  return { textures: r.textures, bumps: r.bumps, ...(albedo ? { albedo } : {}) }
}

/** uniform vec4 × RELIEF_VEC4:
 *  0..3 텍스처 [종류 1 voronoi · 2 noise, 배율, 무작위|옥타브, 거칠기] · 4 [틈새 ×4]
 *  5..8 범프 [세기, 거리, ±1(뒤집기), 켬] · 9..12 범프마다 텍스처 무게 vec4
 *  13 알갱이 [텍스처 번호, to min, to max, 켬] · 14 [from min, from max, 0, 0] · 15 색 띠 입력 무게 vec4 · 16 [Wave 무게, 상수, 멈춤 수, 켬]
 *  17 Wave [배율, 왜곡, 옥타브, 잔 배율] · 18 [잔 거칠기, 위상, 모양 0 sin·1 saw·2 tri, 방향 0 x·1 y·2 z·3 대각] · 19..22 멈춤 [자리, r, g, b] · 23 [계단(CONSTANT), 0, 0, 0] */
export const RELIEF_VEC4 = 24
const cache = new WeakMap<object, Float32Array | null>()
export function packRelief(m: Pick<RtMaterial, 'relief'>): Float32Array | null {
  const r = m.relief
  if (!r) return null
  const hit = cache.get(r); if (hit !== undefined) return hit
  const d = new Float32Array(RELIEF_VEC4 * 4)
  r.textures.forEach((t, i) => { d.set([t.kind === 'voronoi' ? 1 : 2, t.scale, t.kind === 'voronoi' ? (t.rand ?? 1) : (t.detail ?? 2), t.rough ?? 0.5], i * 4); d[16 + i] = t.lacunarity ?? 2 })
  const w4 = (w: Record<string, number> | undefined) => [0, 1, 2, 3].map((i) => (w && fin(w[String(i)]) ? w[String(i)]! : 0))
  r.bumps.slice(0, 4).forEach((b, j) => { d.set([b.strength, b.distance, b.invert ? -1 : 1, 1], (5 + j) * 4); d.set(w4(b.w), (9 + j) * 4) })
  const a = r.albedo
  if (a) {
    const g = a.grain
    if (g && fin(g.tex) && g.tex < r.textures.length && r.textures[g.tex]!.kind === 'voronoi') { const q = g.range ?? [0, 1, 1, 1]; d.set([g.tex, q[2] ?? 1, q[3] ?? 1, 1], 52); d.set([q[0] ?? 0, q[1] ?? 1, 0, 0], 56) }
    d.set(w4(a.fac.w), 60)
    const wv = a.wave, stops = [...a.ramp].sort((p, q) => p[0]! - q[0]!)
    d.set([wv ? (a.fac.wave ?? 0) : 0, a.fac.c ?? 0, stops.length, 1], 64)
    if (wv) { d.set([wv.scale, wv.distortion, wv.detail, wv.dscale], 68); d.set([wv.drough, wv.phase ?? 0, wv.profile ?? 0, wv.dir ?? 2], 72) }
    stops.forEach((s, i) => d.set(s.slice(0, 4), (19 + i) * 4))
    d[92] = a.constant ? 1 : 0
  }
  cache.set(r, d); return d
}

/** GLSL(blend-rt-shaders COMMON 안 — 앞에 PI·hash3 정수 해시·fbm·crustNoise가 있어야 함) · 맨 앞은 예전 근사(relief가 없는 재질 — RT-Q2 그대로, 파일 크기 상한으로 이리 옮김) */
export const RELIEF_GLSL = `
// RT-Q2 바위 잔 모양(구운 지도가 없을 때 — 근사): 세 크기 범프(덩어리·알갱이·잔 알갱이) · 화소 크기보다 잔 것은 흐려서 반짝이 깨짐 막기 · h = 큰 높이(틈 어둡게)
vec3 bumpAt(vec3 n, vec3 p, float f, float s, out float h){ float e = 0.3 / f; h = fbm(p * f);
  vec3 g = vec3(fbm((p + vec3(e,0,0)) * f) - h, fbm((p + vec3(0,e,0)) * f) - h, fbm((p + vec3(0,0,e)) * f) - h) / (e * f); return normalize(n - (g - dot(g, n) * n) * s); }
vec3 rockN(vec3 n, vec3 p, float k, out float cav){ float fw = length(fwidth(p)) + 1e-5, h0, h1, h2;
  n = bumpAt(n, p, 2.2, 0.9 * k, h0); n = bumpAt(n, p, 9.0, 0.7 * k * clamp(1.0 - fw * 9.0 * 1.5, 0.0, 1.0), h1); n = bumpAt(n, p, 38.0, 0.45 * k * clamp(1.0 - fw * 38.0 * 1.5, 0.0, 1.0), h2);
  cav = h0 * 0.6 + h1 * 0.4; return n; }
// TIDE-ROCK-01 노드 값 그대로의 바위 잔 모양·바탕색(blend-rt-relief.ts · 사이드카 rock_relief)
uniform vec4 uRel[${RELIEF_VEC4}]; uniform int uRelK;
#ifdef RT_NO_RELIEF
// RT-BLANK-01 안전 길 · RT-TDR-01 'relief' 끔: 노드 바위 결 함수를 셰이더에서 아예 뺌(죽은 코드로 남기면 컴파일러가 다 읽음)
#define RELIEF_ON false
vec3 reliefShade(vec3 n, vec3 po, mat3 nm, float mo, out vec3 albK){ albK = vec3(1.0); return n; }
#else
#define RELIEF_ON (uRelK > 0)
vec3 hash33(vec3 p){ uvec3 v = uvec3(ivec3(p)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) * (1.0 / 16777216.0); }
// 값 잡음 + 해석적 미분(Quilez 'value noise derivatives') — hash3 격자(같은 무늬 · 같은 퍼짐)
vec4 vnoiseD(vec3 x){ vec3 i = floor(x), f = x - i, u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = hash3(i), b = hash3(i + vec3(1,0,0)), c = hash3(i + vec3(0,1,0)), d = hash3(i + vec3(1,1,0)), e = hash3(i + vec3(0,0,1)), f1 = hash3(i + vec3(1,0,1)), g = hash3(i + vec3(0,1,1)), h = hash3(i + vec3(1,1,1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f1, k7 = -a + b + c - d + e - f1 - g + h;
  return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y)); }
// Blender Noise Fac(fBM · 정규화) 근사: 값·기울기(물체 공간) · 옥타브 주파수 × 화소 크기 0.3 → 0.6이면 뺌(대역 제한) · 옥타브 상한 mo(단계)
vec4 relNoise(vec3 p, float sc, float det, float rg, float lac, float fw, float mo){ vec4 s = vec4(0.0); float amp = 1.0, f = sc, ws = 0.0;
  for (int i = 0; i < 16; i++) { if (float(i) > det + 0.01 || float(i) > mo) break; float keep = 1.0 - smoothstep(0.3, 0.6, f * fw);
    if (keep > 0.0) { vec4 n = vnoiseD(p * f + vec3(float(i) * 7.31, float(i) * 3.17, 0.0)); s += amp * keep * vec4(n.x - 0.5, n.yzw * f); }
    ws += amp; amp *= rg; f *= lac; }
  return vec4(0.5, vec3(0.0)) + s * (0.676 / max(ws, 1e-4)); }
// Blender Voronoi F1 · 유클리드: 거리와 그 기울기(= 가장 가까운 점에서 멀어지는 방향 × 배율 — 칸 경계에서 꺾이는 깎인 면) · 칸 색 R(알갱이)
vec4 relVor(vec3 p, float sc, float rnd, float fw, out float cellR){ vec3 x = p * sc, i = floor(x), f = x - i, br = vec3(0.5), bc = i; float best = 1e9;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int xx = -1; xx <= 1; xx++) { vec3 o = vec3(float(xx), float(y), float(z)), r = o + rnd * hash33(i + o) - f; float dd = dot(r, r); if (dd < best) { best = dd; br = r; bc = i + o; } }
  float d = sqrt(best); cellR = hash33(bc + vec3(17.0, 59.0, 113.0)).x;
  return vec4(d, -br / max(d, 1e-5) * sc * (1.0 - smoothstep(0.5, 1.0, sc * fw))); }
float relWave(vec3 p, float fw){ vec4 a = uRel[17], b = uRel[18]; vec3 q = p * a.x; float miss;
  float n = (b.w < 0.5 ? q.x : b.w < 1.5 ? q.y : b.w < 2.5 ? q.z : (q.x + q.y + q.z) * 0.5) * 20.0;
  if (a.y != 0.0) n += a.y * (crustNoise(q, a.w, a.z, b.x, 2.0, fw * a.x, miss) * 2.0 - 1.0);
  n += b.y; float fn = fwidth(n), v = b.z < 0.5 ? 0.5 + 0.5 * sin(n - 0.5 * PI) : b.z < 1.5 ? fract(n / (2.0 * PI)) : 1.0 - abs(2.0 * fract(n / (2.0 * PI)) - 1.0);
  return mix(v, 0.5, smoothstep(1.5, 3.0, fn)); }
vec3 relRamp(float t){ int ns = int(uRel[16].z); vec4 s0 = uRel[19]; if (t <= s0.x || ns < 2) return s0.yzw;
  for (int i = 1; i < 4; i++) { if (i >= ns) break; vec4 s1 = uRel[19 + i]; if (t <= s1.x) return uRel[23].x > 0.5 ? s0.yzw : mix(s0.yzw, s1.yzw, (t - s0.x) / max(1e-5, s1.x - s0.x)); s0 = s1; }
  return s0.yzw; }
// 법선 사슬(변위 → Bump → …: Blender node_bump — n' = normalize(n − 거리 · 겉면 기울기) → mix(n, n', 세기)) · 바탕색 곱(색 띠 × 알갱이)
vec3 reliefShade(vec3 n, vec3 po, mat3 nm, float mo, out vec3 albK){ float fw = length(fwidth(po)) + 1e-6, cr = 0.0, c0; vec4 T[4];
  for (int i = 0; i < 4; i++) { vec4 t = uRel[i]; T[i] = vec4(0.0); if (t.x > 1.5) T[i] = relNoise(po, t.y, t.z, t.w, uRel[4][i], fw, mo); else if (t.x > 0.5) { T[i] = relVor(po, t.y, t.z, fw, c0); if (abs(uRel[13].x - float(i)) < 0.5) cr = c0; } }
  for (int j = 0; j < 4; j++) { vec4 B = uRel[5 + j]; if (B.w < 0.5) break; vec4 w = uRel[9 + j];
    vec3 g = nm * (w.x * T[0].yzw + w.y * T[1].yzw + w.z * T[2].yzw + w.w * T[3].yzw), sg = g - dot(g, n) * n;
    n = normalize(mix(n, normalize(n - B.y * B.z * sg), clamp(B.x, 0.0, 1.0))); }
  albK = vec3(1.0);
  if (uRel[16].w > 0.5) { vec4 w = uRel[15]; float t = w.x * T[0].x + w.y * T[1].x + w.z * T[2].x + w.w * T[3].x + uRel[16].y + (uRel[16].x != 0.0 ? uRel[16].x * relWave(po, fw) : 0.0);
    albK = relRamp(t);
    if (uRel[13].w > 0.5) albK *= mix(uRel[13].y, uRel[13].z, clamp((cr - uRel[14].x) / max(1e-5, uRel[14].y - uRel[14].x), 0.0, 1.0)); }
  return n; }
#endif
`
