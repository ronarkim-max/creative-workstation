/**
 * TIDE-LIGHT-01 간접광 점(VPL — Keller 1997 'instant radiosity'의 원리를 빌림): 사이드카 blender_rt.bounce_lights가 빛마다 방출 분포대로 쏜 광선이
 * 처음 맞은 불투명 겉면을 모든 빛 함께 덩이로 묶어(자리·법선·반지름·재질·빛별 와트당 몫) 보냄 → 실시간은 덩이마다
 *   흘러나가는 빛 Φ = Σ_빛 몫 × 지금 와트(트랙) × 빛 색 × 맞은 재질 평균 바탕색 ρ × Σ_{k=0}^{N−1} ρ̄^k   (N = 장면 Cycles 확산 튐 횟수 · 0이면 튐 없음 — 여러 번 튐을 같은 점에 몰아 셈)
 * 를 람베르트 방출 원판(축 세기 Φ/π)으로 써서 겉면 확산에 더함(그림자 없음 — 근사 표). 왜: Cycles 동굴 벽이 받는 PoolGlow 빛의 ~96 %·CausticDown ~99 %가 튄 빛이었고
 * 예전 '한 번 튐'(그 빛의 직접광을 감싸 0.25배) 근사는 그 몫의 ~4 %만 냈음(잰 값 — rt-light-split 표).
 * 덩이가 없으면(옛 사이드카) 예전 근사 그대로.
 */
import type { RtLight, RtMaterial } from './blend-rt-scene.ts'

export interface RtVpl { pos: [number, number, number]; n: [number, number, number]; r: number; mat: string; /** 빛 이름 → 와트당 빛 몫 */ fracs: Record<string, number>
  /** TIDE-CAUSTIC-01 결정 안 산란 덩이(사이드카 10·11째 칸): iso = 고른 몫(1 = 사방) · albedo = 나가는 몫 rgb(바탕색·튐 합 대신) */ iso?: number; albedo?: number[] }
/** TIDE-CAUSTIC-01 장면 Cycles 커스틱 설정(사이드카 bounce.caustics) — 없으면(옛 사이드카) 투과 그림자·방출 안쪽 몫 없음(예전 그대로) */
export interface RtCaustics { refractive: boolean; reflective: boolean; /** 투과 튐 상한(min(transmission, max)) */ transmission: number }
export interface RtBounce { vpl: RtVpl[]; bounces: number; caustics?: RtCaustics }
/** 덩이 상한(셰이더 고리 — 비용) · 사이드카 BOUNCE_K 12 + 결정 안 산란 SCATTER_K 4 + TIDE-CAUSTIC-01 방출 덩이(blend-rt-emit EMIT_K 6) */
export const MAX_VPL = 24

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
/** 사이드카 bounce 칸 → 덩이 목록(모양이 틀린 것은 버림): vpl = [[x, y, z, nx, ny, nz, 반지름, 재질, {빛: 몫}], …] */
export function bounceOf(x: unknown): RtBounce | null {
  const o = x as { vpl?: unknown; bounces?: unknown } | null
  if (!o || typeof o !== 'object' || !Array.isArray(o.vpl)) return null
  const vpl: RtVpl[] = []
  for (const v of o.vpl as unknown[]) {
    if (!Array.isArray(v) || v.length < 9 || !v.slice(0, 7).every(fin) || !v[8] || typeof v[8] !== 'object') continue
    const fracs = Object.fromEntries(Object.entries(v[8] as Record<string, unknown>).filter((e): e is [string, number] => fin(e[1]) && e[1] > 0))
    const n = Math.hypot(v[3], v[4], v[5]) || 1
    const alb = Array.isArray(v[10]) && v[10].length >= 3 && v[10].slice(0, 3).every(fin) ? (v[10] as number[]).slice(0, 3).map((x) => Math.max(0, x)) : undefined
    if (Object.keys(fracs).length) vpl.push({ pos: [v[0], v[1], v[2]], n: [v[3] / n, v[4] / n, v[5] / n], r: Math.max(0.02, v[6]), mat: typeof v[7] === 'string' ? v[7] : '', fracs, ...(fin(v[9]) ? { iso: Math.max(0, Math.min(1, v[9])) } : {}), ...(alb ? { albedo: alb } : {}) })
  }
  const c = (o as { caustics?: Partial<RtCaustics> }).caustics, caustics = c && typeof c === 'object' ? { refractive: c.refractive !== false, reflective: c.reflective !== false, transmission: fin(c.transmission) ? Math.max(0, Math.round(c.transmission)) : 12 } : undefined
  return vpl.length || caustics ? { vpl: vpl.slice(0, MAX_VPL), bounces: fin(o.bounces) ? Math.max(0, Math.min(64, Math.round(o.bounces))) : 4, ...(caustics ? { caustics } : {}) } : null
}

