/**
 * RUE PoC-0 측정 도구가 '다시 돌릴 수 있음'을 지키는 시험 — 등급: 실제 엔진(제품 pd-lite.wasm을 Node에서, 오디오 장치 없음).
 * 시간 값은 확인하지 않는다(VM 부하에 따라 흔들림 — 결과 문서에만 [VM]/[PC]로). 확인하는 것:
 *  - M2(결정적): 섬 사이 앞방향 지연 0 · 64틱으로 섞어 부른 섬 사이 고리 64표본 · 128 단위로 부르면 128 · 섬 안 delread~ 0 고리 64.
 *  - M7(결정적): 같은 커널을 조각 64/128/4096으로 그려도 메시지 없으면 비트 같음 · pde_at 예약은 64·128이 비트 같고 [vline~]이 정확히 10000에서 시작 ·
 *    조각 처음에 바로 보내면(오프셋 없음) 결과가 달라짐.
 *  - M1·M3·M4·M5: 작은 크기·반복 1로 한 번 돌고 모양이 맞는 결과를 냄(값 판정 없음).
 */
import { describe, expect, it } from 'vitest'
import { m1Size, m2, m3Row, m4Row, m5Row, m7, setQuiet } from './measures.ts'
import { voicesPatch, chainPatch } from './lib.ts'

setQuiet(true)
describe('RUE PoC-0 측정 도구', () => {
  it('패치 만들기: 요청한 신호 상자 수 근처 · 연결 번호가 상자 안', () => {
    for (const p of [voicesPatch(400), chainPatch(400)]) {
      expect(Math.abs(p.signalBoxes - 400)).toBeLessThanOrEqual(8)
      for (const m of p.fudi.matchAll(/connect (\d+) \d+ (\d+) \d+;/g)) { expect(Number(m[1])).toBeLessThan(p.boxes); expect(Number(m[2])).toBeLessThan(p.boxes) }
    }
  })
  it('M2 섬 사이 지연(임펄스): 앞방향 0 · 고리 64(틱마다) / 128(호출마다) · 섬 안 delread~ 고리 64', () => {
    const r = m2()
    expect(r.intraPass).toBe(0)
    expect(r.forwardAB).toBe(0)
    expect(r.forwardABC).toBe(0)
    expect(r.loopTick64).toEqual([64, 64, 64, 64])
    expect(r.loopQuantum128).toEqual([128, 128, 128, 128])
    expect(r.intraDelLoop).toEqual([64, 64, 64, 64])
  }, 60000)
  it('M7 실시간 vs 오프라인(같은 커널): 메시지 없음 = 비트 같음 · pde_at 64/128 비트 같음 · 바로 보내기는 다름', () => {
    const r = m7()
    expect(r.noneEqual).toBe(true)
    expect(r.atFirstDiff[1]).toBe(-1) // 64 vs 128
    expect(r.vlineStartAt).toBe(10000)
    expect(r.boundaryDiffers).toEqual([1, 1, 1])
    expect(r.freshInstanceEqual).toBe(true)
    // 4096 조각(오프셋 1808)은 결과 문서에 적은 대로 아주 작게 다를 수 있음(측정 사실 — 여기서는 크기 상한만)
    expect(r.atMaxAbsDiff[2]!).toBeLessThan(1e-6)
  }, 60000)
  it('M1·M3·M4·M5 한 번씩 돎(반복 1 · 작은 크기 · 값 판정 없음)', () => {
    const a = m1Size('voices', 50, 1); expect(a.dspOnMs.n).toBe(1); expect(a.tickMs.n).toBe(80)
    const b = m3Row('L1-budget', 50, 50, 1); expect(b.worst.n).toBe(1); expect(b.silentMs.max).toBe(0) // L1은 바꾸는 동안 조용한 틱 없음
    const s = m3Row('same', 50, 50, 1); expect(s.silentMs.max).toBeGreaterThan(0) // 지금 제품 길은 짧게 조용
    const c = m4Row(2, 50, 10); expect(c.wasmBytes).toBeGreaterThanOrEqual(2 * 32 * 2 ** 20)
    const d = m5Row(2, 4, 10); expect(d.quantumMs.n).toBe(10)
  }, 120000)
})
