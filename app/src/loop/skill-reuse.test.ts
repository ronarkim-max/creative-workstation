/**
 * PK-17 — 뜯은 조각 재조립·들여온 원리·사람의 직접 편집 절차를 다시 쓸 수 있는 도구로(E1 unit — 결과 화면과 같은 SimLive.step·controlAt으로 잼).
 * 스펙 PK-17 시험: 한 번만 시연한 나쁜 일반화 · 다른 노드 ID/포트 · 값 범위 충돌 · 작품에 고정된 판 · 외부 프로그램 없음 · 옛 작품 뒤 도구 갱신 · AI 무단 교체.
 * 종료 조건: 조각 재조립 방법을 저장해 B/C 작품에 다시 쓰고 실제 결과(받는 값 범위) 확인 + 원본 보전.
 */
import { describe, expect, it } from 'vitest'
import type { GraphNode, Project } from '../model/types.ts'
import { executeTransaction, type Op, type Transaction } from '../model/commands.ts'
import { createDocumentStore } from '../model/history.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { createSeedProject } from '../model/seed.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM, simExampleProject } from './particles.ts'
import { FM_NODE } from './fm.ts'
import { SimLive } from './sim-live.ts'
import { rulesFor } from './object.ts'
import { applyState, buildAssembly, cutFragment } from './cut.ts'
import { TrajectoryRecorder, tearTrajectory } from './trajectory.ts'
import { mappingFor, planPort, type PortPart } from './port-plan.ts'
import { runProject } from './port-run.ts'
import { exprNode } from './templates.ts'
import { addPrinciple, readLibrary, readLibraryChecked, writeLibrary } from './library.ts'
import { editValue, exampleBindings, proposeRevision, registerSkill, revisionOk, roleCandidates, skillAt, skillFromOps, testSkill, withGeneralize, type Skill } from './skill.ts'
import { demoFrom, generalizeOf, judgeRule, linkPrinciples, mergeDemos, parseLinear, linearSource, recordTrial, skillCard, valueRules } from './skill-evidence.ts'
import { pinStatus, pinsIn, previewSkill, reproduce, skillFromPicks, skillTransaction, trialOf, withEvidence, withExperiments, SKILL_TAG } from './skill-apply.ts'
import type { LibraryItem } from './library.ts'
import type { CausalReport } from './causal-intervention.ts'
import { forkExperiment } from '../model/session.ts'
import { objectDiff, proposalFromPicks, type Version } from './branch.ts'
import { PORT_STATE_DEFAULT } from './port-state.ts'
import { applyPrinciple, recordOf, type KnowledgeRecord } from './blend-toe-knowledge.ts'
import { intakeMaxpat, maxpatKnowledge, tearMaxpat, transplantRuleOps } from './maxpat-capability.ts'
import { ruleFromMaxpat } from './maxpat-rule.ts'
import MAX_A from './fixtures/maxpat/A-irregular.maxpat?raw'
import MAX_VOICE from './fixtures/maxpat/voice.maxpat?raw'

const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
/** 다른 작품: 노드·연결 ID·작품 ID가 모두 다름 */
function otherWork(p0: Project, prefix: string): Project {
  const s = serializeProject(p0).replaceAll('"node-', `"${prefix}node-`).replaceAll('"edge-', `"${prefix}edge-`)
  const r = parseProject(s); if (!r.ok) throw new Error(r.error.message)
  return { ...r.document, id: `other-${prefix}work`, name: `다른 작품 ${prefix}` }
}
const tx = (ops: Op[], label = '시연'): Transaction => ({ id: `t-${label}`, label, origin: 'user', ops })
/** 저장(초안 → 격리 시험 → 관찰·재현) → 사람이 등록 */
function save(name: string, txs: Transaction[], fixture: Project, records?: KnowledgeRecord[]): Skill {
  const d = skillFromOps(name, txs, fixture, 'tool')
  const s = withEvidence(testSkill(d, exampleBindings(d)), txs, { ...(records ? { records } : {}), now: 1000 })
  const r = registerSkill(s, 'user'); if ('error' in r) throw new Error(`${r.error} · ${s.test?.message}`)
  return r
}
const bindFirst = (s: Skill, p: Project) => { const c = roleCandidates(s, p); return Object.fromEntries(s.roles.map((r) => [r.role, c[r.role]![0]?.id ?? ''])) }
const set = (p: Project, nodeId: string, paramId: string, patch: Partial<{ base: number; min: number; max: number }>): Project => {
  const q = structuredClone(p), par = q.composition.nodes[nodeId]!.params.find((x) => x.id === paramId)!
  Object.assign(par, patch); return q
}

