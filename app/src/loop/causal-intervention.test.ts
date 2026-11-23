/**
 * PK-14 기여·인과 검증(E1 unit — 실제 계산: 화면 결과 바퀴와 같은 SimLive.step·들쭉날쭉한 간격으로 기록 → PK-09 궤적 재생으로 개입 실험).
 * 스펙 PK-14 시험: 원인 하나 / 다중 원인 / 상호작용 / 숨은 cache / 짧은·긴 효과 / 되먹임 고리 / 늦은 반응 / 거울처럼 같이 움직이는 값.
 * 후보 평가 취향과 '기여 있음' 판정을 구별(바닥값 위 차이만) · 원본(작품·궤적) 불변 · 개입 결과로만 EXPERIMENT_SUPPORTED.
 */
import { describe, expect, it } from 'vitest'
import type { GraphNode, Project } from '../model/types.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createSeedProject } from '../model/seed.ts'
import { firstArtworkProject } from './artwork.ts'
import { SimLive } from './sim-live.ts'
import { cutFragment } from './cut.ts'
import { exprNode } from './templates.ts'
import { replyProblems } from './selection-contract.ts'
import { TrajectoryRecorder, hashOf, serializeTrajectory, type FragmentTrajectory } from './trajectory.ts'
import { causalExperiment, causalFacts, causalFragment, causalReply, causalTrajectory, correlation, windowOfAudio, type CausalReport } from './causal-intervention.ts'

const jitter = (k: number) => 1 / 60 + (((k * 7919) % 13) - 6) * 0.0007 // 화면 바퀴처럼 들쭉날쭉(결정적)
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const art = firstArtworkProject()
const wind = (id: string, seed: number, rate = 0.5): GraphNode => ({ ...structuredClone(art.composition.nodes['node-sensor-noise']!), id, label: `바람 ${id}`, mock: false, params: [{ id: 'rate', label: 'Rate', base: rate, min: 0, max: 4 }, { id: 'seed', label: 'Seed', base: seed, min: 0, max: 999 }] })
const mapper = (id: string, amount: number): GraphNode => ({ ...structuredClone(art.composition.nodes['node-mapper']!), id, label: `Mapper ${id}`, mock: false, params: [{ id: 'amount', label: 'Amount', base: amount, min: 0, max: 1 }, { id: 'offset', label: 'Offset', base: 0, min: -1, max: 1 }, { id: 'smoothing', label: 'Smoothing', base: 0, min: 0, max: 1 }] })
const expr = (id: string, src: string) => { const n = exprNode(id, src); n.label = id; return n }
const edge = (a: string, b: string, port = 'in', from = 'out'): Op => ({ type: 'edge.connect', args: { edge: { id: `${a}>${b}.${port}`, source: { nodeId: a, portId: from }, target: { nodeId: b, portId: port } } } })
function graph(nodes: GraphNode[], edges: Op[]): Project {
  const seed = createSeedProject(), result = seed.composition.nodes['node-result']!
  const base: Project = { ...seed, composition: { nodes: { [result.id]: result }, nodeOrder: [result.id], edges: {}, edgeOrder: [] }, layout: { ...seed.layout, nodes: { [result.id]: { x: 0, y: 0 } } } }
  return apply(base, [...nodes.map((node, i): Op => ({ type: 'node.add', args: { node, position: { x: i * 100, y: 0 } } })), ...edges])
}
function record(p: Project, seconds: number, prep?: (book: SimLive) => void) {
  const book = new SimLive(), rec = new TrajectoryRecorder(); book.recorder = rec
  prep?.(book)
  let t = 0
  for (let k = 0; k < Math.round(seconds * 60); k++) { const dt = jitter(k); t += dt; book.step(p, t, dt); book.lastT = t }
  return { book, rec, t }
}
const whole = (p: Project) => cutFragment(p, [], p.composition.nodeOrder.filter((id) => p.composition.nodes[id]!.kind !== 'output'), [], { cutOut: [], carry: [] }, 0)
const cand = (r: CausalReport, id: string) => { const c = r.candidates.find((x) => x.id === id); if (!c) throw new Error(`후보 없음 ${id}: ${r.candidates.map((x) => x.id).join(',')}`); return c }
const frozen = (t: FragmentTrajectory) => ({ hash: t.hash, again: hashOf(t), text: serializeTrajectory(t) })

