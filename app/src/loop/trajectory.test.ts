/**
 * PK-09 조각 상태·경계 궤적(E1 unit — 실제 계산: 화면 결과 바퀴와 같은 SimLive.step, 들쭉날쭉한 간격).
 * 작품 1(바람 → 입자 → 3D 표면 ↔ 발진기)을 "화면처럼" 돌리며 기록 → 뜯기 → 조각만 따로 같은 시각·간격·입력·상태로 돌려 원래 출력과 바퀴마다 비교.
 * 스펙 §20 PK-09 시험: 상태 있는 3D·입자·발진기 · seed 바뀜 · 사라진 외부 입력 · 입력 끊김 · 옛 판 · 1e-4 반올림 · 0 대체 경고 · 깨진 궤적 파일.
 */
import { describe, expect, it } from 'vitest'
import type { Project } from '../model/types.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { SimLive } from './sim-live.ts'
import { rulesFor } from './object.ts'
import { cutFragment } from './cut.ts'
import { midiInputNode } from './midi-input.ts'
import { exprNode } from './templates.ts'
import { readLibrary } from './library.ts'
import { TrajectoryRecorder, buildTrajectory, cleanTrajectory, hashOf, parseTrajectory, replayTrajectory, serializeTrajectory, tearTrajectory, type FragmentTrajectory } from './trajectory.ts'

const formSel = { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] }
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const jitter = (k: number) => 1 / 60 + (((k * 7919) % 13) - 6) * 0.0007 // 화면 바퀴처럼 들쭉날쭉(결정적)

interface RunOpts { ext?: (id: string, k: number) => number | undefined; change?: (k: number, p: Project) => Project | null; gapAt?: number; nudgeAt?: number }
function runLive(p0: Project, seconds: number, o: RunOpts = {}) {
  const book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
  let t = 0, p = p0, k = 0
  if (o.ext) book.externalInput = (id) => o.ext!(id, k)
  const n = Math.round(seconds * 60)
  for (k = 0; k < n; k++) {
    const dt = jitter(k); t += dt
    if (o.gapAt === k) rec.gap()
    const np = o.change?.(k, p); if (np) p = np
    book.step(p, t, dt); book.lastT = t
    if (o.nudgeAt === k) book.nudge({ nodeId: SIM, key: book.entries.get(SIM)!.key, indices: [1, 2, 3, 4, 5] }, 'reverse', 0, t, 0)
  }
  return { book, rec, p }
}
const tear = (book: SimLive, p: Project, cutOut: string[] = [], seconds = 2) => {
  const r = rulesFor(p, formSel), frag = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut, carry: [] }, 0)
  const got = tearTrajectory(book, p, frag, { seconds })
  if (!got) throw new Error('궤적 없음')
  return { frag, ...got }
}

