/**
 * PK-11 분기·부분 채택·충실도(E1 unit — 결과 화면과 같은 SimLive.step·같은 식 소리 계산).
 * 스펙 §20 PK-11 시험: 같은 초기 조건/다른 seed · 비결정 라이브(바깥 입력) · Live/MIDI 기록 끊김 · 충돌하는 식 양쪽 수정 · 다른 parent·child 버전의 부분 선택 ·
 * 예술적 후보 순위 강제 없음. 종료 조건: B의 일부만 A에 채택 후 PCM + 상태(그림의 원천) + 출력이 원하는 것만 바뀌었는지.
 */
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { applyProposal, forkExperiment, serializeProject } from '../model/session.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { objectDiff, proposalFromPicks, type Version } from './branch.ts'
import { adoptNeeds, adoptPlan, touchedBy } from './adopt-plan.ts'
import { compareAdoption } from './adopt-compare.ts'
import { adoptedDoc, measureContribution, segmentPick } from './adopt-apply.ts'
import { StateShelf, stateFingerprints } from './adopt-state.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { oscNode } from './oscillators.ts'
import { exprVoiceNode, EXPR_VOICE_PORT } from './expr-voice.ts'
import { exprNode } from './templates.ts'
import { midiInputNode } from './midi-input.ts'
import { SimLive } from './sim-live.ts'
import { TrajectoryRecorder, captureState } from './trajectory.ts'
import { recordingAt } from './recording.ts'

let n = 0
const tx = (ops: Op[]) => ({ id: `t${++n}`, label: 'test', origin: 'user' as const, ops })
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, tx(ops)); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const paramOf = (p: Project, node: string, id: string) => p.composition.nodes[node]!.params.find((x) => x.id === id)!.base