/** 재질 평균 바탕색: 바탕색 × (색 띠가 있으면 띠를 그 입력의 기대값(잡음 0.5 · Wave 0.5)에서 읽은 색 × 알갱이 범위 가운데) — ASSUMPTION TIDE-LIGHT-ALBEDO */
export function meanAlbedo(m: Pick<RtMaterial, 'baseColor' | 'relief' | 'metallic' | 'transmission'> | undefined): [number, number, number] {
  if (!m) return [0.5, 0.5, 0.5]
  const b = m.baseColor, k = (1 - (m.metallic ?? 0)) * (1 - (m.transmission ?? 0))
  let c: number[] = [b[0] ?? 0.8, b[1] ?? 0.8, b[2] ?? 0.8]
  const a = m.relief?.albedo
  if (a && a.ramp.length) {
    const t = Math.min(1, Math.max(0, (a.fac.c ?? 0) + Object.values(a.fac.w).reduce((s, w) => s + w * 0.5, 0) + (a.fac.wave ?? 0) * 0.5))
    const r = [...a.ramp].sort((x, y) => x[0]! - y[0]!)
    let col = r[r.length - 1]!.slice(1, 4)
    if (t <= r[0]![0]!) col = r[0]!.slice(1, 4)
    else for (let i = 0; i + 1 < r.length; i++) if (t <= r[i + 1]![0]!) { const u = a.constant ? 0 : (t - r[i]![0]!) / Math.max(1e-6, r[i + 1]![0]! - r[i]![0]!); col = [1, 2, 3].map((j) => r[i]![j]! + (r[i + 1]![j]! - r[i]![j]!) * u); break }
    const g = a.grain?.range, gm = g && g.length >= 4 ? (g[2]! + g[3]!) / 2 : 1
    c = c.map((x, i) => x * col[i]! * gm)
  }
  return [c[0]! * k, c[1]! * k, c[2]! * k]
}

/**
 * 덩이 → 텍스처 자료(RGBA32F · 가로 3 · 세로 MAX_VPL): [자리, 반지름] · [법선, 고른 몫 iso] · [축 세기 rgb = Φ/π, 물에 비춤(0) / 안 비춤(−1)]. 빛은 지금 값(트랙 적용 뒤)으로 · 꺼진 빛(0 W · 목록에 없음)은 0.
 * TIDE-CAUSTIC-01: 방출 덩이(extra — blend-rt-emit, 이미 같은 12칸 모양)는 뒤에 붙임(−1 = 물에 안 비춤 — 화면 공간 반사가 결정을 직접 봄).
 */
export function packBounce(b: RtBounce | null, lights: readonly RtLight[], materials: readonly RtMaterial[], extra?: Float32Array): { data: Float32Array; count: number; /** 사이드카 덩이 수(방출 덩이 빼고) */ side: number } {
  const data = new Float32Array(MAX_VPL * 3 * 4), byL = new Map(lights.map((l) => [l.name, l] as const)), byM = new Map(materials.map((m) => [m.name, m] as const))
  let n = 0
  for (const v of b?.vpl ?? []) {
    const flux = [0, 0, 0]
    for (const [name, f] of Object.entries(v.fracs)) { const l = byL.get(name); if (l && l.energy > 0) for (let c = 0; c < 3; c++) flux[c] = flux[c]! + f * l.energy * (l.color[c] ?? 1) }
    if (flux[0]! + flux[1]! + flux[2]! <= 0) continue
    const rho = v.albedo ?? meanAlbedo(byM.get(v.mat)), lum = 0.2126 * rho[0]! + 0.7152 * rho[1]! + 0.0722 * rho[2]!
    let multi = 0; for (let k = 0; k < (b?.bounces ?? 0); k++) multi += lum ** k // 튐 N번 = 덩이(첫 튐) + 그다음 N−1번
    if (v.albedo) multi = 1 // TIDE-CAUSTIC-01 결정 안 산란 덩이: 나가는 몫 그대로(확산 튐 합 없음 — 부피 튐 한 번)
    const I = (c: number) => flux[c]! * rho[c]! * multi / Math.PI
    data.set([v.pos[0], v.pos[1], v.pos[2], v.r, v.n[0], v.n[1], v.n[2], v.iso ?? 0, I(0), I(1), I(2), v.albedo ? -1 : 0], n * 12) // 산란 덩이는 물에 안 비춤(결정은 화면 공간 반사가 봄)
    if (++n >= MAX_VPL) break
  }
  const side = n
  if (extra) for (let k = 0; k + 12 <= extra.length && n < MAX_VPL; k += 12) data.set(extra.subarray(k, k + 12), n++ * 12)
  return { data, count: n, side }
}

