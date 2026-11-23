/**
 * TIDE-CAUSTIC-01 결정·물을 **지나는** 빛(투과 그림자 + 굴절 빛 모임 근사). 왜(잰 값 · Cycles 160×90 16표본 · `rt-cycles-lights.py` TW_CAUSTICS):
 *   장 II 아래 ⅓ 선형 0.107 → caustics_refractive만 끄면 0.086(−0.021) · reflective만 끄면 0.101(−0.006). 굴절 몫 가운데 Cycles가 **빛을 직접** 결정·물 너머로
 *   보내는 것은 투과 광선에 보이는 빛(빛 Ray Visibility transmission — 조수정 RimLight·ShaftLight)뿐(장 II 둔덕 RimLight 0.061 | 실시간 0.027 · ShaftLight 0.010 | 0) —
 *   나머지 빛(CausticSpot·CausticDown·PoolGlow·CoreGlow — transmission 끔)은 Cycles에서도 결정이 막음(RT-Q2 'CoreGlow 그림자를 막음' 그대로).
 * 하는 것(장면 값만 — 사용자 승인값 RT-Q2-CAUSTIC 0.12·물/결정 그림자 규칙은 안 건드림 · 새 항은 장면 값에서):
 *   빛마다(그림자 켬 ∧ 투과 광선에 보임 ∧ 장면 Cycles caustics_refractive · 상한 CAUSTIC_MAX) 그림자 차례를 둘로: 불투명만 그린 깊이를 사본(배열 층)으로 두고 → 투과를 더 그림
 *   (그 빛의 그림자 지도는 예전과 같음). 빛 쪽에서 투과 겉면을 더하기 섞기로 한 장에 모음(불투명 앞 겉면만):
 *     τ(색마다) = Σ −ln(투과 × (1 − 프레넬(입사각·IOR · 전반사 = 막힘)) × √바탕색) + Σ ±σ·z(나가는 면 +, 들어오는 면 − → 닫힌 물체의 현 길이 × 흡수 — 차례 무관)
 *     K = Σ κ · M = Σ κ·z · N = 겉면 수 · S = Σ z   (κ = 굴절로 꺾인 방향 δ의 빛 쪽 발산 ∂δ/∂x — 빛 화소 미분)
 *     σ_open = Σ(들어오는 면 +σ, 나가는 면 −σ) — 받는 점이 그 물체 **안**(물 판 아래 바닥: 판 밑면은 바닥 뒤)이면 받는 쪽이 σ_open·z_받는 점을 더해 현을 닫음
 *   받는 겉면: 그 빛 몫 += 빛 × (불투명 그림자 − 전체 그림자) × T · C — T = e^(−τ) · N > 장면 투과 튐 상한이면 0(Cycles max transmission bounces)
 *     빛 모임 C(근사 — Jacobian: 거리 D 뒤 넓이 비 f = 1 + D·κ, D·κ ∈ [−0.9, 1] 작은 변위 범위) = (1 + b₀ + b²)/(f² + b₀ + b²) · b = D·β/λ(흐림 β = 빛 각 반지름 + 거칠기 · λ = 빛 화소 넓이 — 대역 제한) · b₀ = 1/16 · C ≤ 16
 *     빛 화소 묶음이 깊이가 튀는 두 겉면에 걸치면(물가·결정 밑동) κ = 0(미분이 의미 없음 — 점점이 검은 자국이었음)
 *   앨리어싱 규칙: 받는 화소 넓이가 빛 화소보다 크면 그 비의 log2 밉으로 읽음(빛 무늬를 화소 넓이로 흐림) · κ는 빛 화소 폭의 역수로 자름.
 * 남은 근사: 받는 점 바로 위(빛 쪽) 겉면의 T·C(꺾여 옮겨진 자리 아님 — 작은 변위 가정) · 평균 현은 한 빛 광선 위 볼록 물체 기준 · 반사 커스틱(결정·물에 비친 빛)은 안 함 ·
 *   투과 광선에 안 보이는 빛의 굴절 몫(투과 물체 너머 튄 빛·물 부피 빛)은 이 길이 아님(간접광 점) · 투과 겉면 자신은 이 몫을 안 받음(불투명만).
 */
import type { RtCaustics } from './blend-rt-bounce.ts'
import type { RtLight, RtMaterial } from './blend-rt-scene.ts'

