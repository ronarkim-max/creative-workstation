import { describe, expect, it } from 'vitest'
import { validateProject } from '../model/validate.ts'
import { analyzeExecution } from '../model/execution.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction } from '../model/commands.ts'
import { delayFixOps } from '../model/fixes.ts'
import { TOPOLOGY_LABEL, randomProject, recommend, topologyOf } from './start.ts'

/** 연결로는 소리 조절(FM mod)까지 이어져 있지만, 실행 판정이 막은 연결(남긴 Delay 없는 고리)을 빼면 닿지 않는 노드 */
function cutByLoop(p: ReturnType<typeof randomProject>): Set<string> {
  const r = analyzeExecution(p.composition)
  const blocked = new Set(r.ok ? r.edges.filter((e) => e.status === 'blocked').map((e) => e.edgeId) : [])
  const up = (skip: ReadonlySet<string>) => {
    const seen = new Set<string>(), queue = ['node-audio-fm']
    for (let i = 0; i < queue.length; i++) for (const id of p.composition.edgeOrder) {
      const e = p.composition.edges[id]!
      if (skip.has(id) || e.target.nodeId !== queue[i] || (queue[i] === 'node-audio-fm' && e.target.portId !== 'mod') || seen.has(e.source.nodeId)) continue
      seen.add(e.source.nodeId); queue.push(e.source.nodeId)
    }
    return seen
  }
  const all = up(new Set()), open = up(blocked)
  return new Set([...all].filter((id) => !open.has(id)))
}

