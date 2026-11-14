/**
 * PD-10 완료 조건(마스터 플랜): "다른 작품·노드에 새 도구가 실제 재바인딩되고 수정·Undo·되돌리기, AI가 UI 무단 강제 교체하지 않음."
 * 등급: unit(명령·dry-run·결과 바퀴). 화면은 e2e(loop.spec 도구 흐름).
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createDocumentStore } from '../model/history.ts'
import { serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { firstArtworkProject } from './artwork.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { FM_NODE } from './fm.ts'
import { exprNode } from './templates.ts'
import { dryRun, editValue, exampleBindings, recordedValues, registerSkill, restoreSkill, revisionOk, roleCandidates, skillFromOps, testSkill, trashSkill } from './skill.ts'
import { readLibrary, writeLibrary } from './library.ts'

/** 작품 1에서 한 일: 입자 정렬도 → 새 식 노드(제곱) → FM mod, 그리고 입자 Coupling 값을 0.3 */
function recorded() {
  const p = firstArtworkProject()
  const ops: Op[] = [
    { type: 'node.add', args: { node: { ...exprNode('node-made', 'x * x'), label: '제곱' }, position: { x: 100, y: 100 } } },
    { type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } },
    { type: 'edge.connect', args: { edge: { id: 'e-made-in', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: 'node-made', portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-made-out', source: { nodeId: 'node-made', portId: 'out' }, target: { nodeId: FM_NODE, portId: 'mod' } } } },
  ]
  const tx = { id: 't1', label: '정렬도 제곱 → 소리', origin: 'user' as const, ops }
  const r = executeTransaction({ document: p, revision: 0 }, tx); if (!r.ok) throw new Error(r.error.message)
  return { p, tx, after: r.state.document }
}

/** 다른 작품: 노드 ID가 다른 입자·소리 — 이름으로가 아니라 모양(종류·포트)으로 찾아야 함 */
function otherWork(): Project {
  const p = simExampleProject(), s = JSON.stringify(p).replaceAll(SIM, 'node-other-swarm').replaceAll(FM_NODE, 'node-other-voice')
  return JSON.parse(s) as Project
}

describe('PD-10 한 번 한 일 → 도구 → 다른 작품의 다른 노드에 재바인딩 → 고치기 → 실행 취소 · 휴지통', () => {
  const { p, tx } = recorded()
  const draft = skillFromOps(tx.label, [tx], p, 'tool')
  it('역할 두 개(입자·소리)는 모양으로 · 새 식 노드는 쓸 때마다 새로 · 사람만 등록', () => {
    expect(draft.roles.map((r) => [r.role, r.kind, r.ports.sort().join(',')])).toEqual([['$1', 'visual', 'coherence'], ['$2', 'audio', 'mod']])
    const tested = testSkill(draft, exampleBindings(draft))
    expect(tested.state).toBe('tested')
    expect(registerSkill(tested, 'ai')).toHaveProperty('error')
    expect(registerSkill(tested, 'user')).toMatchObject({ state: 'registered' })
  })
  it('다른 작품: 역할 후보가 그 작품의 다른 ID 노드 · 쓰면 실제 소리 조절 연결이 생기고 실행 취소 한 칸 · 다시 실행', () => {
    const tool = registerSkill(testSkill(draft, exampleBindings(draft)), 'user') as ReturnType<typeof testSkill>
    const other = otherWork(), c = roleCandidates(tool, other)
    expect(c['$1']!.map((x) => x.id)).toContain('node-other-swarm')
    expect(c['$2']!.map((x) => x.id)).toEqual(['node-other-voice'])
    const store = createDocumentStore(other)
    const r = dryRun(tool, store.getCommittedState(), { $1: 'node-other-swarm', $2: 'node-other-voice' })
    if (!r.ok) throw new Error(r.message)
    expect(store.dispatch({ id: 'use', label: '도구', origin: 'user', ops: r.ops }).ok).toBe(true)
    const doc = store.getSnapshot().document, made = doc.composition.nodeOrder.find((id) => id.startsWith('node-made-'))!
    expect(doc.composition.nodes[made]!.code?.source).toBe('x * x')
    expect(Object.values(doc.composition.edges).some((e) => e.source.nodeId === made && e.target.nodeId === 'node-other-voice' && e.target.portId === 'mod')).toBe(true)
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(serializeProject(other))
    store.redo(); expect(store.getSnapshot().document.composition.nodes[made]).toBeDefined()
  })
  it('맞지 않는 작품에는 쓰지 않고 이유(몰래 다른 노드에 하지 않음)', () => {
    const p2 = structuredClone(otherWork()); for (const n of Object.values(p2.composition.nodes)) if (n.kind === 'audio') n.ports = n.ports.filter((q) => q.id !== 'mod')
    const tool = registerSkill(testSkill(draft, exampleBindings(draft)), 'user') as ReturnType<typeof testSkill>
    expect(roleCandidates(tool, p2)['$2']).toEqual([])
    const r = dryRun(tool, { document: p2, revision: 0 }, { $1: 'node-other-swarm', $2: 'node-other-voice' })
    expect(r.ok).toBe(false)
  })
})

describe('고치기 = 새 판(다시 시험·등록) · 이미 쓴 작품은 그대로 · 휴지통 · 손으로 고친 파일은 등록 풀림', () => {
  it('값 고치기', () => {
    const p = firstArtworkProject(), tx = { id: 't', label: 'Coupling 0.3', origin: 'user' as const, ops: [{ type: 'param.set', args: { nodeId: SIM, paramId: 'coupling', base: 0.3 } }] as Op[] }
    const tool = registerSkill(testSkill(skillFromOps(tx.label, [tx], p, 'tool'), { $1: SIM }), 'user') as ReturnType<typeof testSkill>
    const store = createDocumentStore(p)
    const r = dryRun(tool, store.getCommittedState(), { $1: SIM }); if (!r.ok) throw new Error(r.message)
    store.dispatch({ id: 'use', label: '도구', origin: 'user', ops: r.ops })
    const used = serializeProject(store.getSnapshot().document)
    expect(recordedValues(tool)).toEqual([{ index: 0, role: '$1', paramId: 'coupling', base: 0.3 }])
    const v2 = editValue(tool, 0, 0.8)
    expect(v2.revision).not.toBe(tool.revision); expect(v2.state).toBe('draft')
    expect(serializeProject(store.getSnapshot().document)).toBe(used) // 이미 쓴 작품은 그대로(V-C)
    const t = trashSkill(v2, 5); expect(t.trashed).toBe(5); expect(restoreSkill(t).trashed).toBeUndefined()
  })
  it('라이브러리 파일: 휴지통 표시는 남고, 내용을 손으로 바꾼 등록 도구는 초안으로', () => {
    const p = firstArtworkProject(), tx = { id: 't', label: 'x', origin: 'user' as const, ops: [{ type: 'param.set', args: { nodeId: SIM, paramId: 'coupling', base: 0.3 } }] as Op[] }
    const tool = registerSkill(testSkill(skillFromOps('x', [tx], p, 'tool'), { $1: SIM }), 'user') as ReturnType<typeof testSkill>
    expect(revisionOk(tool)).toBe(true)
    const hacked = { ...tool, ops: [{ type: 'param.set', args: { nodeId: '$1', paramId: 'coupling', base: 9 } }] }
    const mem = new Map<string, string>(), storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) } }
    writeLibrary(storage, { version: 1, items: [], externals: [], skills: [trashSkill(tool, 7), { ...hacked, id: 'skill-h' }] } as never)
    const skills = readLibrary(storage).skills ?? []
    expect(skills.find((s) => s.id === tool.id)).toMatchObject({ state: 'registered', trashed: 7 })
    expect(skills.find((s) => s.id === 'skill-h')).toMatchObject({ state: 'draft' })
  })
})
