/**
 * RT-CAUSTIC-01 투과 그림자 — 빛이 투과 물체(결정·유리)를 지나 뒤 겉면을 비추는 몫(Cycles 굴절 커스틱이 켜져 있을 때 그 에너지)을
 * 그림자 지도에 **해시 구멍**으로 남김(EEVEE 'Hashed' 그림자 원리: 그림자 화소를 통과율 확률로 버림 → PCF 탭 평균 = 통과율).
 * 값은 장면 그대로: Cycles `caustics_refractive`(사이드카 render.causticsRefractive) · 재질 Transmission·Metallic·IOR·바탕색·Alpha.
 *   통과율 τ = (1 − α) + α · T · (1 − M) · (1 − F0)² · 휘도(바탕색)   F0 = ((n − 1)/(n + 1))²  (두 경계 — 들어가고 나옴)
 *   커스틱이 꺼진 장면(또는 칸 없음 = 옛 사이드카)은 Cycles처럼 유리가 그림자 광선을 막음 → τ = 1 − α(투명도만).
 * 근사(정직): 빛이 굴절로 모이고 흩어지는 모양(커스틱 무늬)은 그리지 않음 — 평균 에너지만 · 색(물들임)은 휘도 하나 · 부피 흡수 뺌.
 * TDR(RT-TDR-01·blend-rt-limits): 반복문 없음 — 화소마다 해시 한 번(ALU 몇 개).
 */
import type { RtMaterial } from './blend-rt-scene.ts'

/** 그림자 차례 조각 셰이더 — uPass = 통과율(0 = 늘 그림자 · 1 = 그림자 없음) */
export const SHADOW_HASH_FS = `#version 300 es
precision highp float; precision highp int;
#if defined(RT_BREAK_ALL) || (defined(RT_BREAK_FULL) && !defined(RT_SAFE))
#error RT-BLANK-01 test: deliberately broken shader
#endif
uniform float uPass; out vec4 o;
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){ if (uPass > 0.0 && h12(gl_FragCoord.xy) < uPass) discard; o = vec4(1.0); }`

export type CausticMat = Pick<RtMaterial, 'transmission' | 'metallic' | 'ior' | 'baseColor' | 'alpha'> & { thinWall?: boolean }

/** 재질 하나가 빛을 그림자 지도에서 통과시키는 몫 0..1 */
export function shadowPass(m: CausticMat, causticsRefractive: boolean): number {
  const a = Math.min(1, Math.max(0, m.alpha))
  const clear = 1 - a
  if (!(m.transmission > 0) || (!causticsRefractive && !m.thinWall)) return clear
  const n = Math.max(1, m.ior), f0 = ((n - 1) / (n + 1)) ** 2
  const [r = 0, g = 0, b = 0] = m.baseColor, lum = Math.min(1, Math.max(0, 0.2126 * r + 0.7152 * g + 0.0722 * b))
  const t = Math.min(1, m.transmission) * (1 - Math.min(1, Math.max(0, m.metallic))) * (1 - f0) ** (m.thinWall ? 1 : 2) * lum
  return Math.min(1, clear + a * t)
}
