import { describe, expect, it } from 'vitest'
import { rtIssueSuffix, rtLabel } from './blend-rt-clock.ts'
import { rtGpu } from './blend-rt-view.ts'
import type { RtStatus } from './blend-rt-run.ts'

const st = (o: Partial<RtStatus> = {}): RtStatus => ({ sampled: true, tracks: 'ready', why: '', frame: 12, geoFrame: 12, geoTargets: 1, fps: 30, cached: 1, key: 'k', ...o })

describe('RT-PC-A11Y-01 머리글 글(접근성 트리가 읽음)', () => {
  it('재생 중: 렌더러가 재면 실제로 그린 장 수/초 · 품질 단계 · GPU ms · 지오메트리 프레임 — 못 재면 RT3 다시 그리기 횟수 · 멈추면 "멈춤"', () => {
    expect(rtLabel(st(), true, { tier: 'high', gpuMs: 8.4, fps: 42 })).toBe('실시간(근사) · 42 fps · 높음 · GPU 8.4 ms · 지오메트리 프레임 12')
    expect(rtLabel(st({ geoFrame: 10 }), true, { tier: 'mid', gpuMs: 0, fps: 0 })).toBe('실시간(근사) · 0 fps · 중간 · 지오메트리 프레임 10(지금 12)')
    expect(rtLabel(st(), true, null)).toBe('실시간(근사) · 30 fps · 지오메트리 프레임 12')
    expect(rtLabel(st(), false, { tier: 'low', gpuMs: 21, fps: 3 })).toBe('실시간(근사) · 멈춤 · 낮음 · GPU 21 ms · 지오메트리 프레임 12')
    expect(rtLabel(st({ tracks: 'unsupported' }), true, null)).toBeNull()
  })
  it('rtGpu: 같은 값이면 알리지 않음 · 지우면 알림', () => {
    let n = 0; const off = rtGpu.subscribe(() => { n++ })
    rtGpu.set('a', { tier: 'high', gpuMs: 1, fps: 2 }); rtGpu.set('a', { tier: 'high', gpuMs: 1, fps: 2 })
    expect(n).toBe(1); expect(rtGpu.get('a')?.fps).toBe(2)
    rtGpu.set('a', null); expect(n).toBe(2); expect(rtGpu.get('a')).toBeNull()
    off()
  })
  it('RT-BLANK-01 실시간 길을 낮춘 까닭을 머리글 끝에 글로 · 스튜디오 빛(단계 없음)이면 단계 칸 뺌 · 트랙이 없을 때도 붙임 · 까닭이 바뀌면 알림', () => {
    const why = '실시간 길 빈 화면(가운데 화소 알파 0) → 안전 길(P43 방식)으로 그림'
    expect(rtLabel(st(), false, { tier: 'mid', gpuMs: 13.2, fps: 0, issue: why })).toBe(`실시간(근사) · 멈춤 · 중간 · GPU 13.2 ms · 지오메트리 프레임 12 · 화면 문제: ${why}`)
    expect(rtLabel(st(), false, { tier: '', gpuMs: 0, fps: 0, issue: '안전 길(P43 방식) 셰이더 못 만듦(x) → 스튜디오 빛으로 그림' })).toBe('실시간(근사) · 멈춤 · 지오메트리 프레임 12 · 화면 문제: 안전 길(P43 방식) 셰이더 못 만듦(x) → 스튜디오 빛으로 그림')
    expect(rtIssueSuffix({ tier: '', gpuMs: 0, fps: 0, issue: why })).toBe(` · 화면 문제: ${why}`); expect(rtIssueSuffix(null)).toBe('')
    let n = 0; const off = rtGpu.subscribe(() => { n++ })
    rtGpu.set('b', { tier: 'mid', gpuMs: 1, fps: 0 }); rtGpu.set('b', { tier: 'mid', gpuMs: 1, fps: 0, issue: why }); expect(n).toBe(2); rtGpu.set('b', null); off()
  })
  it('RT-TDR-01 시험으로 끈 항·줄인 것을 머리글 끝에 짧게(까닭 뒤) · 바뀌면 알림', () => {
    const note = '시험: 끔 vpl,water · 그림자 탭 12→10(P43 상한)'
    expect(rtLabel(st(), false, { tier: 'high', gpuMs: 9, fps: 0, issue: 'x', note })).toBe(`실시간(근사) · 멈춤 · 높음 · GPU 9 ms · 지오메트리 프레임 12 · 화면 문제: x · ${note}`)
    expect(rtIssueSuffix({ tier: '', gpuMs: 0, fps: 0, note })).toBe(` · ${note}`)
    let n = 0; const off = rtGpu.subscribe(() => { n++ })
    rtGpu.set('c', { tier: 'mid', gpuMs: 1, fps: 0 }); rtGpu.set('c', { tier: 'mid', gpuMs: 1, fps: 0, note }); expect(n).toBe(2); rtGpu.set('c', null); off()
  })
})