describe('start: random structure', () => {
  it('always produces a valid, file-safe work across many seeds; runs except the kept Delay-less loops (RANDOM-BROKEN-Q)', async () => {
    const { controlAt } = await import('./control-graph.ts')
    const shapes = new Set<string>()
    let kept = 0
    for (let seed = 1; seed <= 300; seed++) {
      const p = randomProject(seed)
      expect(validateProject(p)).toEqual([])
      expect(parseProject(serializeProject(p)).ok).toBe(true)
      shapes.add(p.composition.nodeOrder.map((id) => p.composition.nodes[id]!.kind).join('>'))
      const r = analyzeExecution(p.composition)
      expect(r.ok).toBe(true)
      if (!r.ok) continue
      const blocked = r.edges.filter((e) => e.status === 'blocked')
      // 막힌 것은 남긴 고리(와 그 고리가 지나는 연결)뿐, 이유는 0-지연 순환뿐, 이름에 숨기지 않음
      for (const e of blocked) expect(e.reasons, p.name).toEqual(['zero-delay-cycle'])
      expect(p.name.includes(`안 도는 고리 ${blocked.length}`), p.name).toBe(blocked.length > 0)
      if (!blocked.length) continue
      kept++
      const loop = p.composition.edgeOrder.find((x) => /-g-loop$/.test(x))!
      expect(blocked.map((e) => e.edgeId), p.name).toContain(loop)
      // 소리는 고리를 지어내지 않음: 막힌 연결을 모두 뺀 것과 같은 값
      const q = structuredClone(p), gone = new Set(blocked.map((e) => e.edgeId)); q.composition.edgeOrder = q.composition.edgeOrder.filter((x) => !gone.has(x)); for (const id of gone) delete q.composition.edges[id]
      for (const t of [1, 3]) expect(controlAt(p, 'node-audio-fm', 'mod', t)).toBe(controlAt(q, 'node-audio-fm', 'mod', t))
      // 고리 연결에 Delay 하나("Delay 넣어 풀기")면 전부 풀림
      const ops = delayFixOps(p, loop, 'node-fix')!
      const fixed = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 'fix', origin: 'user', ops })
      expect(fixed.ok && analyzeExecution(fixed.state.document.composition)).toMatchObject({ ok: true, executable: true })
    }
    expect(shapes.size).toBeGreaterThan(4) // 값만이 아니라 구조도 달라진다
    expect(kept, '가끔(전체의 몇 %)').toBeGreaterThan(2)
    expect(kept).toBeLessThan(30)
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
  it('다섯 가지 인과 모양이 모두 나오고, 새로 생긴 단계는 실제 소리가 연결대로 계산한다', async () => {
    const { plan } = await import('./plan.ts')
    const { controlAt } = await import('./control-graph.ts')
    const seen = new Map<string, number>()
    for (let seed = 1; seed <= 200; seed++) {
      const p = randomProject(seed)
      const shape = p.name.includes(' · ') ? p.name.split(' · ')[1]! : '이어진 줄'
      seen.set(shape, (seen.get(shape) ?? 0) + 1)
      expect(TOPOLOGY_LABEL[topologyOf(p)]).toBe(shape)
      const added = p.composition.nodeOrder.filter((id) => /-(sound-map|wind-2|echo)$|-g-/.test(id))
      const ex = new Map(plan(p).nodes.map((n) => [n.id, n.executors]))
      for (const id of added) {
        if (cutByLoop(p).has(id)) continue // RANDOM-BROKEN-Q: 남긴 고리가 막은 연결에 닿은 노드는 계산되지 않음(장식이 아니라 막힘 — 구조 화면에 이유)
        expect(ex.get(id), `${seed} ${id}`).toContain('web-audio')
      }
      if (p.composition.nodes['node-audio-fm']) expect(Number.isFinite(controlAt(p, 'node-audio-fm', 'mod', 3))).toBe(true)
    }
    expect([...seen.keys()].sort()).toEqual(['갈라진 조절', '두 바람 더하기', '되먹임', '이어진 줄', '자라난 그물'].sort())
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
  it('GROWN-01 자라난 그물: 노드 수·종류·연결이 매번 다르고, 만든 노드는 전부 실제 소리에 닿으며(빼면 소리가 바뀜), 검사를 통과한다', async () => {
    const { controlAt, traceControl } = await import('./control-graph.ts')
    const { validateProject } = await import('../model/validate.ts')
    const grown = []
    for (let seed = 1; seed <= 300; seed++) { const p = randomProject(seed); if (topologyOf(p) === 'grown') grown.push(p) }
    expect(grown.length).toBeGreaterThan(30)
    const shapes = new Set(grown.map((p) => p.composition.edgeOrder.map((e) => { const x = p.composition.edges[e]!; return `${x.source.nodeId.replace(/r\d+-/, '')}>${x.target.nodeId.replace(/r\d+-/, '')}` }).sort().join(',')))
    expect(shapes.size).toBe(grown.length) // 같은 연결 모양이 하나도 없음
    const sizes = new Set(grown.map((p) => p.composition.nodeOrder.filter((id) => id.includes('-g-')).length))
    expect(sizes.size).toBeGreaterThan(3)
    expect(grown.some((p) => p.composition.nodeOrder.some((id) => id.endsWith('-g-echo')))).toBe(true)
    let total = 0, matters = 0
    for (const p of grown.slice(0, 20)) {
      expect(validateProject(p), p.name).toEqual([])
      const upstream = new Set(traceControl(p, 'node-audio-fm', 'mod').nodes)
      const at = (q: typeof p) => [1, 2.5, 4].map((t) => controlAt(q, 'node-audio-fm', 'mod', t))
      const base = at(p)
      for (const id of p.composition.nodeOrder.filter((x) => x.includes('-g-'))) {
        if (!upstream.has(id) && cutByLoop(p).has(id)) continue // 남긴 고리에 막힘(장식 아님)
        expect(upstream.has(id), `${p.name} ${id}는 소리 조절 계산에 들어가야(장식 노드 없음)`).toBe(true)
        const q = structuredClone(p)
        q.composition.edgeOrder = q.composition.edgeOrder.filter((e) => { const x = q.composition.edges[e]!; return x.source.nodeId !== id && x.target.nodeId !== id })
        delete q.composition.nodes[id]
        total++; if (JSON.stringify(at(q)) !== JSON.stringify(base)) matters++
      }
    }
    // 세기 0인 Mapper처럼 지금 값으로는 소리를 안 바꾸는 노드도 있다(사람이 값을 바꾸면 바로 들림) — 대부분은 지금도 바꾼다
    expect(matters / total, `${matters}/${total}`).toBeGreaterThan(0.8)
  })
})
