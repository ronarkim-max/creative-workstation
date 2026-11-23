import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { buildMotionPlug } from './fragment.ts'
import { extractRule, mergeSelection, objectMotion, parseSpokenSelection, particlePos, particlesInRect, pickParticle, pickShape, rulesFor, shapeLayout } from './object.ts'
import type { LibraryItem } from './library.ts'
import { readLibrary, LIBRARY_KEY } from './library.ts'

const W = 800, H = 400

describe('object: picking on the result screen', () => {
  it('click finds the particle under the pointer at the current phase', () => {
    for (const phase of [0, 3.7, 120]) {
      const [x, y] = particlePos(17, phase)
      expect(pickParticle(400, phase, x * W, y * H, W, H, 1)).toBe(17)
    }
    expect(pickParticle(0, 0, 10, 10, W, H)).toBeNull()
  })
  it('drag area returns exactly the particles inside', () => {
    const inside = particlesInRect(400, 2, 0, 0, W / 2, H / 2, W, H)
    expect(inside.length).toBeGreaterThan(0)
    for (const i of inside) { const [x, y] = particlePos(i, 2); expect(x <= 0.5 && y <= 0.5).toBe(true) }
    expect(particlesInRect(400, 2, W / 2, H / 2, 0, 0, W, H)).toEqual(inside) // 거꾸로 끌어도 같다
  })
  it('shift toggles: adds new, removes already picked', () => {
    const a = { particles: [1, 2], shapes: [] }
    expect(mergeSelection(a, { particles: [3], shapes: [] }, true).particles.sort()).toEqual([1, 2, 3])
    expect(mergeSelection(a, { particles: [2], shapes: [] }, true).particles).toEqual([1])
    expect(mergeSelection(a, { particles: [9], shapes: [] }, false).particles).toEqual([9])
  })
  it('picks a 3D shape by its on-screen place', () => {
    const base = createSeedProject()
    const item = { id: 'cap', name: 'x', record: { t: [0, 1, 2], speed: [1, 2, 1] } } as unknown as LibraryItem
    const plan = buildMotionPlug(base, item, { fragment: 'frag-1', shape: 'shape-1', edge: 'edge-1' })
    const project = structuredClone(base)
    for (const op of plan.ops) if (op.type === 'node.add') { project.composition.nodes[op.args.node.id] = op.args.node; project.composition.nodeOrder.push(op.args.node.id) }
    const [s] = shapeLayout(project, W, H)
    expect(s).toBeDefined()
    expect(pickShape(project, s!.cx, s!.cy, W, H)).toBe('shape-1')
    expect(pickShape(project, 2, 2, W, H)).toBeNull()
  })
})

describe('object: rule and connected items', () => {
  it('traces the real upstream rule and offers the sound as a connected item (not auto-included)', () => {
    const p = createSeedProject()
    const r = rulesFor(p, { particles: [4], shapes: [] })
    expect(r.ruleNodes).toContain('node-particle-motion')
    expect(r.ruleNodes).toContain('node-mapper')
    expect(r.ruleNodes).toContain('node-sensor-noise')
    expect(r.ruleNodes).not.toContain('node-audio-fm')
    expect(r.connected.map((c) => c.nodeId)).toContain('node-audio-fm')
  })
  it('extracts only the chosen part of the graph with internal edges', () => {
    const p = createSeedProject()
    const part = JSON.parse(extractRule(p, ['node-sensor-noise', 'node-mapper'])) as { nodes: { id: string }[]; edges: { source: { nodeId: string }; target: { nodeId: string } }[] }
    expect(part.nodes.map((n) => n.id).sort()).toEqual(['node-mapper', 'node-sensor-noise'])
    for (const e of part.edges) expect(['node-mapper', 'node-sensor-noise']).toContain(e.target.nodeId)
  })
  it('reconstructs the picked object movement from recorded phase', () => {
    const frames = Array.from({ length: 31 }, (_, k) => ({ t: k / 30, phase: k / 30 * (k < 15 ? 1 : 0.1) }))
    const m = objectMotion(frames, { particles: [5], shapes: [] }, createSeedProject())
    expect(m.speed).toHaveLength(31)
    expect(m.path).toHaveLength(62)
    expect(m.speed[5]!).toBeGreaterThan(m.speed[25]! * 5) // 느려진 구간이 그대로 드러난다
  })
})

describe('object: speaking (rule-based, not AI)', () => {
  it('understands simple phrases and refuses to guess otherwise', () => {
    const p = createSeedProject()
    expect(parseSpokenSelection('느린 입자', 400, p)?.particles).toHaveLength(40)
    expect(parseSpokenSelection('입자 전부', 400, p)?.particles).toHaveLength(400)
    expect(parseSpokenSelection('정육면체', 400, p)).toBeNull() // 물체가 없으면 고르지 않는다
    expect(parseSpokenSelection('아무거나 멋진 거', 400, p)).toBeNull()
  })
})

describe('object: library keeps the torn object', () => {
  it('round-trips the object part and drops a malformed one', () => {
    const base = { id: 'o1', kind: 'capture', name: 'n', createdAt: 1, seconds: 1, record: { t: [0, 1], wind: [1, 1], speed: [1, 1], gaps: [], truncated: false, projectJson: '{}', revision: 0 } }
    const good = { ...base, object: { particles: [1], shapes: [], path: [0.1, 0.2], ruleNodeIds: ['node-mapper'], includedIds: [], ruleJson: '{}' } }
    const bad = { ...base, id: 'o2', object: { particles: [-1] } }
    const store = { getItem: (k: string) => k === LIBRARY_KEY ? JSON.stringify({ version: 1, items: [good, bad] }) : null }
    const lib = readLibrary(store)
    expect(lib.items[0]!.object?.ruleNodeIds).toEqual(['node-mapper'])
    expect(lib.items[1]!.object).toBeUndefined()
  })
})