describe('원인 하나 + 거울처럼 같이 움직이는 값(관찰 상관 ≠ 원인)', () => {
  // 바람 A와 B는 같은 seed·rate(똑같은 신호). A는 세기 0.6으로, B는 세기 0으로 같은 T에 들어감. C는 바람 C(같은 신호)를 그대로 — T로 가는 길 없음
  const p = graph([wind('windA', 7), wind('windB', 7), wind('windC', 7), mapper('mapA', 0.6), mapper('mapB', 0), expr('T', 'prev*0 + x'), expr('C', 'prev*0 + x')],
    [edge('windA', 'mapA'), edge('windB', 'mapB'), edge('mapA', 'T'), edge('mapB', 'T'), edge('windC', 'C')])
  const { rec } = record(p, 3)
  const frag = whole(p), traj = causalTrajectory(rec, p, frag, { seconds: 2 })!
  const before = frozen(traj)
  const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'T' } }, { params: 'none' })

  it('기준 재생이 원래와 같고 결정적 → 실험 바탕 있음', () => {
    expect(r.baseline.reproduced).toBe(true)
    expect(r.baseline.deterministic).toBe(true)
    expect(r.problems).toEqual([])
  })
  it('A 길(바람 A·Mapper A)만 기여 — 개입 결과로만 EXPERIMENT_SUPPORTED', () => {
    for (const id of ['node:windA', 'node:mapA']) { const c = cand(r, id); expect(c.verdict).toBe('contributes'); expect(c.evidence).toBe('EXPERIMENT_SUPPORTED') }
    for (const id of ['node:windB', 'node:mapB']) expect(cand(r, id).verdict).toBe('no-effect-alone')
  })
  it('바람 B는 바람 A와 똑같이 T와 같이 움직이지만(상관 같음) 빼 봐도 안 바뀜 → 원인으로 올리지 않음', () => {
    const a = cand(r, 'node:windA'), b = cand(r, 'node:windB')
    expect(a.correlation).not.toBeNull()
    expect(Math.abs(a.correlation!)).toBeGreaterThan(0.99)
    expect(b.correlation).toBe(a.correlation)
    expect(b.why).toContain('원인이 아님')
  })
  it('길이 없는 C는 후보가 아니라 "같이 움직임"으로만', () => {
    expect(r.candidates.some((c) => c.nodeId === 'C' || c.nodeId === 'windC')).toBe(false)
    expect(r.coMoving.find((x) => x.key === 'C')?.why).toContain('원인 후보가 아님')
  })
  it('선택 계약 답: 기여한 것만 "누가 만들었나"에(B는 없음), 답 모양 검사 통과', () => {
    const reply = causalReply(r, { kind: 'object', owner: { engineId: 'app-cpu', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true } })
    expect(reply.candidates.map((c) => c.nodeId).sort()).toEqual(['mapA', 'windA'])
    expect(reply.candidates.every((c) => c.evidence === 'EXPERIMENT_SUPPORTED')).toBe(true)
    expect(replyProblems(reply)).toEqual([])
  })
  it('같은 길 위(바람 A → Mapper A)는 상호작용으로 재지 않음 · 몫 없음(갈래가 하나)', () => {
    expect(r.interactions.find((x) => x.a === 'node:windA' && x.b === 'node:mapA' || x.a === 'node:mapA' && x.b === 'node:windA')?.kind).toBe('series')
    expect(r.shares).toBeNull()
  })
  it('원본 궤적은 그대로(실험은 사본에서)', () => {
    expect(hashOf(traj)).toBe(before.hash)
    expect(serializeTrajectory(traj)).toBe(before.text)
  })
  it('AI 관찰용 사실 줄에 실험 결과·원인 아님이 그대로', () => {
    const f = causalFacts(r).join('\n')
    expect(f).toContain('contributes [EXPERIMENT_SUPPORTED]')
    expect(f).toContain('원인 아님(길 없음)')
  })
})

