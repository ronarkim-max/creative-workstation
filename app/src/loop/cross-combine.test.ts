/**
 * COMBINE-01 — Max 패치 사슬 + Blender GN 수학 사슬 + 르네트 식을 이어 붙인 새 도구.
 * 등급: unit. 기준값은 조각마다 원래 쪽 계산 — Max = 우리 Max 뜻 모형(옮긴 식과 따로 계산) · Blender = 사이드카 모양의 GN 그룹을 Blender 수학 노드 뜻으로(evalSlice)
 * · 르네트 = 식. 진짜 bpy 값과의 대조는 tools/combine-measure.ts(측정). 작품 안 실행은 결과 바퀴(controlAt).
 */
import { describe, expect, it } from 'vitest'
import { combineOps, combinePieces, pieceFromExpr, pieceFromGn, pieceFromMax, runCombined, type CombinePiece, type CombinedTool } from './cross-combine.ts'
import { MAX_COMPLEX } from './principle-complex.fixture.ts'
import { intakeMaxpat } from './maxpat-capability.ts'
import { modelChain } from './maxpat-rule.ts'
import { evalSlice, isolateGnValue, isolateMaxOutput } from './principle-isolate.ts'
import { controlAt } from './control-graph.ts'
import { exprNode } from './templates.ts'
import { runExpr } from '../model/expr.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createDocumentStore } from '../model/history.ts'
import { serializeProject } from '../model/session.ts'
import { firstArtworkProject } from './artwork.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { FM_NODE } from './fm.ts'
import { dryRun, exampleBindings, registerSkill, skillFromOps, testSkill, type Skill } from './skill.ts'
import type { GnGroup } from './blend-sidecar.ts'
import type { Project } from '../model/types.ts'

const sock = (index: number, dir: 'in' | 'out', type = 'VALUE', value?: number, name = String(index)) => ({ name, index, dir, type, linked: false, editable: true, ...(value !== undefined ? { value } : {}) })
const link = (from: string, fi: number, to: string, ti: number) => ({ from: { node: from, socket: String(fi), dir: 'out' as const, index: fi }, to: { node: to, socket: String(ti), dir: 'in' as const, index: ti } })
const m = (name: string, op: string, b: number) => ({ name, type: 'ShaderNodeMath', label: '', location: [0, 0] as [number, number], operation: op, clamped: false, inputs: [sock(0, 'in', 'VALUE', 0), sock(1, 'in', 'VALUE', b), sock(2, 'in', 'VALUE', 0.5)], outputs: [sock(0, 'out')] })
const GN: GnGroup = {
  name: 'G_Bend', interface: [{ name: 'x', index: 0, type: 'NodeSocketFloat', dir: 'in' }],
  nodes: [{ name: 'In', type: 'NodeGroupInput', label: '', location: [0, 0], inputs: [], outputs: [sock(0, 'out', 'GEOMETRY', undefined, 'Geometry'), sock(1, 'out', 'VALUE', undefined, 'x')] },
    m('M1', 'MULTIPLY', 0.8), m('M2', 'SINE', 0), m('M3', 'ADD', 0.25), m('M4', 'MAXIMUM', -0.6)],
  links: [link('In', 1, 'M1', 0), link('M1', 0, 'M2', 0), link('M2', 0, 'M3', 0), link('M3', 0, 'M4', 0)],
}

function pieces() {
  const c = MAX_COMPLEX()[0]!, a = intakeMaxpat(c.text, `${c.name}.maxpat`); if (!a.ok) throw new Error(a.error)
  const o = c.outputs.find((q) => !q.subpatch && !q.viaBus)!, iso = isolateMaxOutput(a.analysis, c.text, o.output); if ('error' in iso) throw new Error(iso.error)
  const max = pieceFromMax(a.analysis, iso.target!, `${c.name} 출력 ${o.k}`, { in: 'mm', out: 'mm' }), gn = pieceFromGn(GN, 'M4', 'GN 굽힘', { in: 'cm', out: 'rad' }), rn = pieceFromExpr('sin(x / 30) * 2 + x * 0.01', '르네트 굽힘', { in: 'deg', out: 'ratio' })
  for (const q of [max, gn, rn]) if ('error' in q) throw new Error(q.error)
  const gnRef = isolateGnValue(GN, 'M4', 0, 'GN', 'M4'); if ('error' in gnRef) throw new Error(gnRef.error)
  return { max: max as CombinePiece, gn: gn as CombinePiece, rn: rn as CombinePiece, maxModel: (x: number) => modelChain(a.analysis, iso.target!, x) as number, gnModel: (x: number) => evalSlice(gnRef.spec, { x }) }
}
const inside = (t: CombinedTool, x: number) => {
  const seed = firstArtworkProject(), probe = exprNode('node-probe', String(x)), sink = exprNode('node-sink', 'x')
  const p = { ...seed, composition: { nodes: { [probe.id]: probe, [sink.id]: sink }, nodeOrder: [probe.id, sink.id], edges: {}, edgeOrder: [] }, layout: { nodes: { [probe.id]: { x: 0, y: 0 }, [sink.id]: { x: 900, y: 0 } } } } as Project
  const r = executeTransaction({ document: p, revision: 0 }, { id: 'c', label: '결합', origin: 'user', ops: combineOps(t, { nodeId: probe.id, portId: 'out' }, { nodeId: sink.id, portId: 'in' }) })
  if (!r.ok) throw new Error(r.error.message)
  return controlAt(r.state.document, sink.id, 'in', 0, undefined, new Map())
}

