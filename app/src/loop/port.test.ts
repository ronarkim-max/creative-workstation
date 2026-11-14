/**
 * PK-10 — 작품 A에서 뜯은 조각을 **다른 작품 B**(노드 ID·장면이 다름)에 이식(E1 unit — 화면 결과 바퀴와 같은 SimLive.step·controlAt).
 * A = 작품 1(바람 → 입자 → 3D 표면 ↔ 발진기)을 들쭉날쭉한 바퀴로 돌리며 기록(PK-09) → 3D 표면을 뜯음.
 * B = 입자 → 소리 예제의 모든 ID를 바꾼 다른 작품. 스펙 §20 PK-10 시험: 표면 energy → B 소리 FM, 재생 시간과 데이터가 이어진 결과 차이,
 * Undo/Redo 한 번, 저장/다시 열기(원래 ID·같은 새 규칙 해시), 옛 파일, + §12.3 MAP-02 관찰 범위·단위·0-지연 고리·바깥 쓰기 제외·ID 대응표.
 */
import { describe, expect, it } from 'vitest'
import type { Project } from '../model/types.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createDocumentStore } from '../model/history.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import { parseExpr, runExpr } from '../model/expr.ts'
import { firstArtworkProject } from './artwork.ts'
import { FORM_NODE_TEMPLATE_ID as FORM } from './form3d.ts'
import { SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { simExampleProject } from './particles.ts'
import { SimLive } from './sim-live.ts'
import { rulesFor, extractRule } from './object.ts'
import { applyState, buildAssembly, cutFragment, LINEAGE_TAG } from './cut.ts'
import { closureOf } from './closure.ts'
import { remapSockets, remapTrajectory } from './trajectory-remap.ts'
import { TrajectoryRecorder, fitTrajectoryBudget, hashOf, replayTrajectory, tearTrajectory, cleanTrajectory, type FragmentTrajectory } from './trajectory.ts'
import { conflictsOf, fillByRole, mappingFor, planPort, type PortPart } from './port-plan.ts'
import { comparePort } from './port-compare.ts'
import { defaultMapping, mapNumber, mappingSource, observedRange, PORT_MAPPING_TAG } from './port-map.ts'
import { environmentOf, runProject } from './port-run.ts'
import { PORT_STATE_DEFAULT } from './port-state.ts'

const formSel = { particles: [], shapes: [], form: [{ nodeId: FORM, key: '4|5', vertex: 0 }] }
const jitter = (k: number) => 1 / 60 + (((k * 7919) % 13) - 6) * 0.0007
function runLive(p: Project, seconds: number) {
  const book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
  let t = 0
  for (let k = 0; k < Math.round(seconds * 60); k++) { const dt = jitter(k); t += dt; book.step(p, t, dt); book.lastT = t }
  return { book, rec }
}
/** 다른 작품 B: 같은 계산 노드라도 ID·작품 ID가 다름(§12.3 "B의 노드 ID가 달라도") */
function otherWork(p0: Project = simExampleProject(), prefix = 'b-'): Project {
  const s = serializeProject(p0).replaceAll('"node-', `"${prefix}node-`).replaceAll('"edge-', `"${prefix}edge-`)
  const r = parseProject(s); if (!r.ok) throw new Error(r.error.message)
  return { ...r.document, id: `other-${prefix}work` }
}
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }

// A: 작품 1을 4초 돌리고 3D 표면을 뜯음(입자·바람·Mapper·발진기는 바깥으로 — push·pulse·field가 소켓)
const A = firstArtworkProject(), A0 = serializeProject(A)
const { book } = runLive(A, 4)
const r0 = rulesFor(A, formSel)
const frag = cutFragment(A, r0.producers, r0.ruleNodes, [], { cutOut: [SIM, 'node-sensor-noise', 'node-mapper', 'node-osc-beat'], carry: [] }, 0)
const torn = tearTrajectory(book, A, frag, { seconds: 2 })!
const part: PortPart = { ruleJson: frag.ruleJson, closure: torn.closure, trajectory: torn.trajectory }
const B = otherWork(), B0 = serializeProject(B)

