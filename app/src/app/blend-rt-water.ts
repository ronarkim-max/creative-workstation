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

/**
 * 물 상자 안 빛 목록(vec4 · 앞에서부터 채움 — RT-WATER-TDR-01): x = 되비친 길에서 보임(glossy) · y = 굴절만 지난 길에서 보임(transmission) · z = 원판(1)/사각(0) ·
 * w = 그 빛의 uL 칸 번호 + 1(0 = 목록 끝). 셰이더는 이 목록만 돎(예전: 빛 전부를 돌며 칸마다 '상자 안?'을 봄 — 같은 답 · 고리 수만 줄어듦). count = 목록 길이(0이면 물 안쪽 길을 아예 안 씀).
 */
export function waterLightFlags(lights: readonly Pick<RtLight, 'matrix' | 'type' | 'visible'>[], lo: readonly number[], hi: readonly number[], pos: (l: Pick<RtLight, 'matrix'>) => readonly number[]): Float32Array & { count: number } {
  const out = Object.assign(new Float32Array(8 * 4), { count: 0 })
  lights.slice(0, 8).forEach((l, i) => {
    const p = pos(l), inside = [0, 1, 2].every((k) => Number.isFinite(p[k]) && p[k]! >= lo[k]! - 1e-3 && p[k]! <= hi[k]! + 1e-3)
    if (!inside || l.type === 'SUN') return
    const shape = (l as { shape?: string }).shape
    out.set([l.visible?.glossy === false ? 0 : 1, l.visible?.transmission === false ? 0 : 1, shape === 'DISK' || shape === 'ELLIPSE' ? 1 : 0, i + 1], out.count * 4); out.count++
  })
  return out
}

/** 셰이더 고리 상한(상수 — RT-WATER-TDR-01: 화소마다 도는 일은 이 셋의 곱을 넘지 않음 · blend-rt-limits 시험이 글자로 확인) */
export const WATER_LOOPS = { march: 8, legs: 2, lights: 8 } as const

/**
 * 셰이더(RT_TRANS_FS 안 — COMMON·viewOf·uvOf·uView 뒤): 물 상자 안쪽 되비침으로 보이는 물속 빛
 * RT-WATER-TDR-01(PC NVIDIA · ANGLE D3D11에서 이 길이 켜지면 GPU 문맥 잃음 — 반 가르기): 고리는 모두 상수 상한 + 조기 break(값으로 끝나는 고리 없음) ·
 * 고리 안 return 없음(끝내는 것은 live 표시 — D3D 컴파일러가 고리 밖 흐름으로 바꾸지 않게) · 함수마다 나가는 곳 하나 · 상자 면 교차는 방향 0을 부호 있는 작은 값으로 ·
 * 거리는 [0, W_BIG]로 묶음(D3D min/max는 NaN이면 다른 쪽 → NaN 거리 = 0 = 그 길 없음) · 들어오는 값·답이 유한하지 않으면 0 · 답은 HDR 칸(RGBA16F 65504) 안.
 */
