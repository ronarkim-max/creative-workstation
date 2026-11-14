/**
 * R0-STATE-REDO-01 — unit(진짜 DocumentStore · transaction · SimLive.step · applyState — 알고리즘을 베끼지 않음. 화면·물리 소리 없음).
 * 조각 붙이기(App.tsx pasteFragment · assembleFragment · SkillTools 쓰기와 같은 순서: 만들기 → store.dispatch → fragmentStates.insert(store, r.entry, stateFor))가
 * 고른 출발 상태를 실행 취소 → 다시 실행 뒤에도 **같은 상태에서 한 번** 넣는지, 그리고 넣으면 안 되는 때(처음부터 고름 · 다른 변경 · 다른 작품 · 버린 기록)를 본다.
 * 화면에서 보이는 것은 e2e/fragment-state-redo.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { createSeedProject } from '../model/seed.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from '../loop/form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM, simExampleProject } from '../loop/particles.ts'
import { SimLive } from '../loop/sim-live.ts'
import { rulesFor } from '../loop/object.ts'
import { buildAssembly, buildFragmentPaste, cutFragment } from '../loop/cut.ts'
import { TrajectoryRecorder, tearTrajectory } from '../loop/trajectory.ts'
import { mappingFor, planPort, type PortPart } from '../loop/port-plan.ts'
import type { LibraryItem } from '../loop/library.ts'
import { exampleBindings, registerSkill, roleCandidates, skillFromOps, testSkill } from '../loop/skill.ts'
import { previewSkill, skillTransaction, withEvidence } from '../loop/skill-apply.ts'
import { transaction } from './editing.ts'
import { createFragmentStateHistory, type InsertionState } from './fragment-state-history.ts'

const DT = 1 / 60
const runLive = (p: Project, seconds: number) => { const book = new SimLive(); book.recorder = new TrajectoryRecorder(); let t = 0; for (let k = 0; k < Math.round(seconds * 60); k++) { t += DT; book.step(p, t, DT); book.lastT = t } return book }
/** 장부 배열(Float 배열)에 넣었을 때의 값으로 견준다 — 하나라도 다르면 다름 */
const captured = (live: ArrayLike<number>, data: readonly number[]) => Array.from(new (live.constructor as Float64ArrayConstructor)(data))
const same = (live: ArrayLike<number>, data: readonly number[]) => live.length === data.length && captured(live, data).every((v, i) => Object.is(v, live[i]))
const exact = (live: ArrayLike<number>, data: readonly number[]) => expect(Array.from(live)).toEqual(captured(live, data))

/** 화면 하나: 작품(store) + 결과 바퀴 장부 하나 + 출발 상태 묶음. frame() = 결과 화면이 바퀴마다 하는 일(지금 문서로 SimLive.step) */
function rig(doc: Project, limit?: number) {
  const live = new SimLive(), states = createFragmentStateHistory(live), store = createDocumentStore(doc, limit ? { limit } : {})
  let t = 0
  states.setActive(store)
  const frame = (n = 1, s: DocumentStore = store) => { for (let i = 0; i < n; i++) { t += DT; live.step(s.getSnapshot().document, t, DT); live.lastT = t } }
  /** App.tsx pasteFragment · assembleFragment와 같은 순서 */
  const insert = (plan: { ops: Op[]; stateFor: InsertionState }, label = '조각 붙이기', s: DocumentStore = store) => { const r = s.dispatch(transaction(plan.ops, label)); if (!r.ok) throw Error(r.error.message); states.insert(s, r.entry, plan.stateFor); return r.entry }
  const edit = (ops: Op[], s: DocumentStore = store) => { const r = s.dispatch(transaction(ops, '다른 변경')); if (!r.ok) throw Error(r.error.message) }
  return { store, live, states, frame, insert, edit, doc: () => store.getSnapshot().document, text: () => serializeProject(store.getSnapshot().document) }
}
const setParam = (nodeId: string, paramId: string, base: number): Op => ({ type: 'param.set', args: { nodeId, paramId, base } })

// 3D 표면 조각: 작품 1에서 표면만 뜯음(입자·바람·발진기는 잘라 냄) + 뜯은 순간 기록(반올림 없음)
const A1 = firstArtworkProject(), A1text = serializeProject(A1), bookA = runLive(A1, 4)
const rF = rulesFor(A1, { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] })
const fragF = cutFragment(A1, rF.producers, rF.ruleNodes, [], { cutOut: [SIM, 'node-sensor-noise', 'node-mapper', 'node-osc-beat'], carry: [] }, 0)
const tornF = tearTrajectory(bookA, A1, fragF, { seconds: 2 })!
const recF = tornF.trajectory.end!.state.find((s) => s.nodeId === FORM)!
// 입자 조각: 입자 → 소리 예제에서 입자만 뜯음 + 기록(반올림 없음) · 담은 스냅샷(0.0001 반올림 — 뜯을 때 "상태 담기")
const S = simExampleProject(), Stext = serializeProject(S), bookS = runLive(S, 3)
const rS = rulesFor(S, { particles: [], shapes: [], sim: [{ nodeId: SIM, key: bookS.entries.get(SIM)!.key, indices: [0] }] })
const fragS = cutFragment(S, rS.producers, rS.ruleNodes, [], { cutOut: ['node-sensor-noise', 'node-mapper'], carry: [] }, 0)
const tornS = tearTrajectory(bookS, S, fragS, { seconds: 2 })!
const recS = tornS.trajectory.end!.state.find((s) => s.nodeId === SIM)!
const fragSnap = cutFragment(S, rS.producers, rS.ruleNodes, [], { cutOut: ['node-sensor-noise', 'node-mapper'], carry: [SIM] }, 0, bookS)
const snapS = fragSnap.state.find((s) => s.nodeId === SIM)!
/** 원본 보호 확인용: 뜯은 조각·기록·스냅샷(라이브러리에 들어가는 것)의 처음 모습 */
const libraryText = () => JSON.stringify({ fragF, tornF, fragS, tornS, fragSnap })
const library0 = libraryText()

