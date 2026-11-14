import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { createDocumentStore } from '../model/history.ts'
import { validateProject } from '../model/validate.ts'
import { measureTraits, recordFrames } from './capture.ts'
import type { LibraryItem } from './library.ts'
import { buildMotionPlug, listPlugs, motionFromItem, plugFactor } from './fragment.ts'
import { PLUG_SALT, PREVIEW_VARIANTS, previewCurve, previewFactor } from './preview.ts'

const item = (): LibraryItem => {
  const t = Array.from({ length: 150 }, (_, i) => i / 30)
  const speed = t.map((x, i) => (x > 1 && x < 1.5 ? 0.1 : 1 + (i % 9) / 10))
  const record = { t, wind: speed, speed, gaps: [], truncated: false, projectJson: '{}', revision: 0 }
  return { id: 'cap-1', kind: 'capture', name: '멈칫 1회', nameEdited: false, folder: '', tags: [], createdAt: 1, seconds: 5, media: ['입자'], traits: measureTraits(recordFrames(record)), preview: [], record }
}
const ids = () => ({ fragment: `frag-${crypto.randomUUID()}`, shape: 'shape-1', edge: 'edge-1' })
const tx = (ops: ReturnType<typeof buildMotionPlug>['ops']) => ({ id: 'x', label: '꽂기', origin: 'user' as const, ops })

describe('preview variants', () => {
  it('offers several distinct, unranked ways', () => {
    expect(PREVIEW_VARIANTS.length).toBeGreaterThanOrEqual(3)
    expect(new Set(PREVIEW_VARIANTS.map((v) => v.id)).size).toBe(PREVIEW_VARIANTS.length)
    expect(new Set(PREVIEW_VARIANTS.map((v) => `${v.strength}/${v.novelty}`)).size).toBe(PREVIEW_VARIANTS.length)
    // 좋고 나쁨의 점수·순위 필드를 가지지 않는다(취향 수렴 금지).
    for (const v of PREVIEW_VARIANTS) expect(Object.keys(v).sort()).toEqual(['hint', 'id', 'label', 'novelty', 'strength'])
    // 첫 후보는 잡은 곡선을 그대로 되풀이하는 "똑같이"다.
    expect(PREVIEW_VARIANTS[0]).toMatchObject({ strength: 1, novelty: 0 })
  })
  it('keeps every variant inside the plug parameter ranges', () => {
    for (const v of PREVIEW_VARIANTS) {
      expect(v.strength).toBeGreaterThanOrEqual(0); expect(v.strength).toBeLessThanOrEqual(2)
      expect(v.novelty).toBeGreaterThanOrEqual(0); expect(v.novelty).toBeLessThanOrEqual(1)
    }
  })
  it('really differs on screen: the curves are not all the same', () => {
    const m = motionFromItem(item())
    const curves = PREVIEW_VARIANTS.map((v) => previewCurve(m, v, 10))
    for (let i = 0; i < curves.length; i++) for (let j = i + 1; j < curves.length; j++) expect(curves[i]).not.toEqual(curves[j])
  })
  it('is deterministic', () => {
    const m = motionFromItem(item())
    for (const v of PREVIEW_VARIANTS) expect(previewCurve(m, v, 8)).toEqual(previewCurve(m, v, 8))
  })
  it('PLUG_SALT matches the real fragment id length', () => {
    expect(`frag-${crypto.randomUUID()}`.length).toBe(PLUG_SALT)
  })
})

describe('what you preview is what you get', () => {
  for (const v of PREVIEW_VARIANTS) it(`"${v.label}": plugged result moves exactly like the preview`, () => {
    const store = createDocumentStore(createSeedProject()), it0 = item()
    const plan = buildMotionPlug(store.getSnapshot().document, it0, ids(), undefined, v)
    const r = store.dispatch(tx(plan.ops)); if (!r.ok) throw new Error(r.error.message)
    const doc = store.getSnapshot().document
    expect(listPlugs(doc)).toEqual([expect.objectContaining({ strength: v.strength, novelty: v.novelty, on: true })])
    expect(validateProject(doc)).toEqual([])
    const m = motionFromItem(it0)
    for (const t of [0, 0.4, 1.2, 3.3, 7.7, 12.1]) expect(plugFactor(doc, plan.shapeId, t)).toBeCloseTo(previewFactor(m, t, v), 10)
  })
  it('previewing alone never touches the work; picking is one Undo step', () => {
    const store = createDocumentStore(createSeedProject())
    const before = store.getSnapshot().document
    const m = motionFromItem(item())
    PREVIEW_VARIANTS.forEach((v) => previewCurve(m, v, 5))
    expect(store.getSnapshot().document).toBe(before)
    expect(store.getSnapshot().canUndo).toBe(false)
    const plan = buildMotionPlug(before, item(), ids(), undefined, PREVIEW_VARIANTS[2])
    expect(store.dispatch(tx(plan.ops)).ok).toBe(true)
    store.undo()
    expect(store.getSnapshot().document.composition.nodeOrder).toEqual(before.composition.nodeOrder)
  })
  it('clamps out-of-range or broken settings instead of writing invalid values', () => {
    const store = createDocumentStore(createSeedProject())
    const plan = buildMotionPlug(store.getSnapshot().document, item(), ids(), undefined, { strength: 99, novelty: Number.NaN })
    expect(store.dispatch(tx(plan.ops)).ok).toBe(true)
    expect(listPlugs(store.getSnapshot().document)[0]).toMatchObject({ strength: 2, novelty: 0 })
  })
  it('defaults stay the same when no settings are given (existing plug behavior)', () => {
    const store = createDocumentStore(createSeedProject())
    const plan = buildMotionPlug(store.getSnapshot().document, item(), ids())
    expect(store.dispatch(tx(plan.ops)).ok).toBe(true)
    expect(listPlugs(store.getSnapshot().document)[0]).toMatchObject({ strength: 1, novelty: 0 })
  })
})
