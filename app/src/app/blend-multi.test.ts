/**
 * VIEW3D-04(사용자 2026-11-21 19:09 "아직 안된것 일단 구현하고") — 돌리기·크기 손잡이와 여러 물체 함께 고치기의 계산. 등급: 단위(계산만 — 화면·사이드카 없음).
 */
import { describe, expect, it } from 'vitest'
import { defaultView, originOf, toScreen, type ObjXform, type V3 } from './blend-orbit.ts'
import { commitAbout, gizmoShape, localAxes, pivotOf, previewAbout, previewsAbout, ringVia, shiftOf, transformAbout, transformRoots, type Sel } from './blend-multi.ts'

const obj = (loc: V3, rz = 0, scl: V3 = [1, 1, 1]): ObjXform => { const c = Math.cos(rz), s = Math.sin(rz); return { location: [...loc], rotation: [0, 0, rz], scale: [...scl], mode: 'XYZ', matrix: [c * scl[0], -s * scl[1], 0, loc[0], s * scl[0], c * scl[1], 0, loc[1], 0, 0, scl[2], loc[2], 0, 0, 0, 1], basis: [1, 0, 0, 0, 1, 0, 0, 0, 1] } }
const A: Sel = { object: 'A', x: obj([0, 0, 0]) }, B: Sel = { object: 'B', x: obj([2, 0, 0]) }
const view = defaultView({ c: [1, 0, 0], r: 2 }, 1.5), W = 900, H = 600
const applyM = (m: Float32Array, p: V3): V3 => [m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!, m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!, m[2]! * p[0] + m[6]! * p[1] + m[10]! * p[2] + m[14]!]
const near = (a: readonly number[], b: readonly number[], d = 5) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, d))

describe('VIEW3D-04 여러 물체 함께 고치기', () => {
  it('중심 = 원점들의 평균 · 하나면 그 물체 원점', () => {
    near(pivotOf([A, B])!, [1, 0, 0]); near(pivotOf([B])!, [2, 0, 0]); expect(pivotOf([])).toBeNull()
  })
  it('돌리기 Z 90°: 두 물체가 중심 둘레로 돎 — 회전 값 + 위치가 함께(물체마다 set-transform 둘) · 미리보기 행렬도 같은 자리', () => {
    const t = { kind: 'rotate' as const, axis: 'z' as const, delta: [0, 0, 0] as V3, angle: Math.PI / 2, factor: 1, rotAxis: [0, 0, 1] as V3 }
    const c = commitAbout([A, B], t); if ('why' in c) throw new Error(c.why)
    expect(c.edits.map((e) => `${e.object}:${e.what}`)).toEqual(['A:rotation', 'A:location', 'B:rotation', 'B:location'])
    near(c.edits[0]!.value, [0, 0, Math.PI / 2]); near(c.edits[1]!.value, [1, -1, 0]); near(c.edits[3]!.value, [1, 1, 0]) // (0,0)→(1,-1) · (2,0)→(1,1)
    near(c.edits[1]!.before, [0, 0, 0]); near(c.edits[3]!.before, [2, 0, 0])
    near(applyM(previewAbout(B.x, t, [1, 0, 0]), originOf(B.x)), [1, 1, 0])
    expect(c.edits.every((e) => e.value.every((v) => !Object.is(v, -0)))).toBe(true)
  })
  it('하나만 돌리면 위치는 안 바뀜(중심 = 자기 원점) — 예전과 같은 한 값', () => {
    const t = { kind: 'rotate' as const, axis: 'z' as const, delta: [0, 0, 0] as V3, angle: 0.5, factor: 1, rotAxis: [0, 0, 1] as V3 }
    const c = commitAbout([B], t); if ('why' in c) throw new Error(c.why)
    expect(c.edits).toHaveLength(1); expect(c.edits[0]!.what).toBe('rotation')
  })
  it('크기 ×2: 물체 크기 값 ×2 + 중심에서 멀어짐 · X로 묶으면 x만', () => {
    const t = { kind: 'scale' as const, axis: null, delta: [0, 0, 0] as V3, angle: 0, factor: 2, rotAxis: [0, 0, 1] as V3 }
    const c = commitAbout([A, B], t); if ('why' in c) throw new Error(c.why)
    near(c.edits.find((e) => e.object === 'A' && e.what === 'scale')!.value, [2, 2, 2])
    near(c.edits.find((e) => e.object === 'A' && e.what === 'location')!.value, [-1, 0, 0]); near(c.edits.find((e) => e.object === 'B' && e.what === 'location')!.value, [3, 0, 0])
    const cx = commitAbout([A, B], { ...t, axis: 'x' }); if ('why' in cx) throw new Error(cx.why)
    near(cx.edits.find((e) => e.object === 'B' && e.what === 'scale')!.value, [2, 1, 1])
    near(shiftOf(B.x, { ...t, axis: 'y' }, [1, 0, 0]), [0, 0, 0]) // y로 묶으면 x로 떨어진 원점은 안 움직임
  })
  it('옮기기: 모두 같은 만큼 · 값이 안 바뀌면 보낼 것이 없음 · 못 돌리는 물체가 하나라도 있으면 아무것도 안 보냄(이유에 이름)', () => {
    const t = { kind: 'move' as const, axis: 'z' as const, delta: [0, 0, 1.5] as V3, angle: 0, factor: 1, rotAxis: [0, 0, 1] as V3 }
    const c = commitAbout([A, B], t); if ('why' in c) throw new Error(c.why)
    expect(c.edits).toHaveLength(2); near(c.edits[1]!.value, [2, 0, 1.5])
    const zero = commitAbout([A, B], { ...t, delta: [0, 0, 0] }); expect('edits' in zero && zero.edits).toEqual([])
    const quat: Sel = { object: 'Q', x: { ...obj([0, 3, 0]), mode: 'QUATERNION' } }
    const bad = commitAbout([A, quat], { ...t, kind: 'rotate', angle: 1 }); expect('why' in bad && bad.why).toContain('Q')
  })
})

