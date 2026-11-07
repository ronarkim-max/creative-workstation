// P8 CW-800~805. 등급 unit.
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { exprNode } from './templates.ts'
import { SimLive, replayLive } from './sim-live.ts'
import { controlAt, isStatefulExpr } from './control-graph.ts'
import { plan } from './plan.ts'

const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
/** Mapper → 식(e1) → FM mod */
const withLaw = (source: string, from = 'node-mapper') => apply(createSeedProject(), [
  { type: 'node.add', args: { node: exprNode('e1', 'x'), position: { x: 0, y: 400 } } },
  { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-audio' } },
  { type: 'edge.connect', args: { edge: { id: 'a', source: { nodeId: from, portId: 'out' }, target: { nodeId: 'e1', portId: 'in' } } } },
  { type: 'edge.connect', args: { edge: { id: 'b', source: { nodeId: 'e1', portId: 'out' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } } } },
  { type: 'node.code.set', args: { nodeId: 'e1', source } }])

describe('CW-800 미지원 생성 법칙: "예측이 빗나간 만큼 변조"(놀람 → 변조)', () => {
  const LAW = 'clamp(abs(x - px) * 60, 0, 4)' // 바로 앞 입력으로 이번 입력을 예측 — 빗나간 크기가 변조량
  it('상태 식으로 인식(effect stateful) · 계획이 결과 바퀴 계산과 위쪽까지 말함', () => {
    const p = withLaw(LAW)
    expect(isStatefulExpr(p.composition.nodes.e1)).toBe(true)
    expect(p.composition.nodes.e1!.effects).toEqual(['stateful'])
    expect(plan(p).nodes.find((n) => n.id === 'node-mapper')!.executors).toContain('state')
  })
  it('실제 계산 차이: 입력이 변할 때만 변조가 생김 — 같은 바람을 Mapper로 바로 넣은 원래 작품과 다른 곡선, 바람이 멈추면(Amount 0) 0', () => {
    const p = withLaw(LAW)
    const r = replayLive(p, { seconds: 6 })
    const law = r.series.get('e1')!, orig = r.t.map((t) => controlAt(createSeedProject(), 'node-audio-fm', 'mod', t))
    expect(law.some((v) => v > 0.05)).toBe(true)
    const corr = (a: number[], b: number[]) => { const ma = a.reduce((s, v) => s + v, 0) / a.length, mb = b.reduce((s, v) => s + v, 0) / b.length; let n = 0, da = 0, db = 0; for (let i = 0; i < a.length; i++) { n += (a[i]! - ma) * (b[i]! - mb); da += (a[i]! - ma) ** 2; db += (b[i]! - mb) ** 2 } return n / Math.sqrt(da * db) }
    expect(Math.abs(corr(law, orig))).toBeLessThan(0.9) // 이름만 바꾼 FM이 아님 — 곡선 모양이 다름
    const still = apply(p, [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'amount', base: 0 } }, { type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'offset', base: 0 } }])
    expect(replayLive(still, { seconds: 2 }).series.get('e1')!.every((v) => v === 0)).toBe(true)
  })
  it('화면 바퀴와 다시 돌리기가 같은 함수: 같은 간격으로 돌리면 값이 같다 · 소리 조절은 그 값을 읽음', () => {
    const p = withLaw(LAW), book = new SimLive()
    let last = new Map<string, number>()
    for (let i = 1; i <= 120; i++) last = book.step(p, i / 60, 1 / 60)
    const r = replayLive(p, { seconds: 2 })
    expect(last.get('e1')).toBeCloseTo(r.series.get('e1')![119]!, 12)
    expect(controlAt(p, 'node-audio-fm', 'mod', 2, undefined, last)).toBeCloseTo(last.get('e1')!, 12)
  })
  it('안정성: 앞 출력을 키우는 되먹임(prev * 2 + 1)은 ±100만에서 잘리고 "숫자가 터짐"으로 표시 · NaN은 0', () => {
    const p = withLaw('prev * 2 + 1'), book = new SimLive()
    for (let i = 1; i <= 40; i++) book.step(p, i / 60, 1 / 60)
    expect(book.exprs.get('e1')).toMatchObject({ prev: 1e6, finite: false })
    const q = withLaw('log(prev - 1)'), b2 = new SimLive()
    b2.step(q, 1 / 60, 1 / 60)
    expect(b2.exprs.get('e1')).toMatchObject({ prev: 0, finite: false })
  })
  it('식을 고쳐도 같은 노드면 상태를 이어받고, 상태를 안 쓰는 식으로 바꾸면 상태를 버림(STATE-01)', () => {
    const p = withLaw('prev + 0.5 * (x - prev)'), book = new SimLive()
    for (let i = 1; i <= 30; i++) book.step(p, i / 60, 1 / 60)
    const before = book.exprs.get('e1')!.prev
    const q = apply(p, [{ type: 'node.code.set', args: { nodeId: 'e1', source: 'prev + 0.1 * (x - prev)' } }])
    book.step(q, 31 / 60, 1 / 60)
    expect(Math.abs(book.exprs.get('e1')!.prev - before)).toBeLessThan(0.2)
    book.step(apply(q, [{ type: 'node.code.set', args: { nodeId: 'e1', source: 'x' } }]), 32 / 60, 1 / 60)
    expect(book.exprs.has('e1')).toBe(false)
  })
})