describe('이식 계획 — ID가 다른 B에서 역할·형태·의미로 후보 찾기 + 관찰 범위', () => {
  const plan = planPort(part, B)
  it('잘린 입력 push: B 후보 중 원래와 역할이 같은(mapper의 out) B의 Mapper가 맨 앞 · A에서 실제로 받은 범위(받은 그대로)', () => {
    const s = plan.sockets.find((x) => x.socket.portId === 'push')!
    expect(s.socket.fromKind).toBe('mapper'); expect(s.socket.fromPort).toBe('out')
    expect(s.candidates[0]!.nodeId).toBe('b-node-mapper')
    expect(s.candidates[0]!.match.join()).toMatch(/역할이 같음/)
    expect(s.a?.evidence).toBe('RUNTIME_OBSERVED'); expect(s.a!.n).toBe(torn.trajectory.ticks.t.length)
    expect(s.candidates[0]!.observed!.n).toBeGreaterThan(100) // B를 돌려 잰 범위
    expect(s.need).toBe('optional')
  })
  it('그림 입력 field: 숫자로 못 채움(required) · B의 그림 출력(입자)만 후보', () => {
    const s = plan.sockets.find((x) => x.socket.portId === 'field')!
    expect(s.need).toBe('required'); expect(s.a).toBeNull()
    expect(s.candidates.map((c) => c.nodeId)).toEqual(['b-node-particles-sim'])
  })
  it('조각 출력 energy: B의 소리 mod가 후보 · A에서 낸 범위는 기록 그대로(상태 노드 출력)', () => {
    const o = plan.outlets.find((x) => x.portId === 'energy')!
    expect(o.a?.evidence).toBe('RUNTIME_OBSERVED')
    expect(o.targets.some((t) => t.nodeId === 'b-node-audio-fm' && t.portId === 'mod')).toBe(true)
    expect(o.targets.find((t) => t.nodeId === 'b-node-audio-fm' && t.portId === 'mod')!.replaces).toBe('Particles (실제 시뮬레이션)')
  })
  it('상태: 노드마다 고름 · 뜯은 순간 정확한 기록이 있음 · 기본은 PORT_STATE_DEFAULT 한 곳(STATE-DEFAULT-01: 뜯은 순간 상태에서)', () => {
    expect(PORT_STATE_DEFAULT).toBe('captured')
    const s = plan.state.find((x) => x.nodeId === FORM)!
    expect(s.available).toBe('exact'); expect(s.carry).toBe(true) // 기본 = 담음(STATE-DEFAULT-01)
    expect(planPort(part, B, { stateDefault: 'fresh' }).state.find((x) => x.nodeId === FORM)!.carry).toBe(false) // 처음부터도 한 곳에서 고를 수 있음
  })
  it('역할로 채우기는 사람이 누를 때만 — 후보가 하나뿐인 곳만(push ← B Mapper)', () => {
    const f = fillByRole(plan)
    expect(f.sockets![`${FORM}.push`]).toEqual({ nodeId: 'b-node-mapper', portId: 'out' })
    expect(Object.keys(f.outlets ?? {})).toEqual([]) // 원래 보내던 곳(발진기 coupling)과 역할이 같은 입력이 B에 없음 → 비워 둠
  })
  it('바깥 프로그램으로 쓰는 노드는 출력 후보에서 빠지고 이유를 말함(PK-18 전 새 쓰기 금지)', () => {
    const W = apply(B, [{ type: 'node.add', args: { node: { id: 'b-writer', kind: 'mapper', label: 'Blender 값 쓰기', mock: false, effects: ['external-write'], ports: [{ id: 'in', label: 'in', direction: 'in', domain: 'control', accepts: 'single' }, { id: 'out', label: 'out', direction: 'out', domain: 'control' }], params: [], feedthrough: [['in', 'out']] }, position: { x: 0, y: 0 } } }])
    const o = planPort(part, W).outlets.find((x) => x.portId === 'energy')!
    expect(o.targets.some((t) => t.nodeId === 'b-writer')).toBe(false)
    expect(o.excluded.find((x) => x.label.startsWith('Blender 값 쓰기'))!.why).toMatch(/바깥 쓰기를 켜지 않음/)
  })
})