describe('세 프로그램 조각 → 한 도구(작품 안 식 노드 사슬)', () => {
  it('단위가 다른 이음에 보이는 배율 노드 · 작품 안 실행 값 = 조각마다 원래 쪽 계산을 차례로', () => {
    const P = pieces(), t = combinePieces('Max → Blender → 르네트', [P.max, P.gn, P.rn])
    if ('error' in t) throw new Error(t.error)
    expect(t.nodes.map((n) => n.label)).toEqual([`Max: ${P.max.name}`, '단위 mm → cm', 'Blender: GN 굽힘', '단위 rad → deg', '르네트: 르네트 굽힘'])
    expect(t.joins.map((j) => j.factor)).toEqual([0.1, Number((180 / Math.PI).toPrecision(12))])
    expect(t.nodes[0]!.tags).toContain('combine-grade:RECONSTRUCTED')
    for (const x of [-2, -0.7, 0, 0.45, 1.8, 3]) {
      const ref = runExpr(P.rn.source, P.gnModel(P.maxModel(x) * 0.1) * Number((180 / Math.PI).toPrecision(12)), 0).value
      expect(inside(t, x)).toBeCloseTo(ref, 3) // Blender 쪽 기준은 한 자리 실수(float32) 계산
      expect(runCombined(t, x)).toBeCloseTo(inside(t, x), 12)
    }
  })
  it('차례를 바꿔 다시 조합 · 차원이 다르면 잇지 않고 이유 · 모르는 단위는 "모름"이라고 적음', () => {
    const P = pieces()
    const b = combinePieces('르네트 → Max', [{ ...P.rn, units: {} }, { ...P.max, units: {} }]); if ('error' in b) throw new Error(b.error)
    expect(b.joins[0]).toMatchObject({ relation: 'unknown' }); expect(b.nodes).toHaveLength(2)
    expect(inside(b, 1.2)).toBeCloseTo(P.maxModel(runExpr(P.rn.source, 1.2, 0).value), 9)
    expect(combinePieces('x', [{ ...P.max, units: { out: 'Hz' } }, { ...P.gn, units: { in: 's' } }])).toMatchObject({ error: expect.stringContaining('차원이 달라') })
    expect(combinePieces('x', [P.max])).toHaveProperty('error')
    // 입력이 둘인 GN 사슬은 조각(x 하나 → 값)으로 옮기지 않음
    const two: GnGroup = { ...GN, nodes: GN.nodes.map((n) => n.name === 'In' ? { ...n, outputs: [...n.outputs, sock(2, 'out', 'VALUE', undefined, 'speed')] } : n), links: [...GN.links, link('In', 2, 'M3', 1)] }
    expect(pieceFromGn(two, 'M4', 'x')).toMatchObject({ error: expect.stringContaining('수학 사슬이 아니에요') })
  })
  it('도구로 저장 → 다른 작품의 다른 노드에 씀 → 조각 하나 고침 → 실행 취소 두 번이면 처음 그대로', () => {
    const P = pieces(), t = combinePieces('결합 도구', [P.max, P.gn, P.rn], 'node-made') as CombinedTool
    const p = firstArtworkProject(), ops: Op[] = [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } } as Op, ...combineOps(t, { nodeId: SIM, portId: 'coherence' }, { nodeId: FM_NODE, portId: 'mod' })]
    const draft = skillFromOps('결합 도구', [{ id: 't', label: '결합 도구', origin: 'user', ops }], p, 'tool')
    const tool = registerSkill(testSkill(draft, exampleBindings(draft)), 'user') as Skill
    expect(tool.state).toBe('registered')
    const other = JSON.parse(JSON.stringify(simExampleProject()).replaceAll(SIM, 'node-other-swarm').replaceAll(FM_NODE, 'node-other-voice')) as Project
    const store = createDocumentStore(other), r = dryRun(tool, store.getCommittedState(), { $1: 'node-other-swarm', $2: 'node-other-voice' })
    if (!r.ok) throw new Error(r.message)
    store.dispatch({ id: 'use', label: '도구', origin: 'user', ops: r.ops })
    const doc = store.getSnapshot().document, made = doc.composition.nodeOrder.filter((id) => id.startsWith('node-made-'))
    expect(made.map((id) => doc.composition.nodes[id]!.code?.source)).toEqual(t.nodes.map((n) => n.code!.source))
    store.dispatch({ id: 'e', label: '고침', origin: 'user', ops: [{ type: 'node.code.set', args: { nodeId: made.at(-1)!, source: 'x * 3' } } as Op] })
    expect(store.getSnapshot().document.composition.nodes[made.at(-1)!]!.code?.source).toBe('x * 3')
    store.undo(); store.undo()
    expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(other))
  })
})