/** 예제(바람 → Mapper → 입자 → FM) + 결과와 상관없는 발진기(따로 돎) + 식 소리(입자 정렬도를 들음) */
function work(): Project {
  const osc = oscNode('node-osc-free'); osc.label = '따로 도는 발진기'
  return apply(simExampleProject(), [
    { type: 'node.add', args: { node: osc, position: { x: 0, y: 600 } } },
    { type: 'node.add', args: { node: exprVoiceNode('node-voice', 'sin(2 * pi * 220 * t + prev * x * 1.5)'), position: { x: 700, y: 400 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-sim-voice', source: { nodeId: SIM, portId: 'coherence' }, target: { nodeId: 'node-voice', portId: EXPR_VOICE_PORT } } } },
    { type: 'edge.connect', args: { edge: { id: 'e-voice-result', source: { nodeId: 'node-voice', portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } } } },
  ])
}
function setup(p0: Project = work(), opts: Partial<Version> = {}) {
  const original = createDocumentStore(p0)
  const experiment = forkExperiment(original)
  const v: Version = { id: 'v1', name: '버전', experiment, startT: 0, sourceId: null, parentId: null, ...opts }
  return { original, v, edit: (ops: Op[]) => { const r = experiment.store.dispatch(tx(ops)); if (!r.ok) throw new Error(r.error.message) }, editOriginal: (ops: Op[]) => { const r = original.dispatch(tx(ops)); if (!r.ok) throw new Error(r.error.message) } }
}
const now = (v: Version) => v.experiment.store.getCommittedState().document

describe('부분 채택 계획(3-way · 범위 · 필요한 것)', () => {
  it('식(코드)·이름도 나온다(전에는 말없이 빠짐) · 범위 밖(따로 도는 발진기)은 목록에 없고 센다', () => {
    const { v, edit, original } = setup()
    edit([
      { type: 'node.add', args: { node: exprNode('node-shape', 'x * 0.5'), position: { x: 1, y: 1 } } },
      { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-sim' } },
      { type: 'edge.connect', args: { edge: { id: 'e-m-shape', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'node-shape', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-shape-sim', source: { nodeId: 'node-shape', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } },
      { type: 'node.rename', args: { nodeId: 'node-mapper', label: '바람 세기' } },
      { type: 'param.set', args: { nodeId: 'node-osc-free', paramId: 'coupling', base: 0.9 } },
    ])
    const plan = adoptPlan(v, [SIM], [], original.getCommittedState().document) // 원래 = 갈라질 때 그대로라 3-way에서 충돌 없음
    expect(plan.items.map((i) => i.kind).sort()).toEqual(['edge-add', 'edge-add', 'edge-remove', 'node-add', 'rename'].sort())
    expect(plan.outside).toBe(1)
    // 갈라질 때 원래(옛 길) — objectDiff도 이름을 냄
    expect(objectDiff(v, [SIM]).some((i) => i.kind === 'rename')).toBe(true)
  })
  it('충돌(원래에서도 다르게 바뀐 값·식)은 표시하고 원래 값을 나란히 · 원래에서만 바뀐 것은 안 나옴', () => {
    const p = apply(work(), [{ type: 'node.add', args: { node: exprNode('node-law', 'x * 2'), position: { x: 2, y: 2 } } }, { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-sim' } },
      { type: 'edge.connect', args: { edge: { id: 'e-m-law', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'node-law', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-law-sim', source: { nodeId: 'node-law', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } }])
    const { v, original, edit, editOriginal } = setup(p)
    edit([{ type: 'node.code.set', args: { nodeId: 'node-law', source: 'x * 3' } }, { type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.15 } }])
    editOriginal([{ type: 'node.code.set', args: { nodeId: 'node-law', source: 'x * 0.25' } }, { type: 'param.set', args: { nodeId: SIM, paramId: 'noise', base: 0.1 } }])
    const plan = adoptPlan(v, [SIM], [], original.getCommittedState().document)
    const code = plan.items.find((i) => i.kind === 'code')!
    expect(code.conflict).toBe(true); expect(code.ours).toBe('x * 0.25')
    expect(plan.items.find((i) => i.kind === 'param')!.conflict).toBe(false)
    expect(plan.items.some((i) => i.key.includes('noise'))).toBe(false)
    // 충돌 식을 "버전 것으로" 가져오면 원래에 x * 3 · 실행 취소 한 번 = 원래 그대로
    const was = serializeProject(original.getCommittedState().document)
    const made = proposalFromPicks(v, [code], 'x', original.getCommittedState())
    expect(made.ok && applyProposal(original, made.proposal).status).toBe('applied')
    expect(original.getCommittedState().document.composition.nodes['node-law']!.code!.source).toBe('x * 3')
    original.undo()
    expect(serializeProject(original.getCommittedState().document)).toBe(was)
  })
  it('다른 parent·child 버전: 부모 버전에서 생긴 노드의 값을 자식 버전에서 고쳤다면, 원래에 없는 그 노드를 더하기 항목(필수)으로 낸다', () => {
    const { v: parent, edit } = setup()
    edit([{ type: 'node.add', args: { node: exprNode('node-new', 'x * 2'), position: { x: 5, y: 5 } } }, { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-sim' } },
      { type: 'edge.connect', args: { edge: { id: 'e-m-new', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'node-new', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e-new-sim', source: { nodeId: 'node-new', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } }])
    // 자식: 부모의 지금에서 갈라짐 → 식을 바꿈
    const childExp = forkExperiment(parent.experiment.store)
    const child: Version = { id: 'v2', name: '자식', experiment: childExp, startT: 0, sourceId: null, parentId: 'v1' }
    expect(childExp.store.dispatch(tx([{ type: 'node.code.set', args: { nodeId: 'node-new', source: 'x * 5' } }])).ok).toBe(true)
    const original = createDocumentStore(work())
    const ours = original.getCommittedState().document
    const plan = adoptPlan(child, [SIM], [], ours)
    const add = plan.items.find((i) => i.kind === 'node-add')!
    expect(add.note).toMatch(/원래 작품에 없는 노드/)
    const codeItem = plan.items.find((i) => i.kind === 'code')
    expect(codeItem).toBeUndefined() // 원래에 그 노드가 없으니 식 바뀜은 노드 더하기에 담김(버전 값 그대로)
    const edgeAdds = plan.items.filter((i) => i.kind === 'edge-add')
    expect(edgeAdds.length).toBe(2)
    // 연결만 고르면 필수(노드) · 노드만 고르면 "함께 오면 버전처럼"(연결)
    const needs = adoptNeeds(plan, new Set([edgeAdds[0]!.key]), ours)
    expect(needs.some((x) => x.hard && x.needs.key === add.key)).toBe(true)
    expect(adoptNeeds(plan, new Set([add.key]), ours).filter((x) => !x.hard).length).toBe(2)
    // 다 고르면 원래에 x * 5 노드 + 연결 · 실행 취소 1번
    const was = serializeProject(ours)
    const made = proposalFromPicks(child, plan.items, 'x', original.getCommittedState())
    expect(made.ok && applyProposal(original, made.proposal).status).toBe('applied')
    expect(original.getCommittedState().document.composition.nodes['node-new']!.code!.source).toBe('x * 5')
    original.undo()
    expect(serializeProject(original.getCommittedState().document)).toBe(was)
    // 버전·부모 버전은 그대로
    expect(now(parent).composition.nodes['node-new']!.code!.source).toBe('x * 2')
  })
  it('원래에 같은 ID 노드가 새로 생겼으면 막힘(지어서 섞지 않음) · 옛 길(갈라질 때 기준)은 그대로 동작', () => {
    const { v, original, edit, editOriginal } = setup()
    const a = { ...exprNode('node-x', 'x'), label: 'A' }, b = { ...exprNode('node-x', 'x * 9'), label: 'B' }
    edit([{ type: 'node.add', args: { node: a, position: { x: 0, y: 0 } } }, { type: 'edge.connect', args: { edge: { id: 'e-x', source: { nodeId: 'node-x', portId: 'out' }, target: { nodeId: SIM, portId: 'force' } } } }])
    editOriginal([{ type: 'node.add', args: { node: b, position: { x: 0, y: 0 } } }])
    const plan = adoptPlan(v, [SIM], [], original.getCommittedState().document)
    expect(plan.items.find((i) => i.kind === 'node-add')!.blocked).toBe(true)
    expect(proposalFromPicks(v, plan.items.filter((i) => i.kind === 'node-add'), 'x', original.getCommittedState()).ok).toBe(false)
  })
})

describe('채택 전후 비교 — 원하는 것만 바뀌었나(같은 시간축)', () => {
  const scene = () => {
    const s = setup()
    s.edit([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.15 } }, { type: 'param.set', args: { nodeId: 'node-osc-free', paramId: 'coupling', base: 0.95 } }])
    return s
  }
  it('같은 seed: Mapper 값만 채택 → 입자·식 소리는 버전처럼(PCM 샘플까지), 따로 도는 발진기는 채택 전과 같음(고르지 않은 것이 안 바뀜) · 원래 작품은 그대로', () => {
    const { v, original } = scene()
    const before = original.getCommittedState().document, was = serializeProject(before)
    const plan = adoptPlan(v, [SIM], [], before)
    expect(plan.items.map((i) => i.key)).toEqual(['p:node-mapper/amount'])
    const after = adoptedDoc(v, plan.items, original.getCommittedState())
    if (!after.ok) throw new Error(after.message)
    const c = compareAdoption({ before, after: after.document, version: now(v) }, 'same-seed', { touched: touchedBy(plan.items), seconds: 3 })
    const row = (k: string) => c.rows.find((r) => r.key === k)!
    expect(row(SIM).expected).toBe('change'); expect(row(SIM).verdict).toBe('like-version'); expect(row(SIM).worstVersion).toBe('EXACT')
    expect(row(SIM).vsBefore.some((s) => s.grade === 'DIVERGED')).toBe(true)
    expect(row('node-osc-free:order').expected).toBe('keep'); expect(row('node-osc-free:order').verdict).toBe('kept'); expect(row('node-osc-free:order').worstBefore).toBe('EXACT')
    expect(c.unexpected).toEqual([])
    const voice = c.audio.find((a) => a.voiceId === 'node-voice')!
    expect(voice.worstVersion).toBe('EXACT'); expect(voice.worstBefore).toBe('DIVERGED')
    expect(c.audio.find((a) => a.kind === 'fm')!.worstVersion).toBe('UNVERIFIED')
    expect(c.state.find((s) => s.nodeId === SIM)!.vsVersion).toBe('EXACT')
    expect(c.state.find((s) => s.nodeId === 'node-osc-free')!.vsBefore).toBe('EXACT')
    // 발진기 coupling도 버전에서 바뀌었지만 고르지 않음 → 그 상태는 버전과 다름(숨기지 않음)
    expect(c.state.find((s) => s.nodeId === 'node-osc-free')!.vsVersion).toBe('DIVERGED')
    expect(serializeProject(original.getCommittedState().document)).toBe(was)
    expect(JSON.stringify(c)).not.toMatch(/score|rank/i)
  })
  it('같은 초기 조건·다른 seed: seed를 채택하면 그 입자는 첫 바퀴부터 채택 전과 달라지고 버전과는 같음 · 순간 상태 비교는 "처음부터 다시 시작"을 말함', () => {
    const { v, original, edit } = setup()
    edit([{ type: 'param.set', args: { nodeId: SIM, paramId: 'seed', base: 77 } }])
    const before = original.getCommittedState().document, plan = adoptPlan(v, [SIM], [], before)
    const after = adoptedDoc(v, plan.items, original.getCommittedState()); if (!after.ok) throw new Error(after.message)
    const c = compareAdoption({ before, after: after.document, version: now(v) }, 'same-seed', { touched: touchedBy(plan.items), seconds: 2 })
    const r = c.rows.find((x) => x.key === SIM)!
    expect(r.vsBefore[0]!.grade).toBe('DIVERGED'); expect(r.vsBefore[0]!.from).toBe(0)
    expect(r.worstVersion).toBe('EXACT')
    // 결과 화면 기록에서 순간 상태: 채택 전 = 기록 상태 되살림 · 채택 뒤 = 열쇠가 달라 처음부터
    const book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
    let t = 0; for (let k = 0; k < 90; k++) { t += 1 / 60; book.step(before, t, 1 / 60); book.lastT = t }
    const s = compareAdoption({ before, after: after.document, version: now(v) }, 'snapshot', { touched: touchedBy(plan.items), recorder: rec })
    expect(s.rows).toEqual([])
    expect(s.state.find((x) => x.nodeId === SIM)!.vsBefore).toBe('DIVERGED')
    expect(s.state.find((x) => x.nodeId === SIM)!.why).toMatch(/열쇠 다름/)
    expect(s.start.some((x) => x.doc === 'after' && x.nodeId === SIM && x.result === 'failed')).toBe(true)
  })
  it('Live/MIDI 기록 끊김·비결정 라이브: "기록으로"는 받은 그대로 구동 · 끊긴 바퀴는 그 입력 아래 출력만 미검증(0으로 지어내 같다고 하지 않음) · 출발은 체크포인트', () => {
    const p = apply(work(), [
      { type: 'node.add', args: { node: midiInputNode('node-midi', { port: 'fake', channel: 1, cc: 7, source: 'fake' }), position: { x: 0, y: 0 } } },
      { type: 'edge.connect', args: { edge: { id: 'e-midi', source: { nodeId: 'node-midi', portId: 'value' }, target: { nodeId: 'node-osc-free', portId: 'coupling' } } } },
    ])
    const { v, original, edit } = setup(p)
    edit([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.15 } }])
    const before = original.getCommittedState().document
    const book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
    let t = 0, k = 0
    book.externalInput = (id) => (id === 'node-midi' ? (k > 150 && k < 180 ? undefined : 0.3 + 0.2 * Math.sin(k / 7)) : undefined)
    for (k = 0; k < 240; k++) { const dt = 1 / 60 + ((k % 5) - 2) * 0.0006; t += dt; book.step(before, t, dt); book.lastT = t }
    const plan = adoptPlan(v, [SIM], [], before)
    const after = adoptedDoc(v, plan.items, original.getCommittedState()); if (!after.ok) throw new Error(after.message)
    const c = compareAdoption({ before, after: after.document, version: now(v) }, 'recorded', { touched: touchedBy(plan.items), recorder: rec, seconds: 3 })
    expect(c.problems).toEqual([])
    expect(c.grid).toMatch(/결과 화면 기록/)
    expect(c.warnings.join()).toMatch(/체크포인트/)
    const osc = c.rows.find((r) => r.key === 'node-osc-free:order')!
    expect(osc.vsBefore.some((s) => s.grade === 'UNVERIFIED' && /기록 끊김/.test(s.why))).toBe(true)
    expect(osc.vsBefore.some((s) => s.grade === 'EXACT')).toBe(true)
    expect(osc.verdict).not.toBe('unexpected-change')
    const sim = c.rows.find((r) => r.key === SIM)!
    expect(sim.vsVersion.every((s) => s.grade === 'EXACT')).toBe(true) // MIDI와 상관없음 — 끊김이 퍼지지 않음
    expect(c.start.filter((s) => s.nodeId === SIM).every((s) => s.result !== 'failed')).toBe(true)
    // "채택 전"을 기록으로 다시 돌린 값 = 결과 화면이 그때 실제로 낸 값(비트까지) — 기록 구동이 실제 장면을 재현함
    const liveAt = new Map(rec.ticks.map((tk) => [tk.t, tk.live]))
    const replayed = c.rows.find((r) => r.key === 'node-osc-free:order')!
    const ts = rec.ticks.slice(-replayed.before.length).map((tk) => tk.t)
    ts.forEach((tt, i) => expect(replayed.before[i]).toBe(liveAt.get(tt)!.get('node-osc-free:order')))
    sim.before.forEach((x, i) => expect(x).toBe(liveAt.get(ts[i]!)!.get(SIM)))
    // 같은 seed(입력 0)와 기록 구동은 다르다 — 상태 있는 장면을 "처음부터·0 입력"과 같다고 하지 않음
    const z = compareAdoption({ before, after: after.document, version: now(v) }, 'same-seed', { touched: touchedBy(plan.items), seconds: 3 })
    expect(z.warnings.join()).toMatch(/바깥 입력.*0으로/)
    expect(z.rows.find((r) => r.key === SIM)!.after.slice(0, 5)).not.toEqual(sim.after.slice(0, 5))
    // 기록 없으면 "기록으로"라고 하지 않음
    expect(compareAdoption({ before, after: after.document, version: now(v) }, 'recorded', { touched: [], recorder: null }).problems.join()).toMatch(/기록이 없어요/)
    expect(compareAdoption({ before, after: after.document, version: now(v) }, 'live-observed', { touched: [] }).problems.join()).toMatch(/미검증/)
  })
  it('EQUIVALENT는 사람이 허용치를 정했을 때만 · 고르지 않은 의존 때문에 버전과 다르면 그 이유를 말함', () => {
    const { v, original, edit } = setup()
    edit([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.62 } }])
    const before = original.getCommittedState().document, plan = adoptPlan(v, [SIM], [], before)
    const c0 = compareAdoption({ before, after: before, version: now(v) }, 'same-seed', { touched: touchedBy(plan.items), seconds: 2 })
    expect(c0.rows.find((r) => r.key === SIM)!.vsVersion.some((s) => s.grade === 'EQUIVALENT')).toBe(false)
    const c1 = compareAdoption({ before, after: before, version: now(v) }, 'same-seed', { touched: touchedBy(plan.items), seconds: 2, equivalent: 0.5 })
    expect(c1.rows.find((r) => r.key === SIM)!.vsVersion.some((s) => s.grade === 'EQUIVALENT')).toBe(true)
    // after = before(아무것도 안 가져옴) → 바뀌기로 한 곳인데 그대로 → no-effect/not-like-version으로 missing
    expect(c0.missing.length).toBeGreaterThan(0)
  })
})

describe('기여 재기 · 궤적 구간 · 두 흐름 동등', () => {
  it('기여: 값 바꿈은 고른 입자 출력을 바꾸고, 이름 바꿈은 안 바꿈(순위·점수 없이 바뀜/그대로만)', () => {
    const { v, original, edit } = setup()
    edit([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.15 } }, { type: 'node.rename', args: { nodeId: 'node-mapper', label: '바람 세기' } }])
    const plan = adoptPlan(v, [SIM], [], original.getCommittedState().document)
    const c = measureContribution(v, plan, [SIM], original.getCommittedState(), 2)
    expect(c.find((x) => x.key.startsWith('p:'))!.effect).toBe('changes')
    expect(c.find((x) => x.key.startsWith('r:'))!.effect).toBe('same')
    expect(c.map((x) => x.key)).toEqual(plan.items.map((i) => i.key))
    expect(JSON.stringify(c)).not.toMatch(/score|rank/i)
  })
  it('궤적 구간: 버전이 1~2초에 낸 입자 정렬도를 기록 노드로 — 받은 그대로 되읽힘 · 원래에 더하고 실행 취소 한 번', () => {
    const { v, original, edit } = setup()
    edit([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.15 } }])
    const before = original.getCommittedState().document
    const c = compareAdoption({ before, after: before, version: now(v) }, 'same-seed', { touched: [], seconds: 3 })
    const r = c.rows.find((x) => x.key === SIM)!
    const s = segmentPick({ versionId: v.id, versionName: v.name, key: r.key, label: r.label, elapsed: r.elapsed, values: r.version, from: 1, to: 2, position: { x: 0, y: 900 } })
    if (!s.ok || s.item.kind !== 'segment') throw new Error('구간 없음')
    const node = s.item.node as Parameters<typeof recordingAt>[0]
    expect(node.tags).toContain('baked')
    const m = node.material.rec
    const i0 = r.elapsed.findIndex((e) => e >= 1 - 1e-9)
    for (let j = 0; j < m.samples.length; j++) expect(m.samples[j]!.value).toBe(r.version[i0 + j])
    const lin = { ...node, params: node.params.map((q) => (q.id === 'linear' ? { ...q, base: 0 } : q)) }
    const back = recordingAt(lin, m.samples[3]!.device.value / 1000)
    expect(back.grade).toBe('exact'); expect(back.value * (m.spec.max - m.spec.min) + m.spec.min).toBeCloseTo(r.version[i0 + 3]!, 12)
    const was = serializeProject(before)
    const made = proposalFromPicks(v, [s.item], '구간', original.getCommittedState())
    expect(made.ok && applyProposal(original, made.proposal).status).toBe('applied')
    expect(original.getCommittedState().document.composition.nodes[node.id]).toBeDefined()
    original.undo()
    expect(serializeProject(original.getCommittedState().document)).toBe(was)
  })
  it('궤적 구간: 간격 0인 바퀴(같은 시각)가 있어도 시각이 늘어나는 기록으로 — 뺀 수를 이름에 말하고, 원래 작품 검사를 통과', () => {
    const { v, original } = setup()
    const elapsed = [0.1, 0.2, 0.2, 0.3, 0.3, 0.4], values = [0.1, 0.2, 0.25, 0.3, 0.35, 0.4]
    const s = segmentPick({ versionId: v.id, versionName: v.name, key: SIM, label: '입자', elapsed, values, from: 0, to: 1, position: { x: 0, y: 0 } })
    if (!s.ok || s.item.kind !== 'segment') throw new Error('구간 없음')
    const m = (s.item.node as Parameters<typeof recordingAt>[0]).material
    expect(m.rec.samples.map((x) => x.value)).toEqual([0.1, 0.2, 0.3, 0.4])
    expect(m.sourceName).toMatch(/같은 시각 값 2개 뺌/)
    const made = proposalFromPicks(v, [s.item], '구간', original.getCommittedState())
    expect(made.ok && applyProposal(original, made.proposal).status).toBe('applied')
  })
  it('무목적 실험(앱·AI가 만든 별표 없는 후보)과 사람이 만든 버전을 똑같이 다룸 — 같은 항목·같은 비교', () => {
    const mk = (opts: Partial<Version>) => { const s = setup(work(), opts); s.edit([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.3 } }]); return s }
    const a = mk({}), b = mk({ candidate: true, starred: false, name: '막 해 봐 후보' })
    const pa = adoptPlan(a.v, [SIM], [], a.original.getCommittedState().document), pb = adoptPlan(b.v, [SIM], [], b.original.getCommittedState().document)
    expect(pb.items).toEqual(pa.items)
    const ca = compareAdoption({ before: a.original.getCommittedState().document, after: now(a.v), version: now(a.v) }, 'same-seed', { touched: touchedBy(pa.items), seconds: 1 })
    const cb = compareAdoption({ before: b.original.getCommittedState().document, after: now(b.v), version: now(b.v) }, 'same-seed', { touched: touchedBy(pb.items), seconds: 1 })
    expect(cb.rows.map((r) => r.verdict)).toEqual(ca.rows.map((r) => r.verdict))
  })
})

describe('상태 단위 — 보기마다 상태(결과 화면 장부 하나 문제)', () => {
  it('원래 → 버전 → 원래: 고르지 않으면 원래의 떠날 때 상태로 돌아옴 · 고른 노드만 버전 상태를 가져감 · 되돌리기', () => {
    const { v, original, edit } = setup()
    edit([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0.05 } }])
    const A = original.getCommittedState().document, B = now(v)
    const book = new SimLive(), shelf = new StateShelf()
    let t = 0; const run = (p: Project, k: number) => { for (let i = 0; i < k; i++) { t += 1 / 60; book.step(p, t, 1 / 60); book.lastT = t } }
    run(A, 60)
    const left = captureState(book, A).find((s) => s.nodeId === SIM)!
    shelf.leave('original', book, A); shelf.arrive('v1', book, B); run(B, 60)
    const inVersion = captureState(book, B).find((s) => s.nodeId === SIM)!
    expect(inVersion.data[0]).not.toEqual(left.data[0])
    // 고르지 않음 → 원래의 떠날 때 상태
    shelf.leave('v1', book, B)
    const r = shelf.arrive('original', book, A)
    expect(r.find((x) => x.nodeId === SIM)!.from).toBe('kept-here')
    expect(captureState(book, A).find((s) => s.nodeId === SIM)!.data[0]).toEqual(left.data[0])
    // 다시 버전으로 → 그 버전 상태 → 이번엔 입자 상태를 가져감
    shelf.leave('original', book, A); shelf.arrive('v1', book, B)
    expect(captureState(book, B).find((s) => s.nodeId === SIM)!.data[0]).toEqual(inVersion.data[0])
    shelf.leave('v1', book, B)
    const c = shelf.arrive('original', book, A, new Set([SIM]))
    expect(c.find((x) => x.nodeId === SIM)!.from).toBe('carried')
    expect(captureState(book, A).find((s) => s.nodeId === SIM)!.data[0]).toEqual(inVersion.data[0])
    // 되돌리기: 가져가기 전 원래 상태로
    shelf.undoCarry('original', book)
    expect(captureState(book, A).find((s) => s.nodeId === SIM)!.data[0]).toEqual(left.data[0])
    expect(paramOf(A, 'node-mapper', 'amount')).toBe(0.6) // 작품 문서는 안 바뀜
  })
  it('STATE-SWITCH-01 지문: 같은 상태 = 같은 글 · 한 바퀴만 돌아도 다름 · 떠날 때 지문 = 돌아온 지문(화면 시험이 쓰는 값)', () => {
    const { v, original } = setup()
    const A = original.getCommittedState().document, B = now(v)
    const book = new SimLive(), shelf = new StateShelf()
    let t = 0; const run = (p: Project, k: number) => { for (let i = 0; i < k; i++) { t += 1 / 60; book.step(p, t, 1 / 60); book.lastT = t } }
    run(A, 30)
    const left = stateFingerprints(book, A)
    expect(Object.keys(left)).toContain(SIM)
    expect(stateFingerprints(book, A)).toEqual(left)
    shelf.leave('original', book, A); shelf.arrive('v1', book, B); run(B, 1)
    expect(stateFingerprints(book, B)[SIM]).not.toBe(left[SIM])
    shelf.leave('v1', book, B)
    const back = shelf.arrive('original', book, A)
    expect(stateFingerprints(book, A)).toEqual(left) // 난수 위치(뽑은 수)까지 — 버전이 장부 난수를 더 뽑았어도 되감아 맞춤
    expect(back.filter((x) => x.result === 'partial' || x.result === 'failed')).toEqual([])
    // 가져가기: 그 노드만 버전 지문 · 다른 상태 노드는 원래 것 · 되돌리기 = 원래 지문
    shelf.leave('original', book, A); shelf.arrive('v1', book, B); run(B, 5)
    const ver = stateFingerprints(book, B)
    shelf.leave('v1', book, B)
    shelf.arrive('original', book, A, new Set([SIM]))
    const got = stateFingerprints(book, A)
    expect(got[SIM]).toBe(ver[SIM])
    for (const id of Object.keys(left).filter((k) => k !== SIM)) expect(got[id]).toBe(left[id])
    shelf.undoCarry('original', book)
    expect(stateFingerprints(book, A)).toEqual(left)
  })
  it('STATE-SWITCH-01 오래 돌아도(난수 되감기 예산 17초 분량을 넘어도) 원래 ↔ 버전 ↔ 원래 ↔ 버전 모두 떠날 때 그대로 · 버전은 원래의 그 순간에서 시작', () => {
    const { v, original } = setup()
    const A = original.getCommittedState().document, B = now(v)
    const book = new SimLive(), shelf = new StateShelf()
    let t = 0; const run = (p: Project, k: number) => { for (let i = 0; i < k; i++) { t += 1 / 60; book.step(p, t, 1 / 60); book.lastT = t } }
    run(A, 60 * 20) // 20초 — 처음부터 다시 뽑아 맞추면 예산을 넘는 길이
    const a1 = stateFingerprints(book, A)
    shelf.leave('original', book, A)
    const into = shelf.arrive('v1', book, B)
    expect(stateFingerprints(book, B)[SIM]).toBeDefined()
    expect(into.find((x) => x.nodeId === SIM)?.from).toBe('copied') // 버전은 원래의 지금 상태 사본에서(예산을 넘으면 일부만 — 숨기지 않음)
    run(B, 180)
    const b1 = stateFingerprints(book, B)
    shelf.leave('v1', book, B)
    const back = shelf.arrive('original', book, A)
    expect(stateFingerprints(book, A)).toEqual(a1)
    expect(back.filter((x) => x.result !== 'restored' && x.why !== '식 상태는 다시 넣지 않음(첫 바퀴에 생김)')).toEqual([])
    run(A, 120)
    const a2 = stateFingerprints(book, A)
    shelf.leave('original', book, A)
    shelf.arrive('v1', book, B)
    expect(stateFingerprints(book, B)).toEqual(b1) // 버전도 자기 떠날 때 그대로(원래가 그새 2초 더 돌았어도)
    run(B, 30)
    shelf.leave('v1', book, B); shelf.arrive('original', book, A)
    expect(stateFingerprints(book, A)).toEqual(a2)
  })
})
