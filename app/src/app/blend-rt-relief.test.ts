/** TIDE-ROCK-01 바위 잔 모양·바탕색 무늬 묶기(사이드카 rock_relief → uniform) */
import { describe, expect, it } from 'vitest'
import { RELIEF_VEC4, packRelief, reliefOf } from './blend-rt-relief.ts'
import { rtSceneOf } from './blend-rt-scene.ts'

const REL = { textures: [{ kind: 'voronoi', scale: 9, rand: 1 }, { kind: 'noise', scale: 3, detail: 10, rough: 0.62, lacunarity: 2 }, { kind: 'voronoi', scale: 22, rand: 0.8 }],
  bumps: [{ strength: 1, distance: 0.035, w: { 0: 0.6, 1: 1 } }, { strength: 0.5, distance: 0.05, invert: true, w: { 2: 0.25, 0: 0.6 } }],
  albedo: { ramp: [[0.66, 0.3, 0.33, 0.37], [0, 0.06, 0.065, 0.075]], fac: { w: { 1: 0.62 }, c: 0.1, wave: 0.4 }, wave: { scale: 0.42, distortion: 16, detail: 8, dscale: 2.5, drough: 0.62, dir: 2, profile: 0 }, grain: { tex: 2, range: [0, 1, 0.72, 1.18] } } }

describe('TIDE-ROCK-01 relief', () => {
  it('노드 값이 칸마다 그대로(텍스처·범프 사슬·무게·색 띠 멈춤 정렬·알갱이)', () => {
    const r = reliefOf(REL)!; const d = packRelief({ relief: r })!
    expect(d.length).toBe(RELIEF_VEC4 * 4)
    expect([...d.slice(0, 4)]).toEqual([1, 9, 1, 0.5]); expect([...d.slice(4, 8)].map((x) => +x.toFixed(2))).toEqual([2, 3, 10, 0.62])
    expect(d[17]).toBe(2) // 틈새(잡음)
    expect([...d.slice(20, 24)].map((x) => +x.toFixed(3))).toEqual([1, 0.035, 1, 1]); expect([...d.slice(24, 28)].map((x) => +x.toFixed(3))).toEqual([0.5, 0.05, -1, 1]) // 뒤집기 = −1
    expect([...d.slice(28, 32)]).toEqual([0, 0, 0, 0]) // 셋째 범프 없음 = 끔
    expect([...d.slice(36, 40)].map((x) => +x.toFixed(2))).toEqual([0.6, 1, 0, 0]); expect([...d.slice(40, 44)].map((x) => +x.toFixed(2))).toEqual([0.6, 0, 0.25, 0])
    expect([...d.slice(52, 56)].map((x) => +x.toFixed(2))).toEqual([2, 0.72, 1.18, 1])
    expect(+d[64]!.toFixed(2)).toBe(0.4); expect(+d[65]!.toFixed(2)).toBe(0.1); expect(d[66]).toBe(2)
    expect(+d[76]!.toFixed(2)).toBe(0); expect(+d[80]!.toFixed(2)).toBe(0.66) // 멈춤을 자리 순으로
  })
  it('모양이 틀리면 null(예전 근사 길) · 알갱이가 Voronoi가 아니면 끔 · 장면 해석이 relief를 실음', () => {
    expect(reliefOf({ textures: [], bumps: [] })).toBeNull()
    expect(reliefOf({ ...REL, textures: [{ kind: 'musgrave', scale: 1 }] })).toBeNull()
    expect(reliefOf({ ...REL, textures: Array(5).fill(REL.textures[0]) })).toBeNull()
    const d = packRelief({ relief: reliefOf({ ...REL, albedo: { ...REL.albedo, grain: { tex: 1, range: [0, 1, 0, 2] } } })! })!
    expect(d[55]).toBe(0)
    expect(packRelief({})).toBeNull()
    const sc = rtSceneOf({ materials: [{ name: 'R', baseColor: [1, 1, 1, 1], metallic: 0, roughness: 0.5, ior: 1.45, transmission: 0, emission: [0, 0, 0], emissionStrength: 0, alpha: 1, relief: REL }], lights: [], world: { color: [0, 0, 0], strength: 0 } })
    expect(sc?.materials[0]?.relief?.bumps.length).toBe(2)
  })
})
