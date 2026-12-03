import { describe, expect, it } from 'vitest'
import { aiCanvasProject } from './templates.ts'
import { planWithRepair, type PlanOutcome } from './ai-plan.ts'
import { buildRequest } from './ai-build.ts'
import { subsetProposal, type PlanGroup } from './ai-invent.ts'
import { candidateNeeds, candidatePrint } from './adopt-candidate.ts'
import { createDocumentStore } from '../model/history.ts'
import { applyProposal, serializeProject } from '../model/session.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Op } from '../model/commands.ts'

const NONE = { td: null, blender: null, max: null, ableton: null }
const ok = (o: PlanOutcome) => { if (!o.ok) throw new Error(o.problems.join(' / ')); return o }
async function plan(steps: object[]) {
  const p = aiCanvasProject(), store = createDocumentStore(p), out = p.composition.nodeOrder[0]!, base = store.getCommittedState()
  let n = 0
  const req = buildRequest(base, null, NONE, undefined)
  const r = await planWithRepair(async () => JSON.stringify({ summary: '시험', steps: steps.map((s) => JSON.parse(JSON.stringify(s).replaceAll('$OUT', out))) }), base, 1, () => `ai-${++n}`, req.observe, undefined, req.parse)
  return { p, store, base, o: ok(r.outcome) }
}
const one = (ops: number[]): PlanGroup[] => ops.map((i) => ({ id: String(i), title: String(i), ops: [i], invented: false, corrected: false, kinds: [] }))
const STEPS = [{ add: 'expr-picture', as: 'pic', code: 'sin(u * 9 + t)' }, { connect: { from: '$pic.out', to: '$OUT.image' } }, { add: 'expr-voice', as: 'hum', code: '0.2 * sin(2 * pi * 110 * t)' }]