export const WATER_GLSL = `
uniform vec4 uWat[${WATER_LOOPS.lights}]; uniform vec3 uWLo; uniform vec3 uWHi; uniform float uWOn;
const float W_BIG = 1.0e4;
// 유한한가(NaN·무한대면 거짓 — 비교는 NaN이면 거짓)
bool wFin(vec3 v){ return all(lessThan(abs(v), vec3(1.0e6))); }
// 광선(o, d)이 [0, tm] 안에서 빛 i 모양에 닿으면 그 휘도(가장자리는 fp = 화소 넓이(m)만큼 부드럽게) · disk = 원판(1)/사각(0)
vec4 wLightSeen(int i, float disk, vec3 o, vec3 d, float tm, float fp){ // rgb = 휘도 · a = 닿은 거리
  vec4 a = uL[i*5], b = uL[i*5+1], c = uL[i*5+2], e = uL[i*5+3], f = uL[i*5+4]; int t = int(a.w + 0.5); vec4 r = vec4(0.0);
  if (t == 3) { float dn = dot(d, b.xyz), s = dot(a.xyz - o, b.xyz) / min(dn, -1e-4); // 빛은 +b 쪽으로 냄 → 광선이 b 반대로 와야 보임
    if (dn <= -1e-4 && s > 0.0 && s <= tm) {
      vec3 q = o + d * s - a.xyz; float u = dot(q, e.xyz) / max(1e-8, dot(e.xyz, e.xyz)), w = dot(q, f.xyz) / max(1e-8, dot(f.xyz, f.xyz));
      float rr = disk > 0.5 ? length(vec2(u, w)) : max(abs(u), abs(w)), sz = max(1e-3, min(length(e.xyz), length(f.xyz))), k = fp / sz;
      r = vec4(c.rgb / (PI * max(e.w * e.w, 1e-6)) * (1.0 - smoothstep(1.0 - k, 1.0 + k, rr)), s); } } // 휘도 = (P/π)/A · A = πR²(packLights 반지름 칸)
  else if (t != 2) { float r0 = max(e.w, 1e-3); vec3 oc = a.xyz - o; float s = dot(oc, d);
    if (s > 0.0 && s <= tm) {
      float dd = length(oc - d * s), re = max(r0, fp); // 화소보다 작은 구는 넓히고 휘도를 넓이 비로(같은 에너지)
      vec3 Lr = c.rgb / (PI * re * re) * (1.0 - smoothstep(re * 0.6, re, dd));
      if (t == 1) { float x = clamp((dot(-d, b.xyz) - b.w) / c.w, 0.0, 1.0); Lr *= x * x * (3.0 - 2.0 * x); }
      r = vec4(Lr, s); } }
  return r; }
// 이 길에서 보이는 물 안 빛 합(uWat 목록만 — 앞에서부터 · w = 칸 번호 + 1, 0 = 끝) · 흡수 = exp(−σa·(앞 길 + 빛까지))
vec3 wLights(vec3 o, vec3 d, float tm, float fp, float glossy, vec3 sigma, float len){ vec3 s = vec3(0.0);
  for (int j = 0; j < ${WATER_LOOPS.lights}; j++) { vec4 wf = uWat[j]; int i = int(wf.w + 0.5) - 1; if (i < 0 || i >= uNL) break;
    if ((glossy > 0.5 ? wf.x : wf.y) > 0.5) { vec4 h = wLightSeen(i, wf.z, o, d, tm, fp); s += h.rgb * exp(-sigma * (len + h.a)); } }
  return s; }
// 상자 안 점 o에서 d로 나가는 면: 거리(0..W_BIG) · 안쪽 법선. 방향 칸이 0 둘레면 부호 있는 작은 값(1e-6)으로 나눔 — 0 나눗셈·부호 뒤집힘 없음
float wExit(vec3 o, vec3 d, out vec3 nIn){ vec3 sg = mix(vec3(-1.0), vec3(1.0), step(0.0, d)), ds = sg * max(abs(d), vec3(1e-6));
  vec3 tt = clamp((mix(uWLo, uWHi, step(0.0, d)) - o) / ds, 0.0, W_BIG); float m = min(tt.x, min(tt.y, tt.z));
  nIn = m == tt.x ? vec3(-sg.x, 0.0, 0.0) : m == tt.y ? vec3(0.0, -sg.y, 0.0) : vec3(0.0, 0.0, -sg.z); return m; }
float wFresnel(float ci, float n){ float st2 = n * n * (1.0 - ci * ci), R = 1.0; // 물(n) → 공기 · 전반사면 1
  if (st2 < 1.0) { float ct = sqrt(1.0 - st2), rs = (n * ci - ct) / (n * ci + ct), rp = (n * ct - ci) / (n * ct + ci); R = 0.5 * (rs * rs + rp * rp); }
  return R; }
// pW = 물 위 겉면 점 · rd = 굴절 방향(세계) · fp0 = 화소 각(rad) · 답 = 위 겉면 안쪽에서 눈 쪽으로 오는 빛(흡수·되비침 포함 · 위 겉면 투과 전)
vec3 waterInner(vec3 pW, vec3 rd, vec3 sigma, float ior, float rough, float fp0){
#ifdef RT_NO_WATER
  return vec3(0.0); // RT-BLANK-01 안전 길(P43 방식) · RT-TDR-01 'water' 끔 — 아래 고리는 셰이더에서 뺌
#else
  vec3 acc = vec3(0.0);
  bool live = uWOn > 0.5 && wFin(pW) && wFin(rd) && dot(rd, rd) > 0.25; // 물 화소 · 물 안 빛이 있을 때만(렌더러) · 값이 깨졌으면 안 셈
  vec3 nIn = vec3(0.0, 0.0, 1.0); float L0 = length(pW - uCam), seg = 0.0;
  if (live) { seg = wExit(pW + rd * 1e-3, rd, nIn); live = seg > 1e-3; }
  // 굴절 길이 불투명(바닥·둔덕)에 먼저 막히는지 — 화면 공간 ${WATER_LOOPS.march}걸음(막히면 그 바닥이 보이는 것: 굴절 그림이 맡음)
  for (int k = 1; k <= ${WATER_LOOPS.march}; k++) { if (!live) break;
    vec3 q = pW + rd * seg * float(k) / ${WATER_LOOPS.march}.0; vec3 vq = (uView * vec4(q, 1.0)).xyz; vec2 uv = uvOf(vq);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break; if (viewOf(uv).z > vq.z + 0.05) live = false; }
  vec3 o = pW, d = rd, thr = vec3(1.0); float len = 0.0, glossy = 0.0;
  for (int b = 0; b < ${WATER_LOOPS.legs}; b++) { if (!live) break;
    float tm = b == 0 ? seg : wExit(o + d * 1e-3, d, nIn);
    acc += thr * wLights(o, d, tm, (L0 + len) * (fp0 + rough * 0.5), glossy, sigma, len);
    len += tm; o += d * tm; float R = wFresnel(clamp(dot(-d, nIn), 0.0, 1.0), ior); thr *= R; live = max(thr.r, max(thr.g, thr.b)) >= 1e-3;
    d = reflect(d, nIn); glossy = 1.0; }
  return wFin(acc) ? clamp(acc, 0.0, 6.0e4) : vec3(0.0);
#endif
}
`