/** 투과 그림자를 받는 빛 상한(배열 층 수 — 그림자 지도 크기의 깊이 사본 + ½ 크기(≤ 512) RGBA16F 셋) */
export const CAUSTIC_MAX = 4
/** 그림자 그리기 칸 거름: 투과(굴절) 재질 — 주 차례의 투과 분류와 같음(transmission > 0.01) */
export const isRefractive = (m: Pick<RtMaterial, 'transmission'>) => m.transmission > 0.01

/** 투과 그림자를 받을 빛(그림자 지도 받는 빛 중 · 차례대로 층 번호): 장면 caustics 칸이 없거나 refractive 끔이면 없음 */
export function causticLights(casters: readonly Pick<RtLight, 'name' | 'visible' | 'energy'>[], c: RtCaustics | undefined): Map<string, number> {
  const out = new Map<string, number>()
  if (!c || !c.refractive || c.transmission < 1) return out
  for (const l of casters) { if (l.visible?.transmission === false || !(l.energy > 0)) continue; out.set(l.name, out.size); if (out.size >= CAUSTIC_MAX) break }
  return out
}

/** 받는 쪽 GLSL(COMMON 안 — shadowOf·uShM 뒤 · direct() 앞) */
export const CAUSTIC_GLSL = `
uniform highp sampler2DArrayShadow uCSh; uniform highp sampler2DArray uCT; uniform highp sampler2DArray uCK; uniform highp sampler2DArray uCO; uniform int uCN; uniform float uCI[8];
uniform vec4 uCX[${CAUSTIC_MAX}]; uniform vec4 uCY[${CAUSTIC_MAX}]; // X = 빛 자리(해: 가는 방향) · 종류(2 = 해) / Y = 빛 화소 넓이(가운데 거리에서 · m) · 그 거리 · 빛 각 반지름 · 투과 튐 상한
float gPix = 0.0; // 받는 화소의 세계 넓이(main이 fwidth로 — 갈래 밖)
float causticZ(int l, vec3 p){ return uCX[l].w > 1.5 ? dot(p, uCX[l].xyz) : length(p - uCX[l].xyz); }
float shadowOp(int l, int si, vec3 p, vec3 n, float soft){ // 불투명만 그린 깊이 사본(같은 빛 행렬)
  vec4 P = uShM[si] * vec4(p + n * uShP[si].z, 1.0); if (P.w <= 0.0) return 1.0;
  vec3 c = P.xyz / P.w * 0.5 + 0.5; if (any(lessThan(c.xy, vec2(0.0))) || any(greaterThan(c.xy, vec2(1.0))) || c.z > 1.0) return 1.0;
  float r = uShP[si].x * (1.0 + uShP[si].y * soft), a = ign(gl_FragCoord.xy) * 6.2831; mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)); float s = 0.0;
  for (int k = 0; k < 12; k++) { if (k >= uPcf) break; s += texture(uCSh, vec4(c.xy + R * PD[k] * r, float(l), c.z - 0.0005)); }
  return s / float(min(uPcf, 12)); }
vec3 causticT(int l, int si, vec3 p){
  vec4 P = uShM[si] * vec4(p, 1.0); if (P.w <= 0.0) return vec3(0.0); vec2 uv = P.xy / P.w * 0.5 + 0.5;
  float zr = causticZ(l, p), lam = uCY[l].x * (uCX[l].w > 1.5 ? 1.0 : zr / max(uCY[l].y, 1e-3));
  float lod = log2(max(gPix / max(lam, 1e-5), 1.0)); // 앨리어싱: 받는 화소가 빛 화소보다 크면 그만큼 흐린 밉
  vec4 A = textureLod(uCT, vec3(uv, float(l)), lod), B = textureLod(uCK, vec3(uv, float(l)), lod); vec3 so = textureLod(uCO, vec3(uv, float(l)), lod).rgb;
  if (texelFetch(uCK, ivec3(clamp(uv, 0.0, 1.0) * vec2(textureSize(uCK, 0).xy - 1) + 0.5, l), 0).z > uCY[l].w + 0.5) return vec3(0.0); // 장면 투과 튐 상한 넘음 → 예전처럼 막힘(밉·보간 없이 그 칸 겉면 수)
  float cov = smoothstep(0.05, 0.5, B.z); if (cov <= 0.0) return vec3(0.0); // 겉면 기록 없음(덮임 가장자리는 부드럽게 — 밉 평균)
  float zs = B.w / B.z, D = max(zr - zs, 0.0), f = 1.0 + clamp(B.x * zr - B.y, -0.9, 1.0); // 작은 변위 가정(Jacobian)이 맞는 범위로 — 흩어짐은 C ≥ ¼까지
  float beta = uCY[l].z + sqrt(max(A.a, 0.0) / B.z), b = D * beta / max(lam, 1e-5), b2 = 0.0625 + b * b;
  return cov * exp(-max(A.rgb + so * zr, vec3(0.0))) * min(16.0, (1.0 + b2) / (f * f + b2)); }
`

