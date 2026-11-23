/**
 * RT-VIEW-01 RT2: 장면 빛 실시간 렌더러의 GLSL(WebGL2 · GLSL ES 3.00). 차례·크기는 blend-rt-renderer.ts, 빛·재질 값 묶기는 blend-rt-scene.ts.
 * 근사(정직 — 계약 문서 "근사 표"): 빛은 직접광 + 그림자 지도(스폿·해·면) + 그림자 없는 한 번 튐 근사 · 굴절은 화면 공간(불투명 그림을 굴절 방향으로 밀어 읽음 — 투명 뒤 투명은 안 보임)
 * · 분산은 채널마다 IOR(Cauchy: n_F − n_C = (n−1)·dispersion) · 두께는 깊이 차(최대 uThick) · 반사는 화면 공간 걸음(SSR-lite) → 못 찾으면 세계 색
 * · 안개는 낮은 해상도 광선 걸음(높이 감쇠 + 부피 상자) + 그림자 지도 빛살 · 톤은 AgX(three.js 근사식 — MIT, Blender AgX 기반) + Look 대비 근사 · FXAA.
 */

import { LAYER_PATTERNS } from './blend-rt-glsl-layers.ts'

/** 셰이더 공통: 빛 배열·그림자·GGX(blend-rt-scene.ts와 같은 식) · 겉면 층 무늬는 blend-rt-glsl-layers.ts */
const COMMON = `
#define PI 3.14159265
uniform vec4 uL[40]; uniform int uNL;
uniform highp sampler2DShadow uSh0; uniform highp sampler2DShadow uSh1; uniform highp sampler2DShadow uSh2; uniform highp sampler2DShadow uSh3; uniform highp sampler2DShadow uSh4;
uniform mat4 uShM[5]; uniform vec4 uShP[5]; // x = 1/크기, y = 무름(텍셀), z = 치우침
uniform vec3 uCam; uniform vec3 uWorld; uniform float uTime; uniform float uBounce; uniform float uBounceR;
const vec2 PD[12] = vec2[12](vec2(-0.326,-0.406),vec2(-0.840,-0.074),vec2(-0.696,0.457),vec2(-0.203,0.621),vec2(0.962,-0.195),vec2(0.473,-0.480),vec2(0.519,0.767),vec2(0.185,-0.893),vec2(0.507,0.064),vec2(0.896,0.412),vec2(-0.322,-0.933),vec2(-0.792,-0.598));
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float shTap(int i, vec3 c){ if (i == 0) return texture(uSh0, c); if (i == 1) return texture(uSh1, c); if (i == 2) return texture(uSh2, c); if (i == 3) return texture(uSh3, c); return texture(uSh4, c); }
float shadowOf(int i, vec3 p, vec3 n, float soft){
  if (i < 0) return 1.0;
  vec4 P = uShM[i] * vec4(p + n * uShP[i].z, 1.0); if (P.w <= 0.0) return 1.0;
  vec3 c = P.xyz / P.w * 0.5 + 0.5; if (any(lessThan(c.xy, vec2(0.0))) || any(greaterThan(c.xy, vec2(1.0))) || c.z > 1.0) return 1.0;
  float r = uShP[i].x * (1.0 + uShP[i].y * soft), a = ign(gl_FragCoord.xy) * 6.2831; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); float s = 0.0;
  for (int k = 0; k < 12; k++) s += shTap(i, vec3(c.xy + R * PD[k] * r, c.z - 0.0005));
  return s / 12.0;
}
float D_ggx(float nh, float a){ float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
float V_smith(float nv, float nl, float a){ float a2 = a * a; float gv = nl * sqrt(nv * nv * (1.0 - a2) + a2), gl = nv * sqrt(nl * nl * (1.0 - a2) + a2); return 0.5 / max(1e-6, gv + gl); }
vec3 F_schlick(vec3 f0, float vh){ return f0 + (1.0 - f0) * pow(1.0 - vh, 5.0); }
// 빛 i가 점 p에 주는 것: L(빛 쪽 단위), 들어오는 복사(색 × 세기 × 감쇠 × 원뿔 × 그림자), 넓이(반지름·크기 — 거칠기 넓힘)
struct Hit { vec3 L; vec3 E; float spread; float d; };
Hit lightAt(int i, vec3 p, vec3 n, vec3 R, bool spec){
  vec4 a = uL[i*5], b = uL[i*5+1], c = uL[i*5+2], e = uL[i*5+3], f = uL[i*5+4];
  int t = int(a.w + 0.5); Hit h; h.spread = 0.0;
  if (t == 2) { h.L = -b.xyz; h.E = c.rgb; h.d = 1e4; h.spread = e.w * 0.5; }
  else {
    vec3 lp = a.xyz;
    if (t == 3) { // 면: 대표점(반사 광선에 가장 가까운 면 위 점 — Karis) · 확산은 가운데
      vec3 toC = a.xyz - p; vec3 pn = b.xyz;
      if (spec) { float dn = dot(R, pn); if (abs(dn) > 1e-4) { float tt = dot(toC, pn) / dn; vec3 q = p + R * max(tt, 0.0) - a.xyz;
        lp = a.xyz + e.xyz * clamp(dot(q, normalize(e.xyz)) / max(1e-4, length(e.xyz)), -1.0, 1.0) + f.xyz * clamp(dot(q, normalize(f.xyz)) / max(1e-4, length(f.xyz)), -1.0, 1.0); } }
      h.spread = max(length(e.xyz), length(f.xyz));
    } else if (spec && e.w > 0.0) { vec3 toC = a.xyz - p; vec3 cr = dot(toC, R) * R - toC; lp = a.xyz - cr * clamp(e.w / max(1e-4, length(cr)), 0.0, 1.0); h.spread = e.w; }
    else h.spread = e.w;
    vec3 v = lp - p; float d2 = max(dot(v, v), 1e-4); h.d = sqrt(d2); h.L = v / h.d;
    float k = 1.0 / (d2 + max(e.w * e.w, 0.0025)); // 빛 반지름(최소 5 cm)으로 자름 — 벽 바로 앞 빛의 광점·넘침(RT4 장 I) 막기
    if (t == 1) { float x = clamp((dot(-h.L, b.xyz) - b.w) / c.w, 0.0, 1.0); k *= x * x * (3.0 - 2.0 * x); }
    if (t == 3) k *= max(dot(-normalize(a.xyz - p), b.xyz), 0.0);
    h.E = c.rgb * k;
  }
  return h;
}
// 직접광 합(확산 + GGX) — spec만(투과 겉면)도
vec3 direct(vec3 p, vec3 n, vec3 v, vec3 base, float metal, float rough, vec3 f0, float sss, vec3 sssCol, float diffK){
  vec3 R = reflect(-v, n), sum = vec3(0.0); float nv = max(dot(n, v), 1e-4), a = rough * rough;
  for (int i = 0; i < 8; i++) { if (i >= uNL) break;
    Hit hd = lightAt(i, p, n, R, false), hs = lightAt(i, p, n, R, true);
    float sh = shadowOf(int(uL[i*5+4].w), p, n, hd.spread / max(0.05, hd.d) * 40.0);
    float nl = dot(n, hd.L), wrap = mix(max(nl, 0.0), max((nl + 0.5) / 1.5, 0.0), sss);
    vec3 dif = base * (1.0 - metal) * diffK / PI * wrap * mix(vec3(1.0), sssCol, sss * (1.0 - max(nl, 0.0)));
    float nls = max(dot(n, hs.L), 0.0); vec3 H = normalize(hs.L + v); float nh = max(dot(n, H), 0.0), vh = max(dot(v, H), 0.0);
    float a2 = clamp(a + hs.spread / max(0.05, 2.0 * hs.d), 0.002, 1.0), norm = (a / a2) * (a / a2);
    vec3 sp = D_ggx(nh, a2) * norm * V_smith(nv, nls, a2) * F_schlick(f0, vh) * nls;
    sum += (dif * hd.E + sp * hs.E) * sh;
    // 한 번 튐 근사(동굴 벽·바닥이 되비춤 — 그림자 없음 · 감싼 빛 · uBounce = 장면 평균 반사율 근사 · 빛 가까이에서 터지지 않게 d²/(d²+R²))
    sum += base * (1.0 - metal) * diffK / PI * max((dot(n, hd.L) + 1.0) * 0.5, 0.0) * hd.E * uBounce * (hd.d * hd.d / (hd.d * hd.d + uBounceR * uBounceR));
  }
  return sum;
}
// 점 p가 받는 빛(방향 무시 · 그림자 포함) — 부피 안 산란 근사
float hgPhase(float c, float g){ float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5)); }
// 점 p에서 눈(v 쪽)으로 흩어지는 빛: Σ 받는 빛 × HG 위상(빛이 가는 방향 −L ↔ 눈 쪽 v)
// RT-Q2 uLin[i] = 빛 i가 이 투과 물체 **안**을 비추는 몫: 안에 있는 빛(물속 PoolGlow) 1 · 바깥 빛은 CAUSTIC(Cycles는 그림자 광선이 굴절 겉면을 못 지나 안쪽 부피는 커스틱 길로만 밝음 — 결정 전체가 고른 청록 판이 된 까닭)
uniform float uLin[8];
vec3 inscatter(vec3 p, vec3 v, float g){ vec3 s = vec3(0.0); for (int i = 0; i < 8; i++) { if (i >= uNL) break; if (uLin[i] <= 0.0) continue; Hit h = lightAt(i, p, vec3(0.0, 0.0, 1.0), vec3(0.0, 0.0, 1.0), false); s += uLin[i] * h.E * hgPhase(dot(-h.L, v), g) * shadowOf(int(uL[i*5+4].w), p, vec3(0.0), 0.0); } return s; }
vec3 envSpec(vec3 f0, float rough, float nv){ // 세계 색 고른 환경 · Karis 모바일 근사(분할 합)
  vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022), c1 = vec4(1.0, 0.0425, 1.04, -0.04); vec4 r = rough * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; vec2 AB = vec2(-1.04, 1.04) * a004 + r.zw; return uWorld * (f0 * AB.x + AB.y);
}
// RT-STRIPES-01: 낮은 정밀도 모의(시험만 — setRtShaderDefines(['RT_HALF'])): 중간 값을 fp16으로 반올림해 mediump/느슨한 정밀도 GPU를 흉내 냄. 평소엔 그대로.
#ifdef RT_HALF
float h16(float x){ return uintBitsToFloat((floatBitsToUint(x) + 0x1000u) & 0xFFFFE000u); } // 가수 10비트로 반올림(pack/unpackHalf 쌍은 컴파일러가 접어 없애서 안 씀)
vec3 h16(vec3 v){ return vec3(h16(v.x), h16(v.y), h16(v.z)); }
#else
float h16(float x){ return x; }
vec3 h16(vec3 v){ return v; }
#endif
// RT-STRIPES-01 정수 해시(pcg3d — Jarzynski & Olano 2020 'Hash Functions for GPU Rendering'): 격자 점(정수)만 받아 정수 연산으로 섞음 — 예전 fract(곱) 해시는
// 곱이 25만까지 커져 fp32에서 ~1/50 칸으로 뭉치고 fp16에서는 무너짐(GPU마다 다른 무늬). 정수는 GPU·정밀도와 상관없이 같은 값.
float hash3(vec3 p){ uvec3 v = uvec3(ivec3(p)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.x >> 8u) * (1.0 / 16777216.0); }
float vnoise(vec3 x){ vec3 i = floor(x), f = h16(fract(x)); // 격자 = 정수(해시) · 칸 안 자리만 낮은 정밀도로(모의)
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ return vnoise(p) * 0.55 + vnoise(p * 2.13 + 7.1) * 0.3 + vnoise(p * 4.7 + 3.3) * 0.15; }
// 범프 근사(재질의 범프·노이즈 노드를 못 옮겼을 때) — 세계 자리 잡음의 기울기로 법선을 기울임
vec3 bumpN(vec3 n, vec3 p, float k){ float e = 0.01, h = fbm(p * 9.0); vec3 g = vec3(fbm((p + vec3(e,0,0)) * 9.0) - h, fbm((p + vec3(0,e,0)) * 9.0) - h, fbm((p + vec3(0,0,e)) * 9.0) - h) / e; return normalize(n - (g - dot(g, n) * n) * k); }
// RT-Q2 바위 잔 모양(구운 지도가 없을 때 — 근사): 세 크기 범프(덩어리·알갱이·잔 알갱이) · 화소 크기보다 잔 것은 흐려서 반짝이 깨짐 막기 · h = 큰 높이(틈 어둡게)
vec3 bumpAt(vec3 n, vec3 p, float f, float s, out float h){ float e = 0.3 / f; h = fbm(p * f);
  vec3 g = vec3(fbm((p + vec3(e,0,0)) * f) - h, fbm((p + vec3(0,e,0)) * f) - h, fbm((p + vec3(0,0,e)) * f) - h) / (e * f); return normalize(n - (g - dot(g, n) * n) * s); }
vec3 rockN(vec3 n, vec3 p, float k, out float cav){ float fw = length(fwidth(p)) + 1e-5, h0, h1, h2;
  n = bumpAt(n, p, 2.2, 0.9 * k, h0); n = bumpAt(n, p, 9.0, 0.7 * k * clamp(1.0 - fw * 9.0 * 1.5, 0.0, 1.0), h1); n = bumpAt(n, p, 38.0, 0.45 * k * clamp(1.0 - fw * 38.0 * 1.5, 0.0, 1.0), h2);
  cav = h0 * 0.6 + h1 * 0.4; return n; }
// 절차 노드(Noise·Wave·Voronoi)로 흔들리는 값의 근사: 평균 둘레 잡음(같은 노드 식은 아님 — 근사 표)
float vary(vec3 p, float f){ return fbm(p * f) * 2.0 - 1.0; }
${LAYER_PATTERNS}
// RT-Q2 얇은 막 간섭(Airy · 공기 | 막 | 공기 또는 막 아래 ior) — 파장 650·532·450 nm · 두 편광 평균 근사(s 편광 진폭)
vec3 thinFilmR(float cosI, float d, float nf, float nb){
  vec3 lam = vec3(650.0, 532.0, 450.0); float sinI2 = 1.0 - cosI * cosI, cosT = sqrt(max(0.0, 1.0 - sinI2 / (nf * nf))), cosB = sqrt(max(0.0, 1.0 - sinI2 / (nb * nb)));
  float r1 = (cosI - nf * cosT) / (cosI + nf * cosT), r2 = (nf * cosT - nb * cosB) / (nf * cosT + nb * cosB);
  vec3 dl = 4.0 * PI * nf * d * cosT / lam, c = cos(dl);
  return clamp((r1 * r1 + r2 * r2 + 2.0 * r1 * r2 * c) / (1.0 + r1 * r1 * r2 * r2 + 2.0 * r1 * r2 * c), 0.0, 1.0); }
// 물결(물 재질): 움직이는 잔물결 여섯 개의 해석 기울기 + 잡음
vec3 waterN(vec3 n, vec3 p, float t){ vec2 g = vec2(0.0); // 잔물결(잡음은 낮은 주파수만 — 높은 것은 FXAA로도 못 막는 깨짐)
  for (int i = 0; i < 6; i++) { float fi = float(i); vec2 d = vec2(cos(fi * 2.4 + 0.3), sin(fi * 2.4 + 0.3)); float k = 3.0 + fi * 2.7, w = sqrt(9.8 * k) * 0.35, amp = 0.004 / (1.0 + fi * 0.6);
    g += d * k * amp * cos(dot(d, p.xy) * k - w * t); }
  vec3 q = vec3(p.xy * 2.2, t * 0.3); float h = vnoise(q); g += vec2(vnoise(q + vec3(0.05, 0, 0)) - h, vnoise(q + vec3(0, 0.05, 0)) - h) / 0.05 * 0.025;
  vec3 b = normalize(vec3(-g, 1.0)); return n.z > 0.0 ? normalize(mix(n, b, 0.9)) : n; }
`
const HEAD = `#version 300 es
precision highp float; precision highp int;
`
/** RT-STRIPES-01 시험 손잡이: 셰이더 앞에 #define을 넣음(예 'RT_HALF' = 낮은 정밀도 모의) — 파이프라인을 만들 때 읽음(앱은 늘 빈 목록) */
let DEFINES: readonly string[] = []
export function setRtShaderDefines(d: readonly string[]): void { DEFINES = [...d] }
export function withRtDefines(src: string): string { return DEFINES.length ? src.replace(/^(#version 300 es\n)/, `$1${DEFINES.map((x) => `#define ${x} 1\n`).join('')}`) : src }

/** 겉면 꼭짓점(불투명·투과 공용) — 세계 자리·세계 법선 */
export const RT_VS = `${HEAD}layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aEmit; layout(location=3) in float aAttr;
uniform mat4 uView, uProj, uModel; out vec3 vW; out vec3 vN; out vec3 vE; out float vA;
void main(){ vec4 w = uModel * vec4(aPos, 1.0); vW = w.xyz; vN = mat3(uModel) * aNor; vE = aEmit; vA = aAttr; gl_Position = uProj * uView * w; }`

/** 불투명 겉면: GGX · 확산 · 표면 아래 근사 · 방출 · 세계 환경 · RT-Q2 바위 잔 모양(범프 근사 재질: 부드러운 법선 + 세 크기 범프 + 바탕색·거칠기 흔들기 + 코트) */
export const RT_OPAQUE_FS = `${HEAD}${COMMON}
in vec3 vW; in vec3 vN; in vec3 vE; in float vA; layout(location=0) out vec4 o;
uniform vec4 uM[8]; uniform float uFlat; uniform vec4 uSolid; uniform float uVE; uniform float uDetail;
uniform vec4 uLay[10]; uniform int uLayK; // TIDE-SKILLS2-01 겉면 층(blend-rt-scene packLayers · LAYER_VEC4)
void main(){
  // 빛 겉면(면 빛 — Cycles는 카메라에 보임) · a = 2면 한쪽만(빛 −Z 쪽) — 뒤는 검정
  if (uSolid.a > 0.0) { o = vec4(uSolid.a > 1.5 && dot(normalize(vN), uCam - vW) < 0.0 ? vec3(0.0) : uSolid.rgb, 1.0); return; }
  bool bump = uM[5].y > 0.5;
  // 범프·변위로 생긴 겉면(바위 — Cycles는 진짜 변위)은 삼각형 면 법선이면 낮은 폴리 판으로 보임(PC 11-23) → 꼭짓점 법선(사이드카 · 부드러움)
  vec3 n = (uFlat > 0.5) ? normalize(cross(dFdx(vW), dFdy(vW))) : normalize(vN); vec3 v = normalize(uCam - vW); if (dot(n, v) < 0.0) n = -n;
  vec3 ng = n, base = uM[0].rgb; float rough = uM[1].y, cav = 0.5;
  if (bump) {
    n = rockN(n, vW, uDetail, cav);
    base *= mix(0.45, 1.5, fbm(vW * 0.9 + 3.7)) * mix(0.8, 1.2, vnoise(vW * 23.0)) * mix(0.55, 1.15, smoothstep(0.25, 0.75, cav));
    rough *= 1.0 + 0.45 * vary(vW, 3.0);
  }
  float coatK = uM[7].w;
  // TIDE-SKILLS2-01 젖은 선·흘러내린 줄·틈 때·소금꽃(Blender 'Wet Line'·'Drip Mask'·'Crevice Darken'·'Salt Bloom Mix'와 같은 값 — 사이드카 surfaceLayers):
  // 젖은 선 높이·소금꽃 양은 물체 속성(시간 키 → tracks 'prop:') · 볼록은 점 속성(vA) — 재생·끌기 때 장면과 함께 바뀜(ART-TIME-01). 줄무늬 Wave는 같은 주파수의 잡음 띠(근사)
  if (uLayK == 2) {
    float wz = clamp((vW.z - uLay[0].x) / (abs(uLay[0].y - uLay[0].x) > 1e-4 ? uLay[0].y - uLay[0].x : -1e-4), 0.0, 1.0);
    // RT-STRIPES-01: 흘러내린 줄은 주기 2π/(6·배율·20) = 3.3 cm(배율 1.6) — 동굴 벽을 몇 m 밖에서 보면 화소보다 촘촘해 되접힘 → 대역 제한(dripStreak)
    // TIDE-SALT-01 'Drip Slope': 줄은 가파른 면에만(|법선 z| → 1..0 · 누운 둔덕 윗면의 세로 결 — PC P42) · 범프 전 법선(Blender Geometry Normal)
    float dsl = uLay[8].w > 0.5 ? clamp(mix(uLay[9].x, uLay[9].y, clamp((abs(ng.z) - uLay[8].y) / max(1e-4, uLay[8].z - uLay[8].y), 0.0, 1.0)), 0.0, 1.0) : 1.0;
    float wet = max(wz, dsl > 0.0 ? dripStreak(vW, uLay[1].w, uLay[1].y) * uLay[1].z * dsl : 0.0);
    base *= mix(1.0, uLay[0].z, wet); rough = mix(rough, uLay[0].w, wet); coatK = max(coatK, wet * uLay[1].x);
    if (uLay[3].w > 0.5) {
      base *= mix(uLay[4].z, uLay[4].w, clamp((vA - uLay[4].x) / max(1e-4, uLay[4].y - uLay[4].x), 0.0, 1.0));
      float ridgeM = clamp((vA - uLay[2].x) / max(1e-4, uLay[2].y - uLay[2].x), 0.0, 1.0), b;
      if (uLay[5].x > 0.0) {
        // TIDE-SALT-01 소금 결정 피복: 피는 자리(능선 'Ridge Mask' ∨ 틈 가장자리 'Crevice Rim' × 무게) × 소금꽃 양(시간) × 마름 → 'Bloom Cover'
        //  덩이 = 잔 잡음 + 덮임 × 'Bloom Spread'가 'Bloom Crust Mask' 문턱을 넘는 곳(smoothstep) × 'Bloom Opacity' · 사이는 'Bloom Film' 엷은 막
        float rim = clamp((vA - uLay[7].x) / max(1e-4, uLay[7].y - uLay[7].x), 0.0, 1.0) * (1.0 - clamp((vA - uLay[7].y) / max(1e-4, uLay[7].z - uLay[7].y), 0.0, 1.0)) * uLay[7].w;
        float cover = clamp(max(ridgeM, rim) * uLay[2].z * (1.0 - wet), 0.0, 1.0), miss = 0.0, fwp = length(fwidth(vW)), fwc = fwidth(cover); b = 0.0;
        if (cover > 0.0) { // 피는 자리 밖(벽 대부분 — 진짜 장면 능선 몫 ~30 %)은 잡음을 안 셈(GPU 비용) · fwidth는 갈래 밖에서(균일 흐름)
          float sc = crustNoise(vW, uLay[5].x, uLay[5].y, uLay[5].z, uLay[9].z > 1.0 ? uLay[9].z : 2.0, fwp, miss) + cover * uLay[6].z;
          float e = 1.7 * miss + 0.5 * uLay[6].z * fwc + 1e-4; // 문턱 넓이: 빠진 옥타브 퍼짐 + 덮임 기울기(화소 사이)
          b = clamp(smoothstep(uLay[6].x - e, uLay[6].y + e, sc) * uLay[5].w + cover * uLay[6].w, 0.0, 1.0); }
      } else b = clamp(ridgeM * uLay[2].z * (1.0 - wet), 0.0, 1.0); // 옛 답(피복 값 없음) — 예전 그대로
      base = mix(base, uLay[3].rgb * mix(1.0, uLay[8].x, wet), b); rough = mix(rough, uLay[2].w, b);
    }
  }
  if (uM[5].x > 0.5) n = waterN(n, vW, uTime);
  float metal = uM[1].x, ior = uM[1].z, trans = uM[1].w; rough = clamp(rough, 0.03, 1.0);
  vec3 f0 = mix(vec3(pow((ior - 1.0) / (ior + 1.0), 2.0)), base, metal);
  float nv = max(dot(n, v), 1e-4);
  vec3 col = direct(vW, n, v, base, metal, rough, f0, uM[3].w, uM[3].rgb, 1.0 - trans);
  col += base * (1.0 - metal) * (1.0 - trans) * uWorld + envSpec(f0, rough, nv) + (uVE > 0.5 ? vE : uM[2].rgb);
  // 코트(젖은 막 · Principled Coat): 날카로운 반사 한 겹(범프 아래 큰 모양 법선) — 잔 알갱이는 막 밑에 있음
  if (coatK > 0.0 && uDetail > 0.9) col += coatK * direct(vW, normalize(mix(ng, n, 0.35)), v, vec3(0.0), 0.0, 0.06, vec3(0.04), 0.0, vec3(1.0), 0.0);
  o = vec4(col, 1.0);
#ifdef RT_NORMALS
  o = vec4(n * 0.5 + 0.5, 1.0); // TIDE-ROCK-01 시험·대조만: 셰이딩 법선(세계) — Cycles 법선 그림과 견줌
#endif
#ifdef RT_ALBEDO
  o = vec4(base, 1.0); // 바탕색(층 다 넣은 뒤) — Cycles Base Color 그림과 견줌
#endif
}`

/** 투과 겉면(결정·물): 화면 공간 굴절(채널마다 IOR — 분산) · 두께 흡수 · 프레넬 · 화면 공간 반사 · 빛 반짝임
 *  RT-Q2: 면 법선(날카로운 면) · 거칠기 흔들기(서리·줄무늬 근사) · 흐림 = 거칠기²(예전 거칠기 × 7 → 결정 전체가 흐린 우윳빛) · 안쪽 한 번 되비침 · 점마다 방출(나이) · 물은 굴절 길 따라 산란 두 점 */
export const RT_TRANS_FS = `${HEAD}${COMMON}
in vec3 vW; in vec3 vN; in vec3 vE; in float vA; layout(location=0) out vec4 o;
uniform vec4 uM[8]; uniform float uFlat; uniform float uVE; uniform float uGlint;
uniform vec4 uLay[10]; uniform int uLayK; // TIDE-SKILLS2-01 겉면 층(LAYER_VEC4)
uniform sampler2D uOpaque; uniform highp sampler2D uDepth; uniform highp sampler2D uBack; uniform float uBackOn; uniform mat4 uView, uProj, uInvProj; uniform vec2 uScreen; uniform float uThick; uniform int uSsr;
vec3 viewAt(float d, vec2 uv){ vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
vec3 viewOf(vec2 uv){ return viewAt(texture(uDepth, uv).r, uv); }
vec2 uvOf(vec3 vp){ vec4 c = uProj * vec4(vp, 1.0); return c.xy / c.w * 0.5 + 0.5; }
vec3 ssr(vec3 vp, vec3 rv, float lod, out float hit){
  hit = 0.0; if (uSsr <= 0) return vec3(0.0);
  float stepL = 0.08; vec3 p = vp + rv * stepL * ign(gl_FragCoord.xy);
  for (int i = 0; i < 32; i++) { if (i >= uSsr) break; p += rv * stepL; stepL *= 1.25; vec2 uv = uvOf(p); if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) || p.z > -0.01) break;
    float sz = viewOf(uv).z; if (sz > p.z && sz - p.z < stepL * 2.0) { vec2 e = smoothstep(0.0, 0.1, uv) * smoothstep(1.0, 0.9, uv); hit = e.x * e.y; return textureLod(uOpaque, uv, lod).rgb; } }
  return vec3(0.0);
}
vec3 behindAt(vec3 vp, vec3 rd, float thick, vec2 suv, float lod, int c){
  vec2 uv = uvOf(vp + rd * max(thick, 0.02)); if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) || viewOf(uv).z > vp.z) uv = suv;
  return textureLod(uOpaque, uv, lod).rgb;
}
void main(){
  vec3 nf = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 n = uFlat > 0.5 ? nf : normalize(vN); vec3 v = normalize(uCam - vW); bool inside = dot(n, v) < 0.0; if (inside) n = -n;
  bool water = uM[5].x > 0.5, frost = uM[5].y > 0.5;
  if (water) n = waterN(n, vW, uTime);
  if (frost && !water) n = bumpN(n, vW, 0.02);
  vec3 base = uM[0].rgb; float metal = uM[1].x, rough = uM[1].y, ior = uM[1].z, trans = uM[1].w, disp = uM[2].w;
  if (frost && !water) rough *= 1.0 + 0.8 * vary(vW, 5.0); // 서리·줄무늬(텍스처 노드)가 거칠기를 흔듦 — 평균 둘레
  // TIDE-SKILLS2-01 결정 겉면 층(Blender 'Striations'·'Milky Base'·'Smudges'와 같은 값): 성장 줄 = 결정 축 높이(점 속성 vA)의 톱니 띠(Wave SAW — 결정마다 자기 축) ·
  // 뿌리 쪽 흐림 · 얼룩·지문(낮은 주파수 잡음의 높은 쪽) — 면마다·띠마다 광택이 달라 고른 유리 광택(CG 느낌)이 깨짐. 거칠기 평균에서는 이 몫을 뺐음(사이드카 force)
  if (uLayK == 1) {
    rough += uLay[0].y * sawBand(vA * uLay[0].x); // RT-STRIPES-01 대역 제한
    rough += mix(uLay[1].x, uLay[1].y, clamp((vA - uLay[0].z) / (abs(uLay[0].w - uLay[0].z) > 1e-5 ? uLay[0].w - uLay[0].z : 1e-5), 0.0, 1.0));
    if (uLay[2].x > 0.0) rough += uLay[2].w * clamp((fbm(vW * uLay[2].x) - uLay[2].y) / max(1e-4, uLay[2].z - uLay[2].y), 0.0, 1.0);
  }
  rough = clamp(rough, 0.02, 1.0); float a = rough * rough;
  float nv = max(dot(n, v), 1e-4); vec3 f0 = mix(vec3(pow((ior - 1.0) / (ior + 1.0), 2.0)), base, metal); vec3 F = F_schlick(f0, nv);
  vec2 suv = gl_FragCoord.xy / uScreen; vec3 vp = (uView * vec4(vW, 1.0)).xyz, vn = normalize(mat3(uView) * n), vv = normalize(-vp);
  float behind = viewOf(suv).z; float thick = clamp(vp.z - behind, 0.0, uThick);
  // RT-Q4: 진짜 두께 = 투과 물체 **뒷면** 깊이(뒷면 깊이 그림 — 가장 먼 투과 겉면 · 불투명보다 앞까지)까지 — 예전엔 뒤 벽까지(늘 상한 0.25 m라 면마다 같은 두께)
  // TIDE-SKILLS-01 두 겉면 굴절(Wyman 2005 'An Approximate Image-Space Approach for Interactive Refraction'을 빌림): 뒷면 깊이 그림의 화면 미분으로
  // **뒷면 법선**을 되살려 나가는 굴절(Snell)을 한 번 더 — 결정 판이 뒤를 크게 꺾어 보이고(프리즘), 임계각을 넘는 길은 **안쪽 전반사**(밝은 면·흰 끝·모서리 빛).
  // 미분은 균일한 흐름에서만 맞으므로 가지 밖에서 셈 · 뒷면 그림이 없거나(물·끔) 미분이 깨진 화소는 예전 한 겉면 길.
  float bdR = uBackOn > 0.5 ? texture(uBack, suv).r : 0.0; vec3 pb = viewAt(max(bdR, 1e-6), suv);
  // 이웃 화소 미분(dFdx — 2×2 묶음)은 깊이 정밀도 때문에 법선이 화소마다 흔들려 전반사가 얼룩졌음 → 2화소 떨어진 뒷면 점 넷의 가운데 차분
  vec2 px2 = 2.0 / uScreen; vec2 ux = vec2(px2.x, 0.0), uy = vec2(0.0, px2.y);
  float bxp = texture(uBack, suv + ux).r, bxm = texture(uBack, suv - ux).r, byp = texture(uBack, suv + uy).r, bym = texture(uBack, suv - uy).r;
  bool nbOk = uBackOn > 0.5 && bxp > 0.0 && bxm > 0.0 && byp > 0.0 && bym > 0.0;
  vec3 nbC = nbOk ? cross(viewAt(bxp, suv + ux) - viewAt(bxm, suv - ux), viewAt(byp, suv + uy) - viewAt(bym, suv - uy)) : vec3(0.0); float nbL = dot(nbC, nbC);
  vec3 nb = nbL > 1e-14 ? normalize(nbC) : vec3(0.0, 0.0, -1.0); if (nb.z > 0.0) nb = -nb; // 바깥쪽 = 눈에서 멀어지는 쪽
  float edgeB = clamp(length(fwidth(nb)) * 0.6, 0.0, 1.0); // 뒷면 법선이 한 화소 안에서 크게 바뀜 = 결정 모서리·끝(면이 만나는 곳)
  if (uBackOn > 0.5) { float bd = bdR; if (bd > 0.0) { float far = max(viewAt(bd, suv).z, behind); if (far < vp.z - 1e-4) thick = clamp(vp.z - far, 0.0, uThick); } }
  bool two = bdR > 0.0 && !water && nbL > 1e-14 && thick > 1e-3;
  float lod = clamp(a * 14.0, 0.0, 6.0);
  vec3 refr, inner = vec3(0.0), tirC = vec3(0.0); vec3 rdG = refract(-vv, vn, 1.0 / max(1.0001, ior));
  float ki = mix(0.06, 0.5, pow(1.0 - nv, 1.5)), tirN = 0.0;
  vec3 tirG = two ? uGlint * direct(vW, -normalize(transpose(mat3(uView)) * nb), v, vec3(1.0), 0.0, max(0.04, rough * 0.8), vec3(0.04), 0.0, vec3(1.0), 0.0) : vec3(0.0); // 빛 고리는 한 번(채널마다 아님)
  for (int c = 0; c < 3; c++) { // 빨강·초록·파랑 — Cauchy 분산(C·d·F 선)
    float ic = ior + (float(c) - 1.0) * (ior - 1.0) * disp * 0.5; vec3 rd = refract(-vv, vn, 1.0 / max(1.0001, ic));
    if (dot(rd, rd) < 1e-6) rd = reflect(-vv, vn);
    if (two) {
      vec3 pexit = vp + rd * thick; // 뒷면에 닿는 자리(두께만큼 — 뒷면 깊이로 잰 값)
      float cI = dot(rd, nb), kx = 1.0 - ic * ic * (1.0 - cI * cI); // Snell 안 → 밖(η = n): kx < 0 = 전반사
      // 임계각 둘레를 부드럽게(뒷면 법선이 화소마다 조금씩 흔들려 전반사가 점점이 켜졌다 꺼지는 것을 막음 — 진짜 결정도 면이 아주 평평하지 않음)
      float tw = 1.0 - smoothstep(-0.12, 0.22, kx);
      vec3 ex = kx > 0.0 ? refract(rd, -nb, ic) : rd;
      float dist = clamp(pexit.z - behind, 0.05, 3.0); // 뒷면에서 불투명 뒤까지
      vec2 uv2 = uvOf(pexit + ex * dist); if (any(lessThan(uv2, vec2(0.0))) || any(greaterThan(uv2, vec2(1.0))) || viewOf(uv2).z > pexit.z) uv2 = uvOf(pexit);
      refr[c] = textureLod(uOpaque, clamp(uv2, 0.0, 1.0), lod)[c] * (1.0 - tw);
      // 전반사: 결정 안에서 되튄 빛 — 반사 방향 쪽 둘레(흐림) + 장면 빛의 안쪽 반짝임(뒷면 법선 기준 · 날카롭게). Cycles에서 끝·모서리가 하얗게 빛나는 까닭
      vec3 rr = reflect(rd, -nb); vec2 tuv = clamp(uvOf(pexit + rr * max(thick, 0.05) * 2.0), 0.0, 1.0);
      tirC[c] = tw * (textureLod(uOpaque, tuv, lod + 2.0)[c] + tirG[c]);
      tirN += tw / 3.0;
    } else refr[c] = behindAt(vp, rd, thick, suv, lod, c)[c];
    // 안쪽 한 번 되비침(뒷면에서 반사된 빛이 앞으로 — 결정 면마다 밝은 판이 생기는 까닭의 근사): 굴절 광선을 앞면 법선으로 되비춰 한 번 더 읽음 · 세기 = 안쪽 프레넬(비스듬할수록 큼)
    // 채널마다 — 길이 길어(두께 × 1.6 · 두 번 꺾임) 분산 무지개가 앞 굴절보다 크게 벌어짐(Cycles 결정 가장자리 무지개의 근사)
    if (uM[5].x < 0.5) { vec3 rb = reflect(rd, -vn); inner[c] = behindAt(vp, normalize(rb + rd * 0.3), thick * 1.6, suv, lod + 1.0, c)[c] * ki; }
  }
  // 비스듬히 보면 안 길이가 김 — 한 겉면 길은 두께 상한(가정 값)이라 1/cos로 늘림. TIDE-SKILLS2-01: 두 겉면 길의 thick는 **앞면 ↔ 진짜 뒷면 깊이 차**(시선 따라 잰 현의 길이)라
  // 1/cos를 또 곱하면 두 번 셈(비스듬한 면이 지나치게 짙어짐 — 흡수를 진짜 값 σ = 0.83/m로 올리자 장 II 결정이 Cycles보다 어두워짐 0.333 → 0.310 / 0.399)
  vec3 sigma = uM[4].rgb; vec3 T = exp(-sigma * thick / (two ? 1.0 : max(0.25, nv)));
  // 전반사 몫은 거의 다 되돌아옴(손실 = 흡수 T만) · 모서리(edgeB)는 면이 만나 짧은 길로 빛이 모이는 곳 — 전반사 색을 조금 더(ASSUMPTION TIDE-SKILLS-EDGE 0.5)
  // TIDE-SKILLS2-01: 결정 안에 갇힌 빛(안쪽 되비침 · 전반사)은 현을 여러 번 지남 → 같은 흡수가 거듭 먹힘(Cycles 결정 몸통이 청록으로 깊은 까닭 — 곧게 지나는 빛만 엷음).
  // 안쪽 되비침 길 ≈ 현 1.6개(위 읽기 거리와 같음) · 전반사 길 ≈ 현 3개(ASSUMPTION TIDE-SKILLS2-TIR3 — 경로 추적 아님)
  vec3 transmitted = (refr * T + inner * pow(T, vec3(1.6)) + tirC * (1.0 + 0.5 * edgeB) * T * T * T) * base;
  float hit; vec3 rv = reflect(-vv, vn); vec3 refl = ssr(vp, rv, max(1.0, lod), hit);
  // 못 찾은 반사 = 화면 탐침(불투명 그림 — 반사 방향 쪽으로 밀어 읽음): 세계가 검은 동굴에서도 둘레 빛이 비침(근사)
  vec3 probe = max(uWorld, textureLod(uOpaque, clamp(suv + rv.xy * 0.28, 0.0, 1.0), 2.5 + a * 4.0).rgb); refl = mix(probe, refl, hit);
  // 결정 안 반짝임(내부 전반사 근사): 뒤집은 법선으로 빛 반사를 한 번 더 · 거칠기 두 배
  vec3 glint = trans > 0.9 && uM[6].a > 0.0 && !water ? uGlint * direct(vW, -n, v, vec3(1.0), 0.0, min(1.0, rough * 1.5 + 0.05), vec3(0.2), 0.0, vec3(1.0), 0.0) * T * 0.6 : vec3(0.0);
  // 부피 안 산란(물·결정의 Volume Scatter 근사): 받는 빛 × 산란색 × (1 − 통과) · 물은 굴절 길 위 두 점(물속 빛 PoolGlow가 물 전체를 밝힘)
  vec3 inscat;
  // 물 부피 산란은 안개 광선 걸음(물 상자)이 맡음 — 여기서 또 세지 않음
  if (water) inscat = vec3(0.0);
  else inscat = inscatter(vW, v, uM[5].z);
  inscat *= uM[6].rgb * (1.0 - exp(-uM[6].a * thick));
  vec3 sp = direct(vW, n, v, base, metal, rough, f0, 0.0, vec3(1.0), 1.0 - trans);
  vec3 dif = base * (1.0 - metal) * (1.0 - trans) * uWorld;
  vec3 em = uVE > 0.5 ? vE : uM[2].rgb;
  // RT-Q4: 결정 속 방출 — 방출은 겉면 양쪽(ASSUMPTION RT-Q4-EMIT2 · Cycles 방출은 양면)이라 굴절해 들어간 시선이 **안쪽 벽마다** 방출을 다시 봄 · 안쪽 되비침(비스듬할수록 — 임계각 40° 넘는 길은 전반사)으로 모여
  // 되비친 몫의 등비 합 R/(1 − R·T)(매끈하면 정면 ≈ 0.04 · 비스듬할수록 0.9로 · 거친 겉면은 유리 안쪽 고른 되비침 ≈ 1 − (1 − R̄)/n² ≈ 0.62 쪽으로 반만 — 거칠기가 화소마다 흔들려 면 안에서도 밝기가 다름) — 모서리·끝·비스듬한 면이 밝고 정면은 덜(면마다 다른 밝기) · 예전엔 앞 겉면 방출 하나만 더해 어린(빛나는) 결정이 고른 하늘색 판(PC P38 프레임 471)
  vec3 emIn = vec3(0.0);
  if (!water) { float cosT = sqrt(max(0.0, 1.0 - (1.0 - nv * nv) / (ior * ior))), Rin = mix(mix(0.04, 0.9, pow(1.0 - nv, 1.2)), 0.62, 0.5 * smoothstep(0.05, 0.45, rough)); vec3 Tin = exp(-sigma * thick / max(0.25, cosT));
    // TIDE-SKILLS-01: 두 겉면 길이면 되비침을 뒷면에서 정함 — 전반사 길(tirN)은 빛이 결정 안에 갇혀 안쪽 벽마다 방출을 다시 봄(흰 끝·밝은 면), 빠져나가는 길은 덜(어두운 동굴이 보임)
    if (two) Rin = mix(Rin * 0.6, 0.92, tirN);
    emIn = em * base * Tin * Rin / (1.0 - Rin * Tin); }
  vec3 col = (1.0 - F) * (transmitted + inscat + emIn) * trans + F * refl * (1.0 - rough * 0.5) + sp + glint + dif + em;
  o = vec4(col, 1.0);
}`

/** RT-Q2 얇은 막(Thin Wall + Thin Film — 조수정 결정 속 균열 TW_FractureMat): 굴절 없이 지나가는 막 · 반사 = 얇은 막 간섭 무지개 × (화면 반사 + 빛 반짝임)
 *  섞기 ONE, ONE_MINUS_SRC_ALPHA(a = 평균 반사율) · 깊이는 안 씀 · 결정이 이 그림을 굴절해 읽도록 결정보다 먼저 그림(결정 속 막이 결정 너머로 보임) */
export const RT_FILM_FS = `${HEAD}${COMMON}
in vec3 vW; in vec3 vN; in vec3 vE; layout(location=0) out vec4 o;
uniform vec4 uM[8]; uniform sampler2D uOpaque; uniform vec2 uScreen;
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(uCam - vW); if (dot(n, v) < 0.0) n = -n;
  float nv = max(dot(n, v), 1e-3), d = uM[7].y > 0.0 ? uM[7].y : 300.0, nf = max(1.01, uM[7].z), rough = clamp(uM[1].y, 0.02, 1.0);
  vec3 R = thinFilmR(nv, d, nf, uM[7].x > 0.5 ? 1.0 : max(1.0, uM[1].z));
  vec2 suv = gl_FragCoord.xy / uScreen; vec3 r = reflect(-v, n);
  vec3 env = max(uWorld, textureLod(uOpaque, clamp(suv + r.xy * 0.2, 0.0, 1.0), 2.0).rgb);
  // 빛 반짝임: 거울 같은 막(거칠기 작음)의 GGX 직접광 — 프레넬 대신 막 반사율 R
  vec3 sp = direct(vW, n, v, vec3(0.0), 0.0, rough, vec3(1.0), 0.0, vec3(1.0), 0.0);
  vec3 c = R * (env + sp);
  float al = clamp((R.r + R.g + R.b) / 3.0, 0.0, 0.95);
  o = vec4(c, al);
}`

/** 그림자 지도: 깊이만 */
export const SHADOW_VS = `${HEAD}layout(location=0) in vec3 aPos; uniform mat4 uLVP, uModel; void main(){ gl_Position = uLVP * uModel * vec4(aPos, 1.0); }`
export const SHADOW_FS = `${HEAD}out vec4 o; void main(){ o = vec4(1.0); }`

/** 화면 한 장 삼각형 */
export const QUAD_VS = `${HEAD}out vec2 vUv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`

/** 안개·빛 산란(낮은 해상도): 눈 → 깊이 자리 광선 걸음 · 높이 감쇠 세계 안개 + 부피 상자(최대 2) · HG 위상 · 그림자 지도 빛살 → rgb = 안으로 흩어진 빛, a = 통과율 */
export const FOG_FS = `${HEAD}${COMMON}
in vec2 vUv; out vec4 o;
uniform highp sampler2D uDepth; uniform mat4 uInvViewProj; uniform vec4 uFog; uniform vec3 uFogCol; uniform int uSteps; uniform float uFar;
uniform vec4 uBoxLo[2]; uniform vec4 uBoxHi[2]; uniform vec4 uBoxCol[2]; // lo.w = 밀도, hi.w = g, col.a = 높이 감쇠(m)
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5)); }
void main(){
  float z = texture(uDepth, vUv).r; vec4 w = uInvViewProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 P = w.xyz / w.w;
  vec3 rd = P - uCam; float L = min(length(rd), uFar); rd = normalize(rd);
  float dt = L / float(uSteps), t = dt * ign(gl_FragCoord.xy); vec3 S = vec3(0.0); float Tr = 1.0;
  for (int s = 0; s < 64; s++) { if (s >= uSteps) break; vec3 p = uCam + rd * t;
    float hgt = max(p.z - uFog.w, 0.0); vec3 sc = uFogCol * uFog.x * exp(-hgt / max(0.01, uFog.y)); float g = uFog.z;
    for (int b = 0; b < 2; b++) { if (uBoxLo[b].w <= 0.0) continue; if (all(greaterThan(p, uBoxLo[b].xyz)) && all(lessThan(p, uBoxHi[b].xyz))) {
      float k = uBoxLo[b].w * exp(-max(p.z - uBoxLo[b].z, 0.0) / max(0.01, uBoxCol[b].a)); sc += uBoxCol[b].rgb * k; g = uBoxHi[b].w; } }
    float dens = (sc.r + sc.g + sc.b) / 3.0;
    if (dens > 1e-6) {
      vec3 Ls = vec3(0.0);
      for (int i = 0; i < 8; i++) { if (i >= uNL) break; Hit h = lightAt(i, p, vec3(0.0, 0.0, 1.0), rd, false);
        Ls += h.E * hg(dot(rd, h.L), g) * shadowOf(int(uL[i*5+4].w), p, vec3(0.0), 0.0); }
      Ls += uWorld * 0.25; // 세계 빛(고른)
      float a = exp(-dens * dt); S += Tr * sc * Ls * (1.0 - a) / max(dens, 1e-6); Tr *= a; }
    t += dt; }
  o = vec4(S, Tr);
}`

/** 합치기: 겉면 × 통과율 + 안개 · 블룸 고르기용 HDR */
export const COMPOSE_FS = `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uHdr; uniform sampler2D uFogT; uniform float uFogOn;
void main(){ vec3 c = texture(uHdr, vUv).rgb; if (uFogOn > 0.5) { vec4 f = texture(uFogT, vUv); c = c * f.a + f.rgb; }
  // NaN·무한대·반정밀 넘침 막기(검은 화소 — RT4 장 I)
  c = clamp(c, 0.0, 6.0e4); if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); o = vec4(c, 1.0); }`
/** 블룸 내리기(13탭 — CoD 방식 근사) · 첫 단은 부드러운 문턱 */
export const DOWN_FS = `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uFirst; uniform float uThresh;
vec3 s(vec2 d){ return texture(uSrc, vUv + d * uTexel).rgb; }
void main(){ vec3 c = s(vec2(0)) * 0.125 + (s(vec2(-1,-1)) + s(vec2(1,-1)) + s(vec2(-1,1)) + s(vec2(1,1))) * 0.125
  + (s(vec2(-2,0)) + s(vec2(2,0)) + s(vec2(0,-2)) + s(vec2(0,2))) * 0.0625 + (s(vec2(-2,-2)) + s(vec2(2,-2)) + s(vec2(-2,2)) + s(vec2(2,2))) * 0.03125;
  if (uFirst > 0.5) { float l = max(c.r, max(c.g, c.b)); float k = clamp(l - uThresh * 0.5, 0.0, uThresh); k = k * k / (2.0 * uThresh + 1e-4); c *= max(k, l - uThresh) / max(l, 1e-4); c = min(c, vec3(64.0)); }
  o = vec4(c, 1.0); }`
export const UP_FS = `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uTexel;
void main(){ vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(uSrc, vUv + vec2(x, y) * uTexel).rgb * ((x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0)) / 16.0; o = vec4(c, 1.0); }`

/** 마무리: 블룸 더하기 · 노출 · AgX(+ Look 대비) · 비네트 · sRGB → LDR(FXAA 앞) */
export const FINAL_FS = `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uHdr; uniform sampler2D uBloom; uniform float uBloomK; uniform float uExposure; uniform float uContrast; uniform float uVignette;
// AgX — three.js AgXToneMapping(MIT)과 같은 식(Blender AgX, Troy Sobotka 기반). Look은 로그 공간 대비로만 근사
vec3 agxCurve(vec3 x){ vec3 x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 c){
  const mat3 toR2020 = mat3(0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956);
  const mat3 fromR2020 = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
  const mat3 inset = mat3(0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859);
  const mat3 outset = mat3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405);
  c = inset * (toR2020 * c); c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  c = clamp((c - 0.5) * uContrast + 0.5, 0.0, 1.0);
  c = outset * agxCurve(c); c = pow(max(c, 0.0), vec3(2.2)); return clamp(fromR2020 * c, 0.0, 1.0);
}
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){ vec3 c = texture(uHdr, vUv).rgb + texture(uBloom, vUv).rgb * uBloomK; c *= uExposure;
#if defined(RT_NORMALS) || defined(RT_ALBEDO)
  c = texture(uHdr, vUv).rgb; o = vec4(c, dot(c, vec3(0.299, 0.587, 0.114))); return;
#endif
  vec3 m = agx(c); vec2 d = vUv - 0.5; m *= 1.0 - uVignette * dot(d, d) * 2.0;
  vec3 s = srgb(m); o = vec4(s, dot(s, vec3(0.299, 0.587, 0.114))); }`
/** FXAA(Lottes 3.11 품질 줄인 판) — 밝기는 LDR 알파 */
export const FXAA_FS = `${HEAD}in vec2 vUv; out vec4 o; uniform sampler2D uLdr; uniform vec2 uTexel;
void main(){
  vec4 cM = texture(uLdr, vUv); float lM = cM.a;
  float lNW = texture(uLdr, vUv + vec2(-1,-1) * uTexel).a, lNE = texture(uLdr, vUv + vec2(1,-1) * uTexel).a, lSW = texture(uLdr, vUv + vec2(-1,1) * uTexel).a, lSE = texture(uLdr, vUv + vec2(1,1) * uTexel).a;
  float lo = min(lM, min(min(lNW, lNE), min(lSW, lSE))), hi = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  if (hi - lo < max(0.0312, hi * 0.125)) { o = vec4(cM.rgb, 1.0); return; }
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125); float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
  dir = clamp(dir * rcp, -8.0, 8.0) * uTexel;
  vec3 a = 0.5 * (texture(uLdr, vUv + dir * (1.0/3.0 - 0.5)).rgb + texture(uLdr, vUv + dir * (2.0/3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture(uLdr, vUv + dir * -0.5).rgb + texture(uLdr, vUv + dir * 0.5).rgb);
  float lb = dot(b, vec3(0.299, 0.587, 0.114)); o = vec4((lb < lo || lb > hi) ? a : b, 1.0); }`