const TO_SOUND = { nodeId: 'node-audio-fm', portId: 'mod' }
/** 표면을 입자 → 소리 예제에 붙이고 Energy를 소리에 잇는다(결과에 닿으므로 바로 돈다). carry=false면 "처음부터" */
const formPlan = (p: Project, suffix: string, carry = true) => buildAssembly(p, fragF.ruleJson, {}, tornF.closure, { outlets: { [`${FORM}.energy`]: TO_SOUND }, carry: { [FORM]: carry }, records: tornF.trajectory.end!.state }, suffix, [])
const formOf = (a: ReturnType<typeof rig>, id: string) => a.live.forms.get(id)!.form

describe('SR01 — 고른 출발 상태는 실행 취소 → 다시 실행 뒤에도 같은 상태에서 한 번(그래프는 기록이 되살림)', () => {
  it('다시 잇기(assembleFragment 길) · 3D 형태 · 반올림 없는 기록: 변위·속도·각도·시각이 담은 그대로', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const before = a.text(), payload = JSON.stringify(recF), past0 = a.store.getHistory().past.length
    const plan = formPlan(a.doc(), 'f1'), to = plan.idOf.get(FORM)!
    expect(plan.stateFor.get(to)).toBe(recF) // 고른 상태 = 뜯은 순간 기록 그 자체(복사본을 따로 두지 않음)
    a.insert(plan, '조각 다시 잇기: 표면')
    const after = a.text()
    expect(a.store.getHistory().past.length).toBe(past0 + 1) // 실행 취소 한 칸
    a.frame()
    exact(formOf(a, to).d, recF.data[0]!); exact(formOf(a, to).v, recF.data[1]!)
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }])
    a.frame(45)
    expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false) // 흘러서 담은 순간과 달라짐
    const evolved = Array.from(formOf(a, to).d)

    expect(a.store.undo().ok).toBe(true); a.frame(3)
    expect(a.text()).toBe(before); expect(a.doc().composition.nodes[to]).toBeUndefined(); expect(a.live.forms.has(to)).toBe(false)
    expect(a.store.redo().ok).toBe(true)
    expect(a.text()).toBe(after) // 노드·연결은 실제 기록(redo)이 되살림
    expect(a.live.pendingState.has(to)).toBe(true) // 처음 붙일 때와 같은 자리: 바퀴 대기열
    a.frame()
    exact(formOf(a, to).d, recF.data[0]!); exact(formOf(a, to).v, recF.data[1]!)
    expect(formOf(a, to).angle).toBe(recF.scalars.angle); expect(formOf(a, to).t).toBe(recF.scalars.t)
    expect(Array.from(formOf(a, to).d)).not.toEqual(evolved) // 실행 취소하던 순간의 흘러간 상태가 아님
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }, { nodeId: to, ok: true }]) // 붙일 때 한 번 + 다시 실행 때 한 번
    expect(a.live.pendingState.size).toBe(0)
    expect(JSON.stringify(recF)).toBe(payload)
    expect([a.store.getHistory().past.length, a.store.getHistory().future.length]).toEqual([past0 + 1, 0])
  })

  it('다시 잇기 · 입자 · 반올림 없는 기록: 위치 x·y·방향 배열이 담은 그대로', () => {
    const a = rig(firstArtworkProject()); a.frame(30)
    const plan = buildAssembly(a.doc(), fragS.ruleJson, {}, tornS.closure, { outlets: { [`${SIM}.coherence`]: TO_SOUND }, carry: { [SIM]: true }, records: tornS.trajectory.end!.state }, 's1', [])
    const to = plan.idOf.get(SIM)!, sim = () => a.live.entries.get(to)!.sim
    expect(recS.rounding).toBe(0)
    a.insert(plan, '조각 다시 잇기: 입자'); a.frame()
    exact(sim().x, recS.data[0]!); exact(sim().y, recS.data[1]!); exact(sim().a, recS.data[2]!)
    a.frame(45)
    expect(same(sim().x, recS.data[0]!)).toBe(false)
    a.store.undo(); a.frame(3)
    expect(a.live.entries.has(to)).toBe(false)
    a.store.redo(); a.frame()
    exact(sim().x, recS.data[0]!); exact(sim().y, recS.data[1]!); exact(sim().a, recS.data[2]!)
    expect(sim().t).toBe(recS.scalars.t)
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }, { nodeId: to, ok: true }])
  })

  it('붙이기(pasteFragment 길) · 입자 · 담은 스냅샷: 결과에 이은 바퀴에 들어감 — 다시 실행해도 같은 자리(이은 뒤)에서 같은 스냅샷', () => {
    const a = rig(firstArtworkProject()); a.frame(30)
    const plan = buildFragmentPaste(a.doc(), fragSnap.ruleJson, {}, 'p1', fragSnap.state)
    const to = plan.idOf.get(SIM)!, sim = () => a.live.entries.get(to)!.sim
    expect(plan.stateFor.get(to)).toBe(snapS)
    a.insert(plan, '조각 붙이기(고친 대로): 입자'); a.frame(5)
    expect(a.live.pendingState.has(to)).toBe(true); expect(a.live.entries.has(to)).toBe(false) // 아직 결과에 안 이음: 기다림
    a.edit([{ type: 'edge.connect', args: { edge: { id: 'edge-p1-sound', source: { nodeId: to, portId: 'coherence' }, target: TO_SOUND }, replace: true } }])
    a.frame()
    exact(sim().x, snapS.data[0]!); exact(sim().y, snapS.data[1]!); exact(sim().a, snapS.data[2]!)
    a.frame(45)
    a.store.undo(); a.store.undo(); a.frame(3) // 잇기 → 붙이기 순으로 실행 취소
    expect(a.live.pendingState.size).toBe(0)
    a.store.redo(); a.frame(4) // 붙이기만 다시 실행: 아직 안 이었으니 기다림(처음과 같음)
    expect(a.live.pendingState.has(to)).toBe(true); expect(a.live.stateResults).toHaveLength(1)
    a.store.redo(); a.frame() // 잇기를 다시 실행 → 장부가 생긴 바퀴에 들어감
    exact(sim().x, snapS.data[0]!); exact(sim().y, snapS.data[1]!); exact(sim().a, snapS.data[2]!)
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }, { nodeId: to, ok: true }]); expect(a.live.pendingState.size).toBe(0)
  })

  it('도구 쓰기(SkillTools 길 — 같은 묶음): 도구가 붙인 조각도 그 쓰기를 다시 실행하면 뜯은 순간 기록에서', () => {
    const other = (p0: Project, prefix: string): Project => { const r = parseProject(serializeProject(p0).replaceAll('"node-', `"${prefix}node-`).replaceAll('"edge-', `"${prefix}edge-`)); if (!r.ok) throw Error(r.error.message); return { ...r.document, id: `other-${prefix}work` } }
    // B에서 표면을 붙이고 이은 방법을 도구로 저장·등록(skill-reuse.test.ts 종료 조건과 같은 실제 흐름)
    const B = other(simExampleProject(), 'b-'), part: PortPart = { ruleJson: fragF.ruleJson, closure: tornF.closure, trajectory: tornF.trajectory }
    const port = planPort(part, B), sk = `${FORM}.push`, ok = `${FORM}.energy`, mapper = { nodeId: 'b-node-mapper', portId: 'out' }, mod = { nodeId: 'b-node-audio-fm', portId: 'mod' }
    const asm = buildAssembly(B, part.ruleJson, {}, part.closure!, { sockets: { [sk]: mapper }, outlets: { [ok]: mod }, maps: { [sk]: mappingFor(port, sk, mapper)!, [ok]: mappingFor(port, ok, mod)! }, lineage: port.lineage }, 'b1', [])
    const txs = [{ id: 't-asm', label: '조각 붙이고 잇기', origin: 'user' as const, ops: asm.ops }]
    const draft = skillFromOps('표면 이식', txs, B, 'tool')
    const skill = registerSkill(withEvidence(testSkill(draft, exampleBindings(draft)), txs, { now: 1000 }), 'user'); if ('error' in skill) throw Error(skill.error)
    const item = { id: 'lib-1', name: '표면', object: { ruleJson: part.ruleJson, closure: tornF.closure, trajectory: tornF.trajectory, ruleNodeIds: [], includedIds: [], particles: [], shapes: [], path: [] } } as unknown as LibraryItem
    // C(다른 작품)에 쓰기 — skill-tools.tsx use(): previewSkill → skillTransaction → store.dispatch → onPendingState(pv.stateFor, d.entry)
    const C = other(createSeedProject(), 'c-'), a = rig(C); a.frame(10)
    const cand = roleCandidates(skill, C), pv = previewSkill(skill, a.store.getCommittedState(), Object.fromEntries(skill.roles.map((r) => [r.role, cand[r.role]![0]?.id ?? ''])), { measure: false, library: [item] })
    const t = skillTransaction(pv, 'user'); if ('error' in t) throw Error(t.error)
    const d = a.store.dispatch(t); if (!d.ok) throw Error(d.error.message)
    a.states.insert(a.store, d.entry, pv.stateFor)
    const to = pv.states.find((x) => x.label.includes('3D 형태'))!.nodeId
    expect(pv.stateFor.get(to)).toBe(recF)
    a.frame(3)
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }])
    a.frame(30)
    expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false)
    a.store.undo(); a.frame(2); a.store.redo()
    for (let k = 0; k < 3 && a.live.pendingState.size; k++) a.frame()
    exact(formOf(a, to).d, recF.data[0]!); exact(formOf(a, to).v, recF.data[1]!)
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }, { nodeId: to, ok: true }])
  })
})

