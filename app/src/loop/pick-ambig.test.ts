import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { buildMotionPlug } from './fragment.ts'
import type { LibraryItem } from './library.ts'
import { particlePos, pickParticle, pickShape, shapeLayout } from './object.ts'
import { AMBIG_PX, ambiguousList, candidates2D, isAmbiguous, type PickCandidate } from './pick-ambig.ts'

const W = 800, H = 500
const withShape = () => {
  const base = createSeedProject()
  const item = { id: 'cap', name: 'x', record: { t: [0, 1, 2], speed: [1, 2, 1] } } as unknown as LibraryItem
  const plan = buildMotionPlug(base, item, { fragment: 'frag-1', shape: 'shape-1', edge: 'edge-1' })
  const project = structuredClone(base)
  for (const op of plan.ops) if (op.type === 'node.add') { project.composition.nodes[op.args.node.id] = op.args.node; project.composition.nodeOrder.push(op.args.node.id) }
  return project
}
const c = (key: string, dist: number): PickCandidate => ({ key, kind: 'particle', label: key, nodeId: key, nodeLabel: key, dist, sel: { particles: [], shapes: [] } })

describe('PICK-AMBIG-01 겹친 것 판정', () => {
  it('후보가 하나면 애매하지 않음 · 둘이고 거리 차가 문턱(6px) 이하일 때만 애매 — 경계 포함', () => {
    expect(AMBIG_PX).toBe(6)
    expect(isAmbiguous([c('a', 0)])).toBe(false)
    expect(isAmbiguous([c('a', 0), c('b', 6)])).toBe(true) // 경계 = 애매
    expect(isAmbiguous([c('a', 0), c('b', 6.01)])).toBe(false)
    expect(isAmbiguous([c('a', 3), c('b', 1)])).toBe(true) // 1번이 규칙 순서라 거리가 더 멀 수도 있음 — 차이로 봄
    expect(ambiguousList([c('a', 0), c('b', 2), c('d', 9)]).map((x) => x.key)).toEqual(['a', 'b']) // 멀리 떨어진 3번째는 목록에서 뺌
    expect(ambiguousList([c('a', 0), c('b', 9)])).toEqual([])
  })
  it('2D: 도형 위에서 입자 점 바로 위를 누르면 [도형, 입자] 애매 · 1번 = 지금 규칙이 고르는 것(도형)', () => {
    const p = withShape(), [s] = shapeLayout(p, W, H)
    expect(p.composition.nodes['node-particle-motion']).toBeTruthy()
    // 도형 원판 안에 들어오는 입자 하나를 찾아 그 점 위를 누름
    let i = -1, phase = 0
    for (let k = 0; k < 200 && i < 0; k++) { const [x, y] = particlePos(k, phase); if (Math.hypot(x * W - s!.cx, y * H - s!.cy) < s!.r - 12) i = k }
    expect(i).toBeGreaterThanOrEqual(0)
    const [px, py] = particlePos(i, phase), x = px * W, y = py * H
    const cands = candidates2D(p, 200, phase, null, x, y, W, H)
    expect(cands[0]!.kind).toBe('shape'); expect(cands[0]!.sel.shapes).toEqual([pickShape(p, x, y, W, H)]) // 규칙 그대로
    expect(cands[1]!.kind).toBe('particle'); expect(cands[1]!.sel.particles).toEqual([pickParticle(200, phase, x, y, W, H, 10)])
    expect(isAmbiguous(cands)).toBe(true)
    expect(cands[1]!.nodeLabel).toBe(p.composition.nodes['node-particle-motion']!.label)
  })
  it('2D: 도형만 있는 자리(근처 입자 없음)·입자 반경 끝(7~10px)에만 걸친 경우는 애매하지 않음 — 평소 한 번 클릭 그대로', () => {
    const p = withShape(), [s] = shapeLayout(p, W, H), phase = 0
    // 도형 안에서 입자와 가장 먼 자리
    let best: [number, number] = [s!.cx, s!.cy], far = -1
    for (let dx = -s!.r * 0.6; dx <= s!.r * 0.6; dx += 4) for (let dy = -s!.r * 0.6; dy <= s!.r * 0.6; dy += 4) {
      const x = s!.cx + dx, y = s!.cy + dy
      let near = Infinity; for (let k = 0; k < 200; k++) { const [a, b] = particlePos(k, phase); near = Math.min(near, Math.hypot(a * W - x, b * H - y)) }
      if (near > far) { far = near; best = [x, y] }
    }
    expect(far).toBeGreaterThan(10)
    expect(isAmbiguous(candidates2D(p, 200, phase, null, best[0], best[1], W, H))).toBe(false)
    // 입자 하나에서 8px 떨어진 도형 안 자리: 후보는 둘(입자 반경 10 안)이지만 거리 차 8 > 6 → 애매 아님
    let hit: [number, number] | null = null
    for (let k = 0; k < 200 && !hit; k++) { const [a, b] = particlePos(k, phase), x = a * W + 8, y = b * H; if (Math.hypot(x - s!.cx, y - s!.cy) < s!.r - 2) { const cs = candidates2D(p, 200, phase, null, x, y, W, H); if (cs.length === 2 && cs[1]!.dist > 6) hit = [x, y] } }
    expect(hit).not.toBeNull()
    expect(isAmbiguous(candidates2D(p, 200, phase, null, hit![0], hit![1], W, H))).toBe(false)
  })
  it('도형이 없으면 MOCK 입자 하나만 후보 — 목록 없음(겹친 것이 없음)', () => {
    const p = createSeedProject(), phase = 0, [a, b] = particlePos(3, phase)
    const cs = candidates2D(p, 200, phase, null, a * W, b * H, W, H)
    expect(cs.map((x) => x.kind)).toEqual(['particle'])
    expect(isAmbiguous(cs)).toBe(false)
  })
})
