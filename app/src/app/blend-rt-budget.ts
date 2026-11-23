/**
 * RT-TDR-01 한 그리기 호출의 화소당 일 셈 + 상한(근거: **P43(5d2bb0f)은 PC 같은 자리에서 문맥을 안 잃음** → 화소당 그림자 탭이 P43보다 많아지지 않게).
 * 그림자 탭은 불투명(빛마다 PCF) · 투과 · 안개(걸음 × 상자 × 빛 × PCF — 가장 무거운 그리기 호출)가 같은 shadowOf를 씀 → PCF 탭 하나로 묶어 셈.
 *  P43: 그림자 빛 = min(그림자 켠 빛, 높음 5 · 중간 4 · 낮음 3) × 고정 12탭  ·  P44: 모든 그림자 빛 × 단계 탭(12/8/6)
 *  → 빛 × 탭이 P43 값을 넘으면 탭을 줄임(최소 2) · 줄였으면 글(머리글 · stats.cuts)로.
 * 셈(ALU·텍스처 읽기 — 근사 · 화소당): 안개 = 걸음 × (상자 + 1) × 빛 × 탭 · 불투명 = 빛 × (탭 + 2) (+ 코트 같은 몫) + 간접광 점 + 바위 결.
 */
export const P43_SHADOW_LIGHTS = [5, 4, 3] as const
export const P43_PCF = 12
/** 단계 번호·단계 탭·그림자 빛 수 → 쓸 탭(P43 상한 안) */
export function capPcf(tierIx: number, pcf: number, nShadow: number): number {
  if (nShadow <= 0) return pcf
  const p43 = Math.min(nShadow, P43_SHADOW_LIGHTS[tierIx] ?? 3) * P43_PCF
  return nShadow * pcf <= p43 ? pcf : Math.max(2, Math.floor(p43 / nShadow))
}
export interface RtWork { fogTaps: number; opaqueTaps: number; px: number; fogPx: number }
/** 화소당 그림자 탭(안개 · 불투명)과 화소 수 — stats.work(진단) */
export function workOf(o: { w: number; h: number; fogSteps: number; boxes: number; fog: boolean; nShadow: number; pcf: number }): RtWork {
  return { fogTaps: o.fog ? o.fogSteps * (o.boxes + 1) * o.nShadow * o.pcf : 0, opaqueTaps: o.nShadow * o.pcf, px: o.w * o.h, fogPx: o.fog ? (o.w >> 1) * (o.h >> 1) : 0 }
}