// ---------------------------------------------------------------- 사람의 직접 편집 절차(값 하나)
describe('값 규칙: 한 번만 시연한 나쁜 일반화 · 범위 충돌 · 다른 사례로 규칙 확인', () => {
  const A = createSeedProject()
  const demo = tx([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.9 } }], 'Amount 0.9')
  const s = save('Amount 크게', [demo], A)
  it('시연 1번 = 가설: 넷 다 맞음 → 기본 그대로 값, 카드가 "무엇인지 몰라요"라고 말함', () => {
    const j = judgeRule(valueRules(s)[0]!)
    expect(j.status).toBe('hypothesis'); expect(j.holding).toEqual(['absolute', 'relative', 'scale', 'offset'])
    expect(skillCard(s).rules[0]!.text).toMatch(/시연 1번 — .*몰라요/)
    expect(skillCard(s).verified.find((v) => v.what.startsWith('시연 재현'))!.grade).toBe('EXACT')
  })
  it('범위가 다른 노드(0~0.5): 0.9를 몰래 자르지 않고 막음 + 범위 안 후보(범위 안 같은 자리 0.45) · 사람이 고르면 그 값', () => {
    const C = set(otherWork(A, 'c-'), 'c-node-mapper', 'amount', { min: 0, max: 0.5, base: 0.3 })
    const pv = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C))
    expect(pv.ok).toBe(false)
    const conflict = pv.issues.find((i) => i.kind === 'range')!
    expect(conflict.blocking).toBe(true); expect(conflict.text).toMatch(/몰래 자르지 않아요.*범위 안 같은 자리 0\.45/)
    expect(pv.values[0]!.alternatives.find((a) => a.rule === 'relative')).toMatchObject({ value: 0.45, inRange: true })
    const ok = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C), { choices: { values: { 0: 'relative' } } })
    expect(ok.ok).toBe(true)
    expect(ok.after!.composition.nodes['c-node-mapper']!.params.find((x) => x.id === 'amount')!.base).toBeCloseTo(0.45, 12)
    const byHand = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C), { choices: { values: { 0: { value: 0.2 } } } })
    expect(byHand.after!.composition.nodes['c-node-mapper']!.params.find((x) => x.id === 'amount')!.base).toBe(0.2)
  })
  it('범위 안이지만 범위가 다르면(0~2) 쓸 수는 있되 "시연 1번이라 규칙을 몰라요"와 다른 뜻의 값을 함께 보여 줌', () => {
    const C = set(otherWork(A, 'c-'), 'c-node-mapper', 'amount', { min: 0, max: 2, base: 1 })
    const pv = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C))
    expect(pv.ok).toBe(true)
    expect(pv.issues.find((i) => i.kind === 'rule')!.text).toMatch(/규칙을 몰라요.*범위 안 같은 자리 1\.8/)
  })
  it('다른 작품에서 사람이 다시 함(0~2에서 1.8) → 시연 2번 모두 맞는 규칙 = 범위 안 같은 자리 → 새 판(다시 등록) → 0~10 작품에서 기본 9', () => {
    const C = set(otherWork(A, 'c-'), 'c-node-mapper', 'amount', { min: 0, max: 2, base: 1 })
    const again = skillFromOps('again', [tx([{ type: 'param.set', args: { nodeId: 'c-node-mapper', paramId: 'amount', base: 1.8 } }])], C, 'tool')
    const add = demoFrom(s, again); if ('error' in add) throw new Error(add.error)
    const s2 = withGeneralize(s, mergeDemos(generalizeOf(s), add.values))
    expect(s2.revision).not.toBe(s.revision); expect(s2.state).toBe('draft') // 실행이 바뀌므로 다시 시험·등록
    expect(s2.previous![0]!.revision).toBe(s.revision)
    const j = judgeRule(valueRules(s2)[0]!)
    expect(j).toMatchObject({ status: 'supported', holding: ['relative'], pick: 'relative' })
    const reg = registerSkill(withEvidence(testSkill(s2, exampleBindings(s2)), [demo], { now: 2 }), 'user') as Skill
    expect(reg.state).toBe('registered') // 시연 작품 A에서도 재현(범위 안 같은 자리 = 0.9)
    const D = set(otherWork(A, 'd-'), 'd-node-mapper', 'amount', { min: 0, max: 10, base: 3 })
    expect(previewSkill(reg, { document: D, revision: 0 }, bindFirst(reg, D)).values[0]!.value).toBeCloseTo(9, 12)
    // 모양이 다른 기록은 시연으로 못 더함
    expect(demoFrom(s, skillFromOps('x', [tx([{ type: 'param.set', args: { nodeId: 'c-node-mapper', paramId: 'offset', base: 0.1 } }])], C, 'tool'))).toHaveProperty('error')
  })
  it('시연마다 어느 규칙도 안 맞으면 "규칙 없음" — 지어내지 않고 값을 정하라고 말함', () => {
    const C = set(otherWork(A, 'c-'), 'c-node-mapper', 'amount', { min: 0, max: 2, base: 1 })
    const again = skillFromOps('again', [tx([{ type: 'param.set', args: { nodeId: 'c-node-mapper', paramId: 'amount', base: 0.1 } }])], C, 'tool')
    const add = demoFrom(s, again); if ('error' in add) throw new Error(add.error)
    const s3 = withGeneralize(s, mergeDemos(generalizeOf(s), add.values))
    expect(judgeRule(valueRules(s3)[0]!).status).toBe('none')
    expect(skillCard(s3).rules[0]!.text).toMatch(/규칙을 못 찾음/)
  })
})