describe('상태 있는 3D 형태·입자·발진기 — 조각만 따로 돌려도 원래 출력과 비트까지 같음', () => {
  const { book, p } = runLive(firstArtworkProject(), 4)
  const { frag, trajectory: tr, closure } = tear(book, p)
  it('뜯을 때 자동으로 궤적이 붙음(고를 것 없음): 바퀴 시각·간격 그대로 · 상태 슬롯 판·열쇠·난수 위치 · 반올림 없음', () => {
    expect(tr.ticks.t.length).toBeGreaterThan(100)
    expect(new Set(tr.ticks.dt.map((d) => d.toFixed(5))).size).toBeGreaterThan(3) // 간격까지 그대로
    const sim = tr.state.find((s) => s.kind === 'sim')!
    expect(sim.slotVersion).toBe(1); expect(sim.rounding).toBe(0); expect(sim.scalars.draws).toBeGreaterThan(300 * 3)
    expect(Array.from(book.entries.get(SIM)!.sim.x).length).toBe(sim.data[0]!.length)
    expect(tr.state.map((s) => s.kind).sort()).toEqual(['form', 'osc', 'sim'])
    expect(closure.trajectories?.[0]?.hash).toBe(tr.hash)
    expect(frag.closure.trajectories).toBeUndefined() // 원래 Closure는 그대로(궤적은 밖에 따로)
  })
  it('재현 검사: 입자(잡음 0.5 — 난수 위치까지 되살림)·3D 표면·발진기 전 구간 EXACT', () => {
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.mode).toBe('check')
    expect(r.state.every((s) => s.result === 'restored')).toBe(true)
    expect(r.outputs.length).toBeGreaterThanOrEqual(5)
    for (const o of r.outputs) expect(o.segments.map((s) => s.grade), o.key).toEqual(['EXACT'])
    expect(r.outputs[0]!.segments[0]!.evidence).toBe('RUNTIME_OBSERVED')
  })
  it('난수 위치를 되살리지 않으면(예산 0) 입자는 달라짐 — 시작 시각과 차를 말함, EXACT라고 하지 않음', () => {
    const r = replayTrajectory(tr, frag.ruleJson, closure, { rngBudget: 0 })
    const sim = r.outputs.find((o) => o.key === SIM)!
    expect(sim.worst).toBe('DIVERGED'); expect(sim.divergedAt).not.toBeNull()
    expect(r.warnings.join()).toMatch(/난수 위치를 되살리기엔 너무 김/)
  })
  it('고친 조각(Tension)을 원래 입력으로 구동 = drive(재현 검사 아님) — 차이가 고쳐서 생긴 것이라고 말함', () => {
    const r = replayTrajectory(tr, frag.ruleJson, closure, { edits: { params: { [FORM]: { tension: 3 } } } })
    expect(r.mode).toBe('drive')
    expect(r.outputs.find((o) => o.key === FORM)!.worst).toBe('DIVERGED')
    expect(r.warnings.join()).toMatch(/고친 조각을 원래 입력으로/)
  })
})

describe('경계 입력(소켓): 받은 그대로 / 다시 계산 / 기록 못 함', () => {
  const { book, p } = runLive(firstArtworkProject(), 3)
  it('바람·Mapper를 잘라 냄 → 입자.force·표면.push가 소켓 — 상태 노드가 받은 값 그대로(recorded), 그 값으로 구동하면 EXACT', () => {
    const { frag, trajectory: tr, closure } = tear(book, p, ['node-mapper', 'node-sensor-noise'])
    expect(tr.sockets.map((s) => `${s.key}:${s.status}`).sort()).toEqual([`${FORM}.push:recorded`, `${SIM}.force:recorded`])
    expect(closure.sockets.every((s) => s.record?.status === 'recorded' && s.record.trajectory === tr.hash)).toBe(true)
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    for (const o of r.outputs) expect(o.worst, o.key).toBe('EXACT')
    // 비교로 원래 입력을 끊으면(0으로) 달라짐 — 소켓이 실제로 출력을 만든다는 반대 확인
    const zero = { ...tr, sockets: [] }
    const z = replayTrajectory(zero, frag.ruleJson, closure)
    expect(z.outputs.find((o) => o.key === SIM)!.worst).toBe('DIVERGED')
    expect(z.warnings.join()).toMatch(/기록이 없어 0으로 대체/)
  })
  it('바람만 잘라 냄 → Mapper.in(상태 노드가 아님)은 기록에서 같은 함수로 다시 계산(reconstructed) · 근거 RECONSTRUCTED · 결과는 EXACT', () => {
    const { frag, trajectory: tr, closure } = tear(book, p, ['node-sensor-noise'])
    expect(tr.sockets.map((s) => s.status)).toEqual(['reconstructed'])
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.outputs.every((o) => o.worst === 'EXACT')).toBe(true)
    expect(r.outputs[0]!.segments[0]!.evidence).toBe('RECONSTRUCTED')
  })
  it('입자를 잘라 냄 → 표면.field는 그림 입력(not-available) — 단독 실행에서 0 대체 경고 · 표면·발진기는 달라짐', () => {
    const { frag, trajectory: tr, closure } = tear(book, p, [SIM])
    const field = tr.sockets.find((s) => s.portId === 'field')!
    expect(field.status).toBe('not-available')
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.outputs.find((o) => o.key === FORM)!.worst).toBe('DIVERGED')
    expect(r.outputs.find((o) => o.key === FORM)!.segments.every((s) => s.warnings.some((w) => /0 대체: Swarm field/.test(w)))).toBe(true)
  })
})