describe('MAP-02·TYPE-01 기본 Mapping — 관찰 범위 → 받던 범위, 관찰 부족이면 정하지 않음', () => {
  const r = (min: number, max: number) => observedRange([min, max], '시험')!
  it('단위 모름 + 둘 다 관찰: 선형 범위 바꾸기(MAP-02) — 식 노드 글이 같은 계산', () => {
    const m = defaultMapping({ src: r(0, 2), dst: r(10, 20), srcName: 'B', dstName: 'A' })
    expect(m.mode).toBe('range'); expect(m.basis).toBe('MAP-02')
    expect(mapNumber(m, 1)).toBe(15)
    const src = mappingSource(m)!; expect(parseExpr(src).ok).toBe(true)
    for (const x of [-1, 0, 0.37, 2, 5]) expect(runExpr(src, x, 0).value).toBeCloseTo(mapNumber(m, x), 12)
  })
  it('같은 단위면 그대로(물리 뜻) · 같은 차원 다른 단위면 배율만(TYPE-01) · 차원이 다르면 못 이음', () => {
    expect(defaultMapping({ srcUnit: 'Hz', dstUnit: 'Hz', src: r(0, 1), dst: r(5, 6), srcName: 'B', dstName: 'A' }).mode).toBe('none')
    const u = defaultMapping({ srcUnit: 'ms', dstUnit: 's', src: null, dst: null, srcName: 'B', dstName: 'A' })
    expect(u.mode).toBe('units'); expect(mapNumber(u, 250)).toBeCloseTo(0.25, 12)
    expect(defaultMapping({ srcUnit: 'Hz', dstUnit: 's', src: null, dst: null, srcName: 'B', dstName: 'A' }).flags).toContain('차원이 다른 단위')
  })
  it('관찰이 없거나 한 값뿐이면 범위를 정하지 않고 그대로 + 확인 필요(지어내지 않음)', () => {
    for (const m of [defaultMapping({ src: null, dst: r(0, 1), srcName: 'B', dstName: 'A' }), defaultMapping({ src: r(0, 1), dst: null, srcName: 'B', dstName: 'A' }), defaultMapping({ src: r(3, 3), dst: r(0, 1), srcName: 'B', dstName: 'A' }), defaultMapping({ src: r(0, 1), dst: r(0.3, 0.3), srcName: 'B', dstName: 'A' })]) {
      expect(m.mode).toBe('none'); expect(m.flags.join()).toMatch(/확인 필요/)
    }
  })
  it('B 바람 → 붙인 표면 push에 끼운 Mapping: B에서 그 입력이 받는 값이 A에서 받던 범위 안(같은 바퀴)', () => {
    const plan = planPort(part, B), key = `${FORM}.push`, pick = { nodeId: 'b-node-mapper', portId: 'out' }
    const m = mappingFor(plan, key, pick)!
    expect(m.mode).toBe('range')
    const a = buildAssembly(B, part.ruleJson, {}, part.closure!, { sockets: { [key]: pick }, outlets: { [`${FORM}.energy`]: { nodeId: 'b-node-audio-fm', portId: 'mod' } }, maps: { [key]: m }, lineage: plan.lineage }, 'p1', [])
    const mid = a.mappings.get(key)!
    expect(a.after.composition.nodes[mid]!.tags).toContain(PORT_MAPPING_TAG)
    const to = a.idOf.get(FORM)!
    const got = runProject(a.after, plan.gridB, { probes: [{ key: 'push', nodeId: to, portId: 'push', direction: 'in' }] }).probes[0]!.filter((v): v is number => v !== null)
    const want = plan.sockets.find((x) => x.key === key)!.a!
    expect(Math.min(...got)).toBeGreaterThanOrEqual(want.min - 1e-9); expect(Math.max(...got)).toBeLessThanOrEqual(want.max + 1e-9)
    expect(Math.max(...got) - Math.min(...got)).toBeGreaterThan((want.max - want.min) * 0.99) // 범위 전체를 씀
  })
})