// ---------------------------------------------------------------- 다른 노드 ID·연결 ID·포트
describe('다른 노드 ID·연결 ID·포트: 끊은 연결은 끝점으로 · 포트가 없으면 이유', () => {
  const B = simExampleProject()
  const ops: Op[] = [
    { type: 'node.add', args: { node: { ...exprNode('node-made', 'x * x'), label: '제곱' }, position: { x: 100, y: 100 } } },
    { type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } },
    { type: 'edge.connect', args: { edge: { id: 'e-made-in', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: 'node-made', portId: 'in' } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-made-out', source: { nodeId: 'node-made', portId: 'out' }, target: { nodeId: FM_NODE, portId: 'mod' } } } },
  ]
  const s = save('정렬도 제곱 → 소리', [tx(ops)], B)
  it('기록: 끊은 연결 = 역할·포트 끝점(연결 ID 아님) · 재현 EXACT(새 식 노드 출력·역할 포트 같은 계산)', () => {
    expect(s.edgeRefs!['edge-sim-fm']).toEqual({ source: { nodeId: '$1', portId: 'coherence' }, target: { nodeId: '$2', portId: 'mod' } })
    expect(s.evidence!.reproduction).toMatchObject({ grade: 'EXACT' })
    expect(s.evidence!.reproduction!.probes).toBeGreaterThanOrEqual(3)
  })
  it('노드·연결 ID가 모두 다른 작품: 같은 연결을 끝점으로 찾아 끊고 새 식이 소리 mod로 · 실행 취소 한 칸', () => {
    const C = otherWork(B, 'c-'), C0 = serializeProject(C)
    const pv = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C))
    expect(pv.ok).toBe(true)
    expect(pv.ops.find((o) => o.type === 'edge.disconnect')).toMatchObject({ args: { edgeId: 'c-edge-sim-fm' } })
    const store = createDocumentStore(C), t = skillTransaction(pv, 'user')
    if ('error' in t) throw new Error(t.error)
    expect(store.dispatch(t).ok).toBe(true)
    const doc = store.getSnapshot().document
    expect(doc.composition.edges['c-edge-sim-fm']).toBeUndefined()
    const made = doc.composition.nodeOrder.find((id) => id.startsWith('node-made-'))!
    expect(Object.values(doc.composition.edges).some((e) => e.source.nodeId === made && e.target.nodeId === 'c-node-audio-fm')).toBe(true)
    // 소리 mod가 받는 값 = 정렬도²(같은 결과 바퀴로 잼)
    expect(pv.changes.find((c) => c.key.includes('Mod') || c.key.includes('mod'))!.maxAbs).toBeGreaterThan(0)
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(C0)
  })
  it('끊을 연결이 없는 작품(정렬도가 소리에 안 이어짐): 몰래 넘어가지 않고 이유', () => {
    const C = otherWork(B, 'c-'), D = apply(C, [{ type: 'edge.disconnect', args: { edgeId: 'c-edge-sim-fm' } }])
    const pv = previewSkill(s, { document: D, revision: 0 }, bindFirst(s, D))
    expect(pv.ok).toBe(false); expect(pv.issues[0]!.text).toMatch(/끊을 연결이 이 작품에 없음: \$1\.coherence → \$2\.mod/)
  })
  it('같은 종류인데 필요한 포트가 없는 노드: 역할 후보에서 빠지고 직접 고르면 이유', () => {
    const C = createSeedProject() // Particle Motion(Mock)에는 coherence 포트가 없음
    expect(roleCandidates(s, C)['$1']).toEqual([])
    const pv = previewSkill(s, { document: C, revision: 0 }, { $1: 'node-particle-motion', $2: 'node-audio-fm' })
    expect(pv.issues[0]!.text).toMatch(/coherence 포트가 없음/)
  })
  it('재현이 시연과 다르면(도구 명령이 기록과 어긋남) DIVERGED → 등록 못 함', () => {
    const bad = { ...s, ops: s.ops.map((o) => (o.type === 'node.add' ? { ...o, args: { ...o.args, node: { ...o.args.node, code: { lang: 'expr' as const, source: 'x' } } } } : o)) }
    const r = reproduce(bad, [tx(ops)])
    expect(r.grade).toBe('DIVERGED'); expect(r.maxAbs).toBeGreaterThan(0)
    expect(withEvidence({ ...bad, state: 'tested' }, [tx(ops)]).state).toBe('draft')
  })
})