describe('사라진 외부 입력 · 입력 끊김 · 상태 사건', () => {
  const withMidi = () => apply(firstArtworkProject(), [
    { type: 'node.add', args: { node: midiInputNode('node-midi', { port: 'fake', channel: 1, cc: 7, source: 'fake' }), position: { x: 0, y: 0 } } },
    { type: 'edge.connect', args: { edge: { id: 'e-midi', source: { nodeId: 'node-midi', portId: 'value' }, target: { nodeId: FORM, portId: 'pulse' } } } },
  ])
  it('조각 안 MIDI가 0.5초 동안 값이 없었음 → 그 바퀴는 null로 기록(0 아님) · 원래도 0으로 계산 → 같게 재현되지만 그 구간에 경고', () => {
    const { book, p } = runLive(withMidi(), 3, { ext: (id, k) => (id === 'node-midi' ? (k > 120 && k < 150 ? undefined : 0.4 + 0.3 * Math.sin(k / 9)) : undefined) })
    const r0 = rulesFor(p, formSel), frag = cutFragment(p, r0.producers, [...r0.ruleNodes, 'node-midi'], [], { cutOut: [], carry: [] }, 0)
    const { trajectory: tr, closure } = tearTrajectory(book, p, frag, { seconds: 2 })!
    const midi = tr.externals.find((e) => e.nodeId === 'node-midi')!
    expect(midi.values.filter((v) => v === null).length).toBeGreaterThan(20)
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    const form = r.outputs.find((o) => o.key === FORM)!
    expect(form.worst).toBe('EXACT')
    expect(form.segments.some((s) => s.warnings.some((w) => /원래도 그 바퀴에 값이 없어/.test(w)))).toBe(true)
    expect(form.segments.length).toBeGreaterThan(1) // 경고 있는 구간이 따로
    expect(tr.effects.find((e) => e.nodeId === 'node-midi')!.resources.join()).toMatch(/바깥 입력 midi/)
  })
  it('바깥(조각 밖) MIDI가 사라지면 소켓 기록은 그 바퀴 실제로 받은 값(0) — 지어내지 않음', () => {
    const { book, p } = runLive(withMidi(), 2.5, { ext: (_id, k) => (k > 100 ? undefined : 0.9) })
    const { frag, trajectory: tr, closure } = tear(book, p, ['node-midi'], 2)
    // MIDI를 잘라 냄 → pulse(발진기 박동 + MIDI 더하기)는 섞인 입력 — 바깥 몫만 기록에서 다시 계산(그 바퀴 실제로 받은 0 그대로)
    const pulse = tr.sockets.find((s) => s.portId === 'pulse')!
    expect(pulse.status).toBe('reconstructed')
    expect(pulse.values).toContain(0.9) // 앞(k ≤ 100)은 받은 값
    expect(pulse.values.slice(-30).every((v) => v === 0)).toBe(true) // 사라진 뒤는 그 바퀴 실제로 받은 0(지어낸 값·마지막 값 유지 아님)
    expect(replayTrajectory(tr, frag.ruleJson, closure).outputs.every((o) => o.worst === 'EXACT')).toBe(true)
  })
  it('기록이 끊기면(바퀴를 놓침) 끊긴 뒤 첫 체크포인트부터 담고, 앞은 이유와 함께 모름', () => {
    const { book, p } = runLive(firstArtworkProject(), 4, { gapAt: 180 })
    const { frag, trajectory: tr, closure } = tear(book, p, [], 2)
    expect(tr.unknown.some((u) => /기록이 끊겼음/.test(u.why))).toBe(true)
    expect(tr.window.from).toBeGreaterThanOrEqual(3 - 0.05)
    expect(replayTrajectory(tr, frag.ruleJson, closure).outputs.every((o) => o.worst === 'EXACT')).toBe(true)
  })
  it('구간 안의 한 번의 힘(입자 뒤집기)도 같은 바퀴 뒤에 다시 넣어 EXACT', () => {
    const { book, p } = runLive(firstArtworkProject(), 3, { nudgeAt: 150 })
    const { frag, trajectory: tr, closure } = tear(book, p, [], 1.5)
    expect(tr.events.length).toBe(1)
    expect(replayTrajectory(tr, frag.ruleJson, closure).outputs.find((o) => o.key === SIM)!.worst).toBe('EXACT')
    const without = replayTrajectory({ ...tr, events: [] }, frag.ruleJson, closure)
    expect(without.outputs.find((o) => o.key === SIM)!.worst).toBe('DIVERGED')
  })
})