describe('기준선(A 원래 입력) vs B에서 — 재생 시간과 데이터가 이어진 차이', () => {
  const plan = planPort(part, B)
  const energy = { [`${FORM}.energy`]: { nodeId: 'b-node-audio-fm', portId: 'mod' } }
  it('표면 energy → B 소리 mod: B가 받는 값이 이식 전과 달라지고, 바퀴마다 = Mapping(붙인 표면의 energy)', () => {
    const m = mappingFor(plan, `${FORM}.energy`, energy[`${FORM}.energy`])!
    const c = comparePort(B, part, plan, {}, { outlets: energy, maps: { [`${FORM}.energy`]: m } })
    expect(c.problems).toEqual([])
    expect(c.baseline.kind).toBe('trajectory')
    const tgt = c.targets[0]!
    expect(tgt.diff.maxAbs!).toBeGreaterThan(1e-3); expect(tgt.diff.divergedAt).not.toBeNull()
    const out = c.outputs.find((x) => x.key === `out:${FORM}.energy`)!
    expect(out.ran).toBe(true)
    // B가 받는 값(바퀴 k) = mapping(조각 energy 바퀴 k) — 같은 바퀴(B 바퀴 = A 기록 바퀴)
    const eAfter = runProject(c.after!, plan.gridB, { probes: [{ key: 'e', nodeId: c.idOf.get(FORM)!, portId: 'energy' }, { key: 'mod', nodeId: 'b-node-audio-fm', portId: 'mod', direction: 'in' }] })
    eAfter.probes[0]!.forEach((e, k) => { if (e !== null) expect(eAfter.probes[1]![k]).toBeCloseTo(mapNumber(m, e), 12) })
    expect(c.warnings.join()).toMatch(/안 이은 입력: .*Push/) // push를 안 이었으면 B에서 0
  })
  it('같은 입력이면 같다(비교가 다시 이은 것만 잼): 바람이 같은 B의 Mapper를 push에 그대로 이으면 표면 출력이 기준선과 비트까지 같음', () => {
    const c = comparePort(B, part, plan, {}, { sockets: { [`${FORM}.push`]: { nodeId: 'b-node-mapper', portId: 'out' } }, outlets: energy })
    // pulse(원래 발진기 박동)는 B에 없어 둘 다… 기준선은 A 기록, B는 0 → pulse가 실제로 0이 아니면 달라야 함
    const pulse = torn.trajectory.sockets.find((s) => s.portId === 'pulse')!
    const pulseMoved = pulse.values.some((v) => v !== null && v !== 0)
    const e = c.outputs.find((x) => x.key === FORM)!
    expect(e.ran).toBe(true)
    if (pulseMoved) expect(e.diff.divergedAt).not.toBeNull()
    // 기준선에서도 pulse를 0으로 고정하면(사람이 고정 값 0) 둘이 같아야 함 — B 쪽 pulse 소켓은 안 이음(0), field도 둘 다 없음
    const same = comparePort(B, part, plan, { sockets: { [`${FORM}.pulse`]: 0 } }, { sockets: { [`${FORM}.push`]: { nodeId: 'b-node-mapper', portId: 'out' } }, outlets: energy })
    for (const o of same.outputs.filter((x) => !x.key.startsWith('out:'))) expect(o.diff.maxAbs, o.key).toBe(0)
  })
  it('B의 바람을 바꾸면 push가 달라져 표면도 달라짐 — 처음 달라진 시각을 말함', () => {
    const B2 = apply(B, [{ type: 'param.set', args: { nodeId: 'b-node-sensor-noise', paramId: 'rate', base: 0.93 } }])
    const p2 = planPort(part, B2)
    const c = comparePort(B2, part, p2, { sockets: { [`${FORM}.pulse`]: 0 } }, { sockets: { [`${FORM}.push`]: { nodeId: 'b-node-mapper', portId: 'out' } }, outlets: energy })
    const e = c.outputs.find((x) => x.key === FORM)!
    expect(e.diff.divergedAt).not.toBeNull(); expect(e.diff.maxAbs!).toBeGreaterThan(0)
  })
  it('결과에 닿지 않게 이으면(출력 안 보냄) 조각은 B에서 돌지 않는다고 말함 — 0을 결과라고 하지 않음', () => {
    const c = comparePort(B, part, plan, {}, { sockets: { [`${FORM}.push`]: { nodeId: 'b-node-mapper', portId: 'out' } } })
    expect(c.outputs.find((x) => x.key === FORM)!.ran).toBe(false)
    expect(c.outputs.find((x) => x.key === FORM)!.note).toMatch(/결과에 닿지 않아/)
  })
  it('B 결과 화면 기록이 있으면 그 바퀴(실제 간격)로 B를 돌림', () => {
    const live = runLive(B, 3)
    const env = environmentOf(live.rec, B)!
    expect(env.t.length).toBeGreaterThan(100)
    const p = planPort(part, B, { env })
    expect(p.gridB.from).toMatch(/작품 B의 결과 화면 기록/)
    const c = comparePort(B, part, p, {}, { outlets: energy }, { env })
    expect(c.bGrid).toMatch(/작품 B의 결과 화면 기록/)
    expect(c.targets[0]!.diff.compared).toBe(env.t.length)
  })
})

