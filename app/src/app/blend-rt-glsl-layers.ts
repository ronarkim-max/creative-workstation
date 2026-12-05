/**
 * 실시간 셰이더(blend-rt-shaders COMMON 안)에 들어가는 **겉면 층 무늬** GLSL — 장면 노드(Wave·Noise)를 같은 값으로 따라 하되 화소가 담을 수 있는 만큼만(대역 제한).
 * RT-STRIPES-01 흘러내린 줄·성장 줄 · TIDE-SALT-01 소금 결정 피복 잡음. 앞에 COMMON의 PI·h16·vnoise·fbm이 있어야 함(문자열을 그 자리에 끼움).
 * 따로 둔 까닭: blend-rt-shaders.ts가 파일 크기 상한(arch-budget 40000바이트)을 넘어서 — 책임별(겉면 무늬)로 나눔.
 */
export const LAYER_PATTERNS = `
// RT-STRIPES-01 대역 제한(Quilez 'filtering procedurals' · 주파수 자르기): 화소 하나가 무늬 한 주기에 가까우면 그 화소의 평균(같은 몫)으로 부드럽게 바꿈 —
// 화소 간격보다 촘촘한 무늬를 그대로 찍으면 되접힘(앨리어싱)으로 엉뚱한 굵은 줄(PC P41 동굴 전체의 세로 획)이 생김. 가까이 보면 무늬 그대로.
// 흘러내린 젖은 줄(Blender 'Drip Streaks' Wave 띠 X · SIN → 'Drip Mask' 문턱 t): 위상 = x·k + 왜곡 · 줄 몫 = max(0, (0.5 + 0.5 sin φ − t)/(1 − t))
// 좌표 래핑: x를 한 주기 안으로 먼저 접어 곱함(세계 x·k가 수천 rad이 되어 낮은 정밀도에서 sin이 무너지지 않게) · 화면 미분은 접기 전 연속 값으로(접은 자리 이음매에서 튀지 않게)
float dripMean(float t){ float s0 = clamp(2.0 * t - 1.0, -1.0, 1.0), al = asin(s0); return 0.5 / max(1e-4, 1.0 - t) * (2.0 * cos(al) - s0 * (PI - 2.0 * al)) / (2.0 * PI); }
float dripStreak(vec3 p, float ds, float t){
  float k = 120.0 * ds, per = 2.0 * PI / k, xw = p.x - per * floor(p.x / per);
  float warp = 12.0 * fbm(vec3(p.xy * 6.0, p.z * 0.4) * ds * 0.25);
  float ph = h16(h16(xw * k) + warp), fw = fwidth(p.x) * k + fwidth(warp); // 화소당 위상 변화(rad)
  float m = clamp((0.5 + 0.5 * sin(ph) - t) / max(1e-4, 1.0 - t), 0.0, 1.0);
  float w = PI - 2.0 * asin(clamp(2.0 * t - 1.0, -1.0, 1.0)); // 한 줄의 위상 폭 — 줄이 화소 ~3개보다 가늘면 평균 쪽으로, 1개 아래면 평균
  return mix(m, dripMean(t), smoothstep(0.33 * w, w, fw));
}
// TIDE-SALT-01 소금 결정 피복 잡음('Bloom Crust' — Blender Noise Factor 근사): 값 잡음 옥타브(배율 × 틈새(lacunarity)^i · 무게 거칠기^i · 무게 합으로 나눔 = normalize)
// 옥타브 퍼짐을 Blender에 맞춤(Blender 한 옥타브 std 0.125 — Cycles로 재어 봄: Detail 0/2/7 → 0.125/0.078/0.064 · 값 잡음 0.185 → ×0.676) — 같은 문턱 값이 같은 덮임 몫이 되게.
// 대역 제한(RT-STRIPES-01 원리): 옥타브 주파수 × 화소 크기(m)가 0.25 → 0.5면 그 옥타브를 평균으로 — 빠진 퍼짐(miss)을 돌려줘 문턱을 그만큼 넓힘(먼 곳 = 덮임 기대값 · 되접힌 반짝 점 없음)
float crustNoise(vec3 p, float sc, float det, float rg, float lac, float fw, out float miss){
  float s = 0.0, wsum = 0.0, amp = 1.0, f = sc, m2 = 0.0;
  for (int i = 0; i < 9; i++) { if (float(i) > det + 0.01) break;
    float keep = 1.0 - smoothstep(0.3, 0.6, f * fw); // fw = |dx|+|dy| 합(화소 크기의 ~1.4배) → 실제 ~0.2~0.45 주기/화소
    if (keep > 0.0) s += amp * keep * (vnoise(p * f + vec3(float(i) * 7.31, float(i) * 3.17, 0.0)) - 0.5) * 0.676;
    m2 += amp * amp * (1.0 - keep * keep) * 0.015625; wsum += amp; amp *= rg; f *= lac; }
  miss = sqrt(m2) / max(1e-4, wsum); return 0.5 + s / max(1e-4, wsum); }
// 결정 성장 줄(Wave 띠 Z · SAW): 톱니 fract — 한 주기가 화소 ~2개보다 짧으면 평균 0.5로(톱니 끊김이 화소마다 뒤섞인 얼룩이 되지 않게)
float sawBand(float x){ float fw = fwidth(x); return mix(fract(h16(x - floor(x))), 0.5, smoothstep(0.25, 0.6, fw)); }
`
