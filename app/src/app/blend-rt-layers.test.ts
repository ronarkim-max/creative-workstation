// TIDE-SKILLS2-01: 겉면 층(사이드카 surfaceLayers → 셰이더 uniform) · 물체 속성 시간 값(트랙 'prop:' > evaluate props) — 등급 unit. 그림은 e2e/rt-layers.spec.ts.
import { describe, expect, it } from 'vitest'
import { LAYER_VEC4, packLayers, propsAt, rtSceneOf } from './blend-rt-scene.ts'
import { sampleTracks as sampleAt } from './blend-rt-time.ts'

const WET = { kind: 'wetbloom' as const, wetTop: 0.75, wetBottom: 0.02, wetProp: 'tw_wet_line_wall', wetDark: 0.42, wetRough: 0.12, wetCoat: 0.8, drip: [0.82, 0.75], dripScale: 1.6,
  attr: 'tw_convex', comp: 0, ridge: [0.12, 0.7], bloomProp: 'tw_salt_bloom', bloomColor: [0.84, 0.85, 0.86], bloomRough: 0.78, crevice: [-0.8, -0.08, 0.55, 1] }
const CRY = { kind: 'crystal' as const, attr: 'tw_local', comp: 2, bandFreq: 108.2, bandRough: 0.035, milky: [0.32, 0, 0, 0.22], smudge: [4.5, 0.5, 0.72, 0.12] }
describe('TIDE-SKILLS2-01 겉면 층 묶기', () => {
  it('사이드카 재질의 surfaceLayers를 읽음(모르는 종류는 버림) · 층 없으면 종류 0', () => {
    const s = rtSceneOf({ world: { color: [0, 0, 0], strength: 1 }, lights: [], materials: [{ name: 'W', surfaceLayers: [WET, { kind: 'nope' }] }, { name: 'P' }] })!
    expect(s.materials[0]!.surfaceLayers).toEqual([WET])
    expect(s.materials[1]!.surfaceLayers).toBeUndefined()
    expect(packLayers(s.materials[1]!).kind).toBe(0)
  })
  it('젖은 선·소금꽃 양은 물체 속성 값(없으면 노드 기본값) — 노드 값은 그대로', () => {
    const a = packLayers({ surfaceLayers: [WET] }), b = packLayers({ surfaceLayers: [WET] }, { tw_wet_line_wall: 1.7, tw_salt_bloom: 0.95 })
    expect(a.kind).toBe(2); expect(a.data.length).toBe(LAYER_VEC4 * 4)
    expect([a.data[0], a.data[10]]).toEqual([0.75, 0]) // 속성이 없으면 젖음 위 = 노드 From Min · 소금꽃 0
    expect(b.data[0]).toBeCloseTo(1.7); expect(b.data[10]).toBeCloseTo(0.95)
    expect(Array.from(b.data.slice(1, 4))).toEqual([0.019999999552965164, 0.41999998688697815, 0.11999999731779099])
    expect(Array.from(b.data.slice(16, 20)).map((x) => +x.toFixed(2))).toEqual([-0.8, -0.08, 0.55, 1])
  })
  it('결정 층: 줄 주파수·폭 · 뿌리 흐림 · 얼룩', () => {
    const c = packLayers({ surfaceLayers: [CRY] })
    expect(c.kind).toBe(1)
    expect(Array.from(c.data.slice(0, 6)).map((x) => +x.toFixed(3))).toEqual([108.2, 0.035, 0.32, 0, 0, 0.22])
    expect(Array.from(c.data.slice(8, 12)).map((x) => +x.toFixed(2))).toEqual([4.5, 0.5, 0.72, 0.12])
  })
  it('물체 속성 시간 값: 트랙 표본(prop:)이 evaluate 값을 이김 · 다른 물체 것은 안 섞임', () => {
    const other = new Map([['Cavern|prop:tw_salt_bloom', [0.9]], ['Other|prop:tw_salt_bloom', [0.1]], ['Cavern|spot', [1, 2]]])
    expect(propsAt('Cavern', { tw_salt_bloom: 0.3, tw_wet_line_wall: 0.75 }, other)).toEqual({ tw_salt_bloom: 0.9, tw_wet_line_wall: 0.75 })
    expect(propsAt('Cavern', undefined, null)).toEqual({})
  })
  it('사이드카 tracks의 prop: 트랙이 그 프레임 표본에 들어감(재생·끌기 = 그 프레임 값 · ART-TIME-01)', () => {
    const tracks = [{ target: 'Cavern', path: 'prop:tw_salt_bloom', frames: [100, 103] as [number, number], step: 1, size: 1, values: [0.1, 0.2, 0.3, 0.4] }]
    const s = sampleAt(tracks, 102)
    expect(s.other.get('Cavern|prop:tw_salt_bloom')).toEqual([0.3])
    expect(propsAt('Cavern', { tw_salt_bloom: 0.05 }, s.other).tw_salt_bloom).toBe(0.3)
  })
})
