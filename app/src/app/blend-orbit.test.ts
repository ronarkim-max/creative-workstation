/**
 * VIEW3D-01 시점·고르기·고치기 계산(blend-orbit.ts) · 그리기 준비(blend-gl.ts의 순수 부분).
 * 등급: 단위(순수 계산). 진짜 WebGL 그림·진짜 조작은 e2e/blend-view3d.spec.ts, 진짜 Blender는 integrations/tests/test_blender_view3d.py.
 */
import { describe, expect, it } from 'vitest'
import { AXIS, axes, cameraWorld, commitValue, cross, defaultView, eye, fitOfObjects, frameView, len, numpadView, orbit, outsideShell, pan, pickRay, previewMatrix, rayAt, startView, toScreen, transformFromMouse, transformText, unit, viewFromCamera, viewKey, zoom, type ObjXform } from './blend-orbit.ts'
import { gridLines, materialOf, vertexNormals, FALLBACK_MATERIAL } from './blend-gl.ts'

const fit = { c: [0, 0, 0], r: 2 }
const W = 1200, H = 800
const xf: ObjXform = { location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], mode: 'XYZ', matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1] }
const quad = { object: 'Floor', positions: [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], indices: [0, 1, 2, 0, 2, 3] }
const far = { object: 'Behind', positions: [-1, -1, -3, 1, -1, -3, 1, 1, -3, -1, 1, -3], indices: [0, 1, 2, 0, 2, 3] }

describe('VIEW3D-01 자유 시점', () => {
  it('처음 시점: 장면 전체가 화면 안 · 과녁 = 장면 중심 · 화면 가운데 = 과녁', () => {
    const v = defaultView(fit, W / H)
    expect(v.target).toEqual([0, 0, 0]); expect(v.dist).toBeGreaterThan(fit.r)
    const c = toScreen(v, [0, 0, 0], W, H)!
    expect(c.x).toBeCloseTo(W / 2, 3); expect(c.y).toBeCloseTo(H / 2, 3); expect(c.depth).toBeCloseTo(v.dist, 5)
    for (const p of [[2, 0, 0], [0, 2, 0], [0, 0, 2], [-2, 0, 0]] as const) { const s = toScreen(v, [...p], W, H)!; expect(s.x).toBeGreaterThan(0); expect(s.x).toBeLessThan(W); expect(s.y).toBeGreaterThan(0); expect(s.y).toBeLessThan(H) }
  })
  it('돌기: 과녁·거리는 그대로, 각만 · 위아래는 뒤집히지 않게 묶임 · 밀기: 각·거리는 그대로, 과녁만 · 휠: 거리만(0 아래로 안 감)', () => {
    const v = defaultView(fit, 1.5), o = orbit(v, 120, 40)
    expect(o.target).toEqual(v.target); expect(o.dist).toBe(v.dist); expect(o.yaw).not.toBe(v.yaw); expect(o.pitch).not.toBe(v.pitch)
    expect(Math.abs(orbit(v, 0, 1e6).pitch)).toBeLessThanOrEqual(Math.PI / 2); expect(Math.abs(orbit(v, 0, -1e6).pitch)).toBeLessThanOrEqual(Math.PI / 2)
    const p = pan(v, 50, -30, H)
    expect(p.yaw).toBe(v.yaw); expect(p.pitch).toBe(v.pitch); expect(p.dist).toBe(v.dist); expect(p.target).not.toEqual(v.target)
    const z = zoom(v, -300)
    expect(z.dist).toBeLessThan(v.dist); expect(z.target).toEqual(v.target)
    let near = v; for (let i = 0; i < 200; i++) near = zoom(near, -1000)
    expect(near.dist).toBeGreaterThan(0)
    expect(viewKey(orbit(v, 1, 0))).not.toBe(viewKey(v)); expect(viewKey({ ...v })).toBe(viewKey(v))
  })
  it('숫자판: 7 = 위에서(보는 방향이 -Z) · 1·3 = 서로 직각인 옆 · Home = 전체가 다시 보임', () => {
    const v = defaultView(fit, 1.5)
    expect(axes(numpadView(v, '7')).fwd[2]).toBeCloseTo(-1, 4)
    const f1 = axes(numpadView(v, '1')).fwd, f3 = axes(numpadView(v, '3')).fwd
    expect(f1[2]).toBeCloseTo(0, 4); expect(f3[2]).toBeCloseTo(0, 4); expect(f1[0] * f3[0] + f1[1] * f3[1]).toBeCloseTo(0, 4)
    const lost = pan(zoom(v, 4000), 900, 900, H), back = frameView(lost, fit, 1.5)
    expect(back.target).toEqual([0, 0, 0]); expect(back.yaw).toBe(lost.yaw); expect(back.dist).toBeCloseTo(v.dist, 5)
  })
  it('내장 Blender에 넘기는 카메라 행렬(세계 4×4, 줄 우선): 자리 = 눈 · -Z 축 = 보는 방향 · 그 행렬에서 같은 시점이 다시 나옴', () => {
    const v = orbit(defaultView(fit, 1.5), 70, -25), m = cameraWorld(v), e = eye(v), f = axes(v).fwd
    expect(m).toHaveLength(16)
    expect([m[3], m[7], m[11]].map((x) => +x!.toFixed(5))).toEqual(e.map((x) => +x.toFixed(5)))
    expect([-m[2]!, -m[6]!, -m[10]!].map((x) => +x.toFixed(5))).toEqual(f.map((x) => +x.toFixed(5)))
    const again = viewFromCamera(m, v.dist)!
    expect(again.yaw).toBeCloseTo(v.yaw, 4); expect(again.pitch).toBeCloseTo(v.pitch, 4); expect(again.target.map((x) => +x.toFixed(3))).toEqual(v.target.map((x) => +x.toFixed(3)))
  })
})