/** 렌더러: 덩이 텍스처(가로 3 · 세로 MAX_VPL · RGBA32F) — 장면 묶음(bounce가 이미 풀린 것) 또는 날 답을 받아 지금 빛으로 채워 묶음 · 덩이 수(0 = 없음) */
export function vplBinder(g: WebGL2RenderingContext) {
  let tex: WebGLTexture | null = null, src: unknown = null, last: RtBounce | null = null, side = 0
  const texOf = () => { if (!tex) { tex = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, tex); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, 3, MAX_VPL); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST) } return tex }
  return {
    bind(scene: { bounce?: unknown; lights: readonly RtLight[]; materials: readonly RtMaterial[] }, unit: number, extra?: Float32Array): number {
      const raw = scene.bounce
      if (raw !== src) { src = raw; const v = (raw as RtBounce | null)?.vpl; last = Array.isArray(v) && v.length && !Array.isArray(v[0]) ? raw as RtBounce : bounceOf(raw) } // 풀린 것(rtSceneOf) 또는 날 답
      const p = last || extra?.length ? packBounce(last, scene.lights, scene.materials, extra) : null
      g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, texOf())
      if (p && p.count) g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 3, MAX_VPL, g.RGBA, g.FLOAT, p.data)
      g.activeTexture(g.TEXTURE0)
      side = p?.side ?? 0
      return p?.count ?? 0
    },
    /** 마지막 bind의 사이드카 덩이 수 — 있으면 예전 '한 번 튐' 근사를 끔(방출 덩이만 있으면 그대로 · TIDE-CAUSTIC-01) */
    get side() { return side },
    dispose() { if (tex) g.deleteTexture(tex); tex = null },
  }
}

/** 셰이더: 덩이들이 점 p(법선 n)에 주는 확산 조도(그림자 없음 · 원판 축 위 조도 식 1/(d² + r²)) */
export const BOUNCE_GLSL = `
uniform highp sampler2D uVpl; uniform int uNV;
vec3 vplIrr(vec3 p, vec3 n){ vec3 e = vec3(0.0);
#ifdef RT_NO_BOUNCE
  return e;
#endif
  for (int i = 0; i < ${MAX_VPL}; i++) { if (i >= uNV) break;
    vec4 a = texelFetch(uVpl, ivec2(0, i), 0), b = texelFetch(uVpl, ivec2(1, i), 0); vec3 I = texelFetch(uVpl, ivec2(2, i), 0).rgb;
    vec3 v = p - a.xyz; float d2 = dot(v, v), d = sqrt(max(d2, 1e-8)); vec3 L = v / d;
    e += I * mix(max(dot(b.xyz, L), 0.0), 0.25, b.w) * max(dot(n, -L), 0.0) / (d2 + a.w * a.w); } // TIDE-CAUSTIC-01 b.w = 고른 몫(닫힌 방출 덩이 — 투영 넓이 = 겉넓이/4)
  return e; }
// TIDE-WATER-01: 광선(o, d)에 보이는 덩이 휘도(물 겉면 되비침 — 화면 공간 반사가 못 찾은 곳 · 화면 밖 벽): 덩이 = 람베르트 원판(반지름 r · 축 세기 I) → 휘도 I/(πr²)
// · 부드러운 원판 무게 2(1 − ρ²)(넓이 적분이 같음 — 가장자리 되접힘 없음) · 가림 없음(근사 표). Cycles 장 IV 아래 ⅓ RimLight 몫 0.0026 중 0.0021이 광택 튐(물에 비친 빛 받은 벽)
vec3 vplSeen(vec3 o, vec3 d){ vec3 e = vec3(0.0);
#ifdef RT_NO_BOUNCE
  return e;
#endif
  for (int i = 0; i < ${MAX_VPL}; i++) { if (i >= uNV) break;
    vec4 a = texelFetch(uVpl, ivec2(0, i), 0), b = texelFetch(uVpl, ivec2(1, i), 0); vec4 c = texelFetch(uVpl, ivec2(2, i), 0); vec3 I = c.rgb;
    if (c.w < 0.0) continue; // 방출 덩이 — 물에 안 비춤(결정은 화면 공간 반사가 봄)
    // TIDE-CAUSTIC-01: 덩이 반지름 칸 = 맞은 점들의 자리 퍼짐(표준 편차 σ — 사이드카 spread) → 같은 퍼짐의 고른 원판 반지름은 √2·σ(고른 원판 E[d²] = R²/2)
    // 예전엔 σ를 원판 반지름으로 써 넓이 ½ · 휘도 2배 — 장 IV 왼아래 물에 비친 RimLight 받은 벽 덩이: Cycles 0.0075 | 예전 0.0122(선형 · 그 칸 평균)
    float R = a.w * 1.41421356;
    float dn = dot(d, b.xyz); if (dn > -1e-3) continue; float s = dot(a.xyz - o, b.xyz) / dn; if (s <= 0.0) continue;
    float q = length(o + d * s - a.xyz) / max(R, 1e-3); if (q >= 1.0) continue;
    // 보는 점이 덩이 판에서 반지름보다 가까우면(덩이 퍼짐 안 — 물가의 소금 판 밑면 덩이 z 0.01 등) 판 모양이 맞지 않음 → 그 거리만큼 줄임(판에 붙은 물이 판 전체를 비추던 것)
    float h = dot(o - a.xyz, b.xyz); e += I / (PI * R * R) * 2.0 * (1.0 - q * q) * smoothstep(0.0, R, h); }
  return e; }
`
