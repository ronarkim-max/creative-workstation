/**
 * R0-STATE-FEEDBACK-01 — unit(진짜 DocumentStore · transaction · SimLive.step · applyState · createFragmentStateHistory — 알고리즘을 베끼지 않음. 화면·물리 소리 없음).
 * App.tsx와 같은 배선: createFragmentStateFeedback(simLive, { labelOf: 지금 화면 작품의 노드 이름, notify }).
 * 실패는 가짜 stateResults가 아니라 실제 엔진이 낸 것(붙인 노드를 고쳐 크기가 달라진 뒤 결과에 이음). 화면에서 보이는 것은 e2e/fragment-state-feedback.spec.ts.
 */
import { describe, expect, it } from 'vitest'
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { createDocumentStore, type DocumentStore } from '../model/history.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { SIM_NODE_TEMPLATE_ID as SIM, simExampleProject } from '../loop/particles.ts'
import { SimLive } from '../loop/sim-live.ts'
import { rulesFor } from '../loop/object.ts'
import { buildFragmentPaste, cutFragment } from '../loop/cut.ts'
import { TrajectoryRecorder } from '../loop/trajectory.ts'
import { transaction } from './editing.ts'
import { createFragmentStateHistory } from './fragment-state-history.ts'
import { createFragmentStateFeedback, failedStateNotice, pendingStateNote } from './fragment-state-feedback.ts'

const DT = 1 / 60
const tick = () => Promise.resolve() // 알림은 그 바퀴가 끝난 바로 뒤(microtask)
// 입자 조각: 입자 → 소리 예제에서 입자만 뜯음 + 그 순간 상태 담기(App의 "고친 대로 작품에 붙이기"가 쓰는 담은 상태)
const S = simExampleProject(), bookS = new SimLive(); bookS.recorder = new TrajectoryRecorder()
{ let t = 0; for (let k = 0; k < 180; k++) { t += DT; bookS.step(S, t, DT); bookS.lastT = t } }
const rS = rulesFor(S, { particles: [], shapes: [], sim: [{ nodeId: SIM, key: bookS.entries.get(SIM)!.key, indices: [0] }] })
const frag = cutFragment(S, rS.producers, rS.ruleNodes, [], { cutOut: ['node-sensor-noise', 'node-mapper'], carry: [SIM] }, 0, bookS)

/** 화면 하나(App과 같은 배선): 작품 + 결과 바퀴 장부 + 출발 상태 묶음 + 알림 길 */
function rig(doc: Project = firstArtworkProject()) {
  const live = new SimLive(), states = createFragmentStateHistory(live)
  let store = createDocumentStore(doc), t = 0
  const notices: string[] = []
  const wire = (s: DocumentStore) => createFragmentStateFeedback(live, { labelOf: (id) => s.getSnapshot().document.composition.nodes[id]?.label, notify: (text) => notices.push(text) })
  states.setActive(store)
  let feedback = wire(store)
  const frame = (n = 1) => { for (let i = 0; i < n; i++) { t += DT; live.step(store.getSnapshot().document, t, DT); live.lastT = t } }
  const run = (ops: Op[], label = '다른 변경') => { const r = store.dispatch(transaction(ops, label)); if (!r.ok) throw Error(r.error.message); return r.entry }
  /** App.tsx pasteFragment와 같은 순서: 만들기 → dispatch → fragmentStates.insert */
  const paste = (suffix: string, useState = true) => { const plan = buildFragmentPaste(store.getSnapshot().document, frag.ruleJson, { useState }, suffix, frag.state); states.insert(store, run(plan.ops, '조각 붙이기'), plan.stateFor); return { to: plan.idOf.get(SIM)!, states: plan.stateFor.size } }
  const count = (nodeId: string, base: number): Op => ({ type: 'param.set', args: { nodeId, paramId: 'count', base } })
  const connect = (nodeId: string, id: string): Op => ({ type: 'edge.connect', args: { edge: { id, source: { nodeId, portId: 'coherence' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } }, replace: true } })
  /** App: 화면 작품이 바뀜(useLayoutEffect 정리 → 다시 배선 · fragmentStates.setActive) */
  const switchTo = (s: DocumentStore) => { feedback.dispose(); store = s; states.setActive(s); feedback = wire(s) }
  return { live, states, notices, frame, run, paste, count, connect, switchTo, store: () => store, label: (id: string) => store.getSnapshot().document.composition.nodes[id]!.label, dispose: () => feedback.dispose(), remount: () => { feedback.dispose(); feedback = wire(store) } }
}

