import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore } from '../model/history.ts'
import { analyzeExecution } from '../model/execution.ts'
import { validateProject } from '../model/validate.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { measureTraits, recordFrames } from './capture.ts'
import type { LibraryItem } from './library.ts'
import { buildMotionPlug, isShape, listPlugs, motionFromItem, motionValue, plugFactor, plugTargets } from './fragment.ts'

const item = (varied = false): LibraryItem => {
  const t = Array.from({ length: 90 }, (_, i) => i / 30)
  const speed = t.map((x, i) => (x > 1 && x < 1.5 ? 0.1 : varied ? 1 + (i % 9) / 10 : 1.2))
  const record = { t, wind: speed, speed, gaps: [], truncated: false, projectJson: '{}', revision: 0 }
  return { id: 'cap-1', kind: 'capture', name: '멈칫 1회', nameEdited: false, folder: '', tags: [], createdAt: 1, seconds: 3, media: ['입자'], traits: measureTraits(recordFrames(record)), preview: [], record }
}
const ids = (n: number) => ({ fragment: `frag-${n}`, shape: `shape-${n}`, edge: `edge-${n}` })
const tx = (ops: ReturnType<typeof buildMotionPlug>['ops']) => ({ id: 'x', label: '꽂기', origin: 'user' as const, ops })

describe('motion material', () => {
  it('normalizes the observed speed to mean 1 and keeps lineage', () => {
    const m = motionFromItem(item())
    const mean = m.samples.reduce((a, b) => a + b, 0) / m.samples.length
    expect(mean).toBeCloseTo(1, 3)
    expect(m.rate).toBeCloseTo(30, 0)
    expect(m).toMatchObject({ sourceId: 'cap-1', sourceName: '멈칫 1회' })
  })
  it('replays exactly at novelty 0 and loops', () => {
    const m = motionFromItem(item())
    expect(motionValue(m, 1.2, 0)).toBeLessThan(0.2)
    expect(motionValue(m, 0.2, 0)).toBeGreaterThan(1)
    expect(motionValue(m, 1.2 + 3, 0)).toBe(motionValue(m, 1.2, 0))
  })
  it('makes new arrangements with the same vocabulary at higher novelty (deterministic)', () => {
    const m = motionFromItem(item(true))
    const run = (nov: number, from: number) => Array.from({ length: 90 }, (_, i) => motionValue(m, from + (i + 0.5) / 30, nov))
    const same = run(0, 0), again = run(0, 3)
    expect(again).toEqual(same)
    const fresh1 = run(1, 3), fresh2 = run(1, 6)
    expect(fresh1).not.toEqual(fresh2)
    expect(run(1, 3)).toEqual(fresh1)
    const vocab = new Set(m.samples)
    expect([...fresh1, ...fresh2].every((v) => vocab.has(v))).toBe(true)
  })
})

describe('plugging motion into a 3D shape', () => {
  it('creates the shape when missing, links with a visible edge, and is one Undo step', () => {
    const store = createDocumentStore(createSeedProject())
    const plan = buildMotionPlug(store.getSnapshot().document, item(), ids(1))
    expect(plan.ops.map((o) => o.type)).toEqual(['node.add', 'node.add', 'edge.connect'])
    const r = store.dispatch(tx(plan.ops)); if (!r.ok) throw new Error(r.error.message)
    const doc = store.getSnapshot().document
    expect(isShape(doc.composition.nodes['shape-1'])).toBe(true)
    expect(listPlugs(doc)).toEqual([expect.objectContaining({ fragmentId: 'frag-1', targetId: 'shape-1', strength: 1, novelty: 0, on: true })])
    expect(validateProject(doc)).toEqual([])
    expect(analyzeExecution(doc.composition)).toMatchObject({ ok: true, executable: true })
    store.undo()
    expect(store.getSnapshot().document.composition.nodes['shape-1']).toBeUndefined()
    expect(store.getSnapshot().document.composition.nodes['frag-1']).toBeUndefined()
  })
  it('plugging twice adds an independent copy onto the same shape (control-sum)', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx(buildMotionPlug(store.getSnapshot().document, item(), ids(1)).ops))
    const second = buildMotionPlug(store.getSnapshot().document, item(), ids(2))
    expect(second.shapeId).toBe('shape-1')
    expect(second.ops.map((o) => o.type)).toEqual(['node.add', 'edge.connect'])
    store.dispatch(tx(second.ops))
    const doc = store.getSnapshot().document
    expect(listPlugs(doc).map((p) => p.fragmentId)).toEqual(['frag-1', 'frag-2'])
    expect(analyzeExecution(doc.composition)).toMatchObject({ ok: true, executable: true })
    const f = plugFactor(doc, 'shape-1', 1.2)
    expect(f).toBeLessThan(0.1)
  })
  it('strength 0 or off makes the shape ignore the motion; refuses non-shape targets', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx(buildMotionPlug(store.getSnapshot().document, item(), ids(1)).ops))
    store.dispatch({ id: 'a', label: '세기', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'frag-1', paramId: 'strength', base: 0 } }] })
    expect(plugFactor(store.getSnapshot().document, 'shape-1', 1.2)).toBe(1)
    store.dispatch({ id: 'b', label: '세기', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'frag-1', paramId: 'strength', base: 1 } }, { type: 'param.set', args: { nodeId: 'frag-1', paramId: 'on', base: 0 } }] })
    expect(plugFactor(store.getSnapshot().document, 'shape-1', 1.2)).toBe(1)
    expect(() => buildMotionPlug(store.getSnapshot().document, item(), ids(3), 'node-mapper')).toThrow()
  })
  it('round-trips through the project file with its material and lineage', () => {
    const store = createDocumentStore(createSeedProject())
    store.dispatch(tx(buildMotionPlug(store.getSnapshot().document, item(), ids(1)).ops))
    const parsed = parseProject(serializeProject(store.getSnapshot().document))
    if (!parsed.ok) throw new Error(parsed.error.message)
    expect(parsed.document.composition.nodes['frag-1']?.material?.sourceName).toBe('멈칫 1회')
    const bad = JSON.parse(serializeProject(store.getSnapshot().document))
    bad.composition.nodes['frag-1'].material.samples = [1]
    expect(parseProject(JSON.stringify(bad)).ok).toBe(false)
  })
})