describe('D6 AI 후보 부분 채택', () => {
  it('D6-T03: 연결만 고르면 그 연결이 기대는 노드 더하기를 "같이 넣을 것"으로 보임(저절로 넣지 않음) · 고르면 깨지지 않고 들어감', async () => {
    const { base, store, p, o } = await plan(STEPS)
    const edge = o.ops.findIndex((x) => x.type === 'edge.connect'), pic = o.ops.findIndex((x) => x.type === 'node.add')
    const n = candidateNeeds(base, o.ops, new Set([edge]))
    expect(n.need).toContain(pic); expect(n.missing).toEqual([])
    const take = new Set([edge, ...n.need].map(String))
    const part = subsetProposal(base, o, one(o.ops.map((_, i) => i)), take)
    if (!part.ok) throw new Error(part.why)
    expect(applyProposal(store, part.proposal).status).toBe('applied')
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p)) // D6-T06: 고른 묶음 = 실행 취소 한 칸
  })
  it('D6-T01·T07·T08: 독립 노드 하나만 채택 → 남은 후보 지문 그대로 → 지금 작품 기준으로 다시 비교해 나머지 추가 채택', async () => {
    const { base, store, o } = await plan(STEPS)
    const print0 = candidatePrint(o.ops), copy = structuredClone(o.ops)
    const hum = o.ops.findIndex((x) => x.type === 'node.add' && (x.args as { node: { kind: string } }).node.kind === 'audio')
    expect(candidateNeeds(base, o.ops, new Set([hum])).need).toEqual([]) // 독립
    const all = one(o.ops.map((_, i) => i))
    const a = subsetProposal(base, o, all, new Set([String(hum)])); if (!a.ok) throw new Error(a.why)
    expect(applyProposal(store, a.proposal).status).toBe('applied')
    expect(candidatePrint(o.ops)).toBe(print0); expect(o.ops).toEqual(copy) // 미채택 후보 원본 그대로(채택이 후보를 건드리지 않음)
    const now = store.getCommittedState(), rest = o.ops.map((_, i) => i).filter((i) => i !== hum)
    expect(candidateNeeds(now, o.ops, new Set(rest)).need).toEqual([]) // 남은 것은 지금 작품 위에서 스스로 섬
    const b = subsetProposal(now, o, all, new Set(rest.map(String))); if (!b.ok) throw new Error(b.why)
    expect(applyProposal(store, b.proposal).status).toBe('applied')
    expect(Object.values(store.getSnapshot().document.composition.nodes).map((x) => x.kind).sort()).toEqual(['audio', 'output', 'visual'])
  })
  it('D6-T02: 값 하나만 채택 — 후보의 여러 값 중 param.set 하나', () => {
    const store = createDocumentStore(createSeedProject()), base = store.getCommittedState()
    const nodes = Object.values(base.document.composition.nodes).filter((x) => x.params.length)
    expect(nodes.length).toBeGreaterThan(1)
    const ops = nodes.map((x) => ({ type: 'param.set', args: { nodeId: x.id, paramId: x.params[0]!.id, base: x.params[0]!.base + 0.01 } })) as Op[]
    const o = { ok: true, ops, proposal: { transaction: { id: 'c', label: '후보' } } } as unknown as Parameters<typeof subsetProposal>[1]
    expect(candidateNeeds(base, ops, new Set([0]))).toEqual({ need: [], missing: [] })
    const r = subsetProposal(base, o, one(ops.map((_, i) => i)), new Set(['0'])); if (!r.ok) throw new Error(r.why)
    expect(r.ops).toEqual([ops[0]]); expect(applyProposal(store, r.proposal).status).toBe('applied')
    const after = store.getSnapshot().document.composition.nodes
    expect(after[nodes[0]!.id]!.params[0]!.base).toBeCloseTo(nodes[0]!.params[0]!.base + 0.01)
    expect(after[nodes[1]!.id]!.params[0]!.base).toBe(nodes[1]!.params[0]!.base) // 안 고른 값은 그대로
  })
  it('D6-T04·T05: 그사이 사람이 같은 값을 고쳤으면 충돌로 묻고, 다른 곳을 고쳤으면 사람 편집을 지키며 들어감', () => {
    const store = createDocumentStore(createSeedProject()), base = store.getCommittedState()
    const [a, b] = Object.values(base.document.composition.nodes).filter((x) => x.params.length)
    const set = (x: typeof a, v: number) => ({ type: 'param.set', args: { nodeId: x!.id, paramId: x!.params[0]!.id, base: v } }) as Op
    const ops = [set(a, 0.11), set(b, 0.22)]
    const o = { ok: true, ops, proposal: { transaction: { id: 'c', label: '후보' } } } as unknown as Parameters<typeof subsetProposal>[1]
    const pick = (i: number) => { const r = subsetProposal(base, o, one([0, 1]), new Set([String(i)])); if (!r.ok) throw new Error(r.why); return r.proposal }
    expect(store.dispatch({ id: 'h', label: '사람', origin: 'user', ops: [set(b, 0.33)] }).ok).toBe(true) // 사람이 b를 고침
    expect(applyProposal(store, pick(1)).status).toBe('needs-confirmation') // 같은 값 → 충돌
    expect(applyProposal(store, pick(0)).status).toBe('applied') // 다른 값 → 들어감
    const now = store.getSnapshot().document.composition.nodes
    expect(now[a!.id]!.params[0]!.base).toBe(0.11); expect(now[b!.id]!.params[0]!.base).toBe(0.33) // 사람 편집 그대로
  })
  it('D6-T04(남은 후보): 첫 채택 뒤 기준으로 다시 열면, 그 뒤 사람이 고친 같은 값은 충돌로 물음', () => {
    const store = createDocumentStore(createSeedProject()), base = store.getCommittedState()
    const [a, b] = Object.values(base.document.composition.nodes).filter((x) => x.params.length)
    const set = (x: typeof a, v: number) => ({ type: 'param.set', args: { nodeId: x!.id, paramId: x!.params[0]!.id, base: v } }) as Op
    const ops = [set(a, 0.11), set(b, 0.22)]
    const o = { ok: true, ops, proposal: { transaction: { id: 'c', label: '후보' } } } as unknown as Parameters<typeof subsetProposal>[1]
    const first = subsetProposal(base, o, one([0, 1]), new Set(['0'])); if (!first.ok) throw new Error(first.why)
    expect(applyProposal(store, first.proposal).status).toBe('applied')
    const after = store.getCommittedState() // 남은 후보의 기준(화면이 채택 바로 뒤에 잡음)
    expect(store.dispatch({ id: 'h', label: '사람', origin: 'user', ops: [set(b, 0.44)] }).ok).toBe(true)
    const rest = subsetProposal(after, o, one([0, 1]), new Set(['1'])); if (!rest.ok) throw new Error(rest.why)
    expect(applyProposal(store, rest.proposal).status).toBe('needs-confirmation')
    expect(store.getSnapshot().document.composition.nodes[b!.id]!.params[0]!.base).toBe(0.44)
  })
  it('D6-T06: 변경 100개를 고르면 실행 취소 한 칸', () => {
    const p = createSeedProject(), store = createDocumentStore(p), base = store.getCommittedState()
    const x = Object.values(base.document.composition.nodes).find((n) => n.params.length)!
    const ops = Array.from({ length: 120 }, (_, k) => ({ type: 'param.set', args: { nodeId: x.id, paramId: x.params[0]!.id, base: (k % 10) / 10 } })) as Op[]
    const o = { ok: true, ops, proposal: { transaction: { id: 'c', label: '후보' } } } as unknown as Parameters<typeof subsetProposal>[1]
    const r = subsetProposal(base, o, one(ops.map((_, i) => i)), new Set(ops.slice(0, 100).map((_, i) => String(i)))); if (!r.ok) throw new Error(r.why)
    expect(r.ops).toHaveLength(100); expect(applyProposal(store, r.proposal).status).toBe('applied')
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(p))
  })
  it('없는 대상: 작품에도 후보에도 없는 노드는 missing', async () => {
    const { base, o } = await plan(STEPS)
    const ops = [...o.ops, { type: 'node.code.set', args: { nodeId: 'nope', source: '1' } }] as typeof o.ops
    expect(candidateNeeds(base, ops, new Set([ops.length - 1])).missing).toEqual(['노드 nope'])
  })
})