/** 빛 쪽 모으기 차례(투과 겉면만 · 더하기 섞기 · 두 그림) */
export const CAUSTIC_VS = `#version 300 es
precision highp float; layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; uniform mat4 uLVP, uModel; out vec3 vW; out vec3 vN;
void main(){ vec4 w = uModel * vec4(aPos, 1.0); vW = w.xyz; vN = mat3(uModel) * aNor; gl_Position = uLVP * w; }`
export const CAUSTIC_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArrayShadow;
in vec3 vW; in vec3 vN; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
uniform highp sampler2DArrayShadow uCOp; uniform float uLayer; uniform mat4 uLVP; uniform vec4 uCL; // 빛 자리(해: 가는 방향) · 종류
uniform vec4 uCM0; uniform vec4 uCM1; uniform vec4 uCM2; uniform float uTime; // [σ rgb, ior] · [바탕색 rgb, 투과] · [물, 얇은 벽, 거칠기, 면 법선]
vec3 ripple(vec3 n, vec3 p, float t){ vec2 g = vec2(0.0); // 물 잔물결(blend-rt-shaders waterN과 같은 여섯 물결 · 잡음 몫은 뺌)
  for (int i = 0; i < 6; i++) { float fi = float(i); vec2 d = vec2(cos(fi * 2.4 + 0.3), sin(fi * 2.4 + 0.3)); float k = 3.0 + fi * 2.7, w = sqrt(9.8 * k) * 0.35, amp = 0.004 / (1.0 + fi * 0.6);
    g += d * k * amp * cos(dot(d, p.xy) * k - w * t); }
  vec3 b = normalize(vec3(-g, 1.0)); return n.z > 0.0 ? normalize(mix(n, b, 0.9)) : n; }
float fres(float ci, float eta){ float st2 = eta * eta * (1.0 - ci * ci); if (st2 >= 1.0) return 1.0; float ct = sqrt(1.0 - st2);
  float rs = (ci - eta * ct) / (ci + eta * ct), rp = (eta * ci - ct) / (eta * ci + ct); return 0.5 * (rs * rs + rp * rp); } // eta = n1/n2