describe('VIEW3D-04 손잡이(돌리기 고리 · 크기 상자)', () => {
  it('도구마다 모양: 옮기기 = 화살 셋 · 돌리기 = 고리 셋(닫힌 64점) · 크기 = 상자 셋 · 모두 = 전부', () => {
    const m = gizmoShape(view, [1, 0, 0], W, H, 78, 'move')!, r = gizmoShape(view, [1, 0, 0], W, H, 78, 'rotate')!, s = gizmoShape(view, [1, 0, 0], W, H, 78, 'scale')!, all = gizmoShape(view, [1, 0, 0], W, H, 78, 'all')!
    expect([m.arrows.length, m.rings.length, m.boxes.length]).toEqual([3, 0, 0])
    expect([r.arrows.length, r.rings.length, r.boxes.length]).toEqual([0, 3, 0]); expect(r.rings[0]!.pts).toHaveLength(64)
    expect([s.arrows.length, s.rings.length, s.boxes.length]).toEqual([0, 0, 3])
    expect([all.arrows.length, all.rings.length, all.boxes.length]).toEqual([3, 3, 3])
    // 고리의 화면 크기는 손잡이 길이쯤(중심에서 가장 먼 점)
    const o = toScreen(view, [1, 0, 0], W, H)!, far = Math.max(...r.rings[2]!.pts.map((p) => Math.hypot(p.x - o.x, p.y - o.y)))
    expect(far).toBeGreaterThan(60); expect(far).toBeLessThan(96)
  })
  it('고리 끌기: 접선 방향으로 반지름만큼 끌면 1 라디안 · 반대로 끌면 음수 · 수직으로 끌면 0', () => {
    const shape = gizmoShape(view, [1, 0, 0], W, H, 78, 'rotate')!, ring = shape.rings.find((x) => x.a === 'z')!, q = ring.pts[5]!
    const via = ringVia(view, [1, 0, 0], 'z', ring, q, W, H)!
    expect(via.type).toBe('ring'); if (via.type !== 'ring') return
    expect(Math.hypot(via.tx, via.ty)).toBeCloseTo(1, 6)
    const go = (k: number, px = via.tx, py = via.ty) => transformAbout('rotate', 'z', view, [1, 0, 0], q, { x: q.x + px * via.r * k, y: q.y + py * via.r * k }, W, H, via).angle
    expect(go(1)).toBeCloseTo(1, 6); expect(go(-0.5)).toBeCloseTo(-0.5, 6); expect(go(1, -via.ty, via.tx)).toBeCloseTo(0, 6)
    // 양의 각 = 축 둘레 오른손 방향: 잡은 점이 실제로 접선 쪽으로 감
    const t = transformAbout('rotate', 'z', view, [1, 0, 0], q, { x: q.x + via.tx * 20, y: q.y + via.ty * 20 }, W, H, via)
    const g = ring.world[5]!, moved = applyM(previewAbout(obj(g), t, [1, 0, 0]), g), s1 = toScreen(view, moved, W, H)!
    expect((s1.x - q.x) * via.tx + (s1.y - q.y) * via.ty).toBeGreaterThan(5)
  })
  it('크기 상자 끌기: 축의 화면 방향으로 축 길이만큼 = ×2 · 안쪽으로 = 작아짐(0 아래로 안 감) · 하나만 골랐으면 물체 축을 따름', () => {
    const shape = gizmoShape(view, [1, 0, 0], W, H, 78, 'scale')!, bx = shape.boxes.find((b) => b.a === 'x')!, v = bx.via
    if (v.type !== 'axis') throw new Error('axis')
    const f = (k: number) => transformAbout('scale', 'x', view, [1, 0, 0], bx.tip, { x: bx.tip.x + v.ux * v.len * k, y: bx.tip.y + v.uy * v.len * k }, W, H, v).factor
    expect(f(1)).toBeCloseTo(2, 6); expect(f(-0.5)).toBeCloseTo(0.5, 6); expect(f(-3)).toBe(0.001)
    const turned = obj([1, 0, 0], Math.PI / 2), la = localAxes(turned); near(la.x, [0, 1, 0]); near(la.y, [-1, 0, 0])
    const own = gizmoShape(view, [1, 0, 0], W, H, 78, 'scale', la)!, world = toScreen(view, [1, 78 * own.L / 78, 0], W, H)!
    expect(Math.hypot(own.boxes.find((b) => b.a === 'x')!.tip.x - world.x, own.boxes.find((b) => b.a === 'x')!.tip.y - world.y)).toBeLessThan(0.5) // X 상자가 세계 +Y 쪽에
  })
  it('손잡이 없이(글쇠 R·S) 여럿: 화면에서 중심 둘레로 잰 각·거리 비', () => {
    const o = toScreen(view, [1, 0, 0], W, H)!
    const s = transformAbout('scale', null, view, [1, 0, 0], { x: o.x + 50, y: o.y }, { x: o.x + 150, y: o.y }, W, H)
    expect(s.factor).toBeCloseTo(3, 6)
  })
})

