// TIDE-CAUSTIC-01: 투과 그림자 받는 빛 고르기(blend-rt-caustic) · 방출 덩이(blend-rt-emit) · 결정 안 산란 덩이·커스틱 칸 풀기(blend-rt-bounce) — 계산만(GL 없음)
import { describe, expect, it } from 'vitest'
import { CAUSTIC_FS, CAUSTIC_GLSL, CAUSTIC_MAX, causticLights, isRefractive, texelWorld } from './blend-rt-caustic.ts'
import { EMIT_K, emitVpls, innerEscape } from './blend-rt-emit.ts'
import { bounceOf, BOUNCE_GLSL, MAX_VPL, packBounce } from './blend-rt-bounce.ts'
import type { RtLight, RtMaterial } from './blend-rt-scene.ts'

const cau = { refractive: true, reflective: true, transmission: 12 }
const L = (name: string, transmission?: boolean, energy = 10) => ({ name, energy, visible: transmission === undefined ? undefined : { transmission } })
const M = (o: Partial<RtMaterial>): RtMaterial => ({ name: 'M', baseColor: [1, 1, 1, 1], metallic: 0, roughness: 0.5, ior: 1.5, transmission: 0, emission: [0, 0, 0], emissionStrength: 0, alpha: 1, ...o })
/** 상자 하나(닫힌 겉면 · 바깥 법선) — 열 우선 단위 행렬 */
const cube = (lo: number[], hi: number[]) => {
  const P = [[lo[0], lo[1], lo[2]], [hi[0], lo[1], lo[2]], [hi[0], hi[1], lo[2]], [lo[0], hi[1], lo[2]], [lo[0], lo[1], hi[2]], [hi[0], lo[1], hi[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], hi[2]]].flat() as number[]
  const I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]
  return { object: 'Box', src: { positions: P }, idx: new Uint32Array(I), groups: [{ first: 0, count: I.length, slot: 0 }], names: ['M'] }
}
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

describe('TIDE-CAUSTIC-01 투과 그림자 받는 빛', () => {
  it('투과 광선에 보이는 빛만 · 장면 caustics_refractive · 투과 튐 ≥ 1 · 상한 CAUSTIC_MAX · 칸 없으면 없음(예전 그대로)', () => {
    const ls = [L('Rim', true), L('Spot', false), L('Old'), L('Off', true, 0), L('A', true), L('B', true), L('C', true)]
    expect([...causticLights(ls, cau).keys()]).toEqual(['Rim', 'Old', 'A', 'B']) // Spot = transmission 끔(Cycles도 결정이 막음 — RT-Q2) · 0 W 뺌 · 넷까지
    expect(causticLights(ls, cau).size).toBe(CAUSTIC_MAX)
    expect(causticLights(ls, { ...cau, refractive: false }).size).toBe(0)
    expect(causticLights(ls, { ...cau, transmission: 0 }).size).toBe(0)
    expect(causticLights(ls, undefined).size).toBe(0)
    expect(isRefractive({ transmission: 0.55 })).toBe(true); expect(isRefractive({ transmission: 0 })).toBe(false)
  })
  it('빛 화소 넓이 = 행렬에서 수치로(직교 2/폭 → 폭/크기)', () => {
    const s = 0.1, vp = [s, 0, 0, 0, 0, s, 0, 0, 0, 0, -0.01, 0, 0, 0, 0, 1] // 직교: NDC = 0.1·x → 화면 폭 20 m
    expect(texelWorld(vp, [0, 0, 0], 512, 10)).toBeCloseTo(20 / 512, 6)
  })
  it('셰이더 조각: 현 길이(±σz) · 받는 점이 물체 안이면 σ_open·z · 프레넬(전반사 = 막힘) · 투과 튐 상한 · 빛 모임 대역 제한 · 밉(앨리어싱)', () => {
    for (const s of ['(exiting ? 1.0 : -1.0) * uCM0.rgb * z', '(exiting ? -1.0 : 1.0) * uCM0.rgb', 'if (st2 >= 1.0) return 1.0', 'kmax']) expect(CAUSTIC_FS).toContain(s)
    for (const s of ['so * zr', 'uCY[l].w + 0.5', 'b2 = 0.0625 + b * b', 'log2(max(gPix', 'clamp(B.x * zr - B.y, -0.9, 1.0)']) expect(CAUSTIC_GLSL).toContain(s)
  })
})

