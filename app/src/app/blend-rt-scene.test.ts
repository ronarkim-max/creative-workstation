// RT-VIEW-01 RT2: 장면 빛 실시간 렌더 계산(빛 단위·재질 식·값 묶기·단계) — 등급 unit. 그림은 e2e/blend-rt.spec.ts.
import { describe, expect, it } from 'vitest'
import { applyTrack, LIGHT_STRIDE, MAT_VEC4, MAX_PX, TIERS, renderSize, activeLights, f0OfIor, ggxD, groupByMaterial, isWater, lightFrame, lightScale, meshMaterialNames, nextTier, packLights, packMaterial, rtSceneOf, schlick, shadowCasters, smithV, spotMask, wantsBump } from './blend-rt-scene.ts'
import { lightViewProj, lookContrast, minv } from './blend-rt-renderer.ts'
import { TIDEWELL_SCENE, tidewellLikeMeshes } from '../test/rt-fixture.ts'

const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
describe('RT-VIEW-01 RT2 빛 단위(Blender 와트 → 휘도)', () => {
  it('VM 진짜 Cycles로 잰 흰 확산 판 휘도와 같은 식: 해 1 → 1/π · 점·스폿 1000 W 1 m → 80/π · 면 100 W 1 m → 31.8/π', () => {
    const white = (E: number) => E / Math.PI // 람베르트 흰 판
    expect(white(lightScale({ type: 'SUN', energy: 1 }))).toBeCloseTo(0.3209, 2) // 잰 값 0.32090
    expect(white(lightScale({ type: 'POINT', energy: 1000 }) / 1)).toBeCloseTo(25.47, 0) // 잰 값 25.472
    expect(white(lightScale({ type: 'SPOT', energy: 1000 }) / 1)).toBeCloseTo(25.47, 0) // 스폿은 모으지 않음
    expect(white(lightScale({ type: 'AREA', energy: 100 }) / 1)).toBeCloseTo(10.15, 0) // 잰 값 10.147(작은 면 · 축 위)
  })
  it('빛 축: 행 우선 행렬의 −Z를 비춤 · 자리 = 넷째 열', () => {
    const spot = TIDEWELL_SCENE.lights.find((l) => l.name === 'CausticSpot')!
    const f = lightFrame(spot)
    expect(f.pos).toEqual([0, 0, -1.1])
    expect(f.dir[2]).toBeCloseTo(1, 5) // 물 아래에서 위로
    expect(lightFrame({ matrix: ID }).dir).toEqual([-0, -0, -1])
  })
  it('스폿 가장자리: 원뿔 밖 0 · 가운데 1 · blend 0이면 칼날', () => {
    expect(spotMask(Math.cos(1.1), 2, 0.5)).toBe(0) // 반각 1 rad 밖
    expect(spotMask(1, 2, 0.5)).toBe(1)
    const mid = spotMask(Math.cos(0.9), 2, 0.6); expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(1)
    expect(spotMask(Math.cos(0.99), 2, 0)).toBe(1)
  })
})
describe('RT-VIEW-01 RT2 재질 식(셰이더와 같은 GGX·Smith·Schlick)', () => {
  it('GGX 분포는 반구에서 ∫D(h)·cosθ dω = 1(거칠기 여러 값)', () => {
    for (const a of [0.05, 0.2, 0.5, 1]) {
      let s = 0; const N = 4000
      for (let i = 0; i < N; i++) { const th = (i + 0.5) / N * Math.PI / 2; s += ggxD(Math.cos(th), a * a) * Math.cos(th) * Math.sin(th) * (Math.PI / 2 / N) * 2 * Math.PI }
      expect(s).toBeCloseTo(1, 1)
    }
  })
  it('Smith 가시성은 양수·유한 · Schlick: 정면 f0, 스치면 1 · 물 1.38 → 0.025 · 결정 1.544 → 0.046', () => {
    expect(smithV(1, 1, 0.1)).toBeGreaterThan(0); expect(Number.isFinite(smithV(1e-4, 1e-4, 0.01))).toBe(true)
    expect(schlick(0.04, 1)).toBeCloseTo(0.04); expect(schlick(0.04, 0)).toBeCloseTo(1)
    expect(f0OfIor(1.38)).toBeCloseTo(0.0255, 3); expect(f0OfIor(1.544)).toBeCloseTo(0.0457, 3)
  })
  it('재질 값 묶기: 칸 8 × vec4 · 물·범프 근사 표시 · 산란 밀도 · 흡수 계수', () => {
    const brine = TIDEWELL_SCENE.materials.find((m) => m.name === 'TW_BrineMat')!, cav = TIDEWELL_SCENE.materials.find((m) => m.name === 'TW_CavernMat')!
    const p = packMaterial(brine)
    expect(p.length).toBe(MAT_VEC4 * 4)
    expect([...p.slice(4, 8)].map((x) => +x.toFixed(3))).toEqual([0, 0.02, 1.38, 1]) // 거칠기 0.006은 0.02로(GGX 바닥)
    expect(p[20]).toBe(1); expect(isWater(brine)).toBe(true); expect(isWater(cav)).toBe(false)
    expect(p[27]).toBeCloseTo(0.03) // 산란 밀도
    expect(wantsBump(cav)).toBe(true); expect(wantsBump({ approx: ['Bump'], maps: { normal: 'x.png' } })).toBe(false) // 구운 법선이 있으면 근사 안 함
    expect([...p.slice(16, 20)].map((x) => +x.toFixed(3))).toEqual([0.21, 0.12, 0.132, 1]) // 흡수 계수(RT1 정의 — 밀도 × (1 − 색))
  })
  it('RT-Q2 재질 여덟째 칸: 얇은 벽·얇은 막(두께 nm·ior)·코트 · 범프 노드 이름만 있어도 범프 근사', () => {
    const fr = rtSceneOf({ world: { color: [0, 0, 0], strength: 1 }, lights: [], materials: [{ name: 'TW_FractureMat', baseColor: [1, 1, 1, 1], transmission: 1, ior: 1.3, roughness: 0.04, thinWall: true, thinFilm: { thickness: 420, ior: 1.33 } },
      { name: 'Rock', baseColor: [0.2, 0.2, 0.2, 1], coat: 0.4, bump: ['Grain Bump'], approx: ['Strata'] }] })!
    const f = packMaterial(fr.materials[0]!), r = packMaterial(fr.materials[1]!)
    expect([...f.slice(28, 32)].map((x) => +x.toFixed(3))).toEqual([1, 420, 1.33, 0])
    expect(r[31]).toBeCloseTo(0.4); expect(r[28]).toBe(0)
    expect(wantsBump(fr.materials[1]!)).toBe(true) // 노드 이름이 'Strata'(정규식에 안 걸림)여도 bump 칸으로
    expect(wantsBump({ approx: ['Strata'] })).toBe(false)
  })
  it('RT-Q2 그림 크기: 단계 배율 × 화소 상한(약 1080p) — 큰 화면도 상한 안 · 작은 화면은 배율만', () => {
    const big = renderSize(2858, 1789, 1)
    expect(big.w * big.h).toBeLessThanOrEqual(MAX_PX * 1.01); expect(big.w / big.h).toBeCloseTo(2858 / 1789, 2)
    expect(renderSize(1280, 720, 1)).toEqual({ w: 1280, h: 720, k: 1 })
    expect(renderSize(1280, 720, 0.6).w).toBe(768)
  })
})
describe('RT-VIEW-01 RT2 계약 읽기·빛 묶기', () => {
  it('옛 답(빛·세계 없음) = null → 스튜디오 빛 · 모양 틀린 칸은 버림(지어내지 않음)', () => {
    expect(rtSceneOf({ meshes: [] })).toBeNull()
    expect(rtSceneOf(null)).toBeNull()
    const s = rtSceneOf({ world: { color: [0, 0, 0], strength: 1 }, lights: [{ name: 'a', type: 'POINT', color: [1, 1, 1], energy: 10, radius: 0.1, matrix: ID }, { name: 'bad', type: 'LASER', matrix: ID }, { name: 'b', type: 'SUN', matrix: [1, 2] }], materials: [{ name: 'm', baseColor: [1, 0, 0, 1] }, { nope: 1 }], view: { exposure: 0.5, look: 'AgX - Punchy' } })!
    expect(s.lights.map((l) => l.name)).toEqual(['a'])
    expect(s.materials.map((m) => m.name)).toEqual(['m'])
    expect(s.exposure).toBe(0.5); expect(s.look).toBe('AgX - Punchy')
    expect(rtSceneOf({ rt: TIDEWELL_SCENE })!.lights).toHaveLength(5) // BlendLive.rt 칸
  })
  it('빛 묶기: 빛마다 vec4 5칸 · 0 W는 뺌 · 스폿 cos(반각)·blend 폭 · 그림자 번호', () => {
    const lights = [...TIDEWELL_SCENE.lights, { name: 'off', type: 'POINT' as const, color: [1, 1, 1], energy: 0, radius: 0, matrix: ID }]
    const { data, count } = packLights(lights, new Map([['CausticSpot', 2]]))
    expect(count).toBe(5)
    const i = activeLights(lights).findIndex((l) => l.name === 'CausticSpot'), o = i * LIGHT_STRIDE * 4
    expect(data[o + 3]).toBe(1) // 종류 SPOT
    expect(data[o + 7]).toBeCloseTo(Math.cos(2.00713 / 2), 4)
    expect(data[o + 8]).toBeCloseTo(0.62 * 2772.09 / (4 * Math.PI), 1)
    expect(data[o + 19]).toBe(2)
    expect(data[((i + 1) % 5) * LIGHT_STRIDE * 4 + 19]).toBe(-1)
  })
  it('그림자 지도 빛: 장면 가운데에서 센 순(세기/거리²) · 빛마다(여덟까지) · 단계 개수', () => {
    const fit = { c: [0, 0, 0.7], r: 6 }
    const names = shadowCasters(TIDEWELL_SCENE.lights, 4, fit).map((l) => l.name)
    expect(names).toEqual(['CausticSpot', 'PoolGlow', 'CausticDown', 'RimLight'])
    expect(shadowCasters(TIDEWELL_SCENE.lights, 9, fit).map((l) => l.name)).toContain('CoreGlow') // 그림자 칸은 여덟까지
    expect(shadowCasters(TIDEWELL_SCENE.lights, 9, fit)).toHaveLength(5)
    // TIDE-LIGHT-01: 모든 단계에서 그림자 켠 빛은 다(예전 5·4·3 — 여섯째 빛 CausticDown이 '높음'에서도 그림자 없이 동굴 벽을 비춤) · 단계는 지도 크기·PCF 탭으로
    expect(TIERS.map((t) => t.shadows)).toEqual([8, 8, 8]); expect(TIERS.map((t) => t.pcf)).toEqual([12, 8, 6])
    const six = [...TIDEWELL_SCENE.lights, { ...TIDEWELL_SCENE.lights[0]!, name: 'Sixth', energy: 1 }]
    expect(shadowCasters(six, TIERS[2]!.shadows, fit)).toHaveLength(6)
    expect(TIERS.every((t) => t.ssrSteps > 0)).toBe(true)
  })
  it('그림자 행렬: 빛 앞 장면 가운데는 화면 안(−1..1) · 해는 직교', () => {
    const fit = { c: [0, 0, 0.7], r: 6 }
    for (const l of TIDEWELL_SCENE.lights) {
      const m = lightViewProj(l, fit), f = lightFrame(l), p = l.type === 'POINT' ? [f.pos[0], f.pos[1], f.pos[2] - 1] /* 가운데 가까운 점 빛 = 아래쪽 */ : [f.pos[0] + f.dir[0], f.pos[1] + f.dir[1], f.pos[2] + f.dir[2]]
      const x = m[0]! * p[0]! + m[4]! * p[1]! + m[8]! * p[2]! + m[12]!, y = m[1]! * p[0]! + m[5]! * p[1]! + m[9]! * p[2]! + m[13]!, z = m[2]! * p[0]! + m[6]! * p[1]! + m[10]! * p[2]! + m[14]!, w = m[3]! * p[0]! + m[7]! * p[1]! + m[11]! * p[2]! + m[15]!
      expect(w).toBeGreaterThan(0)
      for (const v of [x / w, y / w, z / w]) { expect(v).toBeGreaterThan(-1.0001); expect(v).toBeLessThan(1.0001) }
    }
    const inv = minv([2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 1, 2, 3, 1])
    expect([...inv].map((v) => +v.toFixed(4))).toEqual([0.5, 0, 0, 0, 0, 0.3333, 0, 0, 0, 0, 0.25, 0, -0.5, -0.6667, -0.75, 1])
  })
})
describe('RT-VIEW-01 RT2 메시 재질 칸·단계', () => {
  it('materials + faceMaterial → 삼각형을 칸 차례로 다시 놓고 범위를 냄(빈 칸은 뺌) · 이름 하나 · 옛 material 객체', () => {
    const idx = new Uint32Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]), face = new Uint8Array([2, 0, 2, 0])
    const g = groupByMaterial(idx, face, 3)
    expect([...g.indices]).toEqual([3, 4, 5, 9, 10, 11, 0, 1, 2, 6, 7, 8])
    expect(g.groups).toEqual([{ first: 0, count: 6, slot: 0 }, { first: 6, count: 6, slot: 2 }])
    expect(groupByMaterial(idx, null, 1).groups).toEqual([{ first: 0, count: 12, slot: 0 }])
    const crystal = tidewellLikeMeshes().find((m) => m.object === 'Crystal')!
    expect(meshMaterialNames(crystal).names).toEqual(['TW_CrystalMat', 'TW_FractureMat', 'TW_InclusionMat'])
    expect(meshMaterialNames({ object: 'a', positions: [], indices: [], material: 'Stone' } as never).names).toEqual(['Stone'])
    expect(meshMaterialNames({ object: 'a', positions: [], indices: [], material: { name: 'Bark', color: [1, 1, 1], metallic: 0, roughness: 1, alpha: 1 } }).names).toEqual(['Bark'])
  })
  it('자동 단계: 33 ms 넘는 장 셋 → 한 단 내림 · 14 ms 아래 마흔 장 → 한 단 올림 · 고정이면 그대로', () => {
    expect(nextTier(0, [40, 50, 35])).toBe(1)
    expect(nextTier(2, [40, 50, 35])).toBe(2)
    expect(nextTier(0, [40, 20, 35])).toBe(0)
    expect(nextTier(1, new Array(40).fill(8))).toBe(0)
    expect(nextTier(1, new Array(39).fill(8))).toBe(1)
    expect(nextTier(0, [40, 50, 35], false)).toBe(0)
  })
  it('AgX Look 대비: Medium High Contrast 1.1 · 모르는 이름 1', () => {
    expect(lookContrast('AgX - Medium High Contrast')).toBe(1.1); expect(lookContrast(undefined)).toBe(1); expect(lookContrast('AgX - Punchy')).toBe(1.2)
  })
})