describe('seed 바뀜 · 옛 판 · 멈춤/다시 시작(상태 무효)', () => {
  it('돌던 중 입자 seed를 바꿈 → 입자가 처음부터 다시 생김(무효 경계) · 그 앞은 옛 판 · 궤적은 바뀐 뒤부터', () => {
    const { book, p } = runLive(firstArtworkProject(), 4, { change: (k, q) => (k === 150 ? apply(q, [{ type: 'param.set', args: { nodeId: SIM, paramId: 'seed', base: 42 } }]) : null) })
    const { frag, trajectory: tr, closure } = tear(book, p, [], 3.5)
    expect(tr.invalidations.some((x) => x.nodeId === SIM)).toBe(true)
    expect(tr.unknown.some((u) => /옛 판/.test(u.why))).toBe(true)
    expect(tr.window.from).toBeGreaterThan(2.4)
    expect(replayTrajectory(tr, frag.ruleJson, closure).outputs.every((o) => o.worst === 'EXACT')).toBe(true)
  })
  it('다른 seed의 조각에 이 궤적을 쓰면: 지문이 다름(drive) · 상태 열쇠가 달라 처음부터 · 달라짐', () => {
    const { book, p } = runLive(firstArtworkProject(), 3)
    const { frag, trajectory: tr, closure } = tear(book, p)
    const other = frag.ruleJson.replace('"id":"seed","label":"Seed","base":11', '"id":"seed","label":"Seed","base":12')
    expect(other).not.toBe(frag.ruleJson)
    const r = replayTrajectory(tr, other, closure)
    expect(r.mode).toBe('drive')
    expect(r.state.find((s) => s.nodeId === SIM)!.result).toBe('failed')
    expect(r.outputs.find((o) => o.key === SIM)!.worst).toBe('DIVERGED')
    expect(r.warnings.join()).toMatch(/다른 판의 조각/)
  })
  it('구간 안에서 표면 Tension을 고침(같은 상태 이어받음) → 그 앞 바퀴는 옛 판으로 빠지고, 고친 뒤만 EXACT', () => {
    const { book, p } = runLive(firstArtworkProject(), 4, { change: (k, q) => (k === 170 ? apply(q, [{ type: 'param.set', args: { nodeId: FORM, paramId: 'tension', base: 2 } }]) : null) })
    const { frag, trajectory: tr, closure } = tear(book, p, [], 3)
    expect(tr.unknown.find((u) => /옛 판/.test(u.why))).toBeTruthy()
    expect(tr.window.from).toBeGreaterThan(170 / 60 - 0.2)
    expect(replayTrajectory(tr, frag.ruleJson, closure).outputs.every((o) => o.worst === 'EXACT')).toBe(true)
  })
  it('상태 식(prev)도 슬롯으로 담고 이어 돌림 — 식 글을 고치면 이름 붙인 상태는 처음부터라고 말함', () => {
    const base = apply(firstArtworkProject(), [
      { type: 'node.add', args: { node: exprNode('node-echo', 'acc = acc * 0.97 + x; prev * 0.5 + acc * 0.01'), position: { x: 0, y: 0 } } },
      { type: 'edge.connect', args: { edge: { id: 'e1', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'node-echo', portId: 'in' } } } },
      { type: 'edge.connect', args: { edge: { id: 'e2', source: { nodeId: 'node-echo', portId: 'out' }, target: { nodeId: FORM, portId: 'pulse' } } } },
    ])
    const { book, p } = runLive(base, 3)
    const r0 = rulesFor(p, formSel), frag = cutFragment(p, r0.producers, [...r0.ruleNodes, 'node-echo'], [], { cutOut: [], carry: [] }, 0)
    const { trajectory: tr, closure } = tearTrajectory(book, p, frag, { seconds: 2 })!
    expect(tr.state.find((s) => s.kind === 'expr')!.scalars.prev).toBeTypeOf('number')
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.outputs.find((o) => o.key === 'node-echo')!.worst).toBe('EXACT')
    expect(r.outputs.find((o) => o.key === FORM)!.worst).toBe('EXACT')
    const e = replayTrajectory(tr, frag.ruleJson, closure, { edits: { code: { 'node-echo': 'acc = acc * 0.9 + x; prev * 0.5 + acc * 0.01' } } })
    expect(e.state.find((s) => s.nodeId === 'node-echo')!.why).toMatch(/식 글이 바뀜/)
  })
  it('lag>0 입자: 지난 방향 기록은 꺼낼 길이 없음(숨은 상태) — partial이라고 말하고 EXACT라고 하지 않음', () => {
    const { book, p } = runLive(apply(firstArtworkProject(), [{ type: 'param.set', args: { nodeId: SIM, paramId: 'lag', base: 3 } }]), 3)
    const { frag, trajectory: tr, closure } = tear(book, p)
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.state.find((s) => s.nodeId === SIM)!.result).toBe('partial')
    expect(r.outputs.find((o) => o.key === SIM)!.worst).not.toBe('EXACT')
    expect(r.outputs.find((o) => o.key === SIM)!.segments[0]!.warnings.join()).toMatch(/출발 상태를 다 넣지 못함/)
  })
})

