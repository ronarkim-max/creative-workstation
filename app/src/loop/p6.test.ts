// P6 CW-600·601·603·604·605·606. 등급 unit.
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import type { Transaction } from '../model/commands.ts'
import { createSeedProject } from '../model/seed.ts'
import type { GraphNode } from '../model/types.ts'
import { fromSaved, toSaved } from '../app/version-save.ts'
import { objectDiff, proposalFromPicks, versionTree, type Version } from './branch.ts'
import { mergePlan } from './merge.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { rulesFor, extractRule } from './object.ts'
import { closureOf } from './closure.ts'
import { suggestBindings } from './bindings.ts'
import { dryRun, editSkill, instantiate, pinMatches, registerSkill, skillFromOps, testSkill } from './skill.ts'

const version = (id: string, doc = simExampleProject(), parentId: string | null = null): Version => {
  const base = Object.freeze({ document: structuredClone(doc), revision: 0 })
  return { id, name: id, experiment: Object.freeze({ base, store: createDocumentStore(structuredClone(doc)) }), startT: 0, sourceId: null, parentId, createdAt: 1 }
}
const set = (nodeId: string, paramId: string, base: number): Transaction => ({ id: `s-${nodeId}-${paramId}-${base}`, label: 'v', origin: 'user', ops: [{ type: 'param.set', args: { nodeId, paramId, base } }] })

describe('CW-600 분기 나무 · 저장 왕복', () => {
  it('A → B → C(입자 작품): 저장 모양으로 옮겼다 되살려도 부모·문서·판이 그대로 · 부모가 없어진 C는 따로 모음', () => {
    const a = version('A'), b = version('B', simExampleProject(), 'A'), c = version('C', simExampleProject(), 'B')
    b.experiment.store.dispatch(set(SIM, 'coupling', 0.5))
    const back = [a, b, c].map((v) => fromSaved(JSON.parse(JSON.stringify(toSaved(v)))))
    expect(back.map((v) => v.parentId)).toEqual([null, 'A', 'B'])
    expect(back[1]!.experiment.store.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base).toBe(0.5)
    expect(back[1]!.experiment.store.getSnapshot().document.composition.nodes[SIM]!.state).toEqual(simExampleProject().composition.nodes[SIM]!.state)
    const tree = versionTree([back[0]!, back[2]!]) // B가 지워짐
    expect(tree.roots.map((r) => r.version.id)).toEqual(['A'])
    expect(tree.unknown.map((r) => r.version.id)).toEqual(['C'])
  })
})

describe('CW-601 병합의 상태 경계', () => {
  it('상태를 가진 노드의 값: Coupling은 "값만 — 상태는 옮기지 않음", Seed는 "처음부터 다시 시작"이라고 알림 · 상태 없는 노드는 알림 없음', () => {
    const base = simExampleProject(), theirs = structuredClone(base)
    const p = (id: string, k: string) => theirs.composition.nodes[id]!.params.find((x) => x.id === k)!
    p(SIM, 'coupling').base = 0.4; p(SIM, 'seed').base = 99; p('node-mapper', 'amount').base = 0.9
    const items = mergePlan(base, structuredClone(base), theirs)
    const note = (k: string) => items.find((i) => i.key === k) as { note?: string }
    expect(note(`p:${SIM}/coupling`).note).toContain('상태(위치·방향)는 옮기지 않음')
    expect(note(`p:${SIM}/seed`).note).toContain('처음부터 다시 시작')
    expect(note('p:node-mapper/amount').note).toBeUndefined()
  })
})

describe('CW-603 결과의 실제 입자에서 → 구조까지 이것만 가져오기', () => {
  it('버전에서 입자 결합과 소리 지수를 바꿨어도, 고른 실제 입자 쪽 변경(결합)만 나오고 · 넣으면 소리 값은 그대로 · 실행 취소 1번', () => {
    const v = version('V')
    v.experiment.store.dispatch(set(SIM, 'coupling', 0.6)); v.experiment.store.dispatch(set('node-audio-fm', 'index', 4))
    const rules = rulesFor(v.experiment.base.document, { particles: [], shapes: [], sim: [{ nodeId: SIM, key: '300|11', indices: [1, 2] }] })
    const items = objectDiff(v, rules.producers)
    expect(items.map((i) => i.key)).toEqual([`p:${SIM}/coupling`])
    const prop = proposalFromPicks(v, items, '가져오기')
    expect(prop.ok).toBe(true)
    if (!prop.ok) return
    const store = createDocumentStore(simExampleProject())
    expect(store.dispatch(prop.proposal.transaction).ok).toBe(true)
    const doc = store.getSnapshot().document
    expect(doc.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base).toBe(0.6)
    expect(doc.composition.nodes['node-audio-fm']!.params.find((p) => p.id === 'index')!.base).toBe(2.5)
    store.undo(); expect(store.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base).toBe(0.1)
  })
})

describe('CW-604 다른 작품에 꽂기 — 이을 곳 후보', () => {
  it('입자만 뜯어 기본 예제에 꽂으면: Force 입력 후보 = 같은 분야 출력들(원래 이름 Mapper가 맨 앞) · 단위가 다르면 빼고 이유 · 후보 없으면 0이라고', () => {
    const src = simExampleProject(), c = closureOf(src, [SIM], extractRule(src, [SIM]), 0)
    const target = createSeedProject()
    const [b] = suggestBindings(c, target)
    expect(b!.socket.portId).toBe('force')
    expect(b!.candidates[0]).toMatchObject({ nodeId: 'node-mapper', sameName: true })
    expect(b!.candidates.map((x) => x.nodeId)).toContain('node-sensor-noise')
    const hz = structuredClone(target); (hz.composition.nodes['node-mapper']!.ports.find((x) => x.id === 'out') as { unit?: string }).unit = 'Hz'
    const c2 = { sockets: [{ ...c.sockets[0]!, unit: 'ratio' }] }
    expect(suggestBindings(c2, hz)[0]!.excluded).toEqual([expect.objectContaining({ nodeId: 'node-mapper', why: expect.stringContaining('단위가 달라요') })])
    const empty = structuredClone(target); empty.composition.nodeOrder = ['node-result']
    expect(suggestBindings(c, empty)[0]!.note).toContain('0으로 돌아가요')
  })
})