describe('다중 원인: 더하기면 몫(재구성) · 엮이면 몫 없음 · 겹친 원인은 쌍으로만 드러남', () => {
  const run = (target: string) => {
    const p = graph([wind('wA', 7), wind('wB', 31, 1.3), mapper('mA', 0.6), mapper('mB', 0.4), expr('T', target)], [edge('wA', 'mA'), edge('wB', 'mB'), edge('mA', 'T'), edge('mB', 'T')])
    const { rec } = record(p, 3), frag = causalFragment(p, 'T'), traj = causalTrajectory(rec, p, frag, { seconds: 2 })!
    return causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'T' } }, { params: 'none' })
  }
  it('선형(T = 0.5·prev + x): 따로 뺀 합 = 함께 뺀 효과 → 몫이 나오고 합 1', () => {
    const r = run('prev*0.5 + x')
    expect(r.interactions.find((x) => [x.a, x.b].sort().join() === 'node:mA,node:mB')?.kind).toBe('additive')
    expect(r.shares).not.toBeNull()
    expect(r.shares!.map((s) => s.cause).sort()).toEqual(['node:mA', 'node:mB']) // 같은 길 위 바람은 두 번 세지 않음
    expect(r.shares!.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1, 6)
    expect(r.sharesWhy).toContain('몫(재구성)')
  })
  it('목표 구간이 궤적 일부여도(뒤쪽 0.5초) 더하기 판정·몫이 같음 — 구간 바퀴 번호로 잼', () => {
    const p = graph([wind('wA', 7), wind('wB', 31, 1.3), mapper('mA', 0.6), mapper('mB', 0.4), expr('T', 'prev*0.5 + x')], [edge('wA', 'mA'), edge('wB', 'mB'), edge('mA', 'T'), edge('mB', 'T')])
    const { rec } = record(p, 3), frag = causalFragment(p, 'T'), traj = causalTrajectory(rec, p, frag, { seconds: 2 })!
    const t = traj.ticks.t, w: [number, number] = [t[t.length - 30]!, t[t.length - 1]!]
    const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'T' } }, { params: 'none', window: w })
    const pair = r.interactions.find((x) => [x.a, x.b].sort().join() === 'node:mA,node:mB')!
    expect(pair.kind).toBe('additive')
    expect(pair.residual).not.toBeNull()
    expect(pair.residual!).toBeLessThan(1e-9)
    expect(r.shares!.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1, 6)
    // 같은 길 위(바람 → Mapper)인 바람은 다른 갈래와 쌍을 따로 재지 않음
    expect(r.interactions.some((x) => [x.a, x.b].includes('node:wA') && [x.a, x.b].includes('node:mB'))).toBe(false)
  })
  it('곱이 생김(T = x²): 쌍이 엮임 → 몫으로 나누지 않고 하나로 정하지 않음', () => {
    const r = run('prev*0 + x*x')
    expect(r.interactions.find((x) => [x.a, x.b].sort().join() === 'node:mA,node:mB')?.kind).toBe('interaction')
    expect(r.shares).toBeNull()
    expect(r.nonIdentifiable.some((x) => x.includes('몫으로 나눌 수 없음'))).toBe(true)
    const reply = causalReply(r, { kind: 'object', owner: { engineId: 'app-cpu', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true } })
    expect(reply.candidates.length).toBeGreaterThan(1)
    expect(reply.candidates.every((c) => c.weight === undefined)).toBe(true)
    expect(reply.ambiguous).toBeTruthy()
    expect(replyProblems(reply)).toEqual([])
  })
  it('겹친 원인(T = clamp(a+b, 0, 1), a = b = 2): 하나씩 빼면 그대로, 함께 빼면 바뀜 → redundant, 답에는 둘 다 "겹친 원인"으로', () => {
    const p = graph([expr('a', '2'), expr('b', '2'), expr('T', 'prev*0 + clamp(x, 0, 1)')], [edge('a', 'T'), edge('b', 'T')])
    const { rec } = record(p, 2), frag = causalFragment(p, 'T'), traj = causalTrajectory(rec, p, frag, { seconds: 1 })!
    const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'T' } }, { params: 'none' })
    expect(cand(r, 'node:a').verdict).toBe('no-effect-alone')
    expect(cand(r, 'node:b').verdict).toBe('no-effect-alone')
    expect(r.interactions[0]?.kind).toBe('redundant')
    expect(r.nonIdentifiable.join()).toContain('겹친 원인')
    const reply = causalReply(r, { kind: 'object', owner: { engineId: 'app-cpu', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true } })
    expect(reply.candidates.map((c) => c.nodeId).sort()).toEqual(['a', 'b'])
    expect(reply.candidates.every((c) => c.why.includes('겹친 원인'))).toBe(true)
  })
})