describe('VIEW3D-01 고르기(화면 점의 광선)', () => {
  it('화면 가운데 = 가장 앞 물체 · 빈 곳 = 없음 · 뒤에 가린 물체는 안 골라짐', () => {
    const v = numpadView(defaultView(fit, W / H), '7') // 위에서 내려다봄
    const mid = rayAt(v, W / 2, H / 2, W, H)
    const hit = pickRay([far, quad], mid.o, mid.d)!
    expect(hit.object).toBe('Floor'); expect(hit.point[2]).toBeCloseTo(0, 4)
    expect(pickRay([far], mid.o, mid.d)!.object).toBe('Behind')
    const corner = rayAt(v, 2, 2, W, H)
    expect(pickRay([quad, far], corner.o, corner.d)).toBeNull()
  })
})

describe('VIEW3D-01 3D에서 고치기(G·R·S)', () => {
  const v = defaultView(fit, W / H), c = { x: W / 2, y: H / 2 }
  it('G + Z: z로만 옮겨짐(위로 끌면 +) · 미리보기 행렬도 같은 만큼 · 숫자 줄', () => {
    const t = transformFromMouse('move', 'z', v, xf, c, { x: c.x, y: c.y - 120 }, W, H)
    expect(t.delta[0]).toBe(0); expect(t.delta[1]).toBe(0); expect(t.delta[2]).toBeGreaterThan(0.1)
    const r = commitValue(xf, t); if ('why' in r) throw new Error(r.why)
    expect(r).toMatchObject({ what: 'location', before: [0, 0, 0] }); expect(r.value[2]).toBeCloseTo(t.delta[2], 5)
    expect(previewMatrix(xf, t)[14]).toBeCloseTo(t.delta[2], 5) // 열 우선(WebGL) — 옮김은 12·13·14
    expect(transformText(t)).toMatch(/^G Z · 0\.000, 0\.000, \d/)
  })
  it('G(축 없음): 화면 평면에서 — 오른쪽으로 끌면 화면 오른쪽 방향으로', () => {
    const t = transformFromMouse('move', null, v, xf, c, { x: c.x + 100, y: c.y }, W, H), right = axes(v).right
    expect(t.delta[0] * right[0] + t.delta[1] * right[1] + t.delta[2] * right[2]).toBeGreaterThan(0.05)
  })
  it('R + Z: 오일러 z만 바뀜 · 값에 -0이 없음(작품 명령은 JSON — -0이면 거절됐던 실측) · XYZ 오일러가 아니면 이유를 말함', () => {
    const t = transformFromMouse('rotate', 'z', v, xf, { x: c.x + 150, y: c.y }, { x: c.x, y: c.y + 80 }, W, H)
    expect(Math.abs(t.angle)).toBeGreaterThan(0.5)
    const r = commitValue(xf, t); if ('why' in r) throw new Error(r.why)
    expect(r.what).toBe('rotation'); expect(Math.abs(r.value[2])).toBeCloseTo(Math.abs(t.angle), 4)
    for (const x of r.value) expect(Object.is(x, -0)).toBe(false)
    expect(r.value[0]).toBe(0); expect(r.value[1]).toBe(0)
    expect(JSON.parse(JSON.stringify(r.value))).toEqual(r.value)
    expect(commitValue({ ...xf, mode: 'QUATERNION' }, t)).toMatchObject({ why: expect.stringContaining('QUATERNION') })
    expect(transformText(t)).toMatch(/^R Z · -?\d+\.\d°/)
  })
  it('S: 원점에서 멀어지면 커짐 · 축을 묶으면 그 축만', () => {
    const all = transformFromMouse('scale', null, v, xf, { x: c.x + 60, y: c.y }, { x: c.x + 180, y: c.y }, W, H)
    expect(all.factor).toBeCloseTo(3, 1)
    const a = commitValue(xf, all); if ('why' in a) throw new Error(a.why)
    expect(a.value[0]).toBeCloseTo(all.factor, 5); expect(a.value[1]).toBe(a.value[0]); expect(a.value[2]).toBe(a.value[0])
    const x = commitValue(xf, { ...all, axis: 'x' }); if ('why' in x) throw new Error(x.why)
    expect(x.value[0]).toBeCloseTo(all.factor, 5); expect(x.value[1]).toBe(1); expect(x.value[2]).toBe(1)
    expect(AXIS.x).toEqual([1, 0, 0])
  })
})