describe('CW-801 입자 사이 관계 규칙 직접 고치기', async () => {
  const { ParticleSim, simExampleProject, SIM_NODE_TEMPLATE_ID: SIM } = await import('./particles.ts')
  const { planFromAI } = await import('./ai-plan.ts')
  const run = (extra: Record<string, number>, steps = 400) => { const s = new ParticleSim(300, 4); for (let i = 0; i < steps; i++) s.step(1 / 60, { speed: 1.5, coupling: 0.15, noise: 0.4, ...extra }, 0.5); return s }
  /** 공간 뭉침: 가장 가까운 이웃까지 평균 거리(감싸는 공간) */
  const nn = (s: InstanceType<typeof ParticleSim>) => { let sum = 0; for (let i = 0; i < s.count; i++) { let best = 9; for (let j = 0; j < s.count; j++) { if (i === j) continue; let dx = s.x[j]! - s.x[i]!, dy = s.y[j]! - s.y[i]!; dx -= Math.round(dx); dy -= Math.round(dy); best = Math.min(best, Math.hypot(dx, dy)) } sum += best } return sum / s.count }
  it('Attract +는 뭉치고 −는 흩어진다(이웃 거리) · 기본값 0이면 예전과 비트까지 같음', () => {
    const base = nn(run({})), pull = nn(run({ attract: 0.8 })), push = nn(run({ attract: -0.8 }))
    expect(pull).toBeLessThan(base * 0.9)
    expect(push).toBeGreaterThan(pull)
    const a = run({}), b = run({ attract: 0, lag: 0, radius: 1 })
    expect(Array.from(b.a)).toEqual(Array.from(a.a))
  })
  it('Lag(관계의 시간 지연)·Radius를 바꾸면 정렬 상태가 실제로 달라짐', () => {
    const trace = (extra: Record<string, number>) => { const s = new ParticleSim(300, 4), out: number[] = []; for (let i = 0; i < 400; i++) { s.step(1 / 60, { speed: 1.5, coupling: 0.15, noise: 0.4, ...extra }, 0.5); out.push(s.coherence()) } return out }
    const gap = (a: number[], b: number[]) => a.reduce((m, v, i) => m + Math.abs(v - b[i]!), 0) / a.length
    const c0 = trace({})
    expect(gap(trace({ lag: 6 }), c0)).toBeGreaterThan(0.03)
    expect(gap(trace({ radius: 3 }), c0)).toBeGreaterThan(0.03)
  })
  it('사람의 값 바꾸기와 AI 제안이 같은 명령·실행 취소 경로(param.set 한 칸)', () => {
    const p = simExampleProject()
    const r = planFromAI(JSON.stringify({ steps: [{ set: { node: SIM, param: 'attract', value: 0.5 } }, { set: { node: SIM, param: 'lag', value: 3 } }] }), { document: p, revision: 0 })
    expect(r.ok && r.ops.every((o) => o.type === 'param.set')).toBe(true)
  })
})

describe('CW-802 법칙이 다른 후보', async () => {
  const { lawVariants } = await import('./law-variants.ts')
  const { simExampleProject } = await import('./particles.ts')
  it('같은 seed → 같은 후보 · 값만 1 + 법칙 3 · 법칙 후보는 구조 diff(노드·연결·식)가 있고 값 후보는 없음 · 모두 실제로 다른 출력', () => {
    let n = 0; const id = () => `v${++n}`
    const p = simExampleProject(), v = lawVariants(p, 5, id)
    n = 0; expect(lawVariants(p, 5, id).map((x) => x.ops)).toEqual(v.map((x) => x.ops))
    expect(v.map((x) => x.kind)).toEqual(['values', 'law', 'law', 'law'])
    expect(v[0]!.diff).toMatchObject({ nodes: 0, edges: 0, code: 0 })
    for (const x of v.slice(1)) { expect(x.ok).toBe(true); expect(x.diff.nodes + x.diff.edges + x.diff.code).toBeGreaterThan(0) }
    const out = (q: Project) => replayLive(q, { seconds: 3 }).series
    const fm = (q: Project) => { const s = out(q); return replayLive(q, { seconds: 3 }).t.map((t, i) => controlAt(q, 'node-audio-fm', 'mod', t, undefined, new Map([...s].map(([k, a]) => [k, a[i]!])))) }
    const base = fm(p)
    for (const x of v) expect(fm(x.document!)).not.toEqual(base)
  })
  it('끼울 자리가 없으면 그 후보는 실패로 남김(버리지 않음)', () => {
    const p = createSeedProject(); delete p.composition.edges['edge-mapper-audio']; p.composition.edgeOrder = p.composition.edgeOrder.filter((x) => x !== 'edge-mapper-audio')
    const v = lawVariants(p, 1)
    expect(v.filter((x) => !x.ok).length).toBeGreaterThan(0)
    expect(v.find((x) => !x.ok)!.problem).toContain('끼울 자리')
  })
})