describe('SF01 — 실제로 넣어 보다 못 넣으면 기존 알림 한 번: 어느 노드가 처음부터 시작했는지', () => {
  it('붙이기 → 붙인 노드를 고침(입자 수) → 결과에 이음: 실패한 시도가 알림 하나로 · 목록은 비워짐', async () => {
    const a = rig(); a.frame(30)
    const { to, states } = a.paste('f1'); expect(states).toBe(1)
    a.frame(5); await tick()
    expect(a.notices).toEqual([]) // 아직 잇지 않음 = 기다림(실패 아님)
    a.run([a.count(to, 200)]); a.frame(3); await tick()
    expect(a.notices).toEqual([]) // 고치기만으로는 시도가 아님
    a.run([a.connect(to, 'e1')]); a.frame(); await tick()
    expect(a.notices).toEqual([failedStateNotice([a.label(to)])])
    expect(a.notices[0]).toContain('담은 상태를 넣지 못했어요'); expect(a.notices[0]).toContain(a.label(to)); expect(a.notices[0]).toContain('처음부터 시작')
    expect(a.live.stateResults).toEqual([]) // 읽으면서 비움(쌓이지 않음)
    expect(a.live.entries.has(to)).toBe(true) // 그 노드는 처음부터 돌고 있음 — 막지 않음
    a.frame(120); await tick()
    expect(a.notices).toHaveLength(1) // 같은 시도를 다시 알리지 않음
  })
  it('그 붙이기를 실행 취소 → 다시 실행(같은 길): 다시 넣어 보고 또 못 넣으면 한 번 더', async () => {
    const a = rig(); a.frame(30)
    const { to } = a.paste('f2'); a.run([a.count(to, 200), a.connect(to, 'e2')]); a.frame(); await tick()
    expect(a.notices).toHaveLength(1)
    a.store().undo(); a.store().undo(); a.frame(3); await tick()
    expect(a.notices).toHaveLength(1) // 되돌린 것만으로는 알림 없음
    a.store().redo(); a.frame(3); await tick()
    expect(a.notices).toHaveLength(1) // 다시 붙였지만 아직 잇지 않음 = 기다림
    a.store().redo(); a.frame(); await tick()
    expect(a.notices).toEqual([failedStateNotice([a.label(to)]), failedStateNotice([a.label(to)])])
    a.frame(60); await tick()
    expect(a.notices).toHaveLength(2)
  })
})

describe('SF02 — 거짓 실패 없음 · 성공을 단정하지 않음', () => {
  it('고치지 않고 이음(넣기 됨) · 처음부터 고름 · 보통 바퀴와 편집: 알림 없음', async () => {
    const a = rig(); a.frame(30)
    const ok = a.paste('s1'); a.run([a.connect(ok.to, 'e3')]); a.frame(60); await tick()
    expect(a.live.entries.has(ok.to)).toBe(true)
    const fresh = a.paste('s2', false); expect(fresh.states).toBe(0)
    a.run([a.count(fresh.to, 150), a.connect(fresh.to, 'e4')]); a.frame(60); await tick()
    expect(a.notices).toEqual([]) // true도 말하지 않는다(일부만 되살린 경우가 있어 "정확히"라고 할 수 없음)
    expect(a.live.stateResults).toEqual([]) // 성공 결과도 비움
  })
  it('글: 붙일 때는 조건부(넣어 봄·안 맞으면 처음부터) · 실패 글은 이유를 지어내지 않음', () => {
    expect(pendingStateNote(2)).toContain('담은 상태 2개'); expect(pendingStateNote(2)).toContain('안 맞으면 처음부터'); expect(pendingStateNote(2)).not.toContain('그 상태에서 시작')
    const two = failedStateNotice(['A', 'B']); expect(two).toContain('A, B'); expect(two).toContain('2개'); expect(two).not.toMatch(/때문|이유|크기|개수가/)
  })
})

