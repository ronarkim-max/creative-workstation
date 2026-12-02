/**
 * 오실레이터 앨리어싱 보정(순수 함수 — 상태 없음). music-dsp.ts에서 그대로 옮김(RUE P1-io 선행: music-dsp.ts 크기 상한 — 계산·순서 같음).
 * 쓰는 곳: music-dsp renderInst(osc·supersaw). 성질 시험: loop/music-osc-aa.test.ts.
 */
export const blep = (t: number, dt: number) => { if (t < dt) { const x = t / dt; return x + x - x * x - 1 } if (t > 1 - dt) { const x = (t - 1) / dt; return x * x + x + x + 1 } return 0 }
// 4차 B-spline PolyBLEP·BLAMP(4샘플 폭 — 불연속 앞뒤 2샘플). 식: 3차(4차 = 차수+1) B-spline B(x)를 적분한 띠 제한 계단 − 이상 계단의 잔차.
// B(x) = 2/3 − x² + |x|³/2 (|x|<1), (2−|x|)³/6 (1≤|x|<2). 잔차 R(x) = ∫B − H(x)는 홀함수, R(−x) = g(x) (x∈[0,2)):
// g(x) = 1/2 − 2x/3 + x³/3 − x⁴/8 (x<1), (2−x)⁴/24. 이를 한 번 더 적분한 BLAMP 잔차 Q(x)는 짝함수:
// h(x) = 7/30 − x/2 + x²/3 − x⁴/12 + x⁵/40 (x<1), (2−x)⁵/120. 근거: Välimäki·Pekonen·Nam, JASA 131(1) 2012(B-spline PolyBLEP NI=4) ·
// Esqueda·Välimäki·Bilbao, DAFx 2016(BLAMP). 식은 직접 유도 — 개발 때 수치로 검산(g′ = −B, h′ = −g, x=1에서 g=1/24·h=1/120로 이어짐, x=2에서 0). 출력 성질은 loop/music-osc-aa.test.ts.
// blep4는 예전 blep와 같은 부호·배율(= 2R: 톱니의 −2 계단을 빼는 꼴)이라 그대로 바꿔 끼움.
const g4 = (x: number) => (x < 1 ? 0.5 - (2 * x) / 3 + (x * x * x) / 3 - (x * x * x * x) / 8 : ((2 - x) * (2 - x) * (2 - x) * (2 - x)) / 24)
const h4 = (x: number) => { if (x < 1) { const x2 = x * x; return 7 / 30 - x / 2 + x2 / 3 - (x2 * x2) / 12 + (x2 * x2 * x) / 40 } const u = 2 - x; return (u * u * u * u * u) / 120 }
export const blep4 = (t: number, dt: number) => { let r = 0; const w = dt + dt; if (t < w) r -= 2 * g4(t / dt); if (t > 1 - w) r += 2 * g4((1 - t) / dt); return r }
export const blamp4 = (t: number, dt: number) => { let r = 0; const w = dt + dt; if (t < w) r += h4(t / dt); if (t > 1 - w) r += h4((1 - t) / dt); return r }