// ---------------------------------------------------------------- 판 고정 · 도구 갱신 · AI
describe('작품에 고정된 판 · 옛 작품 뒤 도구 갱신 · AI 무단 교체 금지', () => {
  const A = createSeedProject()
  const ops: Op[] = [{ type: 'node.add', args: { node: exprNode('node-made', 'x * 2'), position: { x: 0, y: 0 } } }, { type: 'edge.connect', args: { edge: { id: 'e1', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'node-made', portId: 'in' } } } }, { type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.8 } }]
  const s = save('두 배', [tx(ops)], A)
  const C = otherWork(A, 'c-')
  const store = createDocumentStore(C)
  const t1 = skillTransaction(previewSkill(s, store.getCommittedState(), bindFirst(s, C)), 'user') as Transaction
  store.dispatch(t1)
  const oldWork = store.getSnapshot().document, oldText = serializeProject(oldWork)
  it('쓴 노드에 skill:<도구>@<판> 태그 — 저장·다시 열어도 남음(기존 tags 칸, 저장 형식 그대로)', () => {
    const again = parseProject(oldText); if (!again.ok) throw new Error(again.error.message)
    expect(pinsIn(again.document).get(s.id)!.revisions).toEqual([s.revision])
    expect(pinStatus(again.document, s)).toMatchObject({ changed: false })
  })
  it('도구 값을 고쳐 새 판 → 옛 작품은 그대로 · "판이 바뀜"을 말함 · 다시 쓰면 고정한 옛 판(사람이 고르면 새 판)', () => {
    const edited = registerSkill(testSkill(editValue(s, 2, 0.3), exampleBindings(s)), 'user') as Skill
    expect(edited.revision).not.toBe(s.revision)
    expect(serializeProject(store.getSnapshot().document)).toBe(oldText) // 도구를 고쳐도 작품은 안 바뀜
    const st = pinStatus(oldWork, edited)
    expect(st).toMatchObject({ changed: true, pinned: [s.revision], available: [s.revision] }); expect(st.text).toMatch(/바뀜.*작품은 그대로/)
    expect(skillAt(edited, s.revision)!.ops).toEqual(s.ops)
    const pinned = previewSkill(edited, { document: oldWork, revision: 0 }, bindFirst(edited, oldWork))
    expect(pinned.revision).toBe(s.revision); expect(pinned.values[0]!.value).toBe(0.8)
    const latest = previewSkill(edited, { document: oldWork, revision: 0 }, bindFirst(edited, oldWork), { choices: { useLatest: true } })
    expect(latest.revision).toBe(edited.revision); expect(latest.values[0]!.value).toBe(0.3)
    // 옛 판을 손으로 고친 파일이면 그 판을 쓰지 않음(지문이 안 맞음)
    const tampered = { ...edited, previous: [{ ...edited.previous![0]!, ops: [] }] }
    expect(skillAt(tampered, s.revision)).toBeNull()
  })
  it('AI가 고친 판: 원래 도구·판·옛 작품 그대로 · 별도 초안(proposedFor) · AI는 등록·작품에 쓰기 못 함', () => {
    const ai = proposeRevision(s, s.ops.slice(0, 2), 'ai', 5)
    expect(ai.id).not.toBe(s.id); expect(ai).toMatchObject({ origin: 'ai', proposedFor: s.id, state: 'draft' })
    expect(s.state).toBe('registered'); expect(revisionOk(s)).toBe(true)
    expect(registerSkill(testSkill(ai, exampleBindings(ai)), 'ai')).toHaveProperty('error')
    expect(skillTransaction(previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C)), 'ai')).toHaveProperty('error')
    expect(proposeRevision(s, s.ops.slice(0, 2), 'user').id).toBe(s.id) // 사람이 고치면 같은 도구의 새 판
  })
  it('라이브러리 저장 → 다시 읽기: 증거·옛 판·일반화 칸이 남고 판 지문이 맞음 · 옛 도구(PK-17 칸 없음) 지문도 그대로', () => {
    const lib = readLibrary({ getItem: () => null })
    let stored = ''
    const st = { getItem: () => stored, setItem: (_k: string, v: string) => { stored = v } }
    writeLibrary(st as unknown as Storage, { ...lib, skills: [recordTrial(s, { work: 'w', workName: 'W', at: 1, revision: s.revision, flags: [], changed: [] })] })
    const back = readLibrary(st as unknown as Storage).skills![0]!
    expect(back.state).toBe('registered'); expect(back.evidence!.trials).toHaveLength(1); expect(back.evidence!.reproduction!.grade).toBe('EXACT')
    const old = skillFromOps('옛', [tx([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.4 } }])], A, 'tool')
    expect(old.edgeRefs).toBeUndefined(); expect(revisionOk(old)).toBe(true)
  })
})

// ---------------------------------------------------------------- 외부 프로그램 없음
describe('외부 프로그램이 필요한 도구: 없으면 막음(조용히 0 금지) · 사람이 "없이 더하기"', () => {
  const A = createSeedProject()
  const td: GraphNode = { id: 'node-td', kind: 'external', label: 'TD chan1', mock: false, external: { program: 'td', path: '/project1/noise1', chan: 'chan1' }, params: [], ports: [{ id: 'out', label: 'chan1', direction: 'out', domain: 'control' }] }
  const ops: Op[] = [{ type: 'node.add', args: { node: td, position: { x: 0, y: 0 } } }, { type: 'edge.connect', args: { edge: { id: 'e1', source: { nodeId: 'node-td', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } }, replace: true } }]
  const s = save('TD 채널 → 소리', [tx(ops)], A)
  const C = otherWork(A, 'c-')
  it('TD가 안 붙음 → 막고 이유 · 붙어 있으면 됨 · "없이 더하기"면 표시와 함께 됨', () => {
    const no = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C), { external: { td: 'not-connected' } })
    expect(no.ok).toBe(false); expect(no.issues.find((i) => i.kind === 'external')!.text).toMatch(/TouchDesigner이\(가\) 붙어 있지 않아요.*0으로 지어내지 않음/)
    expect(previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C)).ok).toBe(false) // 모르면 막음
    expect(previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C), { external: { td: 'connected' } }).ok).toBe(true)
    const anyway = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C), { external: { td: 'not-connected' }, choices: { allowMissingExternal: true } })
    expect(anyway.ok).toBe(true); expect(anyway.issues.find((i) => i.kind === 'external')).toMatchObject({ blocking: false })
  })
})