describe('SF03 — 지금 화면 작품의 것만 · 한 번만 · 치우면 끝', () => {
  it('실패 · 성공 · 실패가 섞인 붙이기 셋(실제 엔진, 차례로 이음): 실패한 것만 각각 한 번', async () => {
    const a = rig(); a.frame(30)
    const p1 = a.paste('m1'), p2 = a.paste('m2'), p3 = a.paste('m3')
    a.run([a.count(p1.to, 200), a.count(p3.to, 250)])
    a.run([a.connect(p1.to, 'm-e1')]); a.frame(); await tick()
    expect(a.notices).toEqual([failedStateNotice([a.label(p1.to)])])
    a.run([a.connect(p2.to, 'm-e2')]); a.frame(); await tick()
    expect(a.notices).toHaveLength(1) // 맞는 것은 알림 없음
    a.run([a.connect(p3.to, 'm-e3')]); a.frame(); await tick()
    expect(a.notices).toHaveLength(2); expect(a.notices[1]).toBe(failedStateNotice([a.label(p3.to)]))
    expect(a.live.stateResults).toEqual([])
  })
  it('한 바퀴에 결과 여럿(모는 장부 — SimLive.step과 같은 순서: 하나 적고 알림을 되풀이): 실패만 알림 하나에 · 지금 작품에 없는 노드는 뺌 · 시작 때 남은 것은 버림', async () => {
    // 이 한 시험만 장부를 본뜬 것(알림 묶기·비우기만 봄) — 실제 엔진이 내는 실패는 위·아래 시험과 e2e
    const listeners = new Set<() => void>(), notices: string[] = []
    const book = { stateResults: [{ nodeId: 'stale', ok: false }], subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } } }
    const labels: Record<string, string> = { a: 'A', b: 'B', c: 'C', stale: 'Stale' }
    const f = createFragmentStateFeedback(book, { labelOf: (id) => labels[id], notify: (t) => notices.push(t) })
    expect(book.stateResults).toEqual([]) // 시작 때 남아 있던 것(누구 것인지 모름)은 버림
    for (const r of [{ nodeId: 'a', ok: false }, { nodeId: 'b', ok: true }, { nodeId: 'gone', ok: false }, { nodeId: 'c', ok: false }]) { book.stateResults.push(r); for (const l of listeners) l() }
    expect(notices).toEqual([]) // 그 바퀴가 끝난 바로 뒤에 한 번
    await tick()
    expect(notices).toEqual([failedStateNotice(['A', 'C'])]); expect(book.stateResults).toEqual([])
    for (const l of listeners) l(); await tick() // 결과 없는 알림(보통 바퀴)
    expect(notices).toHaveLength(1)
    f.dispose(); expect(listeners.size).toBe(0)
  })
  it('넣어 보기 전에 붙이기를 되돌림: 알림 없음', async () => {
    const a = rig(); a.frame(30)
    const { to } = a.paste('u1'); a.run([a.count(to, 200)])
    a.store().undo(); a.store().undo(); a.frame(60); await tick()
    expect(a.notices).toEqual([]); expect(a.live.pendingState.size).toBe(0)
  })
  it('같은 ID를 가진 다른 작품으로 바꿈: 앞 작품의 기다리던 상태·남은 결과가 새 작품 알림으로 새지 않음', async () => {
    const a = rig(); a.frame(30)
    const { to } = a.paste('x1'); a.run([a.count(to, 200)]); a.frame(3)
    const other = createDocumentStore(a.store().getSnapshot().document) // 같은 노드 ID(붙인 것까지)
    a.live.stateResults.push({ nodeId: to, ok: false }) // 바뀌는 순간 남아 있던 결과(누구 것인지 모름)
    a.switchTo(other)
    expect(a.live.stateResults).toEqual([])
    a.run([a.connect(to, 'x-e1')]); a.frame(60); await tick()
    expect(a.notices).toEqual([]) // 새 작품에서는 그 붙이기가 없었다 → 처음부터 도는 것이 맞고 실패 알림도 없음
  })
  it('여러 번 달고 치움: 구독이 남지 않고 알림은 한 번 · 치운 뒤에는 알리지 않음', async () => {
    const a = rig(); a.frame(30)
    for (let i = 0; i < 5; i++) a.remount()
    const { to } = a.paste('d1'); a.run([a.count(to, 200), a.connect(to, 'd-e1')]); a.frame(); await tick()
    expect(a.notices).toHaveLength(1)
    const p2 = a.paste('d2'); a.run([a.count(p2.to, 200), a.connect(p2.to, 'd-e2')])
    a.frame(); a.dispose(); await tick() // 알리기 직전에 치움
    a.frame(30); await tick()
    expect(a.notices).toHaveLength(1)
  })
})
