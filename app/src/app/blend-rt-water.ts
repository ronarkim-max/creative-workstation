/**
 * TIDE-WATER-01 물 몸통 안쪽 되비침(실시간 근사) — 왜(잰 값 · tools/rt-light-split.ts · rt-cycles-lights.py · 조수정 장 IV 160×90):
 *   Cycles 아래 ⅓ PoolGlow 몫 0.0142 중 **0.011(~77 %)은 물 판(Brine = 두께 2.6 m Solidify 판) 아래 바닥면에 비친 PoolGlow 원판**(빛을 광택 광선에 안 보이게 하면
 *   0.0142 → 0.0033) — 눈 → 물 위 겉면 굴절 → 물 판 아래 면(물 → 공기 · 임계각 46° 둘레라 되비침이 큼 · 넘으면 전반사)에서 되비침 → 물속 면 빛. 실시간은 물 위 겉면만 그려 이 몫이 0이었음.
 *   물 부피 산란(~23 %)은 예전부터 안개 걸음의 물 상자가 맡음. 커스틱(확산 → 굴절 → 빛)·확산 튐은 아래 ⅓에서 작음(각 ~5 %).
 * 실시간에서 하는 것(장면 값만 — 상수 들어 올림 없음):
 *   물 몸통 = 그 물 물체의 세계 상자(조수정 판은 정확히 상자 · 다른 모양은 근사 — ASSUMPTION TIDE-WATER-BOX). 굴절 광선(물 재질 IOR · 잔물결 법선)이 상자 면에 닿는
 *   자리까지 화면 공간으로 걸어 불투명(바닥·둔덕)에 먼저 막히면 0 · 면에서 물 → 공기 프레넬(편광 평균 · 전반사면 1)로 되비침 → 면 둘(아래 면 + 그다음 면) 동안
 *   **물 상자 안의 빛**만 광선 ↔ 빛 모양(면 빛 = 원판·사각 · 점·스폿 = 반지름 구 · 스폿 원뿔) 교차 → 휘도 = 세기/넓이(면 P/π ÷ A · 점 P/4π ÷ πr²) × 흡수 exp(−σa·길이) × 프레넬.
 *   빛 광선 보임(Cycles Ray Visibility)을 따름: 굴절만 지난 첫 길은 transmission, 되비친 뒤는 glossy(조수정 PoolGlow는 transmission 끔 · glossy 켬 — Cycles와 같은 판정).
 *   앨리어싱: 빛 모양 가장자리는 화소 크기(눈 → 점 길이 × 화소 각 · 거칠기 넓힘)만큼 부드럽게, 화소보다 작은 구는 넓히고 휘도를 넓이 비로 줄임(같은 에너지 — 반짝임 없음).
 * 남은 근사: 되비침 두 번까지 · 되비친 길의 가림(바닥이 빛을 가림)은 안 봄 · 물 아닌 투과 물체(결정)는 이 길을 안 씀(TIDE-SKILLS-01 두 겉면 길).
 */
import type { RtLight } from './blend-rt-scene.ts'

/** 빛마다 물 상자 안쪽 되비침 칸(vec4): x = 되비친 길에서 보임(glossy) · y = 굴절만 지난 길에서 보임(transmission) · z = 원판(1)/사각(0) · w = 빛이 이 상자 안(1) */
export function waterLightFlags(lights: readonly Pick<RtLight, 'matrix' | 'type' | 'visible'>[], lo: readonly number[], hi: readonly number[], pos: (l: Pick<RtLight, 'matrix'>) => readonly number[]): Float32Array {
  const out = new Float32Array(8 * 4)
  lights.slice(0, 8).forEach((l, i) => {
    const p = pos(l), inside = [0, 1, 2].every((k) => p[k]! >= lo[k]! - 1e-3 && p[k]! <= hi[k]! + 1e-3)
    if (!inside || l.type === 'SUN') return
    const shape = (l as { shape?: string }).shape
    out.set([l.visible?.glossy === false ? 0 : 1, l.visible?.transmission === false ? 0 : 1, shape === 'DISK' || shape === 'ELLIPSE' ? 1 : 0, 1], i * 4)
  })
  return out
}

