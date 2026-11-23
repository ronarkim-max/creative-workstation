/**
 * TIDE-LIGHT-01: 실시간 화면의 마무리 톤 — 장면 보기 변환(View Transform · Look · Gamma · Display)을 **Blender OCIO가 만든 3D 표**(사이드카 blender_rt.view_lut)로.
 * 왜: 예전 근사(three.js AgX 다항식 + Look 대비 ×1.1 · 중심 0.5)는 어두운 곳에서 Blender보다 밝았음 — 잰 값(AgX MHC 노출 0.45 · 선형 0.0156): Blender 0.095 · 근사 0.141(×1.48).
 * 조수정 장 IV 벽은 선형으로는 Cycles보다 어두운데(0.0093 / 0.0130) 화면에서는 더 밝았던(0.201 / 0.121) 까닭 — 빛이 아니라 톤 곡선(rt-light-split 표).
 * 순서 = Blender와 같음: 장면 선형 × 2^노출 → 보기 변환(표) → 표시 값. 표가 없으면(옛 사이드카) 예전 근사 그대로.
 * 표 축: log2(선형)을 [lo, hi]에서 n칸(색 i = r + g·n + b·n²) · 값 = 표시 장치 부호 그대로(sRGB) Uint16.
 */
export interface RtViewLut { n: number; lo: number; hi: number; /** n³×3 표시 값 0..1 */ data: Float32Array; key?: string }

/** 사이드카 view.lut → 표(모양이 틀리면 null — 지어내지 않음) */
export function viewLutOf(x: unknown): RtViewLut | null {
  const o = x as { n?: unknown; lo?: unknown; hi?: unknown; rgb16?: unknown; key?: unknown } | null
  if (!o || typeof o !== 'object') return null
  const n = Number(o.n), lo = Number(o.lo), hi = Number(o.hi)
  if (!Number.isInteger(n) || n < 2 || n > 65 || !Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo || typeof o.rgb16 !== 'string') return null
  const bin = atob(o.rgb16)
  if (bin.length !== n * n * n * 6) return null
  const data = new Float32Array(n * n * n * 3)
  for (let i = 0; i < data.length; i++) data[i] = (bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)) / 65535
  return { n, lo, hi, data, ...(typeof o.key === 'string' ? { key: o.key } : {}) }
}

/** CPU에서 표 읽기(셰이더와 같은 식 — 시험) : 장면 선형 rgb(노출 곱한 뒤) → 표시 값 */
export function lutApply(l: RtViewLut, rgb: readonly number[]): [number, number, number] {
  const { n, lo, hi, data } = l, x = [0, 1, 2].map((k) => Math.min(1, Math.max(0, (Math.log2(Math.max(rgb[k]!, 1e-10)) - lo) / (hi - lo))) * (n - 1))
  const i = x.map((v) => Math.min(n - 2, Math.floor(v))), f = x.map((v, k) => v - i[k]!), out: [number, number, number] = [0, 0, 0]
  for (let db = 0; db < 2; db++) for (let dg = 0; dg < 2; dg++) for (let dr = 0; dr < 2; dr++) {
    const w = (dr ? f[0]! : 1 - f[0]!) * (dg ? f[1]! : 1 - f[1]!) * (db ? f[2]! : 1 - f[2]!), j = ((i[2]! + db) * n + (i[1]! + dg)) * n + i[0]! + dr
    for (let c = 0 as 0 | 1 | 2; c < 3; c = (c + 1) as 0 | 1 | 2) out[c] += w * data[j * 3 + c]!
  }
  return out
}

/** 앱(blend-client): 받은 표를 간직하고, 사이드카가 키만 보낸 답(요청 knownLut과 같음)에는 간직한 표를 다시 붙임 */
export type KeptLut = { key: string; lut: unknown } | null
export function keepViewLut(kept: KeptLut, ev: unknown): KeptLut {
  const e = ev as { view?: { lut?: unknown; lutKey?: string } }, vw = e?.view
  if (vw?.lut && vw.lutKey) return { key: vw.lutKey, lut: vw.lut }
  if (vw?.lutKey && kept?.key === vw.lutKey) { e.view = { ...vw, lut: kept.lut }; return kept }
  return vw ? null : kept
}