describe('TIDE-CAUSTIC-01 방출 덩이', () => {
  const mat = (o: Partial<RtMaterial>) => () => M(o)
  it('닫힌 상자 고른 방출: 축 세기 = L·A(겉넓이) · 고른 몫 ≈ 1 · 물에 안 비춤(−1) · 세기 두 배 → 두 배 · 방출 0이면 없음', () => {
    const p = cube([0, 0, 0], [1, 2, 0.5]), A = 2 * (1 * 2 + 1 * 0.5 + 2 * 0.5)
    const e = emitVpls([p], () => ID, mat({ emission: [1, 0.5, 0.25], emissionStrength: 2 }), cau, 1)
    expect(e.length).toBe(12)
    expect(e[8]).toBeCloseTo(2 * A, 4); expect(e[9]).toBeCloseTo(1 * A, 4); expect(e[10]).toBeCloseTo(0.5 * A, 4)
    expect(e[7]).toBeGreaterThan(0.99); expect(e[11]).toBe(-1)
    expect(e[0]).toBeCloseTo(0.5, 4); expect(e[1]).toBeCloseTo(1, 4); expect(e[2]).toBeCloseTo(0.25, 4) // 넓이 무게 가운데
    const e2 = emitVpls([p], () => ID, mat({ emission: [1, 0.5, 0.25], emissionStrength: 4 }), cau, 1)
    expect(e2[8]! / e[8]!).toBeCloseTo(2, 6)
    expect(emitVpls([p], () => ID, mat({}), cau).length).toBe(0)
  })
  it('투과 재질은 안쪽으로 낸 몫이 빠져나가 더해짐(장면 caustics_refractive · 흡수·IOR을 따름) · 끄면 바깥 몫만', () => {
    const p = cube([0, 0, 0], [0.4, 0.4, 0.4]), glass = { emission: [1, 1, 1], emissionStrength: 1, transmission: 1, ior: 1.5, volume: { density: 0, color: [1, 1, 1], anisotropy: 0, absorption: [0, 2, 8] } }
    const on = emitVpls([p], () => ID, mat(glass), cau, 1), off = emitVpls([p], () => ID, mat(glass), { ...cau, refractive: false }, 1)
    expect(on[8]! / off[8]!).toBeGreaterThan(1.2) // 흡수 0 채널: 안쪽 몫이 크게 빠져나감
    expect(on[8]! > on[9]! && on[9]! > on[10]!).toBe(true) // 흡수 클수록 적게
    const esc = innerEscape({ transmission: 1, ior: 1.5, baseColor: [1, 1, 1], volume: { density: 0, color: [1, 1, 1], anisotropy: 0, absorption: [0, 0, 0] } }, 0.2, cau)
    expect(esc[0]).toBeCloseTo(1, 6) // 흡수 없으면 결국 다 빠져나감((1 − R̄)/(1 − R̄))
    expect(innerEscape({ transmission: 1, ior: 1.5, baseColor: [1, 1, 1] }, 0.2, { ...cau, transmission: 0 })[0]).toBe(0)
    expect(innerEscape({ transmission: 0, ior: 1.5, baseColor: [1, 1, 1] }, 0.2, cau)[0]).toBe(0)
  })
  it('평평한 판(한쪽)은 고른 몫 0 · 법선 = 판 법선 · 덩이 상한 EMIT_K', () => {
    const P = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], I = new Uint32Array([0, 1, 2, 0, 2, 3])
    const e = emitVpls([{ object: 'Q', src: { positions: P }, idx: I, groups: [{ first: 0, count: 6, slot: 0 }], names: ['M'] }], () => ID, mat({ emission: [1, 1, 1], emissionStrength: 1 }), cau, 1)
    expect(e[7]).toBeCloseTo(0, 6); expect(e[6]).toBeCloseTo(1, 6); expect(e[8]).toBeCloseTo(1, 4)
    const many = Array.from({ length: 9 }, (_, k) => cube([k * 3, 0, 0], [k * 3 + 1, 1, 1]))
    expect(emitVpls(many, () => ID, mat({ emission: [1, 1, 1], emissionStrength: 1 }), cau).length / 12).toBe(EMIT_K)
  })
})

describe('TIDE-CAUSTIC-01 사이드카 덩이 칸', () => {
  it('결정 안 산란 덩이(10·11째 칸): 고른 몫·나가는 몫 그대로 · 튐 합 없음 · 물에 안 비춤 · caustics 칸 · 방출 덩이는 뒤에', () => {
    const b = bounceOf({ bounces: 4, vpl: [[0, 0, 1, 0, 0, 1, 0.3, 'Glass', { Rim: 0.1 }, 1, [0.5, 0.8, 0.7]], [0, 0, 0, 0, 0, 1, 0.5, 'Rock', { Rim: 0.2 }]], caustics: { refractive: false, reflective: true, transmission: 6 } })!
    expect(b.caustics).toEqual({ refractive: false, reflective: true, transmission: 6 })
    expect(b.vpl[0]!.iso).toBe(1); expect(b.vpl[0]!.albedo).toEqual([0.5, 0.8, 0.7]); expect(b.vpl[1]!.iso).toBeUndefined()
    const lights = [{ name: 'Rim', type: 'AREA', color: [1, 1, 1], energy: 100, radius: 0, matrix: ID } as RtLight]
    const p = packBounce(b, lights, [M({ name: 'Rock', baseColor: [0.5, 0.5, 0.5, 1] })], new Float32Array([9, 9, 9, 1, 0, 0, 1, 1, 5, 5, 5, -1]))
    expect(p.count).toBe(3); expect(p.side).toBe(2)
    expect(p.data[7]).toBe(1); expect(p.data[11]).toBe(-1) // 고른 몫 · 물에 안 비춤
    expect(p.data[8]).toBeCloseTo(0.1 * 100 * 0.5 / Math.PI, 5) // 나가는 몫 × 1(튐 합 없음)
    expect(p.data[12 + 8]).toBeCloseTo(0.2 * 100 * 0.5 * (1 + 0.5 + 0.25 + 0.125) / Math.PI, 5) // 보통 덩이는 예전 그대로
    expect(p.data[24]).toBe(9); expect(p.data[35]).toBe(-1)
    expect(MAX_VPL).toBe(24)
    expect(bounceOf({ bounces: 4, vpl: [], caustics: { refractive: true } })!.caustics!.transmission).toBe(12) // 덩이 없어도 커스틱 칸은 남김
  })
  it('물에 비친 덩이: 고른 원판 반지름 √2·σ(퍼짐) · 판에 붙은 점은 줄임 · −1 덩이는 건너뜀', () => {
    for (const s of ['a.w * 1.41421356', 'smoothstep(0.0, R, h)', 'if (c.w < 0.0) continue', 'mix(max(dot(b.xyz, L), 0.0), 0.25, b.w)']) expect(BOUNCE_GLSL).toContain(s)
  })
})