describe('기억·짧은 효과와 긴 효과·늦은 반응(경계 입력을 그 시간만 고정)', () => {
  // T만 조각에 넣어 T.in이 "기록된 경계 입력"(소켓)이 되게 함 → 그 입력을 그 시간 동안만 고정할 수 있음
  const setup = (src: string) => {
    const p = graph([wind('w', 7, 2), mapper('m', 0.8), expr('T', src)], [edge('w', 'm'), edge('m', 'T')])
    const { rec } = record(p, 4)
    const frag = cutFragment(p, ['T'], ['T'], [], { cutOut: [], carry: [] }, 0), traj = causalTrajectory(rec, p, frag, { seconds: 3 })!
    const t = traj.ticks.t, a = t[60]!, b = t[90]!
    return { traj, r: causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'T' } }, { params: 'none', pulse: [a, b] }), a, b }
  }
  const pulseOf = (r: CausalReport) => cand(r, 'socket:T.in').experiments.find((x) => x.intervention.during)!
  it('기억 없음(T = x): 고정한 동안만 바뀌고 끝나면 사라짐(짧은 효과)', () => {
    const { r } = setup('prev*0 + x')
    const e = pulseOf(r).effect!
    expect(pulseOf(r).changed).toBe(true)
    expect(e.persistsAfter).toBe(false)
    expect(e.onset).toBeLessThan(0.05)
  })
  it('적분(T = prev + x·dt): 고정이 끝나도 차이가 남음(긴 효과) · 출발 상태(기억)도 그 구간을 만듦', () => {
    const { r } = setup('prev + x*dt')
    expect(pulseOf(r).effect!.persistsAfter).toBe(true)
    const st = cand(r, 'state:T')
    expect(st.verdict).toBe('contributes')
    expect(r.nonIdentifiable.join()).toContain('출발 상태(기억)')
  })
  it('느린 뒤따름(T = prev + (x−prev)·0.03): 반응의 절반에 닿는 데 시간이 걸림(늦은 반응) — 기억 없는 것보다 늦음', () => {
    const slow = pulseOf(setup('prev + (x - prev)*0.03').r).effect!, fast = pulseOf(setup('prev*0 + x').r).effect!
    expect(slow.t50!).toBeGreaterThan(fast.t50! + 0.1)
    expect(slow.persistsAfter).toBe(true) // 고정이 끝난 뒤에도 따라잡는 중
  })
  it('경계 입력의 빼 보기·고정은 기록 사본에서 — 원래 기록 값 그대로', () => {
    const { traj } = setup('prev*0 + x')
    expect(traj.sockets[0]!.status).toBe('recorded')
    expect(traj.sockets[0]!.values.every((v) => v !== 0)).toBe(true)
  })
})