describe('SR02 — 넣으면 안 되는 때는 넣지 않는다', () => {
  it('"처음부터"를 고른 붙이기: 묶는 것이 없고, 다시 실행해도 처음부터', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'n1', false), to = plan.idOf.get(FORM)!
    expect(plan.stateFor.size).toBe(0)
    a.insert(plan); a.frame(20)
    expect(a.states.size()).toBe(0)
    a.store.undo(); a.frame(2); a.store.redo(); a.frame()
    expect(a.live.stateResults).toEqual([]); expect(a.live.pendingState.size).toBe(0)
    expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false)
    // 스냅샷 조각을 "담은 상태 안 씀"으로 붙여도 같음
    const paste = buildFragmentPaste(a.doc(), fragSnap.ruleJson, { useState: false }, 'n2', fragSnap.state)
    expect(paste.stateFor.size).toBe(0)
    a.insert(paste); a.store.undo(); a.store.redo(); a.frame(2)
    expect(a.states.size()).toBe(0); expect(a.live.pendingState.size).toBe(0); expect(a.live.stateResults).toEqual([])
  })

  it('다른 변경(값 고치기)의 실행 취소·다시 실행은 돌던 노드를 되감지 않는다 — 실행 취소·다시 실행을 안 한 쌍둥이와 배열이 같음', () => {
    const run = (travel: boolean) => {
      const a = rig(simExampleProject()); a.frame(30)
      const plan = formPlan(a.doc(), 'e1'), to = plan.idOf.get(FORM)!
      a.insert(plan); a.frame(20)
      a.edit([setParam(to, 'tension', 12)]) // 붙인 노드를 사람이 직접 고침
      if (travel) { expect(a.store.undo().ok).toBe(true); expect(a.store.redo().ok).toBe(true) }
      a.frame(10)
      return { a, to }
    }
    const x = run(true), y = run(false)
    expect(Array.from(formOf(x.a, x.to).d)).toEqual(Array.from(formOf(y.a, y.to).d))
    expect(x.a.live.stateResults).toEqual([{ nodeId: x.to, ok: true }]); expect(x.a.live.pendingState.size).toBe(0)
    // 바퀴를 사이에 두고 해도, 다른 노드의 값이어도 다시 넣지 않음
    x.a.edit([setParam(SIM, 'speed', 1.4)]); x.a.frame(3); x.a.store.undo(); x.a.frame(3); x.a.store.redo(); x.a.frame(3)
    expect(x.a.live.stateResults).toHaveLength(1); expect(x.a.live.pendingState.size).toBe(0)
    expect(same(formOf(x.a, x.to).d, recF.data[0]!)).toBe(false)
    expect(x.a.states.size()).toBe(1) // 붙이기 자체는 아직 실행 취소할 수 있음
  })

  it('실행 취소 → 다시 실행을 두 번: 그때마다 한 번씩만 넣고, 그 뒤 바퀴는 평소대로 흐른다(바퀴마다 되돌리지 않음)', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'c1'), to = plan.idOf.get(FORM)!
    a.insert(plan); a.frame(25)
    for (const round of [2, 3]) {
      a.store.undo(); a.frame(2); a.store.redo(); a.frame()
      exact(formOf(a, to).d, recF.data[0]!)
      expect(a.live.stateResults).toHaveLength(round)
      const seen = new Set<string>()
      for (let k = 0; k < 30; k++) { a.frame(); seen.add(Array.from(formOf(a, to).d.slice(0, 24)).join()); expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false) }
      expect(seen.size).toBe(30) // 서른 바퀴가 모두 다른 모습
      expect(a.live.stateResults).toHaveLength(round); expect(a.live.pendingState.size).toBe(0)
    }
  })

  it('맞지 않는 상태(열쇠가 다름)는 다시 실행해도 들어갔다고 하지 않는다 · 사라진 노드에는 아무것도 보고하지 않는다', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'k1'), to = plan.idOf.get(FORM)!
    // 열쇠(세밀도·seed)가 다른 기록을 억지로 묶음(만들기 단계가 걸러 내지 못한 경우를 가정)
    a.insert({ ops: plan.ops, stateFor: new Map([[to, { ...recF, key: '9|9' }]]) }); a.frame()
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: false }])
    a.store.undo(); a.frame(); a.store.redo(); a.frame()
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: false }, { nodeId: to, ok: false }])
    expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false)

    // 붙였다가 다시 실행한 뒤, 결과에 잇기 전에 그 노드를 빼면: 넣을 곳이 없으니 결과 보고도 없음
    const b = rig(firstArtworkProject()); b.frame(10)
    const paste = buildFragmentPaste(b.doc(), fragSnap.ruleJson, {}, 'k2', fragSnap.state), id = paste.idOf.get(SIM)!
    b.insert(paste); b.store.undo(); b.store.redo()
    expect(b.live.pendingState.has(id)).toBe(true)
    b.edit([{ type: 'node.remove', args: { nodeId: id } }]); b.frame(5)
    expect(b.live.stateResults).toEqual([]); expect(b.live.entries.has(id)).toBe(false)
  })
})