describe('1e-4 반올림 · 저장/읽기 · 깨진 궤적 파일', () => {
  const { book, p } = runLive(firstArtworkProject(), 3)
  const { frag, trajectory: tr, closure } = tear(book, p)
  it('옛 담은 상태(StateSnapshot, 0.0001 반올림)에서 시작하면 어떤 구간도 EXACT가 아님(BOUNDED 이하)', () => {
    // 체크포인트 시각의 장부 상태를 옛 방식으로 반올림해 담은 것처럼
    const noState: FragmentTrajectory = { ...tr, state: [] }
    const exact = replayTrajectory(tr, frag.ruleJson, closure)
    expect(exact.outputs.every((o) => o.worst === 'EXACT')).toBe(true)
    // 원래 상태를 반올림한 스냅샷
    const legacy = tr.state.filter((s) => s.kind === 'form').map((s) => ({ nodeId: s.nodeId, slot: s.slot, kind: 'form' as const, key: s.key, t: s.t, data: [s.data[0]!.map((v) => Math.round(v * 1e4) / 1e4), s.data[1]!.map((v) => Math.round(v * 1e4) / 1e4), [Math.round(s.scalars.angle! * 1e4) / 1e4]], rounding: 1e-4 as const }))
    const r = replayTrajectory(noState, frag.ruleJson, closure, { legacyState: legacy })
    expect(r.state.find((s) => s.nodeId === FORM)!.result).toBe('rounded')
    const f = r.outputs.find((o) => o.key === FORM)!
    expect(f.segments.some((s) => s.grade === 'EXACT')).toBe(false)
    expect(f.segments[0]!.warnings.join()).toMatch(/반올림/)
  })
  it('저장 → 읽기: 숫자 비트까지 그대로(해시 같음) — 읽은 궤적으로도 EXACT', () => {
    const back = parseTrajectory(serializeTrajectory(tr))
    expect(back.ok).toBe(true)
    if (!back.ok) return
    expect(back.trajectory.hash).toBe(hashOf(back.trajectory))
    expect(back.trajectory.state[0]!.data[0]).toEqual(tr.state[0]!.data[0])
    expect(replayTrajectory(back.trajectory, frag.ruleJson, closure).outputs.every((o) => o.worst === 'EXACT')).toBe(true)
  })
  it('깨진 파일: JSON 아님 · 값 하나 바뀜(해시) · 바퀴 수 어긋남 · 새 판 · 옛 판 · 종류 다름 — 모두 거절하고 이유', () => {
    const text = serializeTrajectory(tr)
    expect(parseTrajectory(text.slice(0, -20))).toMatchObject({ ok: false, problems: [expect.stringMatching(/JSON이 아님/)] })
    const o = JSON.parse(text) as FragmentTrajectory
    o.outputs[0]!.values[3] = 0.123456
    expect(cleanTrajectory(o)).toMatchObject({ ok: false, problems: [expect.stringMatching(/해시가 맞지 않음/)] })
    const short = JSON.parse(text) as FragmentTrajectory; short.sockets = [{ ...short.outputs[0]!, portId: 'x', domain: 'control', from: '', status: 'recorded', why: '', values: [1, 2] } as never]
    expect((cleanTrajectory(short) as { problems: string[] }).problems.join()).toMatch(/소켓 기록 값이 깨짐/)
    expect((cleanTrajectory({ ...o, version: 2 }) as { problems: string[] }).problems[0]).toMatch(/새 판/)
    expect((cleanTrajectory({ ...o, version: 0 }) as { problems: string[] }).problems[0]).toMatch(/옛 판/)
    expect((cleanTrajectory({ ...o, kind: 'x' }) as { problems: string[] }).problems[0]).toMatch(/종류 표시가 다름/)
    expect((cleanTrajectory({ ...JSON.parse(text), state: [{ nodeId: 'a', kind: 'sim', key: 'k', data: [[1, 'x']], scalars: {}, hidden: [] }] }) as { problems: string[] }).problems.join()).toMatch(/상태 기록이 깨짐/)
  })
  it('라이브러리에 저장 → 다시 읽기: 궤적 그대로(EXACT 유지) · 깨진 궤적은 항목을 살리고 이유를 남김(조용히 버리지 않음)', () => {
    const item = { id: 'obj-1', kind: 'capture', name: 'x', nameEdited: false, folder: '', tags: [], createdAt: 1, seconds: 2, media: [], traits: {}, preview: [],
      record: { t: [0, 1], wind: [0, 0], speed: [0, 0], gaps: [], truncated: false, projectJson: '{}', revision: 0 },
      object: { particles: [], shapes: [], path: [], ruleNodeIds: frag.nodes, includedIds: [], ruleJson: frag.ruleJson, closure, trajectory: tr } }
    const raw = JSON.stringify({ version: 1, items: [item], externals: [] })
    const back = readLibrary({ getItem: () => raw }).items[0]!.object!
    expect(back.trajectory?.hash).toBe(tr.hash)
    expect(replayTrajectory(back.trajectory!, back.ruleJson, back.closure!).outputs.every((o) => o.worst === 'EXACT')).toBe(true)
    const bad = JSON.parse(raw); bad.items[0].object.trajectory.ticks.t[5] = -1
    const b2 = readLibrary({ getItem: () => JSON.stringify(bad) }).items[0]!.object!
    expect(b2.trajectory).toBeUndefined()
    expect(b2.trajectoryBroken).toMatch(/바퀴 시각이 앞으로 가지 않음/)
    // 한 번 더 저장·읽기 해도 이유는 남음
    const b3 = readLibrary({ getItem: () => JSON.stringify({ version: 1, items: [{ ...bad.items[0], object: b2 }], externals: [] }) }).items[0]!.object!
    expect(b3.trajectoryBroken).toBe(b2.trajectoryBroken)
  })
  it('기록기가 없는 장부·기록 없는 기록기 → 궤적 없음(지어내지 않음)', () => {
    expect(tearTrajectory(new SimLive(), p, frag)).toBeNull()
    expect(buildTrajectory(new TrajectoryRecorder(), p, frag)).toBeNull()
  })
})