describe('작품 1: "3D 표면이 왜 이렇게 출렁이나" — 바람·Mapper·입자·발진기 되먹임·자기 법칙', () => {
  const { rec, book } = record(art, 3)
  const frag = causalFragment(art, 'node-form3d'), traj = causalTrajectory(rec, art, frag, { seconds: 2, events: book.events })!
  const w: [number, number] = [traj.ticks.t[traj.ticks.t.length - 60]!, traj.ticks.t[traj.ticks.t.length - 1]!]
  const before = frozen(traj)
  const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'node-form3d' } }, { window: w, params: ['node-form3d'], budget: 80 })
  it('조각 = 표면 + 그 위 전부, 기준 재생이 원래와 같음', () => {
    expect(frag.nodes.sort()).toEqual(['node-form3d', 'node-mapper', 'node-osc-beat', 'node-particles-sim', 'node-sensor-noise'].sort())
    expect(r.baseline.reproduced).toBe(true)
  })
  it('Mapper·입자·발진기·바람을 빼 보면 표면이 바뀜(실험 근거) · MOCK-REMOVE-01: 바람은 정해진 잡음 식이라 가짜라고 하지 않음', () => {
    for (const id of ['node:node-mapper', 'node:node-particles-sim', 'node:node-osc-beat']) expect(cand(r, id).verdict, id).toBe('contributes')
    const s = cand(r, 'node:node-sensor-noise')
    expect(s.verdict).toBe('contributes')
    expect(s.mock).toBe(false)
    expect(s.why).not.toMatch(/Mock|가짜/)
  })
  it('발진기는 되먹임 고리 안(표면 energy → 발진기 결합 → 박동 → 표면) — 그렇다고 표시', () => {
    expect(cand(r, 'node:node-osc-beat').inLoop).toBe(true)
    expect(r.nonIdentifiable.some((x) => x.includes('되먹임 고리'))).toBe(true)
  })
  it('비선형 표면 — 몫으로 나누지 않음(하나로 정하지 않음)', () => {
    expect(r.shares).toBeNull()
  })
  it('사람이 고칠 법칙: 표면 자기 값(장력·감쇠 등)을 바꿔 보면 얼마나·어떤 모양으로 바뀌나', () => {
    const law = cand(r, 'law:node-form3d')
    expect(law.verdict).toBe('contributes')
    const moving = law.controls.filter((c) => c.slope !== null && c.shape !== 'flat' && !c.confounded)
    expect(moving.map((c) => c.paramId)).toEqual(expect.arrayContaining(['damping', 'tension']))
    // 메시 촘촘함·seed는 바꾸면 상태가 처음부터 다시 생김 → 섞인 비교라 판정하지 않음
    expect(law.controls.find((c) => c.paramId === 'detail')?.confounded).toContain('처음부터')
  })
  it('원본 작품·궤적은 그대로', () => {
    expect(hashOf(traj)).toBe(before.hash)
    expect(serializeTrajectory(traj)).toBe(before.text)
    expect(firstArtworkProject()).toEqual(art)
  })
})

describe('숨은 cache: 꺼낼 수 없는 상태가 있으면 실험 바탕이 약하다고 말함(등급을 올리지 않음)', () => {
  it('입자 lag > 0(지난 방향 고리를 꺼낼 길 없음) → 기준 재생이 원래와 다름 → 기여해도 HYPOTHESIS', () => {
    const p = apply(art, [{ type: 'param.set', args: { nodeId: 'node-particles-sim', paramId: 'lag', base: 3 } }])
    const { rec } = record(p, 3)
    const frag = causalFragment(p, 'node-particles-sim'), traj = causalTrajectory(rec, p, frag, { seconds: 2 })!
    const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'node-particles-sim' } }, { params: 'none' })
    expect(r.baseline.reproduced).toBe(false)
    const m = cand(r, 'node:node-mapper')
    expect(m.evidence).toBe('HYPOTHESIS')
    expect(m.why).toContain('실험 바탕이 약함')
    expect(r.candidates.every((c) => c.evidence !== 'EXPERIMENT_SUPPORTED')).toBe(true)
  })
})