describe('붙이기 — 실행 취소 한 번 · 원본(A·B·라이브러리) 보호 · 저장/다시 열기 · 상태', () => {
  const plan = planPort(part, B)
  const key = `${FORM}.push`, pick = { nodeId: 'b-node-mapper', portId: 'out' }
  const choice = { sockets: { [key]: pick }, outlets: { [`${FORM}.energy`]: { nodeId: 'b-node-audio-fm', portId: 'mod' } }, maps: { [key]: mappingFor(plan, key, pick)! }, lineage: plan.lineage }
  const partCopy = JSON.stringify(part)
  it('한 트랜잭션: 실행 취소 한 번이면 B가 정확히 원래대로, 다시 하기 한 번이면 다시 · A·라이브러리 항목은 그대로', () => {
    const a = buildAssembly(B, part.ruleJson, {}, part.closure!, choice, 'u1', [])
    const store = createDocumentStore(B)
    expect(store.dispatch({ id: 't', label: '조각 다시 잇기', origin: 'user', ops: a.ops }).ok).toBe(true)
    const after = serializeProject(store.getSnapshot().document)
    expect(store.undo().ok).toBe(true)
    expect(serializeProject(store.getSnapshot().document)).toBe(B0)
    expect(store.redo().ok).toBe(true)
    expect(serializeProject(store.getSnapshot().document)).toBe(after)
    expect(serializeProject(A)).toBe(A0); expect(JSON.stringify(part)).toBe(partCopy)
    // B의 원래 노드는 하나도 지워지지 않음(single 입력의 원래 연결만 바뀜)
    for (const id of B.composition.nodeOrder) expect(store.getSnapshot().document.composition.nodes[id]).toBeTruthy()
  })
  it('저장 → 다시 열기: 붙인 노드 ID·출처 태그(원래 작품·노드·지문)·Mapping 그대로, 다시 뽑은 규칙 해시가 같음', () => {
    const a = buildAssembly(B, part.ruleJson, {}, part.closure!, choice, 'u2', [])
    const re = parseProject(serializeProject(a.after)); expect(re.ok).toBe(true)
    const doc = re.ok ? re.document : B
    const ids = [...a.idOf.values()]
    expect(extractRule(doc, ids)).toBe(extractRule(a.after, ids))
    const tag = doc.composition.nodes[a.idOf.get(FORM)!]!.tags!.find((t) => t.startsWith(LINEAGE_TAG))!
    expect(tag).toBe(`${LINEAGE_TAG}${A.id}:${FORM}:${frag.closure.lineage.fingerprint}`)
    expect(doc.composition.nodes[a.mappings.get(key)!]!.code!.source).toBe(mappingSource(choice.maps[key]))
  })
  it('ID 대응표로 궤적 열쇠를 옮기면 B 안의 그 조각을 같은 기록으로 다시 잴 수 있음 — 고치지 않았으면 재현 검사(A에서 잰 것과 비트까지 같음), 고쳤으면 drive', () => {
    const a = buildAssembly(B, part.ruleJson, {}, part.closure!, choice, 'u3', [])
    const ids = [...a.idOf.values()], rule = extractRule(a.after, ids)
    const m = remapTrajectory(torn.trajectory, a.idOf, rule, part.ruleJson)
    expect(m.sameRule).toBe(true)
    expect(cleanTrajectory(m.trajectory).ok).toBe(true)
    const r = replayTrajectory(m.trajectory, rule, { sockets: remapSockets(torn.closure.sockets, a.idOf) })
    // B에서 실제로 이은 인터페이스로는(펄스·그림 입력 안 이음) 원래와 달라짐 — 그렇다고 말함(EXACT라 하지 않음)
    expect(replayTrajectory(m.trajectory, rule, closureOf(a.after, ids, rule, 0)).outputs.some((o) => o.worst !== 'EXACT')).toBe(true)
    expect(r.mode).toBe('check')
    // A에서 같은 조각을 잰 것과 비트까지 같은 결과(ID만 다름) — 그림 입력 field(입자)는 원래도 기록 못 함이라 두 쪽 다 같은 곳에서 달라짐
    const r0 = replayTrajectory(torn.trajectory, part.ruleJson, torn.closure)
    expect(r.outputs.map((o) => [o.key, o.worst, o.divergedAt])).toEqual(r0.outputs.map((o) => [a.idOf.get(o.nodeId)! + o.key.slice(o.nodeId.length), o.worst, o.divergedAt]))
    expect(r.series.map((x) => x.replay)).toEqual(r0.series.map((x) => x.replay))
    const edited = buildAssembly(B, part.ruleJson, { params: { [FORM]: { tension: 12 } } }, part.closure!, choice, 'u4', [])
    const ids2 = [...edited.idOf.values()], rule2 = extractRule(edited.after, ids2)
    expect(remapTrajectory(torn.trajectory, edited.idOf, rule2, part.ruleJson).sameRule).toBe(false)
  })
  it('통째로 뜯은 조각(입자·바람까지)을 B에 붙이고 대응표로 다시 재면 전 구간 EXACT(ID가 달라도 같은 계산)', () => {
    const whole = cutFragment(A, r0.producers, r0.ruleNodes, [], { cutOut: [], carry: [] }, 0)
    const tw = tearTrajectory(book, A, whole, { seconds: 1 })!
    const a = buildAssembly(B, whole.ruleJson, {}, tw.closure, {}, 'w1', [])
    const ids = [...a.idOf.values()], rule = extractRule(a.after, ids)
    const m = remapTrajectory(tw.trajectory, a.idOf, rule, whole.ruleJson)
    const r = replayTrajectory(m.trajectory, rule, { sockets: remapSockets(tw.closure.sockets, a.idOf) })
    expect(r.mode).toBe('check'); expect(r.outputs.length).toBeGreaterThanOrEqual(5)
    for (const o of r.outputs) expect(o.worst, o.key).toBe('EXACT')
  })
  it('상태: 노드마다 담으면 뜯은 순간 상태가 반올림 없이 들어감(결과 화면과 같은 넣기 — pendingState) · 안 담으면 처음부터', () => {
    const end = torn.trajectory.end!.state.find((s) => s.nodeId === FORM)!
    expect(end.rounding).toBe(0)
    expect(Array.from(book.forms.get(FORM)!.form.d)).toEqual(end.data[0]) // 뜯은 그 순간 장부 그대로
    const a = buildAssembly(B, part.ruleJson, {}, part.closure!, { ...choice, carry: { [FORM]: true }, records: torn.trajectory.end!.state }, 'u5', [])
    const to = a.idOf.get(FORM)!, snap = a.stateFor.get(to)!
    expect(snap.rounding).toBe(0)
    const live = new SimLive()
    live.pendingState.set(to, { snap, apply: applyState as never })
    live.step(a.after, 1 / 60, 1 / 60)
    expect(live.stateResults).toEqual([{ nodeId: to, ok: true }])
    expect(Array.from(live.forms.get(to)!.form.d)).toEqual(end.data[0])
    expect(buildAssembly(B, part.ruleJson, {}, part.closure!, { ...choice, carry: { [FORM]: false }, records: torn.trajectory.end!.state }, 'u6', []).stateFor.size).toBe(0)
  })
  it('0-지연 고리를 만드는 잇기는 막힘으로 알림(몰래 지연을 넣지 않음)', () => {
    const rule = extractRule(A, ['node-mapper']), cl = closureOf(A, ['node-mapper'], rule, 0)
    const mp: PortPart = { ruleJson: rule, closure: cl }
    const pl = planPort(mp, B)
    const ch = { sockets: { 'node-mapper.in': { nodeId: 'b-node-mapper', portId: 'out' } }, outlets: { 'node-mapper.out': { nodeId: 'b-node-mapper', portId: 'in' } } }
    const a = buildAssembly(B, rule, {}, cl, ch, 'z1', [])
    expect(conflictsOf(pl, ch, B, a.after).blocked.join()).toMatch(/Delay 없이 자기에게 돌아오는 고리/)
    expect(comparePort(B, mp, pl, {}, ch).conflicts.blocked.length).toBe(1)
  })
})