// ---------------------------------------------------------------- 들여온 원리(PK-16)
describe('들여온 원리(PK-16) 도구: 원리 기록의 근거 등급을 그대로 옮기고 원리 기록에 도구 판을 이음', () => {
  const rec: KnowledgeRecord = recordOf({ id: 'p-growth', app: 'blender', kind: 'gn-chain', claim: '성장 = min(frame×Speed, 1)', where: { tree: 'Growth' }, expr: 'min((1 + t * 24) * 0.02, 1)', translation: 'exact', notes: [], inputs: [], grade: 'SOURCE_VERIFIED', alternatives: ['Bird 키프레임(같이 움직임 — 원인 아님)'] }, { app: 'blender', appVersion: '4.2', adapter: 'pk16', file: 'vine.blend', sha256: null }, 1)
  const A = createSeedProject()
  const t = applyPrinciple(rec, { nodeId: 'node-growth', connectTo: { nodeId: 'node-audio-fm', portId: 'motion' } }) as Transaction
  const s = save('성장 법칙 → 소리', [t], A, [rec])
  it('카드: 원리 근거 = SOURCE_VERIFIED+RECONSTRUCTED(기록 그대로, 올리지 않음) · 만드는 것 = 식 노드(사람이 고침) · 재현 EXACT', () => {
    const card = skillCard(s)
    expect(card.verified.find((v) => v.what.startsWith('원리'))).toMatchObject({ grade: 'SOURCE_VERIFIED+RECONSTRUCTED' })
    expect(card.makes.nodes[0]).toMatchObject({ what: 'principle', expr: 'min((1 + t * 24) * 0.02, 1)' })
    expect(card.inputs[0]).toMatchObject({ kind: 'audio', ports: [expect.objectContaining({ id: 'motion', direction: 'in' })] })
    expect(s.evidence!.reproduction!.grade).toBe('EXACT')
    expect(linkPrinciples([rec], s)[0]!.linkedSkillRevisions).toEqual([`${s.id}@${s.revision}`])
  })
  it('요청 PK-17 (3) "코드로": "이 파일의 원리"에서 넣은 기록이 라이브러리 원리 칸에 남고(화면 칸 없음) 다시 켜도 읽혀 카드 등급 = 기록 그대로 · 같은 원리는 하나(도구 판 링크 합침) · 망가진 기록은 버리고 알림', () => {
    let stored = ''
    const st = { getItem: () => stored, setItem: (_k: string, v: string) => { stored = v } } as unknown as Storage
    const lib1 = addPrinciple(readLibrary({ getItem: () => null }), rec)
    expect(lib1.externals).toEqual([]) // 빈 외부 조각을 만들지 않음 — 라이브러리 화면 그대로
    writeLibrary(st, lib1)
    const back = readLibrary(st)
    expect(back.principles).toEqual([rec])
    const sk = withEvidence(testSkill(skillFromOps('성장', [t], A, 'tool'), exampleBindings(skillFromOps('성장', [t], A, 'tool'))), [t], { records: back.principles })
    expect(skillCard(sk).verified.find((v) => v.what.startsWith('원리'))).toMatchObject({ grade: 'SOURCE_VERIFIED+RECONSTRUCTED' })
    const linked = linkPrinciples(back.principles!, sk)[0]!
    const twice = addPrinciple(addPrinciple(back, linked), rec) // 같은 원리를 다시 넣어도 하나 · 이어 둔 도구 판은 남음
    expect(twice.principles).toHaveLength(1)
    expect(twice.principles![0]!.linkedSkillRevisions).toEqual([`${sk.id}@${sk.revision}`])
    stored = JSON.stringify({ ...JSON.parse(stored), principles: [rec, { principleId: 'bad' }] })
    const checked = readLibraryChecked({ getItem: () => stored })
    expect(checked.state.principles).toEqual([rec])
    expect(checked.problem).toMatchObject({ dropped: 1, broken: false })
  })
  it('원리 기록이 없으면 등급을 지어내지 않음', () => {
    const d = skillFromOps('x', [t], A, 'tool')
    const e = withEvidence(testSkill(d, exampleBindings(d)), [t])
    expect(skillCard(e).verified.find((v) => v.what.startsWith('원리'))!.grade).toBe('등급 모름')
  })
})

// ---------------------------------------------------------------- 들여온 원리(PK-15 .maxpat — 같은 기록 모양)
describe('들여온 원리(PK-15 .maxpat): Max 패치에서 옮긴 규칙을 도구로 — 같은 KnowledgeRecord 모양 그대로', () => {
  const a = (() => { const r = intakeMaxpat(MAX_A, 'A-irregular.maxpat', { 'voice.maxpat': MAX_VOICE }); if (!r.ok) throw new Error(r.error); return r.analysis })()
  const rule = (() => { const r = ruleFromMaxpat(a, '/obj-14', 'exact'); if ('error' in r) throw new Error(r.error); return r })()
  const f = tearMaxpat(a, '/', ['/obj-11', '/obj-12', '/obj-13'], '/obj-14', { id: 'frag-max', now: 1 })
  const rec = maxpatKnowledge(a, f, rule, null, 2) as unknown as KnowledgeRecord
  const A = createSeedProject()
  const ops = transplantRuleOps(rule, { id: 'node-max-pitch', from: { nodeId: 'node-sensor-noise', portId: 'out' }, to: { nodeId: 'node-audio-fm', portId: 'motion' } })
  const tx = (o: Op[]): Transaction => ({ id: 'max-in', label: 'Max에서 옮김', origin: 'user', ops: o })
  it('옮긴 식 노드가 원리 표시(principle:<id>)를 달면 카드 원리 줄 = Max 기록의 등급 그대로 · 출처 max 파일 · 기록에 도구@판 · 다른 작품 C에서도 같은 식', () => {
    // 요청 PK-17-skill (5) 반영: transplantRuleOps가 principleId 인자로 원리 표시를 직접 단다
    const tagged = transplantRuleOps(rule, { id: 'node-max-pitch', from: { nodeId: 'node-sensor-noise', portId: 'out' }, to: { nodeId: 'node-audio-fm', portId: 'motion' }, principleId: rec.principleId })
    expect((tagged[0] as { args: { node: { tags: string[] } } }).args.node.tags).toEqual(['from-maxpat', 'structure', `principle:${rec.principleId}`])
    const sk = save('Max 소리 높이 규칙 → 소리', [tx(tagged)], A, [rec])
    const line = skillCard(sk).verified.find((v) => v.what.startsWith('원리'))!
    expect(line.grade).toBe([...new Set(rec.evidence.map((e) => e.grade))].join('+'))
    expect(line.grade).not.toMatch(/EXPERIMENT_SUPPORTED/) // 사본 실험 꺼 둠(PK16-Q3) — 도구가 올리지 않음
    expect(line.detail).toMatch(/max A-irregular\.maxpat/)
    expect(linkPrinciples([rec], sk)[0]!.linkedSkillRevisions).toEqual([`${sk.id}@${sk.revision}`])
    const C = otherWork(createSeedProject(), 'c-')
    const pv = previewSkill(sk, { document: C, revision: 0 }, bindFirst(sk, C), { measure: false })
    expect(pv.ok).toBe(true)
    const made = pv.after!.composition.nodes[pv.ops.find((o) => o.type === 'node.add')!.args.node.id as string]!
    expect(made.code).toEqual({ lang: 'expr', source: rule.source }) // 사람이 고칠 보통 식 노드 그대로
  })
  it('표시가 없으면(지금 PK-15 길 그대로) 원리 줄을 만들지 않음 — 등급을 지어내지 않음', () => {
    const sk = save('표시 없음', [tx(ops)], A, [rec])
    expect(skillCard(sk).verified.some((v) => v.what.startsWith('원리'))).toBe(false)
  })
})