describe('SR03 — 작품·기록 범위: 다른 작품으로 새지 않고, 버린 기록은 되살아나지 않는다', () => {
  it('첫 바퀴 전에 실행 취소: 기다리던 상태를 거둔다 → 다시 실행하면 다시 넣는다', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'u1'), to = plan.idOf.get(FORM)!
    a.insert(plan)
    expect(a.live.pendingState.has(to)).toBe(true)
    a.store.undo()
    expect(a.live.pendingState.size).toBe(0) // 사라진 노드를 기다리는 상태가 남지 않음
    a.frame(3)
    expect(a.live.stateResults).toEqual([]); expect(a.states.size()).toBe(1)
    a.store.redo(); a.frame()
    exact(formOf(a, to).d, recF.data[0]!); expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }])
  })

  it('실행 취소 뒤 새 변경: 다시 실행 목록이 지워지면 묶음도 버린다 — 같은 ID의 노드가 다른 변경으로 다시 생겨도 버린 상태는 안 들어감', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'x1'), to = plan.idOf.get(FORM)!
    a.insert(plan); a.frame(10)
    a.store.undo(); a.frame(2)
    expect(a.states.size()).toBe(1)
    a.edit([setParam(SIM, 'speed', 1.3)])
    expect(a.states.size()).toBe(0); expect(a.store.getHistory().future).toHaveLength(0)
    expect(a.store.redo().ok).toBe(false)
    a.frame(3)
    expect(a.live.pendingState.size).toBe(0); expect(a.live.stateResults).toHaveLength(1)
    a.edit(plan.ops); a.frame(3) // 같은 노드·연결을 상태 없이 새 변경으로 넣음
    expect(a.live.forms.has(to)).toBe(true)
    expect(a.live.stateResults).toHaveLength(1); expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false)
    a.store.undo(); a.store.redo(); a.frame(2)
    expect(a.live.stateResults).toHaveLength(1); expect(a.live.pendingState.size).toBe(0)
  })

  it('기록 상한에서 밀려난 붙이기: 묶음을 버린다(끝없이 쌓이지 않음) · 돌던 노드는 그대로', () => {
    const a = rig(simExampleProject(), 3); a.frame(30)
    const plan = formPlan(a.doc(), 'h1'), to = plan.idOf.get(FORM)!
    a.insert(plan); a.frame(5)
    for (const v of [1.1, 1.2]) a.edit([setParam(SIM, 'speed', v)])
    expect(a.states.size()).toBe(1)
    a.edit([setParam(SIM, 'speed', 1.3)]) // 네 번째 변경 → 붙이기 칸이 기록에서 밀려남
    expect(a.store.getHistory().past).toHaveLength(3); expect(a.states.size()).toBe(0)
    a.frame(3)
    expect(a.live.stateResults).toHaveLength(1); expect(a.live.forms.has(to)).toBe(true)
  })

  it('작품 바꾸기(갈래): 화면에 없는 작품의 기록이 움직여도 화면의 장부에 넣지 않는다 · 다른 작품의 실행 취소·다시 실행과 섞이지 않는다', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'w1'), to = plan.idOf.get(FORM)!
    a.insert(plan); a.frame(20)
    const B = createDocumentStore(a.doc()) // 갈래: 같은 노드 ID를 가진 다른 작품(store)
    a.states.setActive(B); a.frame(10, B)
    expect(a.store.undo().ok).toBe(true); expect(a.store.redo().ok).toBe(true) // 화면에 없는 원래 작품의 기록이 움직임
    expect(a.live.pendingState.size).toBe(0)
    a.frame(2, B)
    expect(a.live.stateResults).toHaveLength(1); expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false)
    a.edit([setParam(to, 'tension', 12)], B); B.undo(); B.redo(); a.frame(2, B) // 갈래 자신의 변경·실행 취소·다시 실행
    expect(a.live.stateResults).toHaveLength(1); expect(a.live.pendingState.size).toBe(0); expect(a.states.size()).toBe(1)
    // 원래로 돌아와도 밀린 것을 넣지 않는다(돌아올 때 상태는 STATE-SWITCH-01이 정함 — 이 묶음은 관여하지 않음)
    a.states.setActive(a.store); a.frame(2)
    expect(a.live.stateResults).toHaveLength(1)
    // 원래 작품이 화면일 때 그 붙이기를 실행 취소 → 다시 실행하면 다시 그 상태에서
    a.store.undo(); a.frame(); a.store.redo(); a.frame()
    exact(formOf(a, to).d, recF.data[0]!); expect(a.live.stateResults).toHaveLength(2)
  })

  // 고침 1(Codex 판정 1 — SR03): 둘 다 남겨 둔 작품(keep) 사이를 오갈 때, 아직 안 들어간 상태가 같은 ID를 가진 다른 작품에 들어가던 것
  it('남겨 둔 두 작품(같은 노드 ID)을 오갈 때 — 첫 바퀴 전에 바꾸면: 기다리던 상태는 다른 작품에 들어가지 않고, 돌아오면 원래 작품에서 한 번 들어간다', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'q1'), to = plan.idOf.get(FORM)!
    a.insert(plan) // 결과에 이어져 있어 다음 바퀴에 들어갈 상태 — 그 전에 갈래로 바꿈
    expect(a.live.pendingState.has(to)).toBe(true)
    const B = createDocumentStore(a.doc()) // 갈래: 붙인 노드까지 같은 ID
    a.states.keep([a.store, B]); a.states.setActive(B)
    expect(a.live.pendingState.size).toBe(0) // A의 것은 A가 화면일 때만 대기열에 있음
    a.frame(5, B)
    expect(a.live.forms.has(to)).toBe(true) // 갈래의 같은 ID 노드는 돈다
    expect(a.live.stateResults).toEqual([]); expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false) // …처음부터
    a.edit([setParam(to, 'tension', 12)], B); B.undo(); B.redo(); a.frame(2, B) // 갈래 자신의 변경·실행 취소·다시 실행도 A의 것을 끌어오지 않음
    expect(a.live.stateResults).toEqual([]); expect(a.live.pendingState.size).toBe(0); expect(a.states.size()).toBe(1)
    a.states.setActive(a.store)
    expect(a.live.pendingState.has(to)).toBe(true) // 돌아오면 A가 고른 상태가 다시 기다림(아직 한 번도 안 들어갔으므로)
    a.frame()
    exact(formOf(a, to).d, recF.data[0]!); exact(formOf(a, to).v, recF.data[1]!)
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }]); expect(a.live.pendingState.size).toBe(0)
    // 한 번 들어간 뒤에는 오가도 다시 넣지 않는다(돌아올 때 상태는 STATE-SWITCH-01의 일)
    a.frame(20); a.states.setActive(B); a.frame(3, B); a.states.setActive(a.store); a.frame(3)
    expect(a.live.stateResults).toHaveLength(1); expect(a.live.pendingState.size).toBe(0)
    expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false)
  })

  it('남겨 둔 두 작품 — 결과에 잇기 전(붙이기 길)에 바꾸면: 갈래에서 같은 ID 노드를 이어도 A가 담은 스냅샷이 들어가지 않고, 돌아와 A에서 이으면 들어간다', () => {
    const a = rig(firstArtworkProject()); a.frame(10)
    const paste = buildFragmentPaste(a.doc(), fragSnap.ruleJson, {}, 'q2', fragSnap.state), to = paste.idOf.get(SIM)!, sim = () => a.live.entries.get(to)!.sim
    const connect: Op = { type: 'edge.connect', args: { edge: { id: 'edge-q2-sound', source: { nodeId: to, portId: 'coherence' }, target: TO_SOUND }, replace: true } }
    a.insert(paste); a.frame(3)
    expect(a.live.pendingState.has(to)).toBe(true)
    const B = createDocumentStore(a.doc())
    a.states.keep([a.store, B]); a.states.setActive(B)
    a.edit([connect], B); a.frame(3, B)
    expect(a.live.entries.has(to)).toBe(true); expect(a.live.stateResults).toEqual([]); expect(same(sim().x, snapS.data[0]!)).toBe(false)
    a.states.setActive(a.store); a.frame(2) // A에서는 아직 안 이음 → 장부에서 빠지고 계속 기다림
    expect(a.live.pendingState.has(to)).toBe(true); expect(a.live.stateResults).toEqual([])
    a.edit([connect]); a.frame()
    exact(sim().x, snapS.data[0]!); exact(sim().y, snapS.data[1]!); exact(sim().a, snapS.data[2]!)
    expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }]); expect(a.live.pendingState.size).toBe(0)
  })

  it('남겨 둔 두 작품 — 들어가기 전 실행 취소: 화면 밖에서 취소했으면 돌아와도 안 넣고 · 돌아온 뒤 취소하면 거두고 · 그 붙이기를 다시 실행해야 한 번 넣는다', () => {
    // (가) 화면 밖에서 실행 취소 → 돌아옴: 넣을 노드가 없음. 다시 실행(화면에 있을 때) → 한 번
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'q3'), to = plan.idOf.get(FORM)!
    a.insert(plan)
    const B = createDocumentStore(a.doc())
    a.states.keep([a.store, B]); a.states.setActive(B); a.frame(2, B)
    expect(a.store.undo().ok).toBe(true); a.frame(2, B)
    expect(a.live.pendingState.size).toBe(0); expect(a.live.stateResults).toEqual([])
    a.states.setActive(a.store)
    expect(a.live.pendingState.size).toBe(0)
    a.frame(3)
    expect(a.live.stateResults).toEqual([]); expect(a.live.forms.has(to)).toBe(false)
    expect(a.store.redo().ok).toBe(true); a.frame()
    exact(formOf(a, to).d, recF.data[0]!); expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }])

    // (나) 돌아온 뒤, 들어가기 전에 실행 취소 → 거둠
    const b = rig(simExampleProject()); b.frame(30)
    const planB = formPlan(b.doc(), 'q4'), toB = planB.idOf.get(FORM)!
    b.insert(planB)
    const B2 = createDocumentStore(b.doc())
    b.states.keep([b.store, B2]); b.states.setActive(B2); b.frame(2, B2); b.states.setActive(b.store)
    expect(b.live.pendingState.has(toB)).toBe(true)
    b.store.undo()
    expect(b.live.pendingState.size).toBe(0)
    b.frame(3)
    expect(b.live.stateResults).toEqual([])
    b.store.redo(); b.frame()
    exact(formOf(b, toB).d, recF.data[0]!); expect(b.live.stateResults).toEqual([{ nodeId: toB, ok: true }])

    // (다) 화면 밖에서 실행 취소 → 다시 실행(문서에 다시 있음, 한 번도 안 들어감): 돌아오면 한 번 넣는다. 그동안 갈래에는 안 들어감
    const c = rig(simExampleProject()); c.frame(30)
    const planC = formPlan(c.doc(), 'q5'), toC = planC.idOf.get(FORM)!
    c.insert(planC)
    const B3 = createDocumentStore(c.doc())
    c.states.keep([c.store, B3]); c.states.setActive(B3)
    c.store.undo(); c.store.redo(); c.frame(3, B3)
    expect(c.live.pendingState.size).toBe(0); expect(c.live.stateResults).toEqual([])
    c.states.setActive(c.store); c.frame()
    exact(formOf(c, toC).d, recF.data[0]!); expect(c.live.stateResults).toEqual([{ nodeId: toC, ok: true }])
  })

  it('남겨 둔 두 작품 — 저마다 기다리는 상태: 그 작품이 화면일 때만 대기열에 있고, 저마다 자기 작품에서만 들어간다', () => {
    const a = rig(firstArtworkProject()); a.frame(10)
    const B = createDocumentStore(a.doc())
    a.states.keep([a.store, B])
    const pa = buildFragmentPaste(a.doc(), fragSnap.ruleJson, {}, 'qa', fragSnap.state), ida = pa.idOf.get(SIM)!
    a.insert(pa); a.frame(2)
    a.states.setActive(B)
    const pb = buildFragmentPaste(B.getSnapshot().document, fragSnap.ruleJson, {}, 'qb', fragSnap.state), idb = pb.idOf.get(SIM)!
    a.insert(pb, '조각 붙이기: 갈래', B); a.frame(2, B)
    expect([...a.live.pendingState.keys()]).toEqual([idb])
    a.states.setActive(a.store)
    expect([...a.live.pendingState.keys()]).toEqual([ida])
    a.edit([{ type: 'edge.connect', args: { edge: { id: 'edge-qa-sound', source: { nodeId: ida, portId: 'coherence' }, target: TO_SOUND }, replace: true } }]); a.frame()
    exact(a.live.entries.get(ida)!.sim.x, snapS.data[0]!)
    expect(a.live.stateResults).toEqual([{ nodeId: ida, ok: true }])
    a.states.setActive(B)
    expect([...a.live.pendingState.keys()]).toEqual([idb])
    a.edit([{ type: 'edge.connect', args: { edge: { id: 'edge-qb-sound', source: { nodeId: idb, portId: 'coherence' }, target: TO_SOUND }, replace: true } }], B); a.frame(1, B)
    exact(a.live.entries.get(idb)!.sim.x, snapS.data[0]!)
    expect(a.live.stateResults).toEqual([{ nodeId: ida, ok: true }, { nodeId: idb, ok: true }]); expect(a.live.pendingState.size).toBe(0)
    a.states.setActive(a.store); a.states.setActive(B); a.frame(2, B)
    expect(a.live.stateResults).toHaveLength(2); expect(a.live.pendingState.size).toBe(0)
  })

  it('남겨 둔 두 작품 — 화면 밖에서 기다리다 버려진 작품: 기다리던 상태도 함께 버린다(되돌아와도 · 그 기록이 움직여도 안 넣음)', () => {
    const a = rig(simExampleProject()); a.frame(30)
    const plan = formPlan(a.doc(), 'q6'), to = plan.idOf.get(FORM)!
    a.insert(plan)
    const B = createDocumentStore(a.doc())
    a.states.keep([a.store, B]); a.states.setActive(B)
    expect(a.states.size()).toBe(1)
    a.states.keep([B]) // A를 버림(다른 파일을 엶)
    expect(a.states.size()).toBe(0); expect(a.live.pendingState.size).toBe(0)
    a.frame(3, B); a.store.undo(); a.store.redo(); a.states.setActive(a.store); a.states.setActive(B); a.frame(3, B)
    expect(a.live.pendingState.size).toBe(0); expect(a.live.stateResults).toEqual([]); expect(same(formOf(a, to).d, recF.data[0]!)).toBe(false)
  })

  it('남겨 둔 두 작품 — 기다리는 붙이기가 기록 상한에서 밀려나도(문서에는 그대로): 어느 작품 것인지는 들어갈 때까지 기억한다 — 다른 작품에 안 들어가고, 제 작품에서 한 번 들어간 뒤 버린다', () => {
    const connect = (to: string, id: string): Op => ({ type: 'edge.connect', args: { edge: { id, source: { nodeId: to, portId: 'coherence' }, target: TO_SOUND }, replace: true } })
    // (가) 화면 밖에서 기다리는 동안 밀려남
    const a = rig(firstArtworkProject(), 3); a.frame(10)
    const paste = buildFragmentPaste(a.doc(), fragSnap.ruleJson, {}, 'q7', fragSnap.state), to = paste.idOf.get(SIM)!
    a.insert(paste); a.frame(2)
    const B = createDocumentStore(a.doc())
    a.states.keep([a.store, B]); a.states.setActive(B); a.frame(2, B)
    for (const v of [0.9, 1.1, 1.2]) a.edit([setParam(SIM, 'speed', v)]) // 화면 밖의 A에 변경 셋(합치기 화면 등) → 붙이기 칸이 밀려남
    expect(a.store.getHistory().past).toHaveLength(3); expect(a.store.getHistory().past.some((e) => e.label.startsWith('조각 붙이기'))).toBe(false)
    a.edit([connect(to, 'edge-q7-b')], B); a.frame(2, B)
    expect(a.live.pendingState.size).toBe(0); expect(a.live.stateResults).toEqual([]); expect(same(a.live.entries.get(to)!.sim.x, snapS.data[0]!)).toBe(false)
    a.states.setActive(a.store)
    expect(a.live.pendingState.has(to)).toBe(true)
    a.edit([connect(to, 'edge-q7-a')]); a.frame()
    exact(a.live.entries.get(to)!.sim.x, snapS.data[0]!); expect(a.live.stateResults).toEqual([{ nodeId: to, ok: true }])
    a.edit([setParam(SIM, 'speed', 1.3)])
    expect(a.states.size()).toBe(0) // 들어간 뒤에는 묶음이 남지 않음(다시 실행할 수 없는 붙이기)

    // (나) 화면에 있는 동안 밀려난 뒤 갈래로 바꿈
    const b = rig(firstArtworkProject(), 3); b.frame(10)
    const paste2 = buildFragmentPaste(b.doc(), fragSnap.ruleJson, {}, 'q7b', fragSnap.state), to2 = paste2.idOf.get(SIM)!
    b.insert(paste2); b.frame(2)
    for (const v of [0.9, 1.1, 1.2]) b.edit([setParam(SIM, 'speed', v)])
    expect(b.store.getHistory().past.some((e) => e.label.startsWith('조각 붙이기'))).toBe(false); expect(b.live.pendingState.has(to2)).toBe(true) // 전과 같이 계속 기다림
    const B2 = createDocumentStore(b.doc())
    b.states.keep([b.store, B2]); b.states.setActive(B2)
    b.edit([connect(to2, 'edge-q7b-b')], B2); b.frame(2, B2)
    expect(b.live.stateResults).toEqual([]); expect(same(b.live.entries.get(to2)!.sim.x, snapS.data[0]!)).toBe(false)
    b.states.setActive(b.store); b.edit([connect(to2, 'edge-q7b-a')]); b.frame()
    exact(b.live.entries.get(to2)!.sim.x, snapS.data[0]!); expect(b.live.stateResults).toEqual([{ nodeId: to2, ok: true }])
    b.edit([setParam(SIM, 'speed', 1.3)])
    expect(b.states.size()).toBe(0)
  })

  it('남겨 둔 두 작품 — 화면의 작품을 알리기 전에 붙였어도(setActive 없이 insert) 다른 작품이 화면이 되면 거두고 · 화면에 없는 작품에 붙인 것은 그 작품이 화면이 될 때 넣는다', () => {
    const live = new SimLive(), states = createFragmentStateHistory(live), A = createDocumentStore(simExampleProject())
    let t = 0
    const frame = (s: DocumentStore, n = 1) => { for (let i = 0; i < n; i++) { t += DT; live.step(s.getSnapshot().document, t, DT); live.lastT = t } }
    frame(A, 30)
    const plan = formPlan(A.getSnapshot().document, 'q8'), to = plan.idOf.get(FORM)!
    const r = A.dispatch(transaction(plan.ops, '조각 다시 잇기')); if (!r.ok) throw Error(r.error.message)
    states.insert(A, r.entry, plan.stateFor) // setActive를 한 번도 안 부름
    expect(live.pendingState.has(to)).toBe(true) // 처음 넣기는 전과 같음
    const B = createDocumentStore(A.getSnapshot().document)
    states.keep([A, B]); states.setActive(B)
    expect(live.pendingState.size).toBe(0)
    frame(B, 3)
    expect(live.stateResults).toEqual([]); expect(same(live.forms.get(to)!.form.d, recF.data[0]!)).toBe(false)
    // 화면이 B인 동안 A에 붙임(화면에 없는 작품): 대기열에 넣지 않고 A가 화면이 될 때까지 둠
    const plan2 = formPlan(A.getSnapshot().document, 'q9'), to2 = plan2.idOf.get(FORM)!
    const r2 = A.dispatch(transaction(plan2.ops, '조각 다시 잇기 2')); if (!r2.ok) throw Error(r2.error.message)
    states.insert(A, r2.entry, plan2.stateFor)
    expect(live.pendingState.size).toBe(0)
    frame(B, 2)
    expect(live.stateResults).toEqual([])
    states.setActive(A)
    expect([...live.pendingState.keys()].sort()).toEqual([to, to2].sort())
    frame(A)
    // 둘째 붙이기가 소리의 같은 입력을 차지했으므로(잇기 바꿈) A에서 결과에 닿는 것은 둘째뿐 — 첫째는 닿을 때까지 계속 기다림
    exact(live.forms.get(to2)!.form.d, recF.data[0]!); expect(live.forms.has(to)).toBe(false)
    expect(live.stateResults).toEqual([{ nodeId: to2, ok: true }]); expect([...live.pendingState.keys()]).toEqual([to])
    const r3 = A.dispatch(transaction([{ type: 'edge.connect', args: { edge: { id: 'edge-q8-again', source: { nodeId: to, portId: 'energy' }, target: TO_SOUND }, replace: true } }], '다시 잇기')); if (!r3.ok) throw Error(r3.error.message)
    frame(A)
    exact(live.forms.get(to)!.form.d, recF.data[0]!)
    expect(live.stateResults).toEqual([{ nodeId: to2, ok: true }, { nodeId: to, ok: true }]); expect(live.pendingState.size).toBe(0)
  })

  it('Codex 판정 1의 재현 그대로: node.add(inserted-sim) + coherence → FM 잇기 · SimLive.prepare · insert · 같은 ID의 B · keep([A, B]) · setActive(B) · step(B) — B는 A의 상태를 먹지 않고, A로 돌아오면 한 번 들어간다', () => {
    const live = new SimLive(), states = createFragmentStateHistory(live), A = createDocumentStore(simExampleProject()), ID = 'inserted-sim'
    const r = A.dispatch(transaction([
      { type: 'node.add', args: { node: { ...structuredClone(A.getSnapshot().document.composition.nodes[SIM]!), id: ID }, position: { x: 40, y: 40 } } },
      { type: 'edge.connect', args: { edge: { id: 'edge-inserted-sim', source: { nodeId: ID, portId: 'coherence' }, target: TO_SOUND }, replace: true } },
    ], '조각 붙이기')); if (!r.ok) throw Error(r.error.message)
    live.prepare(A.getSnapshot().document)
    const e = live.entries.get(ID)!, n = e.sim.x.length
    const snap = { nodeId: ID, slot: 'particles', kind: 'sim' as const, key: e.key, t: 0, data: [Array<number>(n).fill(0.123), Array<number>(n).fill(0.456), Array<number>(n).fill(0.789)], rounding: 1e-4 as const }
    states.insert(A, r.entry, new Map([[ID, snap]]))
    expect(live.pendingState.size).toBe(1)
    const B = createDocumentStore(A.getSnapshot().document) // 같은 ID
    states.keep([A, B]); states.setActive(B) // 첫 적용 전에 화면이 B가 됨
    expect(live.pendingState.size).toBe(0)
    live.step(B.getSnapshot().document, DT, DT); live.lastT = DT
    expect(live.stateResults).toEqual([]); expect(live.entries.get(ID)!.sim.x[0]).not.toBe(Math.fround(0.123))
    states.setActive(A)
    expect(live.pendingState.size).toBe(1)
    live.step(A.getSnapshot().document, 2 * DT, DT); live.lastT = 2 * DT
    expect(live.stateResults).toEqual([{ nodeId: ID, ok: true }]); exact(live.entries.get(ID)!.sim.x, snap.data[0]!)
    expect(live.pendingState.size).toBe(0)
  })

  it('버린 작품(다른 파일을 엶 · 새 작품): 아직 안 들어간 상태와 묶음을 버린다 — 같은 ID가 있는 새 작품으로 새지 않음', () => {
    const a = rig(firstArtworkProject()); a.frame(10)
    const paste = buildFragmentPaste(a.doc(), fragSnap.ruleJson, {}, 'd1', fragSnap.state), to = paste.idOf.get(SIM)!
    a.insert(paste); a.frame(3)
    expect(a.live.pendingState.has(to)).toBe(true)
    const next = createDocumentStore(a.doc()) // 같은 ID의 노드가 들어 있는 새 작품
    a.states.keep([next]); a.states.setActive(next)
    expect(a.live.pendingState.size).toBe(0); expect(a.states.size()).toBe(0)
    a.edit([{ type: 'edge.connect', args: { edge: { id: 'edge-d1-sound', source: { nodeId: to, portId: 'coherence' }, target: TO_SOUND }, replace: true } }], next)
    a.frame(3, next)
    expect(a.live.entries.has(to)).toBe(true); expect(a.live.stateResults).toEqual([]) // 새 작품의 노드는 처음부터
    a.store.undo(); a.store.redo() // 버린 작품의 기록이 움직여도(구독을 끊음)
    expect(a.live.pendingState.size).toBe(0)
  })

  it('치우기(dispose): 묶음·기다리던 상태·구독을 모두 버리고, 그 뒤에도 다시 쓸 수 있다', () => {
    const a = rig(firstArtworkProject()); a.frame(10)
    const paste = buildFragmentPaste(a.doc(), fragSnap.ruleJson, {}, 'z1', fragSnap.state), to = paste.idOf.get(SIM)!
    a.insert(paste)
    const form = formPlan(a.doc(), 'z2'), fid = form.idOf.get(FORM)!
    a.insert(form); a.frame(3) // 표면은 들어감 · 입자는 기다림
    expect(a.states.size()).toBe(2); expect(a.live.pendingState.has(to)).toBe(true); expect(a.live.stateResults).toEqual([{ nodeId: fid, ok: true }])
    a.states.dispose()
    expect(a.states.size()).toBe(0); expect(a.live.pendingState.size).toBe(0)
    a.store.undo(); a.frame(); a.store.redo(); a.frame(2)
    expect(a.live.pendingState.size).toBe(0); expect(a.live.stateResults).toHaveLength(1)
    a.states.setActive(a.store)
    const again = formPlan(a.doc(), 'z3'), id3 = again.idOf.get(FORM)!
    a.insert(again); a.frame(); a.store.undo(); a.frame(); a.store.redo(); a.frame()
    exact(formOf(a, id3).d, recF.data[0]!); expect(a.states.size()).toBe(1)
  })
})

