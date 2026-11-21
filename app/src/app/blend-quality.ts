/**
 * BLEND-QUALITY-01(사용자 2026-11-21 09:22 "우리 앱에서 뜨는 블렌더가 화질이 너무 낮거든? 화질을 그냥 일반 블렌더에서 보는 것처럼 높이는 것도 빨리 그걸 해봐."):
 * 결과 화면의 큰 장면은 앱이 그린 메시 미리보기(Canvas 2D) 대신 **내장 Blender가 실제로 그린 그림**을 칸의 실제 픽셀 크기로 보인다.
 * 이 파일은 정하는 규칙만(그리기·요청은 blend-stage.tsx · blend-client.ts):
 *  - 크기: 칸 크기 × 화면 배율(DPR) — 저절로 보기는 긴 변 2560, '최종 렌더'는 3840까지(사이드카 상한 4096).
 *  - 차례: 장면이 멈추면(편집·평가가 없을 때) ① Solid 보기(WORKBENCH — Blender 기본 화면 모양 · 빠름) → ② GPU가 있으면 재질 보기(EEVEE).
 *    GPU가 없으면(소프트웨어 그리기) ②는 저절로 하지 않음 — 수십 초 동안 실행기를 붙잡아 편집이 줄을 서게 되므로(사람은 '최종 렌더'로 받음).
 *  - 장면이 바뀌면 그 그림은 버리고(늦은 그림을 보이지 않음) 다시 ①부터.
 */
export type ShotKind = 'solid' | 'material' | 'final'
export const AUTO_LONG = 2560, FINAL_LONG = 3840, SIDE_MAX = 4096

export interface ShotNow { hash: string; kind: ShotKind; width: number; height: number; gpu: string | null; engine: string }

/** 칸(CSS 픽셀) × 배율 → 렌더 크기(긴 변 상한 · 비율 그대로 · 최소 64) */
export function renderSize(w: number, h: number, dpr: number, long: number): { width: number; height: number } {
  const pw = Math.max(1, w) * Math.max(1, dpr), ph = Math.max(1, h) * Math.max(1, dpr)
  const k = Math.min(1, Math.min(long, SIDE_MAX) / Math.max(pw, ph))
  return { width: Math.max(64, Math.min(SIDE_MAX, Math.round(pw * k))), height: Math.max(64, Math.min(SIDE_MAX, Math.round(ph * k))) }
}

/** GPU로 그리는가(사이드카가 WORKBENCH·EEVEE 답에 실어 준 장치 종류) — 모르면 아니라고 봄 */
export const hasGpu = (gpu: string | null | undefined) => !!gpu && gpu !== 'SOFTWARE' && gpu !== 'UNKNOWN'

/** 지금 저절로 그릴 다음 그림 — 없으면 null(이미 충분 · 지금 그리면 안 됨) */
export function nextAuto(o: { hash: string; width: number; height: number; shot: ShotNow | null; gpu: string | null; ready: boolean; busy: boolean; building: boolean; cameraView: boolean }): 'solid' | 'material' | null {
  if (!o.ready || o.busy || o.building || o.cameraView) return null
  const same = !!o.shot && o.shot.hash === o.hash && o.shot.width === o.width && o.shot.height === o.height
  if (!same) return 'solid'
  if (o.shot!.kind === 'solid' && hasGpu(o.gpu)) return 'material'
  return null
}

/** 엔진 → 짧은 이름(실제로 그린 엔진 그대로 · Blender 원어 · 띠가 그림을 가리지 않게 짧게) */
export function engineLabel(engine: string, kind: ShotKind): string {
  const e = engine === 'BLENDER_WORKBENCH' ? 'Solid' : engine.startsWith('BLENDER_EEVEE') ? 'EEVEE' : engine === 'CYCLES' ? 'Cycles' : engine
  return kind === 'final' ? `최종 ${e}` : e
}
