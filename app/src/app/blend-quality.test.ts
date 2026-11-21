// BLEND-QUALITY-01 결과 화면의 내장 Blender 그림 규칙(크기·차례). 등급: unit(규칙 계산 — 실제 그리기는 integrations/tests/test_blender_render_quality.py · e2e)
import { describe, expect, it } from 'vitest'
import { AUTO_LONG, FINAL_LONG, engineLabel, hasGpu, nextAuto, renderSize, type ShotNow } from './blend-quality.ts'

const base = { hash: 'h1', width: 1920, height: 1080, gpu: null as string | null, ready: true, busy: false, building: false, cameraView: false }
const shot = (p: Partial<ShotNow>): ShotNow => ({ hash: 'h1', kind: 'solid', width: 1920, height: 1080, gpu: null, engine: 'BLENDER_WORKBENCH', ...p })

describe('BLEND-QUALITY-01 그림 크기', () => {
  it('칸 크기 × 화면 배율 그대로 — 긴 변 상한 안에서 비율 유지', () => {
    expect(renderSize(1280, 720, 1, AUTO_LONG)).toEqual({ width: 1280, height: 720 })
    expect(renderSize(1280, 720, 1.5, AUTO_LONG)).toEqual({ width: 1920, height: 1080 })
    expect(renderSize(1920, 1080, 2, AUTO_LONG)).toEqual({ width: 2560, height: 1440 }) // 3840 → 저절로 보기 상한
    expect(renderSize(1920, 1080, 2, FINAL_LONG)).toEqual({ width: 3840, height: 2160 }) // 최종 렌더는 4K까지
    expect(renderSize(4000, 100, 2, FINAL_LONG).width).toBeLessThanOrEqual(4096)
    expect(renderSize(10, 10, 1, AUTO_LONG)).toEqual({ width: 64, height: 64 })
  })
})

describe('BLEND-QUALITY-01 저절로 그리는 차례', () => {
  it('새 장면(또는 크기가 바뀜) → 먼저 Solid', () => {
    expect(nextAuto({ ...base, shot: null })).toBe('solid')
    expect(nextAuto({ ...base, shot: shot({ hash: 'old' }) })).toBe('solid')
    expect(nextAuto({ ...base, shot: shot({ width: 1280, height: 720 }) })).toBe('solid')
  })
  it('Solid 뒤: GPU가 있으면 재질 보기(EEVEE) · 소프트웨어 그리기면 멈춤(실행기를 오래 붙잡지 않음)', () => {
    expect(nextAuto({ ...base, gpu: 'NVIDIA', shot: shot({}) })).toBe('material')
    expect(nextAuto({ ...base, gpu: 'SOFTWARE', shot: shot({}) })).toBeNull()
    expect(nextAuto({ ...base, gpu: null, shot: shot({}) })).toBeNull()
    expect(nextAuto({ ...base, gpu: 'NVIDIA', shot: shot({ kind: 'material' }) })).toBeNull()
  })
  it('편집·평가 중 · AI 짓기 중 · 장면 카메라를 고른 보기 · 준비 전에는 그리지 않음', () => {
    for (const k of ['busy', 'building', 'cameraView'] as const) expect(nextAuto({ ...base, shot: null, [k]: true })).toBeNull()
    expect(nextAuto({ ...base, shot: null, ready: false })).toBeNull()
  })
  it('GPU 판단과 이름은 실제로 그린 엔진대로', () => {
    expect([hasGpu('NVIDIA'), hasGpu('SOFTWARE'), hasGpu('UNKNOWN'), hasGpu(null)]).toEqual([true, false, false, false])
    expect(engineLabel('BLENDER_WORKBENCH', 'solid')).toBe('Solid')
    expect(engineLabel('BLENDER_EEVEE', 'material')).toBe('EEVEE')
    expect(engineLabel('CYCLES', 'final')).toBe('최종 Cycles')
  })
})