describe('VIEW3D-01 그리기 준비(WebGL에 넘기는 값)', () => {
  it('꼭짓점 법선: 평평한 면은 면 방향 · 길이 1 · 격자: 장면 크기를 따라감 · 재질: 실제 값(없으면 회색이라고 정직하게)', () => {
    const n = vertexNormals(quad.positions, quad.indices)
    expect(n).toHaveLength(12)
    for (let i = 0; i < 4; i++) { expect(n[i * 3 + 2]).toBeCloseTo(1, 5); expect(Math.hypot(n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!)).toBeCloseTo(1, 5) }
    const small = gridLines(1), big = gridLines(50)
    expect(big.extent).toBeGreaterThan(small.extent); expect(big.step).toBeGreaterThanOrEqual(small.step); expect(small.data.length % 14).toBe(0) // 선 하나 = 두 점 × (자리 3 + 색 4)
    expect(materialOf(quad)).toEqual(FALLBACK_MATERIAL)
    const m = materialOf({ ...quad, material: { name: 'Glass', color: [0.1, 0.3, 0.9], metallic: 0, roughness: 0.05, alpha: 1, transmission: 1 } })
    expect(m.color.slice(0, 3)).toEqual([0.1, 0.3, 0.9]); expect(m.roughness).toBe(0.05); expect(m.transmission).toBe(1)
  })
})

