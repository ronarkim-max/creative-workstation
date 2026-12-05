/**
 * 판정기 먼저 시험(AIX-2 정정 · 독립 검토 항목 4). 등급: 단위(합성 정답 파형 · 엔진 없음).
 * 기대(수정 전 기록): ① 정확한 2 ms + 405 ms · 44.1 kHz 이상 파형에서 옛 규칙(legacyZeroAt)은 17947 → A+D=17948.7과 −1.7표본(옛 판정기가 FAIL을 냄 — 판정기 치우침)
 * ② 새 정의는 같은 파형(실수·16 bit·소수 시작)을 통과 ③ 끝을 ±2표본 옮긴 파형은 새 정의가 잡음(FAIL) ④ ±0.5표본은 통과(허용 ±1 그대로).
 */
import { describe, expect, it } from 'vitest'
import { judgeEnvelope, legacyZeroAt, synthEnvelope } from './envelope-judge.ts'

const SR = 44100, base = { sr: SR, attackMs: 2, decayMs: 405, frames: 30000 }
const spec = { sr: SR, attackMs: 2, decayMs: 405 }

describe('envelope 판정기 — 합성 정답·시간 오차', () => {
  it('옛 규칙의 치우침 재현: 이상 파형인데 17947(기대 17948.7) → 옛 판정기는 정답 파형을 떨어뜨림', () => {
    for (const bits of [undefined, 16]) {
      const x = synthEnvelope({ ...base, onset: 7041, bits })
      expect(legacyZeroAt(x, 88.2)).toBe(17947)
      expect(Math.abs(legacyZeroAt(x, 88.2) - 17948.7)).toBeGreaterThan(1) // 옛 허용 ±1 밖 = FAIL
      // 같은 문턱 규칙의 이상 기대(A + D·(1 − 1e-4))와는 맞음 → 차이는 판정기 정의에서 옴
      const j = judgeEnvelope(x, { ...spec, lsb: bits ? 1 / 32768 : 0 })
      expect(Math.abs(j.legacyZeroAt - j.legacyZeroWantSameRule)).toBeLessThanOrEqual(1)
    }
  })
  it('정답 파형 통과: 실수 · 16 bit · 소수 시작', () => {
    for (const [onset, bits] of [[7041, undefined], [7041, 16], [7041.37, 16], [100.9, undefined]] as const) {
      const j = judgeEnvelope(synthEnvelope({ ...base, onset, bits }), { ...spec, lsb: bits ? 1 / 32768 : 0 })
      expect(j.passPeak && j.passZero && j.passShape).toBe(true)
      expect(Math.abs(j.onset - onset)).toBeLessThan(0.05)
      expect(Math.abs(j.zeroTime - 17948.7)).toBeLessThan(0.05)
      expect(Math.abs(j.peakTime - 88.2)).toBeLessThan(0.05)
    }
  })
  it('끝 시각 오차 검출: ±2표본은 FAIL · ±0.5표본은 통과(허용치 넓히지 않음)', () => {
    for (const [k, pass] of [[2, false], [-2, false], [1.5, false], [0.5, true], [-0.5, true]] as const) {
      const j = judgeEnvelope(synthEnvelope({ ...base, onset: 7041, bits: 16, decayExtraSamples: k }), { ...spec, lsb: 1 / 32768 })
      expect(Math.abs(j.zeroTime - (17948.7 + k))).toBeLessThan(0.05)
      expect(j.passZero).toBe(pass)
    }
  })
  it('꼭대기 시각 오차 검출: 올라감이 2표본 길면 FAIL', () => {
    const j = judgeEnvelope(synthEnvelope({ ...base, onset: 7041, bits: 16, attackScale: 90.2 / 88.2 }), { ...spec, lsb: 1 / 32768 })
    expect(j.passPeak).toBe(false)
    expect(j.peakTime).toBeCloseTo(90.2, 1)
  })
  it('모양 오차 검출: 내려감 기울기가 다른(405 → 420 ms) 파형은 0 시각·모양 모두 FAIL', () => {
    const j = judgeEnvelope(synthEnvelope({ ...base, decayMs: 420, onset: 7041, bits: 16 }), { ...spec, lsb: 1 / 32768 })
    expect(j.passZero).toBe(false); expect(j.passShape).toBe(false)
  })
})
