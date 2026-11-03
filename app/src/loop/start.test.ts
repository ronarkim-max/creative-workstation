import { describe, expect, it } from 'vitest'
import { validateProject } from '../model/validate.ts'
import { analyzeExecution } from '../model/execution.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { createSeedProject } from '../model/seed.ts'
import { randomProject, recommend } from './start.ts'

describe('start: random structure', () => {
  it('always produces a valid, executable, file-safe work across many seeds', () => {
    const shapes = new Set<string>()
    for (let seed = 1; seed <= 300; seed++) {
      const p = randomProject(seed)
      expect(validateProject(p)).toEqual([])
      expect(analyzeExecution(p.composition)).toMatchObject({ ok: true, executable: true })
      expect(parseProject(serializeProject(p)).ok).toBe(true)
      shapes.add(p.composition.nodeOrder.map((id) => p.composition.nodes[id]!.kind).join('>'))
    }
    expect(shapes.size).toBeGreaterThan(4) // 값만이 아니라 구조도 달라진다
  })
  it('is deterministic per seed and differs between seeds', () => {
    expect(serializeProject(randomProject(5))).toBe(serializeProject(randomProject(5)))
    expect(serializeProject(randomProject(5))).not.toBe(serializeProject(randomProject(6)))
  })
  it('rerolls only the chosen parts and keeps the rest', () => {
    const base = randomProject(9)
    const next = randomProject(10, base, new Set(['sound']))
    const param = (p: typeof base, n: string, id: string) => p.composition.nodes[n]?.params.find((x) => x.id === id)?.base
    expect(param(next, 'node-mapper', 'amount')).toBe(param(base, 'node-mapper', 'amount'))
    expect(param(next, 'node-sensor-noise', 'seed')).toBe(param(base, 'node-sensor-noise', 'seed'))
    expect(next.composition.nodeOrder).toEqual(base.composition.nodeOrder)
    if (base.composition.nodes['node-audio-fm']) expect(param(next, 'node-audio-fm', 'carrier')).not.toBe(param(base, 'node-audio-fm', 'carrier'))
  })
  it('does not mutate the base or the seed template', () => {
    const base = createSeedProject(), before = serializeProject(base)
    randomProject(3, base, new Set(['input']))
    expect(serializeProject(base)).toBe(before)
  })
})

describe('start: rule-based recommendation (not AI)', () => {
  it('labels itself as rule-based and only offers library combos when the library has items', () => {
    for (let s = 1; s < 40; s++) {
      const rec = recommend(s, new Date(2026, 10, 3, 9), [])
      expect(rec.why).toContain('실제 AI 아님')
      expect(rec.plugItemId).toBeNull()
      expect(validateProject(rec.project)).toEqual([])
    }
    const withLib = Array.from({ length: 40 }, (_, s) => recommend(s + 1, new Date(), ['cap-a']))
    expect(withLib.some((r) => r.plugItemId === 'cap-a')).toBe(true)
  })
})