describe('RT-VIEW-01 RT2 RT1 형식·RT3 트랙', () => {
  it('RT1 메시: materials에 null 칸 · faceMaterial base64 → 이름 \'\'(메시 재질로) · 바이트', () => {
    const r = meshMaterialNames({ object: 'Crystal', positions: [], indices: [0, 1, 2, 0, 2, 3], materials: [null, 'TW_CrystalMat'], faceMaterial: btoa(String.fromCharCode(1, 0)) })
    expect(r.names).toEqual(['', 'TW_CrystalMat']); expect([...(r.face as Uint8Array)]).toEqual([1, 0])
  })
  it('빛 shadow: false는 그림자 지도에서 뺌 · world.fogVolumes 상자 읽기 · volumeOnly', () => {
    const s = rtSceneOf({ ...TIDEWELL_SCENE, lights: TIDEWELL_SCENE.lights.map((l) => (l.name === 'CausticSpot' ? { ...l, shadow: false } : l)) })!
    expect(shadowCasters(s.lights, 5).map((l) => l.name)).not.toContain('CausticSpot')
    expect(s.world.fogVolumes?.[0]?.box).toEqual([[-7, -6, 0.02], [7, 6, 3.42]])
    expect(s.materials.find((m) => m.name === 'TW_MistMat')!.volumeOnly).toBe(true)
  })
  it('트랙 표본을 얹음: 빛 세기·색·행렬 · 재질 칸·부피 칸 · 세계 · 없는 값은 그대로 · 절차 노드 값은 안 씀', () => {
    const t = { frame: 480, matrices: new Map([['CoreGlow', [1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3, 0, 0, 0, 1]]]), energy: new Map([['CausticSpot', 500]]), color: new Map([['RimLight', [1, 0, 0]]]),
      materials: new Map([['TW_BrineMat', { roughness: 0.2, 'volume.density': 0.5, 'node:nodes["x"].outputs[0].default_value': 3 }]]), world: { strength: 2, 'fogVolume:Mist.density': 0.01 }, other: new Map([['CausticSpot|spot', [1, 0.2]]]) }
    const s = applyTrack(TIDEWELL_SCENE, t)
    const L = (n: string) => s.lights.find((l) => l.name === n)!
    expect(L('CausticSpot').energy).toBe(500); expect(L('CausticSpot').spotSize).toBe(1); expect(L('RimLight').color).toEqual([1, 0, 0]); expect(lightFrame(L('CoreGlow')).pos).toEqual([1, 2, 3])
    expect(L('PoolGlow')).toBe(TIDEWELL_SCENE.lights.find((l) => l.name === 'PoolGlow')) // 그대로
    const b = s.materials.find((m) => m.name === 'TW_BrineMat')!
    expect(b.roughness).toBe(0.2); expect(b.volume!.density).toBe(0.5); expect(TIDEWELL_SCENE.materials.find((m) => m.name === 'TW_BrineMat')!.volume!.density).toBe(0.03) // 원래 묶음은 안 바뀜
    expect(s.world.strength).toBe(2); expect(s.world.fogVolumes![0]!.density).toBe(0.01)
    expect(applyTrack(TIDEWELL_SCENE, null)).toBe(TIDEWELL_SCENE)
  })
})