describe('TIDE-RENDER-01 닫힌 껍데기 안의 장면', () => {
  // 상자 면 6개(삼각형 12) — inward = 면이 안쪽을 봄(동굴 벽처럼 법선 뒤집음)
  const box = (object: string, s: number, inward: boolean) => {
    const p = [-s, -s, -s, s, -s, -s, s, s, -s, -s, s, -s, -s, -s, s, s, -s, s, s, s, s, -s, s, s]
    const out = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]
    const idx = inward ? out.map((_, i) => out[i - (i % 3) + [0, 2, 1][i % 3]!]!) : out
    return { object, positions: p, indices: idx }
  }
  const cave = box('Cavern', 8, true), crystal = box('Crystal', 1, false)
  const camAt = (e: number[], tgt: number[]) => { // 장면 카메라 세계 행렬(행 우선) — -Z가 과녁 쪽
    const z = unit([e[0]! - tgt[0]!, e[1]! - tgt[1]!, e[2]! - tgt[2]!]), x = unit(cross([0, 0, 1], z)), y = cross(z, x)
    return [x[0], y[0], z[0], e[0]!, x[1], y[1], z[1], e[1]!, x[2], y[2], z[2], e[2]!, 0, 0, 0, 1]
  }
  it('전체 맞춤 시점이 안쪽을 보는 벽의 바깥이면 알아봄 · 바깥을 보는 보통 물체·빈 곳은 아님', () => {
    const f = fitOfObjects([cave, crystal])!, v = defaultView(f, 1.5)
    expect(len(eye(v))).toBeGreaterThan(8) // 맞춤 눈은 동굴 바깥(사용자 PC에서 검정 그림이던 자리)
    expect(outsideShell([cave, crystal], v, f)).toBe(true)
    expect(outsideShell([cave, box('Mist', 7.5, false), crystal], v, f)).toBe(true) // 껍데기 밖으로 삐져나온 안개 상자가 먼저 맞아도
    expect(outsideShell([box('Block', 8, false), crystal], v, f)).toBe(false)
    const cf = fitOfObjects([crystal])!
    expect(outsideShell([crystal], defaultView(cf, 1.5), cf)).toBe(false)
  })
  it('그때 처음 시점 = 장면 카메라 자리·방향(과녁은 껍데기 안) · 카메라가 없거나 보통 장면이면 맞춤 그대로', () => {
    const f = fitOfObjects([cave, crystal])!, m = camAt([5, -5, 2], [0, 0, 0])
    const s = startView([cave, crystal], f, 1.5, [{ active: true, type: 'PERSP', matrix: m }])
    expect(s.from).toBe('camera')
    const e = eye(s.view); expect(e[0]).toBeCloseTo(5, 4); expect(e[1]).toBeCloseTo(-5, 4); expect(e[2]).toBeCloseTo(2, 4)
    expect(Math.max(...s.view.target.map(Math.abs))).toBeLessThan(8)
    expect(outsideShell([cave, crystal], s.view, f)).toBe(false) // 안에서는 벽 앞면을 봄
    expect(startView([cave, crystal], f, 1.5, []).from).toBe('fit')
    const plain = fitOfObjects([crystal])!
    expect(startView([crystal], plain, 1.5, [{ active: true, type: 'PERSP', matrix: m }])).toEqual({ view: defaultView(plain, 1.5), from: 'fit' })
  })
})

describe('TIDE-ANIM-01 체적만 있는 물체(안개 상자)', () => {
  const mist = { ...quad, object: 'Mist', positions: [-1, -1, 2, 1, -1, 2, 1, 1, 2, -1, 1, 2], material: { name: 'TW_MistMat', color: [0.8, 0.8, 0.8], metallic: 0, roughness: 0.5, alpha: 1, volume: true } }
  it('실시간 화면은 불투명 상자로 그리지 않음(아주 옅은 막) · 고르기는 다른 것을 못 맞혔을 때만', () => {
    const m = materialOf(mist)
    expect(m.alpha).toBeLessThan(0.1); expect(m.alpha).toBeGreaterThan(0)
    const v = numpadView(defaultView(fit, W / H), '7'), mid = rayAt(v, W / 2, H / 2, W, H)
    expect(pickRay([mist, quad], mid.o, mid.d)!.object).toBe('Floor') // 안개가 앞에 있어도 겉면이 있는 바닥
    expect(pickRay([mist], mid.o, mid.d)!.object).toBe('Mist') // 안개뿐이면 안개(고를 수는 있음)
    const corner = rayAt(v, 2, 2, W, H)
    expect(pickRay([mist, quad], corner.o, corner.d)).toBeNull()
  })
})