describe('CW-605·606 시연 → 도구', () => {
  // 시연: "입자 결합을 올리고, 새 Mapper를 끼워 정렬도를 입자 force로 되먹임"
  const mapper: GraphNode = { ...structuredClone(createSeedProject().composition.nodes['node-mapper']!), id: 'm-new', label: 'Mapper (되먹임)' }
  const demo: Transaction[] = [set(SIM, 'coupling', 0.3), { id: 'd2', label: '되먹임', origin: 'user', ops: [
    { type: 'node.add', args: { node: mapper, position: { x: 10, y: 10 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-fb1', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: 'm-new', portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-fb2', source: { nodeId: 'm-new', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } }] }]
  it('매크로는 같은 ID 그대로라 다른 작품(입자 ID가 다름)에서는 거절 · 도구는 역할($1=입자)에 다른 입자를 넣어 그대로 동작하고 새 ID는 실행마다 새로', () => {
    const fixture = simExampleProject()
    const macro = skillFromOps('되먹임', demo, fixture, 'macro'), tool = skillFromOps('되먹임', demo, fixture, 'tool')
    expect(tool.roles).toEqual([expect.objectContaining({ role: '$1', kind: 'visual', ports: expect.arrayContaining(['coherence', 'force']), params: ['coupling'] })])
    // 다른 작품: 입자 노드 ID가 'p2'
    const other = simExampleProject(); const n = other.composition.nodes[SIM]!
    delete other.composition.nodes[SIM]; n.id = 'p2'; other.composition.nodes.p2 = n; other.composition.nodeOrder = other.composition.nodeOrder.map((x) => x === SIM ? 'p2' : x)
    for (const e of Object.values(other.composition.edges)) { if (e.source.nodeId === SIM) e.source.nodeId = 'p2'; if (e.target.nodeId === SIM) e.target.nodeId = 'p2' }
    other.layout.nodes.p2 = other.layout.nodes[SIM]!; delete other.layout.nodes[SIM]
    const st = { document: other, revision: 0 }
    expect(dryRun(macro, st).ok).toBe(false)
    const r = dryRun(tool, st, { $1: 'p2' }, 'x1')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.state.document.composition.nodes.p2!.params.find((p) => p.id === 'coupling')!.base).toBe(0.3)
    expect(r.state.document.composition.nodes['m-new-x1']).toBeDefined()
    expect(instantiate(tool, { $1: 'p2' }, 'a')).not.toEqual(instantiate(tool, { $1: 'p2' }, 'b')) // 새 ID는 실행마다
    expect(other.composition.nodes.p2!.params.find((p) => p.id === 'coupling')!.base).toBe(0.1) // dry-run은 원래 문서를 안 바꿈
  })
  it('역할 모양이 안 맞으면(소리 노드를 입자 자리에) 이유와 함께 거절 · 한 트랜잭션이라 실행 취소 한 칸', () => {
    const tool = skillFromOps('되먹임', demo, simExampleProject(), 'tool')
    const bad = dryRun(tool, { document: simExampleProject(), revision: 0 }, { $1: 'node-audio-fm' })
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.message).toContain('visual 종류가 필요')
    const store = createDocumentStore(simExampleProject())
    const r = dryRun(tool, store.getCommittedState(), { $1: SIM }, 'y')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(store.dispatch({ id: 'run', label: '되먹임', origin: 'user', ops: r.ops }).ok).toBe(true)
    expect(store.getHistory().past.length).toBe(1)
    store.undo(); expect(store.getSnapshot().document.composition.nodes['m-new-y']).toBeUndefined()
  })
  it('생명주기: 초안 → 격리 시험 통과 → 사람만 등록 · AI 초안도 사람이 등록 · 고치면 새 판 + 다시 초안 · 작품이 고정한 판은 자동으로 안 바뀜', () => {
    const ai = skillFromOps('되먹임', demo, simExampleProject(), 'tool', 'ai')
    expect(registerSkill(ai, 'user')).toEqual({ error: expect.stringContaining('격리 시험') })
    const tested = testSkill(ai, { $1: SIM })
    expect(tested.state).toBe('tested')
    expect(tested.test!.message).toContain('실제 장치·외부 프로그램은 시험하지 않음')
    expect(registerSkill(tested, 'ai')).toEqual({ error: expect.stringContaining('사람') })
    const reg = registerSkill(tested, 'user') as ReturnType<typeof testSkill>
    expect(reg.state).toBe('registered')
    const pinned = reg.revision
    const edited = editSkill(reg, reg.ops.slice(0, 1))
    expect(edited.state).toBe('draft'); expect(edited.revision).not.toBe(pinned)
    expect(pinMatches(edited, pinned)).toBe(false)
    const failing = testSkill(editSkill(reg, [{ type: 'edge.disconnect', args: { edgeId: 'nope' } }]), { $1: SIM })
    expect(failing.state).toBe('draft'); expect(failing.test!.ok).toBe(false)
  })
})