describe('SR04 — 원본·기록은 그대로', () => {
  it('뜯어 온 작품 · 라이브러리의 조각·기록·스냅샷은 위의 모든 붙이기·실행 취소·다시 실행 뒤에도 바뀌지 않았다', () => {
    expect(serializeProject(A1)).toBe(A1text); expect(serializeProject(S)).toBe(Stext)
    expect(libraryText()).toBe(library0)
    expect(serializeProject(firstArtworkProject())).toBe(A1text)
  })

  it('묶음은 기록을 만들지 않는다: 붙이기 = 실행 취소 한 칸, 실행 취소·다시 실행은 기록 칸을 그대로 옮길 뿐', () => {
    const a = rig(simExampleProject()); a.frame(5)
    const plan = formPlan(a.doc(), 'r1')
    const entry = a.insert(plan)
    const lens = () => [a.store.getHistory().past.length, a.store.getHistory().future.length]
    expect(lens()).toEqual([1, 0]); expect(Object.isFrozen(entry)).toBe(true)
    a.frame(3); a.store.undo(); a.frame(3)
    expect(lens()).toEqual([0, 1]); expect(a.store.getHistory().future[0]).toBe(entry)
    a.store.redo(); a.frame(3)
    expect(lens()).toEqual([1, 0]); expect(a.store.getHistory().past[0]).toBe(entry)
    expect(a.store.getCommittedState().revision).toBe(3) // 붙이기 1 + 실행 취소 1 + 다시 실행 1 — 묶음이 더한 변경 없음
  })
})