describe('CW-804 관계 법칙 이식: 입자 정렬(Vicsek) → 결합 발진기(Kuramoto)', async () => {
  const { Oscillators, oscNode } = await import('./oscillators.ts')
  const { ParticleSim } = await import('./particles.ts')
  const order = (K: number) => { const o = new Oscillators(128, 3, 0.6, 1.5); let r = 0; for (let i = 0; i < 1200; i++) { o.step(1 / 60, K, 0.02); if (i > 900) r += o.order().r } return r / 299 }
  const align = (c: number) => { const s = new ParticleSim(300, 4); let r = 0; for (let i = 0; i < 600; i++) { s.step(1 / 60, { speed: 1, coupling: c, noise: 0.5 }, 0.5); if (i > 400) r += s.coherence() } return r / 199 }
  it('보존된 구조: 둘 다 결합이 커지면 무질서 → 질서(같은 수식의 질서도) — 값 복사가 아니라 같은 법칙의 다른 매체판', () => {
    expect(order(0)).toBeLessThan(0.35)
    expect(order(1.5)).toBeGreaterThan(0.8)
    expect(align(0)).toBeLessThan(align(0.6))
  })
  it('그래프: 질서도 → FM 변조 · 결합 입력에 바람을 이으면 결합이 바람만큼 · 계획에 상태 실행자 · 출처 표시', () => {
    let p = apply(createSeedProject(), [{ type: 'node.add', args: { node: oscNode('o1'), position: { x: 0, y: 500 } } },
      { type: 'edge.disconnect', args: { edgeId: 'edge-mapper-audio' } },
      { type: 'edge.connect', args: { edge: { id: 'x1', source: { nodeId: 'o1', portId: 'order' }, target: { nodeId: 'node-audio-fm', portId: 'mod' } } } }])
    const r = replayLive(p, { seconds: 4 })
    expect(r.series.get('o1:order')!.slice(-1)[0]).toBeGreaterThan(0)
    const book = new SimLive(); let live = new Map<string, number>()
    for (let i = 1; i <= 60; i++) live = book.step(p, i / 60, 1 / 60)
    expect(controlAt(p, 'node-audio-fm', 'mod', 1, undefined, live)).toBeCloseTo(live.get('o1:order')!, 12)
    expect(plan(p).nodes.find((n) => n.id === 'o1')!.executors).toContain('state')
    expect(p.composition.nodes.o1!.tags).toContain('관계 이식: Vicsek 정렬 → Kuramoto 결합')
    p = apply(p, [{ type: 'edge.connect', args: { edge: { id: 'x2', source: { nodeId: 'node-sensor-noise', portId: 'out' }, target: { nodeId: 'o1', portId: 'coupling' } } } }])
    expect(plan(p).nodes.find((n) => n.id === 'node-sensor-noise')!.executors).toContain('state')
  })
})

describe('CW-805 끌기 조작기 묶음', async () => {
  const { controlValue, rebind } = await import('./gesture-control.ts')
  const { simExampleProject, SIM_NODE_TEMPLATE_ID: SIM, simNode } = await import('./particles.ts')
  const c = { id: 'c', name: 'n', nodeKind: 'visual', nodeId: SIM, x: 'coupling', y: 'noise', gain: 1 }
  it('끈 거리 → 값(범위 × 세기, 범위 안으로) · 없는 값은 null', () => {
    const p = simExampleProject()
    expect(controlValue(p, c, 'x', 0.1, 0.3)).toBe(0.4)
    expect(controlValue(p, c, 'x', 0.9, 0.5)).toBe(1)
    expect(controlValue(p, { ...c, gain: 0.5 }, 'y', 0.5, -0.4)).toBe(0.3)
    expect(controlValue(p, { ...c, x: 'nope' }, 'x', 0, 0.1)).toBeNull()
  })
  it('다른 작품으로: 같은 ID가 없으면 같은 종류·같은 값을 가진 노드에 다시 묶고, 없으면 이유', () => {
    const p = apply(createSeedProject(), [{ type: 'node.add', args: { node: simNode('p2'), position: { x: 0, y: 0 } } }])
    expect(rebind(p, c)).toEqual({ ok: true, control: { ...c, nodeId: 'p2' } })
    expect(rebind(createSeedProject(), c)).toMatchObject({ ok: false, why: expect.stringContaining('coupling·noise') })
  })
})