describe('옛 조각·옛 궤적(구형 파일)', () => {
  it('궤적·Closure가 없는 옛 라이브러리 항목: 계획은 되고(출력만 이을 수 있음) 기준선은 "잘린 입력 0 — 미검증"', () => {
    const old: PortPart = { ruleJson: frag.ruleJson }
    const plan = planPort(old, B)
    expect(plan.warnings.join()).toMatch(/옛 조각/)
    expect(plan.sockets).toEqual([])
    expect(plan.outlets.find((o) => o.portId === 'energy')!.a).toBeNull()
    const c = comparePort(B, old, plan, {}, { outlets: { [`${FORM}.energy`]: { nodeId: 'b-node-audio-fm', portId: 'mod' } } })
    expect(c.baseline.kind).toBe('zero-inputs'); expect(c.warnings.join()).toMatch(/미검증/)
    expect(c.outputs.find((x) => x.key === FORM)!.ran).toBe(true)
  })
  it('PK-09 궤적(뜯은 순간 상태 없음)은 그대로 읽히고, 상태는 옛 담은 스냅샷(반올림)만 고를 수 있음', () => {
    const t9: FragmentTrajectory = JSON.parse(JSON.stringify(torn.trajectory)); delete t9.end; t9.hash = hashOf(t9)
    expect(cleanTrajectory(t9).ok).toBe(true)
    const legacy = cutFragment(A, r0.producers, r0.ruleNodes, [], { cutOut: [SIM, 'node-sensor-noise', 'node-mapper', 'node-osc-beat'], carry: [FORM] }, 0, book).state
    const plan = planPort({ ...part, trajectory: t9, state: legacy }, B)
    const s = plan.state.find((x) => x.nodeId === FORM)!
    expect(s.available).toBe('rounded'); expect(s.carry).toBe(true) // 뜯을 때 사람이 담기로 고름 → 그 선택 그대로
  })
  it('뜯은 순간 상태가 깨졌으면 궤적을 쓰지 않고 이유(조용히 고쳐 쓰지 않음 — 라이브러리는 이 이유를 trajectoryBroken에 남김, PK-09)', () => {
    const bad: FragmentTrajectory = JSON.parse(JSON.stringify(torn.trajectory)); bad.end!.state[0]!.data = [[Number.NaN]]
    bad.hash = hashOf(bad)
    const r = cleanTrajectory(JSON.parse(JSON.stringify(bad)))
    expect(r.ok).toBe(false); if (!r.ok) expect(r.problems.join()).toMatch(/뜯은 순간 상태 기록이 깨짐/)
  })
})

