import { describe, expect, it } from 'vitest'
import { audioFacts, fitSize, frameTimes } from './ai-attach.ts'

describe('AI-ATTACH-01 첨부를 AI가 볼 수 있게 바꾸는 계산', () => {
  it('영상 장면 시각: 길이에 따라 3~8장, 같은 간격(구간 가운데), 길이 안', () => {
    expect(frameTimes(4)).toHaveLength(3)
    expect(frameTimes(600)).toHaveLength(8)
    const t = frameTimes(30); expect(t).toHaveLength(6)
    for (let k = 1; k < t.length; k++) expect(t[k]! - t[k - 1]!).toBeCloseTo(5, 5)
    expect(Math.max(...frameTimes(10))).toBeLessThan(10)
    expect(frameTimes(Number.NaN)).toEqual([0])
  })
  it('그림 크기: 긴 변만 줄이고 비율 그대로 · 작으면 그대로', () => {
    expect(fitSize(4000, 2000, 1568)).toEqual({ w: 1568, h: 784 })
    expect(fitSize(800, 600, 1568)).toEqual({ w: 800, h: 600 })
  })
  it('소리 측정: 120 BPM 클릭 → 박 추정 약 120 · 1kHz 사인 → 밝기 약 1000Hz · 피크 dBFS', () => {
    const sr = 8000, n = sr * 8, click = new Float32Array(n)
    for (let b = 0; b < 16; b++) { const at = Math.round(b * 0.5 * sr); for (let i = 0; i < 80; i++) click[at + i] = 0.9 * Math.exp(-i / 20) }
    const f = audioFacts([click], sr)
    const bpm = Number(/박 추정 약 (\d+) BPM\(추정\)/.exec(f.text)?.[1])
    expect(Math.abs(bpm - 120) <= 3 || Math.abs(bpm - 60) <= 2).toBe(true) // 자기상관은 배수 박도 잡음 — 추정이라 표시
    const sine = new Float32Array(sr * 2).map((_, i) => 0.5 * Math.sin(2 * Math.PI * 1000 * i / sr))
    const s = audioFacts([sine], sr)
    expect(Number(/밝기\(영교차\) 약 (\d+)Hz/.exec(s.text)?.[1])).toBeGreaterThan(950)
    expect(s.text).toContain('피크 -6.0 dBFS')
    expect(s.envelope).toHaveLength(16)
    expect(audioFacts([], 44100).text).toBe('소리: 빈 파일')
  })
})