/** 셰이더(RT_TRANS_FS 안 — COMMON·viewOf·uvOf·uView 뒤): 물 상자 안쪽 되비침으로 보이는 물속 빛 */
export const WATER_GLSL = `
uniform vec4 uWat[8]; uniform vec3 uWLo; uniform vec3 uWHi; uniform float uWOn;
// 광선(o, d)이 [0, tm] 안에서 빛 i 모양에 닿으면 그 휘도(가장자리는 fp = 화소 넓이(m)만큼 부드럽게)
vec4 wLightSeen(int i, vec3 o, vec3 d, float tm, float fp){ // rgb = 휘도 · a = 닿은 거리
  vec4 a = uL[i*5], b = uL[i*5+1], c = uL[i*5+2], e = uL[i*5+3], f = uL[i*5+4]; int t = int(a.w + 0.5);
  if (t == 3) { float dn = dot(d, b.xyz); if (dn > -1e-4) return vec4(0.0); // 빛은 +b 쪽으로 냄 → 광선이 b 반대로 와야 보임
    float s = dot(a.xyz - o, b.xyz) / dn; if (s <= 0.0 || s > tm) return vec4(0.0);
    vec3 q = o + d * s - a.xyz; float u = dot(q, e.xyz) / max(1e-8, dot(e.xyz, e.xyz)), w = dot(q, f.xyz) / max(1e-8, dot(f.xyz, f.xyz));
    float r = uWat[i].z > 0.5 ? length(vec2(u, w)) : max(abs(u), abs(w)), sz = max(1e-3, min(length(e.xyz), length(f.xyz))), k = fp / sz;
    return vec4(c.rgb / (PI * max(e.w * e.w, 1e-6)) * (1.0 - smoothstep(1.0 - k, 1.0 + k, r)), s); } // 휘도 = (P/π)/A · A = πR²(packLights 반지름 칸)
  if (t == 2) return vec4(0.0);
  float r0 = max(e.w, 1e-3); vec3 oc = a.xyz - o; float s = dot(oc, d); if (s <= 0.0 || s > tm) return vec4(0.0);
  float dd = length(oc - d * s), re = max(r0, fp); // 화소보다 작은 구는 넓히고 휘도를 넓이 비로(같은 에너지)
  vec3 Lr = c.rgb / (PI * re * re) * (1.0 - smoothstep(re * 0.6, re, dd));
  if (t == 1) { float x = clamp((dot(-d, b.xyz) - b.w) / c.w, 0.0, 1.0); Lr *= x * x * (3.0 - 2.0 * x); }
  return vec4(Lr, s); }
// 이 길에서 보이는 빛 합 · 흡수 = exp(−σa·(앞 길 + 빛까지))
vec3 wLights(vec3 o, vec3 d, float tm, float fp, float glossy, vec3 sigma, float len){ vec3 s = vec3(0.0);
  for (int i = 0; i < 8; i++) { if (i >= uNL) break; if (uWat[i].w < 0.5 || (glossy > 0.5 ? uWat[i].x : uWat[i].y) < 0.5) continue; vec4 h = wLightSeen(i, o, d, tm, fp); s += h.rgb * exp(-sigma * (len + h.a)); }
  return s; }
// 상자 안 점 o에서 d로 나가는 면: 거리 · 안쪽 법선
float wExit(vec3 o, vec3 d, out vec3 nIn){ vec3 tt = (mix(uWLo, uWHi, step(0.0, d)) - o) / (abs(d) + 1e-6) * sign(d + 1e-9);
  tt = max(tt, vec3(0.0)); float m = min(tt.x, min(tt.y, tt.z)); nIn = m == tt.x ? vec3(-sign(d.x), 0, 0) : m == tt.y ? vec3(0, -sign(d.y), 0) : vec3(0, 0, -sign(d.z)); return m; }
float wFresnel(float ci, float n){ float st2 = n * n * (1.0 - ci * ci); if (st2 >= 1.0) return 1.0; float ct = sqrt(1.0 - st2);
  float rs = (n * ci - ct) / (n * ci + ct), rp = (n * ct - ci) / (n * ct + ci); return 0.5 * (rs * rs + rp * rp); } // 물(n) → 공기
// pW = 물 위 겉면 점 · rd = 굴절 방향(세계) · fp0 = 화소 각(rad) · 답 = 위 겉면 안쪽에서 눈 쪽으로 오는 빛(흡수·되비침 포함 · 위 겉면 투과 전)
vec3 waterInner(vec3 pW, vec3 rd, vec3 sigma, float ior, float rough, float fp0){
#ifdef RT_NO_WATER
  return vec3(0.0); // RT-BLANK-01 안전 길(P43 방식) · RT-TDR-01 'water' 끔 — 아래 고리는 셰이더에서 뺌
#else
  if (uWOn < 0.5) return vec3(0.0);
  vec3 nIn; float L0 = length(pW - uCam), seg = wExit(pW + rd * 1e-3, rd, nIn); if (seg <= 1e-3) return vec3(0.0);
  // 굴절 길이 불투명(바닥·둔덕)에 먼저 막히는지 — 화면 공간 8걸음(막히면 그 바닥이 보이는 것: 굴절 그림이 맡음)
  for (int k = 1; k <= 8; k++) { vec3 q = pW + rd * seg * float(k) / 8.0; vec3 vq = (uView * vec4(q, 1.0)).xyz; vec2 uv = uvOf(vq);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break; if (viewOf(uv).z > vq.z + 0.05) return vec3(0.0); }
  vec3 o = pW, d = rd, acc = vec3(0.0), thr = vec3(1.0); float len = 0.0, glossy = 0.0;
  for (int b = 0; b < 2; b++) {
    float tm = b == 0 ? seg : wExit(o + d * 1e-3, d, nIn);
    acc += thr * wLights(o, d, tm, (L0 + len) * (fp0 + rough * 0.5), glossy, sigma, len);
    len += tm; o += d * tm; float R = wFresnel(clamp(dot(-d, nIn), 0.0, 1.0), ior); thr *= R; if (max(thr.r, max(thr.g, thr.b)) < 1e-3) break;
    d = reflect(d, nIn); glossy = 1.0; }
  return acc;
#endif
}
`