describe('PK-09 저장 상한 결함(PK-10에서 바로잡음): 앞을 남기고 뒤를 버리는데 "앞부분을 버림"이라고 적었음', () => {
  it('상한을 넘으면 출발 쪽(앞)을 남기고, 버린 것은 뒷부분이라고 정확히 적음', () => {
    const n = 20000, t: FragmentTrajectory = JSON.parse(JSON.stringify(torn.trajectory))
    t.ticks = { t: Array.from({ length: n }, (_, i) => 1 + i / 60), dt: Array.from({ length: n }, () => 1 / 60) }
    t.window = { from: 1 - 1 / 60, to: t.ticks.t[n - 1]!, requested: [0, t.ticks.t[n - 1]!] }
    for (const s of t.sockets) s.values = Array.from({ length: n }, () => 0)
    for (const s of t.outputs) s.values = Array.from({ length: n }, () => 0)
    t.unknown = []; t.limits = []
    const oldTo = t.window.to
    fitTrajectoryBudget(t)
    const keep = t.ticks.t.length
    expect(keep).toBeLessThan(n)
    expect(t.ticks.t[0]).toBe(1) // 앞(출발)은 남음
    const u = t.unknown.find((x) => /저장 상한/.test(x.why))!
    expect(u.why).toMatch(/뒷부분/); expect(u.from).toBeGreaterThan(t.window.to); expect(u.to).toBe(oldTo)
    expect(t.limits.join()).toMatch(/앞쪽만 담음/)
  })
})