// ---------------------------------------------------------------- 종료 조건: 조각 재조립 방법 → B·C
describe('종료 조건: A에서 뜯은 조각을 B에 붙인 방법을 도구로 → C에 다시 쓰기 · 실제 받는 값 · 원본 보전', () => {
  const A = firstArtworkProject(), A0 = serializeProject(A)
  const book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
  let tt = 0
  for (let k = 0; k < 240; k++) { const dt = 1 / 60 + (((k * 7919) % 13) - 6) * 0.0007; tt += dt; book.step(A, tt, dt); book.lastT = tt }
  const r0 = rulesFor(A, { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] })
  const frag = cutFragment(A, r0.producers, r0.ruleNodes, [], { cutOut: [SIM, 'node-sensor-noise', 'node-mapper', 'node-osc-beat'], carry: [] }, 0)
  const torn = tearTrajectory(book, A, frag, { seconds: 2 })!
  const part: PortPart = { ruleJson: frag.ruleJson, closure: torn.closure, trajectory: torn.trajectory }
  const B = otherWork(simExampleProject(), 'b-'), B0 = serializeProject(B)
  const plan = planPort(part, B)
  const sk = `${FORM}.push`, ok = `${FORM}.energy`, mapper = { nodeId: 'b-node-mapper', portId: 'out' }, mod = { nodeId: 'b-node-audio-fm', portId: 'mod' }
  const maps = { [sk]: mappingFor(plan, sk, mapper)!, [ok]: mappingFor(plan, ok, mod)! }
  const asm = buildAssembly(B, part.ruleJson, {}, part.closure!, { sockets: { [sk]: mapper }, outlets: { [ok]: mod }, maps, lineage: plan.lineage }, 'b1', [])
  const assembled = tx(asm.ops, '조각 붙이고 잇기')
  const s = save('표면 이식(바람 → push · energy → 소리)', [assembled], B)
  const libCopy = JSON.stringify(s)
  // C: 처음 예제(Mapper → 소리 · 입자 Mock)의 ID를 모두 바꾸고 Mapper Amount를 0.3으로(바람 범위가 B와 다름)
  const C = set(otherWork(createSeedProject(), 'c-'), 'c-node-mapper', 'amount', { base: 0.3 }), C0 = serializeProject(C)

  it('B에서: 붙이고 이은 방법이 도구로 — 받는 것(Mapper.out · Audio.mod, 시연 범위) · 만드는 것(조각·범위 바꾸기·잘린 입력) · 재현 EXACT · 출처', () => {
    expect(maps[sk]!.mode).toBe('range'); expect(maps[ok]!.mode).toBe('range')
    expect(s.roles.map((r) => [r.kind, r.ports.join()])).toEqual([['mapper', 'out'], ['audio', 'mod']])
    const card = skillCard(s)
    expect(card.inputs[0]!.ports[0]!.observed!.n).toBeGreaterThan(30)
    expect(card.makes.nodes.filter((n) => n.what === 'mapping')).toHaveLength(2)
    expect(card.makes.nodes.some((n) => n.what === 'fragment')).toBe(true)
    expect(card.verified.find((v) => v.what.startsWith('시연 재현'))!.grade).toBe('EXACT')
    expect(card.verified.some((v) => v.what === '조각 출처')).toBe(true)
    expect(card.limits.join()).toMatch(/라이브러리의 그 조각 항목에서 찾음/)
  })
  it('C에서: 역할을 모양으로 찾고 · 범위 바꾸기를 C 쪽 범위로 다시 맞춤(MAP-02) · 쓰면 C의 소리 mod가 C에서 받던 범위 안에서 움직임 · 실행 취소 한 칸', () => {
    const b = bindFirst(s, C)
    expect(b).toEqual({ $1: 'c-node-mapper', $2: 'c-node-audio-fm' })
    const pv = previewSkill(s, { document: C, revision: 0 }, b)
    expect(pv.ok).toBe(true)
    expect(pv.maps).toHaveLength(2)
    for (const m of pv.maps) { expect(m.mode).toBe('refit'); expect(m.why).toMatch(/다시 맞춤\(MAP-02\)/); expect(parseLinear(m.source)).not.toBeNull() }
    const store = createDocumentStore(C), t = skillTransaction(pv, 'user')
    if ('error' in t) throw new Error(t.error)
    expect(store.dispatch(t).ok).toBe(true)
    const after = store.getSnapshot().document
    // 실제 결과: C의 소리 mod가 받는 값 — C에서 원래 받던 범위(Mapper 0.3배 바람)로 다시 맞춘 범위 안, 그 범위 대부분을 씀
    const grid = { t: Array.from({ length: 60 }, (_, i) => (i + 1) / 30), dt: Array.from({ length: 60 }, () => 1 / 30) }
    const before = runProject(C, grid, { probes: [{ key: 'm', nodeId: 'c-node-audio-fm', portId: 'mod', direction: 'in' }] }).probes[0]!.filter((v): v is number => v !== null)
    const got = runProject(after, grid, { probes: [{ key: 'm', nodeId: 'c-node-audio-fm', portId: 'mod', direction: 'in' }] }).probes[0]!.filter((v): v is number => v !== null)
    const outMap = pv.maps.find((m) => m.target && m.label.includes('→ Audio'))!
    expect(outMap.target!.min).toBeCloseTo(Math.min(...before), 9); expect(outMap.target!.max).toBeCloseTo(Math.max(...before), 9)
    expect(Math.max(...got) - Math.min(...got)).toBeGreaterThan(0)
    expect(got.join()).not.toBe(before.join()) // 소리 mod가 받는 값이 정말 바뀜(표면 energy를 따라)
    // 붙인 노드는 보통 노드 — 사람이 식·값을 직접 고칠 수 있음(같은 명령 길)
    const mid = after.composition.nodeOrder.find((id) => after.composition.nodes[id]!.tags?.includes('port-mapping'))!
    expect(apply(after, [{ type: 'node.code.set', args: { nodeId: mid, source: linearSource({ a: 0, k: 1, b: 0 }) } }]).composition.nodes[mid]!.code!.source).toBe('(x - 0) * 1 + 0')
    expect(after.composition.nodes[mid]!.tags!.some((x) => x.startsWith(SKILL_TAG))).toBe(true)
    store.undo(); expect(serializeProject(store.getSnapshot().document)).toBe(C0)
    // 원본 보전: A·B·라이브러리 도구 그대로
    expect(serializeProject(A)).toBe(A0); expect(serializeProject(B)).toBe(B0); expect(JSON.stringify(s)).toBe(libCopy)
    // 다른 작품 시험 기록(판 그대로)
    const tr = recordTrial(s, trialOf(pv, C, 9))
    expect(tr.revision).toBe(s.revision); expect(skillCard(tr).verified.find((v) => v.what === '다른 작품에서 쓰기')!.grade).toBe('1번')
  })
  it('화면 길 그대로: 실행 취소 기록의 펼친 명령(바꿔 잇기 = 끊기 + 잇기)에서 저장해도 B의 원래 연결(입자 정렬도)을 역할로 만들지 않음 → 입자가 없는 C에 씀', () => {
    const store = createDocumentStore(B)
    expect(store.dispatch(assembled).ok).toBe(true)
    const entry = store.getHistory().past.at(-1)!
    expect(entry.ops.some((o) => o.type === 'edge.disconnect')).toBe(true) // 펼친 기록에는 끊기가 있음
    const h = save('기록에서', [{ id: entry.transactionId, label: entry.label, origin: entry.origin, ops: [...entry.ops] }], entry.beforeDocument)
    expect(h.roles.map((r) => r.kind)).toEqual(['mapper', 'audio'])
    expect(h.edgeRefs).toBeUndefined()
    expect(h.evidence!.reproduction!.grade).toBe('EXACT')
    const pv = previewSkill(h, { document: C, revision: 0 }, bindFirst(h, C), { measure: false })
    expect(pv.ok).toBe(true)
    // 노드 빼기의 펼친 끊기도 빼기에 맡김
    const st2 = createDocumentStore(C); st2.dispatch(tx([{ type: 'node.remove', args: { nodeId: 'c-node-particle-motion' } }]))
    const e2 = st2.getHistory().past.at(-1)!
    const rm = skillFromOps('빼기', [{ id: 'r', label: 'r', origin: 'user', ops: [...e2.ops] }], e2.beforeDocument, 'tool')
    expect(rm.ops.map((o) => o.type)).toEqual(['node.remove']); expect(rm.edgeRefs).toBeUndefined()
  })
  it('STATE-DEFAULT-01: 붙인 조각은 라이브러리의 그 조각 항목에서 뜯은 순간 상태로 시작(도구에 복사 안 함) · 사람이 "처음부터"를 고르면 그대로 · 항목이 없으면 처음부터 + 이유', () => {
    expect(PORT_STATE_DEFAULT).toBe('captured')
    const item = { id: 'lib-1', name: '표면', object: { ruleJson: part.ruleJson, closure: torn.closure, trajectory: torn.trajectory, ruleNodeIds: [], includedIds: [], particles: [], shapes: [], path: [] } } as unknown as LibraryItem
    const b = bindFirst(s, C)
    const pv = previewSkill(s, { document: C, revision: 0 }, b, { measure: false, library: [item] })
    const form = pv.states.find((x) => x.label.includes('3D 형태'))!
    expect(form).toMatchObject({ from: 'captured', chosen: 'captured' })
    const rec = pv.stateFor.get(form.nodeId) as { rounding: number; nodeId: string }
    expect(rec.rounding).toBe(0); expect(rec.nodeId).toBe(FORM) // 원래 노드의 반올림 없는 기록(궤적 end)
    expect(JSON.stringify(s)).not.toContain('"scalars"') // 도구는 상태 데이터를 갖지 않음
    // App이 조각 붙이기와 같은 길(simLive.pendingState + applyState)로 넣으면 결과 바퀴에서 실제로 그 상태가 들어감(모양이 맞아 거절되지 않음)
    const book = new SimLive()
    for (const [id, snap] of pv.stateFor) book.pendingState.set(id, { snap, apply: applyState as never })
    for (let k = 1; k <= 3 && book.pendingState.size; k++) book.step(pv.after!, k / 60, 1 / 60)
    expect(book.stateResults).toEqual([{ nodeId: form.nodeId, ok: true }])
    const fresh = previewSkill(s, { document: C, revision: 0 }, b, { measure: false, library: [item], choices: { state: { [form.key]: 'fresh' } } })
    expect(fresh.stateFor.size).toBe(0); expect(fresh.states[0]!.why).toMatch(/사람이 고름/)
    const none = previewSkill(s, { document: C, revision: 0 }, b, { measure: false })
    expect(none.states[0]).toMatchObject({ from: 'fresh' }); expect(none.issues.some((i) => /라이브러리 항목을 못 찾아 처음부터/.test(i.text))).toBe(true)
  })
  it('PK-14 개입 실험 결과를 "어디까지 확인됐나"에 — 등급은 실험 그대로(판 그대로)', () => {
    const report = { target: { label: '표면 energy', key: FORM, nodeId: FORM }, baseline: { reproduced: true, deterministic: true, why: [] }, candidates: [
      { id: 'c1', kind: 'node', nodeId: FORM, label: '3D 형태 tension', evidence: 'EXPERIMENT_SUPPORTED', verdict: 'contributes', why: '빼 보면 바뀜', controls: [{ nodeId: FORM, paramId: 'tension', label: 'tension', base: 2.5, tried: [2.4, 2.6], slope: 0.12, shape: 'linear' }] },
      { id: 'c2', kind: 'node', nodeId: 'node-elsewhere', label: '상관없는 것', evidence: 'HYPOTHESIS', verdict: 'untested', why: '', controls: [] },
      { id: 'law:node-elsewhere', kind: 'law', nodeId: 'node-elsewhere', label: '상관없는 노드 — 자기 법칙(값)', evidence: 'EXPERIMENT_SUPPORTED', verdict: 'contributes', why: '', controls: [] },
    ] } as unknown as CausalReport
    const x = withExperiments(s, report, 5)
    expect(x.revision).toBe(s.revision)
    const v = skillCard(x).verified.find((r) => r.what.startsWith('개입 실험'))!
    expect(v.grade).toBe('EXPERIMENT_SUPPORTED'); expect(v.detail).toMatch(/기울기 tension 0\.120/)
    expect(skillCard(x).verified.filter((r) => r.what.startsWith('개입 실험'))).toHaveLength(1)
  })
  it('"그대로"를 고르면 B의 범위 숫자 그대로(사람의 선택) — 다시 맞춤과 다른 식', () => {
    const b = bindFirst(s, C)
    const re = previewSkill(s, { document: C, revision: 0 }, b, { measure: false })
    const lit = previewSkill(s, { document: C, revision: 0 }, b, { measure: false, choices: { maps: Object.fromEntries(re.maps.map((m) => [m.index, 'literal' as const])) } })
    expect(lit.maps.map((m) => m.source)).toEqual(mapCodes(s))
    expect(lit.maps.map((m) => m.source)).not.toEqual(re.maps.map((m) => m.source))
  })
  it('B 자기 자신에 다시 쓰면 범위가 같아 그대로(시연과 같은 식)', () => {
    const pv = previewSkill(s, { document: B, revision: 0 }, exampleBindings(s), { measure: false })
    expect(pv.maps.map((m) => m.source)).toEqual(mapCodes(s))
  })
})
const mapCodes = (s: Skill) => s.ops.flatMap((o) => (o.type === 'node.add' && o.args.node.tags?.includes('port-mapping') ? [o.args.node.code!.source] : []))