describe('여기서부터 다시', () => {
  it('starts a version from the captured structure and time, independent of the original', async () => {
    const { versionFromCapture } = await import('./branch.ts')
    const original = createDocumentStore(createSeedProject())
    const it0 = item()
    const captured = { ...it0, record: { ...it0.record, projectJson: serializeProject(original.getSnapshot().document), revision: 0, t: [12.5, 12.6] , wind: [1, 1], speed: [1, 1] } }
    original.dispatch({ id: 'later', label: '나중 변경', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.9 } }] })
    const v = versionFromCapture(captured, 'v1')
    if ('error' in v) throw new Error(v.error)
    expect(v.startT).toBe(12.5)
    const amount = (s: typeof original) => s.getSnapshot().document.composition.nodes['node-mapper']!.params.find((p) => p.id === 'amount')!.base
    expect(amount(v.experiment.store)).toBe(0.6) // 그 순간의 구조
    v.experiment.store.dispatch({ id: 'e', label: '다시 편집', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.2 } }] })
    expect(amount(original)).toBe(0.9) // 원래 작품은 그대로
    expect(versionFromCapture({ ...captured, record: { ...captured.record, projectJson: '{bad' } }, 'v2')).toHaveProperty('error')
  })
})

describe('입자·소리에 꽂기', () => {
  it('꽂을 곳은 3D 물체·입자·소리, 입자는 3D 물체가 아니다', () => {
    const p = createSeedProject()
    expect(plugTargets(p).map((t) => [t.id, t.kind])).toEqual([['node-audio-fm', 'sound'], ['node-particle-motion', 'particles']])
    expect(isShape(p.composition.nodes['node-particle-motion'])).toBe(false)
  })
  it('입자·소리에 꽂으면 새 3D 물체 없이 그 노드의 motion으로 이어지고, 작품 검사·실행 분석을 통과하며, 배율이 움직임을 따른다', () => {
    for (const target of ['node-particle-motion', 'node-audio-fm']) {
      const store = createDocumentStore(createSeedProject())
      const plan = buildMotionPlug(store.getSnapshot().document, item(true), { fragment: 'f1', shape: 's1', edge: 'e1' }, target)
      expect(plan.ops.map((o) => o.type)).toEqual(['node.add', 'edge.connect'])
      expect(store.dispatch({ id: 't', label: 'x', origin: 'user', ops: plan.ops }).ok).toBe(true)
      const doc = store.getSnapshot().document
      expect(validateProject(doc)).toEqual([])
      expect(analyzeExecution(doc.composition)).toMatchObject({ ok: true, executable: true })
      expect(listPlugs(doc).map((x) => x.targetId)).toEqual([target])
      const fs = Array.from({ length: 60 }, (_, i) => plugFactor(doc, target, i / 20))
      expect(Math.max(...fs) - Math.min(...fs)).toBeGreaterThan(0.05)
      const back = parseProject(serializeProject(doc))
      expect(back.ok).toBe(true)
    }
  })
  it('꽂는 자리가 없는 노드(옛 파일의 입자처럼)에는 거절', () => {
    const p = createSeedProject()
    p.composition.nodes['node-particle-motion']!.ports = p.composition.nodes['node-particle-motion']!.ports.filter((x) => x.id !== 'motion')
    expect(() => buildMotionPlug(p, item(), { fragment: 'f', shape: 's', edge: 'e' }, 'node-particle-motion')).toThrow('꽂는 자리가 없는')
  })
})
