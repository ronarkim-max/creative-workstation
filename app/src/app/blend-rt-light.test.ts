// TIDE-LIGHT-01: 보기 변환 표(blend-rt-tone) · 간접광 점(blend-rt-bounce) · 세계 빛 보이는 몫(rtSceneOf) — 계산만(GL 없음)
import { describe, expect, it } from 'vitest'
import { bounceOf, MAX_VPL, meanAlbedo, packBounce } from './blend-rt-bounce.ts'
import { rtSceneOf, type RtLight, type RtMaterial } from './blend-rt-scene.ts'
import { keepViewLut, lutApply, viewLutOf } from './blend-rt-tone.ts'

/** 해석적 보기 변환(시험용): 표시 = x/(1+x) 채널마다 → 표 */
function fakeLut(n = 33, lo = -13, hi = 7) {
  const u = new Uint8Array(n * n * n * 6), f = (i: number) => { const x = 2 ** (lo + (hi - lo) * i / (n - 1)); return Math.round(x / (1 + x) * 65535) }
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const j = ((b * n + g) * n + r) * 6;
    [f(r), f(g), f(b)].forEach((v, c) => { u[j + c * 2] = v & 255; u[j + c * 2 + 1] = v >> 8 })
  }
  return { n, lo, hi, rgb16: btoa(Array.from(u, (b) => String.fromCharCode(b)).join('')), key: 'Fake|None|1|sRGB' }
}

describe('TIDE-LIGHT-01 보기 변환 표', () => {
  it('표를 풀고 3선형으로 읽음 — 격자 점은 정확 · 사이는 로그 축 보간 · 범위 밖은 끝 값', () => {
    const l = viewLutOf(fakeLut())!
    expect(l.n).toBe(33); expect(l.data.length).toBe(33 * 33 * 33 * 3)
    const x = 2 ** (-13 + 20 * 16 / 32) // 격자 16번째
    expect(lutApply(l, [x, x, x])[0]).toBeCloseTo(x / (1 + x), 4)
    const y = 2 ** -4, got = lutApply(l, [y, 1, 0])
    expect(Math.abs(got[0] - y / (1 + y))).toBeLessThan(0.01) // 0.625 스톱 칸 사이 — 로그 축 보간(사이드카와 같은 33칸)
    expect(got[1]).toBeCloseTo(0.5, 2); expect(got[2]).toBeLessThan(0.001) // 0 → 가장 어두운 끝
  })
  it('모양이 틀리면 null(지어내지 않음) · rtSceneOf가 view.lut을 읽음', () => {
    expect(viewLutOf({ ...fakeLut(), rgb16: 'AAAA' })).toBeNull(); expect(viewLutOf({ ...fakeLut(), hi: -20 })).toBeNull(); expect(viewLutOf(null)).toBeNull()
    const s = rtSceneOf({ lights: [], world: { color: [0, 0, 0], strength: 1, visibility: 0 }, view: { exposure: 0.45, look: 'AgX - Medium High Contrast', lut: fakeLut() } })!
    expect(s.viewLut?.n).toBe(33); expect(s.world.visibility).toBe(0); expect(s.exposure).toBe(0.45)
    expect(rtSceneOf({ lights: [], world: { color: [0, 0, 0], strength: 1 } })!.world.visibility).toBeUndefined() // 칸 없음 = 예전(1)
  })
  it('앱이 가진 표: 키만 온 답에 다시 붙임 · 새 표면 바꿈 · 다른 키면 버림', () => {
    const t = fakeLut(), a = { view: { lut: t, lutKey: t.key } }
    const kept = keepViewLut(null, a)!; expect(kept.key).toBe(t.key)
    const b: { view: { lutKey: string; lut?: unknown } } = { view: { lutKey: t.key } }
    expect(keepViewLut(kept, b)).toBe(kept); expect(b.view.lut).toBe(t)
    expect(keepViewLut(kept, { view: { lutKey: 'other' } })).toBeNull()
  })
})

const L = (name: string, energy: number, color = [1, 1, 1]): RtLight => ({ name, type: 'POINT', color, energy, radius: 0.1, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] })
const M = (name: string, baseColor: number[], extra: Partial<RtMaterial> = {}): RtMaterial => ({ name, baseColor, metallic: 0, roughness: 0.5, ior: 1.5, transmission: 0, emission: [0, 0, 0], emissionStrength: 0, alpha: 1, ...extra })