/** 렌더러: 장면 묶음(RtScene.viewLut) 또는 날 답(view.lut)의 표를 3D 텍스처로(같은 표면 다시 올리지 않음) */
export function lutBinder(g: WebGL2RenderingContext) {
  let tex: WebGLTexture | null = null, dummy: WebGLTexture | null = null, key = '', src: unknown = null, last: RtViewLut | null = null
  return {
    of(scene: { viewLut?: RtViewLut; view?: { lut?: unknown } }): RtViewLut | null {
      const raw = scene.view?.lut, s = scene.viewLut ?? raw ?? null
      if (s === src) return last
      src = s; last = s ? (scene.viewLut ?? viewLutOf(raw)) : null
      if (last) { const k = last.key ?? `${last.n}|${last.lo}|${last.hi}|${last.data[last.data.length >> 1]}`; if (k !== key || !tex) { tex = uploadViewLut(g, last, tex); key = k } }
      return last
    },
    get tex() { return tex },
    /** RT-BLANK-01: 표본기 3D에 늘 완성된 텍스처를 묶음(표가 없으면 1³ 빈 표 — null·미완성 묶기는 GPU마다 다르게 굴 수 있음) */
    bound(): WebGLTexture { if (last && tex) return tex; if (!dummy) dummy = uploadViewLut(g, { n: 1, lo: 0, hi: 1, data: new Float32Array(3) }); return dummy },
    dispose() { if (tex) g.deleteTexture(tex); if (dummy) g.deleteTexture(dummy); tex = null; dummy = null },
  }
}

/** 표 → 3D 텍스처(RGBA16F · 선형 거르기 · 가장자리 고정) — RT-BLANK-01: 예전 RGB16F(3채널)는 D3D11에 같은 형식이 없어 ANGLE이 바꿔 담는 형식이라 4채널로(어느 GPU나 같은 길) */
export function rgbaOf(rgb: Float32Array): Float32Array { const o = new Float32Array(rgb.length / 3 * 4); for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { o[j] = rgb[i]!; o[j + 1] = rgb[i + 1]!; o[j + 2] = rgb[i + 2]!; o[j + 3] = 1 } return o }
export function uploadViewLut(g: WebGL2RenderingContext, l: RtViewLut, old?: WebGLTexture | null): WebGLTexture {
  const t = old ?? g.createTexture()!
  g.bindTexture(g.TEXTURE_3D, t)
  g.texImage3D(g.TEXTURE_3D, 0, g.RGBA16F, l.n, l.n, l.n, 0, g.RGBA, g.FLOAT, rgbaOf(l.data))
  g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MAG_FILTER, g.LINEAR)
  for (const w of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(g.TEXTURE_3D, w, g.CLAMP_TO_EDGE)
  g.bindTexture(g.TEXTURE_3D, null)
  return t
}

/** 마무리: 블룸 더하기 · 노출 · 보기 변환(표 — 없으면 AgX 근사 + Look 대비) · 비네트 · → LDR(FXAA 앞) */
export const FINAL_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
in vec2 vUv; out vec4 o; uniform sampler2D uHdr; uniform sampler2D uBloom; uniform float uBloomK; uniform float uExposure; uniform float uContrast; uniform float uVignette;
#ifndef RT_NO_LUT
uniform sampler3D uLut;
#endif
uniform vec4 uLutP; // x = 표 있음, y = lo, z = hi, w = n · RT-BLANK-01 안전 길·tone3d 끔(RT_NO_LUT)은 표본기 3D를 아예 안 씀(근사 AgX)
// AgX 근사(표가 없을 때) — three.js AgXToneMapping(MIT)과 같은 식(Blender AgX, Troy Sobotka 기반). Look은 로그 공간 대비로만 근사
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
vec3 unsrgb(vec3 s){ return mix(s / 12.92, pow((s + 0.055) / 1.055, vec3(2.4)), step(0.04045, s)); }
#ifndef RT_NO_LUT
vec3 viewLut(vec3 c){ vec3 x = clamp((log2(max(c, vec3(1e-10))) - uLutP.y) / (uLutP.z - uLutP.y), 0.0, 1.0); return texture(uLut, x * ((uLutP.w - 1.0) / uLutP.w) + 0.5 / uLutP.w).rgb; }
#endif
void main(){ vec3 c = texture(uHdr, vUv).rgb + texture(uBloom, vUv).rgb * uBloomK; c *= uExposure;
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); c = max(c, vec3(0.0)); // RT-BLANK-01: NaN·무한대·음수 → 표 좌표 NaN(검정·투명)이 되지 않게
#if defined(RT_NORMALS) || defined(RT_ALBEDO)
  c = texture(uHdr, vUv).rgb; o = vec4(c, dot(c, vec3(0.299, 0.587, 0.114))); return;
#endif
#ifdef RT_LINEAR
  c = srgb(clamp(texture(uHdr, vUv).rgb, 0.0, 1.0)); o = vec4(c, dot(c, vec3(0.299, 0.587, 0.114))); return; // 대조: 장면 선형 휘도(노출·블룸·비네트·톤 전) — sRGB로만 담음
#endif
  vec2 d = vUv - 0.5; float vig = 1.0 - uVignette * dot(d, d) * 2.0; vec3 s;
#ifndef RT_NO_LUT
  if (uLutP.x > 0.5) s = srgb(unsrgb(viewLut(c)) * vig); // 표 값은 표시 부호 — 비네트는 표시 선형에서(예전과 같은 자리)
  else
#endif
  s = srgb(agx(c) * vig);
  o = vec4(s, dot(s, vec3(0.299, 0.587, 0.114))); }`
