import { describe, expect, it } from 'vitest'
import { validateProject } from '../model/validate.ts'
import { analyzeExecution } from '../model/execution.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { createSeedProject } from '../model/seed.ts'
import { TOPOLOGY_LABEL, randomProject, recommend, topologyOf } from './start.ts'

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

describe('Q-12 구조 모양이 다른 랜덤(취향으로 거르지 않음)', () => {
  it('네 가지 인과 모양이 모두 나오고, 새로 생긴 단계는 실제 소리가 연결대로 계산한다', async () => {
    const { plan } = await import('./plan.ts')
    const { controlAt } = await import('./control-graph.ts')
    const seen = new Map<string, number>()
    for (let seed = 1; seed <= 200; seed++) {
      const p = randomProject(seed)
      const shape = p.name.includes(' · ') ? p.name.split(' · ')[1]! : '이어진 줄'
      seen.set(shape, (seen.get(shape) ?? 0) + 1)
      expect(TOPOLOGY_LABEL[topologyOf(p)]).toBe(shape)
      const added = p.composition.nodeOrder.filter((id) => /-(sound-map|wind-2|echo)$/.test(id))
      const ex = new Map(plan(p).nodes.map((n) => [n.id, n.executors]))
      for (const id of added) expect(ex.get(id)).toContain('web-audio')
      if (p.composition.nodes['node-audio-fm']) expect(Number.isFinite(controlAt(p, 'node-audio-fm', 'mod', 3))).toBe(true)
    }
    expect([...seen.keys()].sort()).toEqual(['갈라진 조절', '두 바람 더하기', '되먹임', '이어진 줄'].sort())
  })
  it('두 바람은 소리 조절에 더해지고, 되먹임은 지난 값이 쌓인다', async () => {
    const { controlAt } = await import('./control-graph.ts')
    let two: ReturnType<typeof randomProject> | null = null, fb: ReturnType<typeof randomProject> | null = null
    for (let seed = 1; seed <= 200 && (!two || !fb); seed++) {
      const p = randomProject(seed)
      if (!two && p.name.endsWith('두 바람 더하기')) two = p
      if (!fb && p.name.endsWith('되먹임')) fb = p
    }
    const cut = (p: ReturnType<typeof randomProject>, pattern: RegExp) => { const q = structuredClone(p); for (const id of q.composition.edgeOrder.filter((x) => pattern.test(x))) delete q.composition.edges[id]; q.composition.edgeOrder = q.composition.edgeOrder.filter((x) => !pattern.test(x)); return q }
    expect(controlAt(two!, 'node-audio-fm', 'mod', 4)).toBeGreaterThan(controlAt(cut(two!, /wind2-fm$/), 'node-audio-fm', 'mod', 4))
    expect(controlAt(fb!, 'node-mapper', 'in', 4)).toBeGreaterThan(controlAt(cut(fb!, /echo-mapper$/), 'node-mapper', 'in', 4))
  })
})