describe('TIDE-LIGHT-01 간접광 점', () => {
  const raw = { bounces: 4, vpl: [[0, 0, 0, 0, 0, 2, 0.3, 'Grey', { A: 0.5 }], [1, 0, 0, 0, 0, 1, 0.3, 'Grey', { A: 0.25, B: 0.5 }], ['bad'], [0, 0, 0, 0, 0, 1, 0.3, 'Grey', { Gone: 1 }]] }
  it('덩이를 풀고(법선 단위 · 틀린 것 버림) 흘러나가는 빛 = 몫 × 지금 와트 × 빛 색 × 재질 바탕색 × Σρ^k / π', () => {
    const b = bounceOf(raw)!
    expect(b.vpl).toHaveLength(3); expect(b.vpl[0]!.n).toEqual([0, 0, 1]); expect(b.bounces).toBe(4)
    const mats = [M('Grey', [0.5, 0.5, 0.5])], p = packBounce(b, [L('A', 10, [1, 0.5, 0.25])], mats)
    expect(p.count).toBe(2) // 'Gone' 빛은 장면에 없음 → 그 덩이 빠짐 · 'B'도 없음 → 둘째 덩이는 A 몫만
    expect(packBounce(b, [L('A', 10, [1, 0.5, 0.25]), L('B', 10)], mats).data[12 + 8]).toBeCloseTo((0.25 + 0.5) * 10 * 0.5 * (1 + 0.5 + 0.25 + 0.125) / Math.PI, 5) // 두 빛 몫 합
    const multi = 1 + 0.5 + 0.25 + 0.125
    expect(p.data[8]).toBeCloseTo(0.5 * 10 * 1 * 0.5 * multi / Math.PI, 5); expect(p.data[9]).toBeCloseTo(0.5 * 10 * 0.5 * 0.5 * multi / Math.PI, 5)
    expect(p.data[3]).toBeCloseTo(0.3); expect(p.data[12]).toBe(1)
    // 와트(트랙)가 두 배면 두 배 · 튐 0이면 없음 · 1이면 첫 튐만
    expect(packBounce(b, [L('A', 20, [1, 0.5, 0.25])], mats).data[8]).toBeCloseTo(2 * p.data[8]!, 5)
    expect(packBounce({ ...b, bounces: 0 }, [L('A', 10)], mats).data[8]).toBe(0)
    expect(packBounce({ ...b, bounces: 1 }, [L('A', 10)], mats).data[8]).toBeCloseTo(0.5 * 10 * 0.5 / Math.PI, 5)
    expect(packBounce(b, [L('A', 0)], mats).count).toBe(0)
  })
  it('재질 평균 바탕색: 색 띠를 입력 기대값에서 읽음 × 알갱이 가운데 · 투과·금속은 0 · 상한', () => {
    const rock = M('Rock', [1, 1, 1], { relief: { textures: [], bumps: [], albedo: { ramp: [[0, 0.06, 0.065, 0.075], [0.42, 0.32, 0.22, 0.2], [0.66, 0.3, 0.33, 0.37], [1, 0.62, 0.63, 0.66]], constant: false, fac: { w: { 1: 0.62 }, c: 0, wave: 0.403 }, grain: { tex: 3, range: [0, 1, 0.72, 1.18] } } } })
    const a = meanAlbedo(rock), lum = 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]
    expect(lum).toBeGreaterThan(0.2); expect(lum).toBeLessThan(0.32) // 조수정 동굴 벽 — Cycles 바탕색 그림 평균 0.262(TIDE-ROCK-01)
    expect(meanAlbedo(M('Glass', [1, 1, 1], { transmission: 1 }))).toEqual([0, 0, 0])
    expect(meanAlbedo(M('Plain', [0.2, 0.4, 0.6]))).toEqual([0.2, 0.4, 0.6])
    const many = { bounces: 4, vpl: Array.from({ length: 80 }, () => [0, 0, 0, 0, 0, 1, 0.1, 'Grey', { A: 0.01 }]) }
    expect(bounceOf(many)!.vpl).toHaveLength(MAX_VPL)
  })
  it('rtSceneOf가 bounce를 읽음 · 없으면 칸 없음(예전 한 번 튐 근사)', () => {
    expect(rtSceneOf({ lights: [], world: { color: [0, 0, 0], strength: 1 }, bounce: raw })!.bounce?.vpl).toHaveLength(3)
    expect(rtSceneOf({ lights: [], world: { color: [0, 0, 0], strength: 1 } })!.bounce).toBeUndefined()
  })
})