void main(){
  bool sun = uCL.w > 1.5; vec3 Ld = sun ? uCL.xyz : vW - uCL.xyz; float z = sun ? dot(vW, uCL.xyz) : length(Ld); vec3 L = sun ? uCL.xyz : Ld / max(z, 1e-6);
  vec3 ng = normalize(vN), nf = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(nf, ng) < 0.0) nf = -nf;
  vec3 ns = uCM2.w > 0.5 ? nf : ng; if (uCM2.x > 0.5) ns = ripple(ns, vW, uTime);
  bool exiting = dot(ng, L) > 0.0; vec3 nIn = exiting ? -ns : ns; // 빛 쪽을 보는 법선
  float ior = max(1.0001, uCM0.w), eta = uCM2.y > 0.5 ? 1.0 : (exiting ? ior : 1.0 / ior), ci = clamp(dot(-L, nIn), 0.0, 1.0);
  float F = uCM2.y > 0.5 ? fres(ci, 1.0 / ior) : fres(ci, eta);
  vec3 t = uCM2.y > 0.5 ? L : refract(L, nIn, eta); vec3 dl = dot(t, t) > 1e-6 ? t - L : vec3(0.0);
  vec3 ex = dFdx(vW), ey = dFdy(vW), dx = dFdx(dl), dy = dFdy(dl); float lx = dot(ex, ex), ly = dot(ey, ey);
  float kap = (dot(dx, ex) / max(lx, 1e-12) + dot(dy, ey) / max(ly, 1e-12)) * 0.5, kmax = 0.5 / max(sqrt(max(lx, ly)), 1e-4); kap = clamp(kap, -kmax, kmax);
  if (uCM2.y > 0.5 || length(vec2(dFdx(z), dFdy(z))) > 4.0 * sqrt(max(lx, ly))) kap = 0.0; // 얇은 벽 · 빛 화소 묶음이 두 겉면에 걸침(깊이가 튐 — 물가·결정 밑동) = 미분이 의미 없음
  vec4 P = uLVP * vec4(vW, 1.0); vec3 c = P.xyz / P.w * 0.5 + 0.5;
  if (texture(uCOp, vec4(c.xy, uLayer, c.z - 0.001)) < 0.5) discard; // 불투명 뒤 겉면은 받는 겉면 앞이 아님
  vec3 Ti = max(vec3(uCM1.w * (1.0 - F)) * sqrt(max(uCM1.rgb, vec3(0.0))), vec3(1e-4));
  vec3 tau = -log(Ti) + (uCM2.y > 0.5 ? vec3(0.0) : (exiting ? 1.0 : -1.0) * uCM0.rgb * z);
  float a = uCM2.z * uCM2.z;
  o0 = vec4(tau, a * a); o1 = vec4(kap, kap * z, 1.0, z); o2 = vec4(uCM2.y > 0.5 ? vec3(0.0) : (exiting ? -1.0 : 1.0) * uCM0.rgb, 0.0); }`

/** 그림자·모으기 차례가 그리는 부분(렌더러 RtPart의 일부) */
export interface CastPart { vao: WebGLVertexArrayObject; count: number; volumeOnly: boolean; flat: boolean; lo: number[]; hi: number[]; groups: readonly { first: number; count: number; slot: number }[] }
export interface CastCtx<P extends CastPart> { parts: readonly P[]; mat: (p: P, slot: number) => RtMaterial; model: (p: P) => Float32Array; water: (m: RtMaterial) => boolean; lightPos: readonly number[] }
const insideOf = (lp: readonly number[], p: CastPart) => [0, 1, 2].every((k) => lp[k]! >= p.lo[k]! - 1e-3 && lp[k]! <= p.hi[k]! + 1e-3)
/** 빛이 그 투과 물체 상자 안이면(물속 PoolGlow) **물** 칸은 그림자·모으기에서 뺌 — RT-Q2 규칙 그대로(결정은 막음) */
const skipWater = <P extends CastPart>(c: CastCtx<P>, p: P, m: RtMaterial) => insideOf(c.lightPos, p) && m.transmission > 0.5 && c.water(m)
/**
 * 그림자 깊이 그리기(렌더러에서 옮김 — TIDE-CAUSTIC-01): want 0 = 다(예전 그대로) · 1 = 굴절 아닌 칸만 · 2 = 굴절 칸만(1 + 2 = 0과 같은 그림). uModel = 그림자 프로그램 칸.
 */
export function castShadow<P extends CastPart>(g: WebGL2RenderingContext, c: CastCtx<P>, want: 0 | 1 | 2, uModel: WebGLUniformLocation | null): void {
  for (const p of c.parts) {
    if (p.volumeOnly || c.mat(p, 0).volumeOnly) continue
    g.uniformMatrix4fv(uModel, false, c.model(p)); g.bindVertexArray(p.vao)
    if (!want && !insideOf(c.lightPos, p)) { g.drawElements(g.TRIANGLES, p.count, g.UNSIGNED_INT, 0); continue }
    for (const gr of p.groups) { const m = c.mat(p, gr.slot); if (want && (isRefractive(m) ? want === 1 : want === 2)) continue; if (!skipWater(c, p, m)) g.drawElements(g.TRIANGLES, gr.count, g.UNSIGNED_INT, gr.first * 4) }
  }
}
/** 모으기 차례가 그릴 굴절 칸(그림자와 같은 거름) */
export function splatDraw<P extends CastPart>(g: WebGL2RenderingContext, c: CastCtx<P>): CausticDraw {
  return (set) => { for (const p of c.parts) { if (p.volumeOnly) continue; g.bindVertexArray(p.vao); for (const gr of p.groups) { const m = c.mat(p, gr.slot); if (!isRefractive(m) || skipWater(c, p, m)) continue; set(m, p.flat, c.model(p)); g.drawElements(g.TRIANGLES, gr.count, g.UNSIGNED_INT, gr.first * 4) } } }
}

type Compile = (vs: string, fs: string) => { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }
export interface CausticDraw { (setMat: (m: RtMaterial, flat: boolean, model: Float32Array) => void): void }

/** 렌더러용: 배열 그림·틀·차례 */
export function causticMaps(g: WebGL2RenderingContext, compile: Compile) {
  const prog = compile(CAUSTIC_VS, CAUSTIC_FS)
  let S = 0, Sc = 0, dTex: WebGLTexture | null = null, tTex: WebGLTexture | null = null, kTex: WebGLTexture | null = null, oTex: WebGLTexture | null = null
  const fbD: WebGLFramebuffer[] = [], fbC: WebGLFramebuffer[] = []
  const X = new Float32Array(4 * CAUSTIC_MAX), Y = new Float32Array(4 * CAUSTIC_MAX)
  const arr = (fmt: number, size: number, levels: number, depth: boolean) => {
    const t = g.createTexture()!; g.bindTexture(g.TEXTURE_2D_ARRAY, t); g.texStorage3D(g.TEXTURE_2D_ARRAY, levels, fmt, size, size, CAUSTIC_MAX)
    g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MIN_FILTER, depth ? g.LINEAR : levels > 1 ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MAG_FILTER, g.LINEAR)
    g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
    if (depth) { g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_COMPARE_FUNC, g.LEQUAL) }
    return t
  }
  const free = () => { for (const t of [dTex, tTex, kTex, oTex]) if (t) g.deleteTexture(t); for (const f of [...fbD, ...fbC]) g.deleteFramebuffer(f); dTex = tTex = kTex = oTex = null; fbD.length = fbC.length = 0; S = Sc = 0 }
  const ensure = (size: number) => {
    if (S === size && dTex) return
    free(); S = size; Sc = Math.min(512, Math.max(128, size >> 1)); const lv = Math.floor(Math.log2(Sc)) + 1
    dTex = arr(g.DEPTH_COMPONENT24, S, 1, true); tTex = arr(g.RGBA16F, Sc, lv, false); kTex = arr(g.RGBA16F, Sc, lv, false); oTex = arr(g.RGBA16F, Sc, lv, false)
    for (let l = 0; l < CAUSTIC_MAX; l++) {
      const d = g.createFramebuffer()!; g.bindFramebuffer(g.FRAMEBUFFER, d); g.framebufferTextureLayer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, dTex, 0, l); g.drawBuffers([g.NONE]); fbD.push(d)
      const c = g.createFramebuffer()!; g.bindFramebuffer(g.FRAMEBUFFER, c); g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, tTex, 0, l); g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, kTex, 0, l); g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT2, oTex, 0, l); g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1, g.COLOR_ATTACHMENT2]); fbC.push(c)
    }
  }
  let n = 0
  return {
    /** 그림자 차례 앞: 층 수 정하고 그림 크기 맞춤(0이면 빈 1칸 그림만 — 표본기 묶기용) */
    begin(count: number, shadowSize: number) { n = count; ensure(count ? shadowSize : 16); X.fill(0); Y.fill(0) },
    /** 불투명만 그린 그림자 틀(shadowFbo) → 층 l 깊이 사본 */
    copyOpaque(l: number, shadowFbo: WebGLFramebuffer) {
      g.bindFramebuffer(g.READ_FRAMEBUFFER, shadowFbo); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, fbD[l]!); g.blitFramebuffer(0, 0, S, S, 0, 0, S, S, g.DEPTH_BUFFER_BIT, g.NEAREST)
      g.bindFramebuffer(g.READ_FRAMEBUFFER, null); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null)
    },
    /** 층 l에 투과 겉면을 모음 · vp = 그 빛 행렬 · center = 빛 화소 넓이를 잴 장면 가운데 · transBounces = 장면 투과 튐 상한 */
    splat(l: number, light: RtLight, pos: readonly number[], dir: readonly number[], vp: Float32Array, center: readonly number[], fitR: number, transBounces: number, time: number, draw: CausticDraw) {
      const sun = light.type === 'SUN'
      g.bindFramebuffer(g.FRAMEBUFFER, fbC[l]!); g.viewport(0, 0, Sc, Sc); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT)
      g.disable(g.DEPTH_TEST); g.depthMask(false); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.disable(g.CULL_FACE)
      g.useProgram(prog.p); g.uniformMatrix4fv(prog.u('uLVP'), false, vp); g.uniform1f(prog.u('uLayer'), l); g.uniform1f(prog.u('uTime'), time)
      g.uniform4f(prog.u('uCL'), ...((sun ? dir : pos).slice(0, 3) as [number, number, number]), sun ? 2 : 0)
      g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D_ARRAY, dTex); g.uniform1i(prog.u('uCOp'), 4); g.activeTexture(g.TEXTURE0)
      draw((m, flat, model) => {
        const sig = m.volume?.absorption ?? [0, 0, 0]
        g.uniformMatrix4fv(prog.u('uModel'), false, model)
        g.uniform4f(prog.u('uCM0'), sig[0] ?? 0, sig[1] ?? 0, sig[2] ?? 0, m.ior); g.uniform4f(prog.u('uCM1'), m.baseColor[0] ?? 1, m.baseColor[1] ?? 1, m.baseColor[2] ?? 1, m.transmission)
        g.uniform4f(prog.u('uCM2'), /brine|water|sea|pool|ocean|lake|물|바다/i.test(m.name) ? 1 : 0, m.thinWall ? 1 : 0, m.roughness, flat ? 1 : 0)
      })
      g.disable(g.BLEND); g.enable(g.DEPTH_TEST); g.depthMask(true)
      for (const t of [tTex, kTex, oTex]) { g.bindTexture(g.TEXTURE_2D_ARRAY, t); g.generateMipmap(g.TEXTURE_2D_ARRAY) }
      g.bindTexture(g.TEXTURE_2D_ARRAY, null)
      // 빛 화소 넓이: 장면 가운데를 빛 행렬로 옮겨 보고 한 화소만큼 떨어진 곳의 세계 거리(투영이 무엇이든 같은 길)
      const zc = sun ? 1 : Math.max(1e-3, Math.hypot(center[0]! - pos[0]!, center[1]! - pos[1]!, center[2]! - pos[2]!))
      const lam = texelWorld(vp, center, Sc, fitR)
      const rad = sun ? (light.radius || 0.0) : Math.max(light.radius ?? 0, ...(light.size ?? []).map((s) => s / 2))
      X.set([...(sun ? dir : pos).slice(0, 3), sun ? 2 : 0], l * 4); Y.set([lam, zc, sun ? rad : rad / zc, transBounces], l * 4)
    },
    /** 받는 프로그램에 묶음(unit 3·4·5·6) · ci = 빛 차례(activeLights 순) → 층(−1) */
    bind(u: (n: string) => WebGLUniformLocation | null, ci: Float32Array) {
      g.activeTexture(g.TEXTURE4); g.bindTexture(g.TEXTURE_2D_ARRAY, dTex); g.uniform1i(u('uCSh'), 4)
      g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D_ARRAY, tTex); g.uniform1i(u('uCT'), 5)
      g.activeTexture(g.TEXTURE6); g.bindTexture(g.TEXTURE_2D_ARRAY, kTex); g.uniform1i(u('uCK'), 6)
      g.activeTexture(g.TEXTURE3); g.bindTexture(g.TEXTURE_2D_ARRAY, oTex); g.uniform1i(u('uCO'), 3)
      g.activeTexture(g.TEXTURE0)
      g.uniform1fv(u('uCI'), ci); g.uniform4fv(u('uCX'), X); g.uniform4fv(u('uCY'), Y)
    },
    get count() { return n },
    dispose() { free(); g.deleteProgram(prog.p) },
  }
}

/** 빛 행렬(열 우선) 아래 장면 가운데 둘레 한 화소(Sc 칸)의 세계 넓이 — 수치로(빛 종류·fov 식을 되풀이하지 않음) */
export function texelWorld(vp: ArrayLike<number>, c: readonly number[], size: number, r: number): number {
  const ndc = (p: readonly number[]) => { const x = vp[0]! * p[0]! + vp[4]! * p[1]! + vp[8]! * p[2]! + vp[12]!, y = vp[1]! * p[0]! + vp[5]! * p[1]! + vp[9]! * p[2]! + vp[13]!, w = vp[3]! * p[0]! + vp[7]! * p[1]! + vp[11]! * p[2]! + vp[15]!; return [x / w, y / w] }
  const e = Math.max(1e-3, r * 0.01), a = ndc(c)
  let best = Infinity
  for (const d of [[e, 0, 0], [0, e, 0], [0, 0, e]]) { const b = ndc([c[0]! + d[0]!, c[1]! + d[1]!, c[2]! + d[2]!]), dn = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); if (dn > 1e-9) best = Math.min(best, e / dn) }
  return Number.isFinite(best) ? best * 2 / size : r * 2 / size
}