// ---------------------------------------------------------------- PK-11 부분 채택 묶음 → 도구
describe('PK-11 부분 채택한 항목 묶음(노드 더함·연결 뺌/더함)을 그대로 도구로 → 다른 작품', () => {
  it('버전에서 고른 항목 = proposalFromPicks 명령 → 도구 · 뺀 연결은 끝점으로 · ID가 다른 작품에 씀 · 재현 EXACT', () => {
    const original = createDocumentStore(simExampleProject()), experiment = forkExperiment(original)
    const v: Version = { id: 'v1', name: '버전', experiment, startT: 0, sourceId: null, parentId: null }
    const r = experiment.store.dispatch(tx([
      { type: 'node.add', args: { node: exprNode('node-shape', 'x * 0.5'), position: { x: 1, y: 1 } } },
      { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-sim' } },
      { type: 'edge.connect', args: { edge: { id: 'e-m-shape', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'node-shape', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-shape-sim', source: { nodeId: 'node-shape', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } },
    ]))
    expect(r.ok).toBe(true)
    const picks = objectDiff(v, [SIM])
    const d = skillFromPicks('바람 반으로', v, picks, original.getCommittedState())
    if ('error' in d) throw new Error(d.error)
    const s = registerSkill(withEvidence(testSkill(d, exampleBindings(d)), [{ id: 'p', label: 'p', origin: 'user', ops: proposalOps(v, picks, original.getCommittedState()) }]), 'user') as Skill
    expect(s.state).toBe('registered'); expect(s.evidence!.reproduction!.grade).toBe('EXACT')
    const C = otherWork(simExampleProject(), 'c-')
    const pv = previewSkill(s, { document: C, revision: 0 }, bindFirst(s, C), { measure: false })
    expect(pv.ok).toBe(true)
    expect(pv.after!.composition.edges['c-edge-mapper-sim']).toBeUndefined()
    const shape = pv.after!.composition.nodeOrder.find((id) => id.startsWith('node-shape-'))!
    expect(Object.values(pv.after!.composition.edges).some((e) => e.source.nodeId === shape && e.target.nodeId === 'c-node-particles-sim')).toBe(true)
  })
})
const proposalOps = (v: Version, picks: Parameters<typeof proposalFromPicks>[1], on: Parameters<typeof proposalFromPicks>[3]) => { const r = proposalFromPicks(v, picks, 'x', on); if (!r.ok) throw new Error(r.error.message); return [...r.proposal.transaction.ops] }