describe('정직한 경계', () => {
  it('목표 출력 기록이 없으면 모른다고(지어내지 않음)', () => {
    const p = graph([wind('w', 7), expr('T', 'prev*0 + x')], [edge('w', 'T')])
    const { rec } = record(p, 1), frag = causalFragment(p, 'T'), traj = causalTrajectory(rec, p, frag, { seconds: 1 })!
    const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'nope' } })
    expect(r.candidates).toEqual([])
    expect(r.problems[0]).toContain('기록이 없어요')
    expect(causalReply(r, { kind: 'object', owner: { engineId: 'app-cpu', access: 'NATIVE_EDITABLE', readPermission: true, writePermission: true } }).unknown).toBeTruthy()
  })
  it('상태 없는 포트 값(probe)도 목표가 됨 — 원래 출력 기록이 없다고 말하고, 그래도 같은 함수라 실험 가능', () => {
    const p = graph([wind('w', 7), mapper('m', 0.5), expr('S', 'x*2')], [edge('w', 'm'), edge('m', 'S')])
    const { rec } = record(p, 2), frag = causalFragment(p, 'S'), traj = causalTrajectory(rec, p, frag, { seconds: 1 })!
    const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'probe', probe: { key: 'S-out', nodeId: 'S', portId: 'out', direction: 'out' } } }, { params: 'none' })
    expect(r.baseline.why.join()).toContain('상태 없는 계산')
    expect(cand(r, 'node:m').verdict).toBe('contributes')
  })
  it('실험 예산을 넘으면 해 보지 않은 것은 untested로(성공이라 하지 않음)', () => {
    const p = graph([wind('wA', 7), wind('wB', 9), mapper('mA', 0.5), mapper('mB', 0.5), expr('T', 'prev*0 + x')], [edge('wA', 'mA'), edge('wB', 'mB'), edge('mA', 'T'), edge('mB', 'T')])
    const { rec } = record(p, 1), frag = causalFragment(p, 'T'), traj = causalTrajectory(rec, p, frag, { seconds: 1 })!
    const r = causalExperiment({ traj, ruleJson: frag.ruleJson, closure: frag.closure, target: { kind: 'output', key: 'T' } }, { params: 'none', budget: 4 })
    expect(r.budgetExhausted).toBe(true)
    expect(r.candidates.some((c) => c.verdict === 'untested' && c.why.includes('예산'))).toBe(true)
  })
  it('소리 구간 → 결과 시각: 시계 짝이 없으면 옮기지 않음(이유)', () => {
    const p = graph([wind('w', 7), expr('T', 'prev*0 + x')], [edge('w', 'T')])
    const { rec } = record(p, 1), frag = causalFragment(p, 'T'), traj = causalTrajectory(rec, p, frag, { seconds: 1 })!
    const got = windowOfAudio(traj, { clockId: 'app-audio:1', sampleRate: 48000, startSample: 0, endSample: 4800 })
    expect(got.window).toBeNull()
    const withMap = { ...traj, clockMaps: [{ from: 'app-audio:1', to: 'result', pairs: [[0, 1], [48000, 2]] as [number, number][], method: 'x', uncertainty: 0.03 }] }
    const ok = windowOfAudio(withMap, { clockId: 'app-audio:1', sampleRate: 48000, startSample: 24000, endSample: 36000 })
    expect(ok.window![0]).toBeCloseTo(1.47, 6); expect(ok.window![1]).toBeCloseTo(1.78, 6)
  })
  it('상관 계산: 값이 모자라거나 변화가 없으면 null(지어내지 않음)', () => {
    expect(correlation([1, 2], [1, 2])).toBeNull()
    expect(correlation([1, 1, 1, 1], [1, 2, 3, 4])).toBeNull()
    expect(correlation([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 9)
  })
})
