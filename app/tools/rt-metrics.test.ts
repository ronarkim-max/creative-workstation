/** RT-VIEW-01 RT4: 그림 비교 수치(rt-metrics.ts) 단위 — 합성 그림으로 뜻을 확인(같음=1/0 · 밝기만 다름 · 짜임 없음 · PNG 왕복). */
import { describe, expect, it } from 'vitest'
import { change, compare, compareMasked, decodePng, encodePng, resize, sideBySide, stack, toLab, type Img } from './rt-metrics.ts'

const W = 48, H = 27
function make(f: (x: number, y: number) => [number, number, number], w = W, h = H): Img {
  const rgb = new Uint8Array(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgb.set(f(x, y).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (y * w + x) * 3)
  return { w, h, rgb }
}
const rock = (x: number, y: number): [number, number, number] => { const v = 90 + 60 * Math.sin(x * 1.7) * Math.cos(y * 2.3) + ((x * 7 + y * 13) % 11) * 4; return [v, v * 0.9, v * 0.8] }

describe('RT-VIEW-01 RT4 그림 비교 수치', () => {
  it('같은 그림: SSIM 1 · ΔE 0 · 비율 1 — PNG로 썼다 읽어도 같음', () => {
    const a = make(rock), b = decodePng(encodePng(a))
    expect(b.w).toBe(W); expect(Buffer.from(b.rgb).equals(Buffer.from(a.rgb))).toBe(true)
    const c = compare(a, b)
    expect(c.ssim).toBeCloseTo(1, 6); expect(c.dE).toBeCloseTo(0, 6); expect(c.lumaRatio).toBeCloseTo(1, 6); expect(c.detailRatio).toBeCloseTo(1, 6)
    expect(c.regions).toHaveLength(9)
  })
  it('밝기만 반: 휘도 비 ≈ 0.5 · ΔE 큼 · 모양은 남아 SSIM은 뒤집은 그림보다 높음', () => {
    const a = make(rock), half = make((x, y) => rock(x, y).map((v) => v / 2) as [number, number, number]), inv = make((x, y) => rock(x, y).map((v) => 255 - v) as [number, number, number])
    const c = compare(a, half)
    expect(c.lumaRatio).toBeGreaterThan(0.45); expect(c.lumaRatio).toBeLessThan(0.55)
    expect(c.dE).toBeGreaterThan(10)
    expect(c.ssim).toBeGreaterThan(compare(a, inv).ssim)
  })
  it('짜임 없는 평평한 그림: 잔 짜임 비(detail) ≈ 0 · 칸마다 ΔE는 평균색만 보므로 작음', () => {
    const a = make(rock)
    let s = 0; for (let i = 0; i < a.rgb.length; i += 3) s += a.rgb[i]!; const m = s / (W * H)
    const flat = make(() => [m, m * 0.9, m * 0.8])
    const c = compare(a, flat)
    expect(c.detailRatio).toBeLessThan(0.05)
    expect(c.ssim).toBeLessThan(0.5)
  })
  it('칸 차이는 제자리: 오른쪽 아래만 다르면 그 칸 ΔE가 가장 큼', () => {
    const a = make(rock), b = make((x, y) => (x > W * 0.7 && y > H * 0.7 ? [250, 40, 40] : rock(x, y)))
    const c = compare(a, b), worst = [...c.regions].sort((p, q) => q.dE - p.dE)[0]!
    expect(worst.name).toBe('오른아래')
    expect(c.regions.find((r) => r.name === '왼위')!.dE).toBeCloseTo(0, 6)
  })
  it('크기가 달라도(실시간을 2배로 찍음) 맞춰 비교 · 나란히/세로 잇기 크기 · Lab 흰색 L=100', () => {
    const a = make(rock), big = resize(make(rock, W * 2, H * 2), W, H)
    expect(compare(a, make(rock, W * 2, H * 2)).ssim).toBeCloseTo(compare(a, big).ssim, 6)
    const s = sideBySide(a, a); expect(s.w).toBe(W * 3 + 8); expect(s.h).toBe(H)
    expect(stack([s, s], 6).h).toBe(H * 2 + 6)
    expect(toLab(255, 255, 255)[0]).toBeCloseTo(100, 1)
    expect(change(a, a).dissim).toBeCloseTo(0, 6)
  })
})

describe('RT-Q4 가리개 안 수치(결정만)', () => {
  it('가리개 안이 평평한 판이면 퍼짐 비 ≈ 0 · 같은 무늬면 1 · 가리개 밖은 세지 않음', () => {
    const mask = make((x) => (x < W / 2 ? [255, 255, 255] : [0, 0, 0]))
    const ref = make(rock), flat = make((x, y) => (x < W / 2 ? [120, 140, 150] : rock(x, y)))
    const outside = make((x, y) => (x < W / 2 ? rock(x, y) : [0, 0, 0]))
    const same = compareMasked(ref, outside, mask)!
    expect(same.pixels).toBe((W / 2) * H); expect(same.stdRatio).toBeCloseTo(1, 6); expect(same.dE).toBeCloseTo(0, 6)
    const f = compareMasked(ref, flat, mask)!
    expect(f.rt.std).toBeCloseTo(0, 6); expect(f.stdRatio).toBeLessThan(0.05); expect(f.detailRatio).toBeLessThan(0.05)
    expect(compareMasked(ref, ref, make(() => [0, 0, 0]))).toBeNull()
  })
})