describe('VIEW3D-04 부모·자식을 함께 골랐을 때(Blender: 고른 조상이 있는 자식은 변형에서 건너뜀 — 두 번 안 움직임)', () => {
  // P(부모) · K(P의 자식 · 세계 (2,0,0)) · G(K의 자식 = P의 손자 · 세계 (4,0,0)) · B(남남 · 세계 (0,3,0))
  const P: Sel = { object: 'P', x: obj([0, 0, 0]) }
  const K: Sel = { object: 'K', x: { ...obj([2, 0, 0]), parents: ['P'] } }
  const G: Sel = { object: 'G', x: { ...obj([4, 0, 0]), parents: ['K', 'P'] } }
  const Bo: Sel = { object: 'Bo', x: obj([0, 3, 0]) }
  const rz = { kind: 'rotate' as const, axis: 'z' as const, delta: [0, 0, 0] as V3, angle: Math.PI / 2, factor: 1, rotAxis: [0, 0, 1] as V3 }
  it('부모+자식+손자를 고르면 부모만 고침 · 중심 = 부모 원점(건너뛴 것은 평균에서도 빠짐)', () => {
    expect(transformRoots([K, P, G]).map((s) => s.object)).toEqual(['P'])
    near(pivotOf([K, P, G])!, [0, 0, 0])
    const c = commitAbout([K, P, G], rz); if ('why' in c) throw new Error(c.why)
    expect(c.edits.map((e) => `${e.object}:${e.what}`)).toEqual(['P:rotation'])
  })
  it('손자와 할아버지만 골라도(가운데 K는 안 고름) 손자는 건너뜀 · 남남인 물체는 그대로 고침', () => {
    expect(transformRoots([G, P, Bo]).map((s) => s.object)).toEqual(['P', 'Bo'])
    const c = commitAbout([G, P, Bo], { ...rz, kind: 'move' as const, delta: [1, 0, 0] as V3 }); if ('why' in c) throw new Error(c.why)
    expect(c.edits.map((e) => e.object)).toEqual(['P', 'Bo'])
  })
  it('자식만 고르면 그대로 고침(조상이 안 골라졌으면 건너뛰지 않음)', () => {
    const c = commitAbout([K], { ...rz, kind: 'move' as const, delta: [1, 0, 0] as V3 }); if ('why' in c) throw new Error(c.why)
    expect(c.edits.map((e) => e.object)).toEqual(['K'])
  })
  it('미리보기: 건너뛴 자식도 고른 조상과 같은 세계 움직임으로 따라감(한 번만)', () => {
    const pv = previewsAbout([K, P], rz)
    expect([...pv.keys()].sort()).toEqual(['K', 'P'])
    near(applyM(pv.get('K')!, [2, 0, 0]), [0, 2, 0]) // 부모 원점 둘레 90° — 두 번(180°)이 아님
    near(applyM(pv.get('P')!, [1, 0, 0]), [0, 1, 0])
    const sx = previewsAbout([G, K, P], { ...rz, kind: 'scale' as const, axis: 'x' as const, factor: 2 }) // 손자도 맨 위 고른 조상(P)의 움직임 하나
    expect(sx.get('G')).toBe(sx.get('P')); expect(sx.get('K')).toBe(sx.get('P'))
  })
})
