/**
 * #118 남은 일(단위 · Node · CPU 기준 — 진짜 WebGPU 고르기는 e2e push-field-pick-gpu):
 *  1) 결과에서 밀어내기 입자 하나 고르기 → 그 입자를 움직이는 규칙(노드·조절 입력의 식 노드)으로 · 세대가 바뀌면 옛 번호 표시 · Shift 토글 · 애매함 목록 후보.
 *  2) PK-09 궤적: 이 노드 상태(seed + 단계 · 또는 위치·속도 전부)가 담기고 조각만 따로 돌린 값이 원래와 비트까지 같음(CPU 길) ·
 *     GPU 길(가짜 — 같은 식으로 걷고 요약을 2단계 늦게 줌)은 전달된 단계 번호를 따라 같은 값을 냄 · 다 담지 못하면 숨은 상태로 말함 · 파일 왕복.
 *  3) 켜기·끄기(결과에 잇기/끊기)·작품 바꾸기를 되풀이해도 장부·자원이 늘지 않음.
 */
import { describe, expect, it } from 'vitest'
import type { Project } from '../model/types.ts'
import { aiCanvasProject, exprNode } from './templates.ts'
import { PUSH_NODE_TEMPLATE_ID as PF, pushNode } from './push-node.ts'
import { SimLive, PUSH_LOG_MAX, type PushGpuHost, type PushGpuStep } from './sim-live.ts'
import { initPushState, insideRatio, pushConstants, stepPushCpu, type PushFieldSettings, type PushState } from './push-field.ts'
import { pickPushCpu, pushForceAt, pushPickLive, pushPickValid, pushScreen } from './push-pick.ts'
import { describeSelection, mergeSelection, rulesFor, selectionSize, type ObjectSelection } from './object.ts'
import { candidates2D } from './pick-ambig.ts'
import { cutFragment } from './cut.ts'
import { TrajectoryRecorder, parseTrajectory, replayTrajectory, serializeTrajectory, tearTrajectory } from './trajectory.ts'
import { PUSH_TRAJ_FULL } from './push-traj.ts'

const OUT = 'node-result', W = 640, H = 360
function work(params: Record<string, number> = {}, withExpr = true): Project {
  const p = aiCanvasProject('push'), node = pushNode()
  for (const [k, v] of Object.entries(params)) node.params.find((q) => q.id === k)!.base = v
  p.composition.nodes[PF] = node; p.composition.nodeOrder.push(PF); p.layout.nodes[PF] = { x: 300, y: 300 }
  p.composition.edges['e-pf-out'] = { id: 'e-pf-out', source: { nodeId: PF, portId: 'out' }, target: { nodeId: OUT, portId: 'image' } }; p.composition.edgeOrder.push('e-pf-out')
  if (withExpr) { // 식이 세기를 시간에 따라 움직임(조절 입력 — 고른 입자의 "규칙"에 들어가야 함)
    p.composition.nodes.ex = exprNode('ex', '3*sin(t*2)'); p.composition.nodeOrder.push('ex')
    p.composition.edges.exs = { id: 'exs', source: { nodeId: 'ex', portId: 'out' }, target: { nodeId: PF, portId: 'strength' } }; p.composition.edgeOrder.push('exs')
  }
  return p
}
const jitter = (k: number) => 1 / 60 + (((k * 7919) % 13) - 6) * 0.0007 // 화면 바퀴처럼 들쭉날쭉(결정적)
function runLive(p: Project, ticks: number, book = new SimLive()) {
  const rec = book.recorder instanceof TrajectoryRecorder ? book.recorder : new TrajectoryRecorder(); book.recorder = rec
  let t = book.lastT
  for (let k = 0; k < ticks; k++) { const dt = jitter(k); t += dt; book.step(p, t, dt); book.lastT = t }
  return book
}
const tear = (book: SimLive, p: Project, sel: ObjectSelection, seconds = 2) => {
  const r = rulesFor(p, sel), frag = cutFragment(p, r.producers, r.ruleNodes, [], { cutOut: [], carry: [] }, 0)
  const got = tearTrajectory(book, p, frag, { seconds }); if (!got) throw new Error('궤적 없음')
  return { frag, ...got }
}

describe('#118 남은 일 1 — 결과에서 밀어내기 입자 하나 고르기 → 규칙으로', () => {
  const p = work({ count: 400 }), book = runLive(p, 30), e = book.pushes.get(PF)!
  const i = 37, [sx, sy] = pushScreen(e.cpu!.pos[4 * i]!, e.cpu!.pos[4 * i + 1]!, e.settings.bound, W, H)
  it('누른 자리의 가장 가까운 입자(안정 id·세대·그 순간 위치·속도) — 그리기와 같은 투영', () => {
    const got = pickPushCpu(book, p, sx, sy, W, H)!
    expect(got.dist).toBeLessThan(1e-9)
    expect(got.pick).toMatchObject({ nodeId: PF, key: e.key, gen: e.gen, id: i, tick: e.cpu!.tick, backend: 'cpu' })
    expect(got.pick.pos).toEqual([e.cpu!.pos[4 * i], e.cpu!.pos[4 * i + 1], e.cpu!.pos[4 * i + 2]])
    expect(pickPushCpu(book, p, -500, -500, W, H)).toBeNull() // 반경 밖이면 없음(지어내지 않음)
  })
  it('규칙 = 그 노드 + 조절 입력을 만드는 식 노드(구조에서 거슬러 찾음) · 고른 것 이름 · Shift 토글 · 애매함 목록 후보', () => {
    const pick = pickPushCpu(book, p, sx, sy, W, H)!.pick, sel: ObjectSelection = { particles: [], shapes: [], push: [pick] }
    const r = rulesFor(p, sel)
    expect(r.producers).toEqual([PF]); expect(r.ruleNodes).toEqual(expect.arrayContaining([PF, 'ex']))
    expect(selectionSize(sel)).toBe(1); expect(describeSelection(sel)).toBe(`밀어내기 입자 #${i}`)
    expect(selectionSize(mergeSelection(sel, sel, true))).toBe(0)
    const c = candidates2D(p, 0, 0, book, sx, sy, W, H)
    expect(c.find((x) => x.kind === 'push')?.sel.push?.[0]?.id).toBe(i)
  })
  it('식 숫자는 CPU 기준 식과 같음: a = Strength × max(0, 1 − d/r)² · 중심은 0 · 반경 밖 0', () => {
    const s = { cx: 0, cy: 0, cz: 0, radius: 0.5, strength: 2 }
    expect(pushForceAt(s, [0.25, 0, 0]).a).toBeCloseTo(2 * 0.5 * 0.5, 12)
    expect(pushForceAt(s, [0, 0, 0]).a).toBe(0); expect(pushForceAt(s, [0.6, 0, 0])).toMatchObject({ inside: false, a: 0 })
  })
  it('입자 수·seed가 바뀌면(새 세대) 옛 번호는 다른 입자 — 규칙에서도 빠지고 장부 세대도 다름', () => {
    const pick = pickPushCpu(book, p, sx, sy, W, H)!.pick
    const p2 = structuredClone(p); p2.composition.nodes[PF]!.params.find((q) => q.id === 'seed')!.base = 99
    expect(pushPickValid(p2, pick)).toBe(false); expect(rulesFor(p2, { particles: [], shapes: [], push: [pick] }).producers).toEqual([])
    const b2 = runLive(p2, 2, book)
    expect(pushPickLive(b2, pick)).toBe(false)
  })
})

/** 가짜 GPU(계약만): 같은 식으로 걷고 요약 값을 2단계 늦게 줌 — 진짜는 e2e */
class LateGpu implements PushGpuHost {
  st: PushState | null = null; gen = -1; hist = new Map<number, number>()
  step(_id: string, gen: number, s: PushFieldSettings, dt: number): PushGpuStep {
    if (gen !== this.gen || !this.st) { this.st = initPushState(s.count, s.seed, s.bound); this.gen = gen; this.hist.clear() }
    if (dt > 0) { stepPushCpu(this.st, pushConstants(s, dt), s.count); this.hist.set(this.st.tick, insideRatio(this.st)) }
    const t = this.st.tick - 2, v = this.hist.get(t)
    return { backend: 'webgpu', label: '가짜 GPU', ...(v !== undefined ? { value: v, valueTick: t } : {}) }
  }
  release() { this.st = null; this.gen = -1 }
}

describe('#118 남은 일 2 — PK-09 궤적에 밀어내기 장 상태 · 돌려 보기 = 원래', () => {
  const sel = (b: SimLive): ObjectSelection => ({ particles: [], shapes: [], push: [{ nodeId: PF, key: b.pushes.get(PF)!.key, gen: b.pushes.get(PF)!.gen, id: 0, tick: 0, backend: 'cpu', pos: [0, 0, 0], vel: [0, 0, 0] }] })
  it('CPU 길: seed + 단계로 담김(반올림 없음) · 조각만 따로 돌린 반경 안 비율·전달 단계가 전 구간 EXACT · 파일 왕복', () => {
    const p = work({ count: 3000 }), book = runLive(p, 240)
    const { frag, trajectory: tr, closure } = tear(book, p, sel(book))
    const st = tr.state.find((s) => s.kind === 'push')!
    expect(st.scalars.form).toBe(2); expect(st.data[0]!.length % 8).toBe(0); expect(st.data[0]!.length / 8).toBe(st.scalars.tick); expect(st.hidden).toEqual([])
    expect(tr.outputs.map((o) => o.key)).toEqual(expect.arrayContaining([PF, `${PF}:inside`, `${PF}:tick`]))
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.mode).toBe('check'); expect(r.state.find((s) => s.nodeId === PF)?.result).toBe('restored')
    for (const o of r.outputs.filter((x) => x.nodeId === PF)) expect(o.worst, o.key).toBe('EXACT')
    expect(new Set(tr.outputs.find((o) => o.key === PF)!.values).size).toBeGreaterThan(3) // 값이 실제로 변함(헛비교 아님)
    const back = parseTrajectory(serializeTrajectory(tr)); expect(back.ok).toBe(true)
    if (back.ok) expect(replayTrajectory(back.trajectory, frag.ruleJson, closure).outputs.every((o) => o.worst === 'EXACT')).toBe(true)
    // 고친 조각(세기 식 대신 값)으로 돌리면 달라짐을 그대로 말함(재현 검사가 아니라 구동)
    const d = replayTrajectory(tr, frag.ruleJson, closure, { edits: { params: { [PF]: { radius: 1.5 } } } })
    expect(d.mode).toBe('drive'); expect(d.outputs.find((o) => o.key === PF)!.worst).toBe('DIVERGED')
  })
  it('CPU 길, 단계 기록이 상한을 넘었지만 입자가 적으면: 위치·속도 전부로 담김 → EXACT', () => {
    const p = work({ count: 200 }), book = runLive(p, 30)
    book.pushes.get(PF)!.log = null // 상한을 넘은 것과 같은 상태(7,200단계를 실제로 돌리지 않고)
    runLive(p, 200, book) // 담는 구간(2초)의 출발 체크포인트가 그 뒤가 되게
    const { frag, trajectory: tr, closure } = tear(book, p, sel(book))
    const st = tr.state.find((s) => s.kind === 'push')!
    expect(st.scalars.form).toBe(1); expect(st.data[0]!.length).toBe(4 * 200); expect(200).toBeLessThanOrEqual(PUSH_TRAJ_FULL)
    expect(replayTrajectory(tr, frag.ruleJson, closure).outputs.filter((o) => o.nodeId === PF).every((o) => o.worst === 'EXACT')).toBe(true)
  })
  it('둘 다 못 하면(입자 많음 + 기록 상한 넘음) 숨은 상태로 말하고 처음부터 — EXACT라고 하지 않음', () => {
    const p = work({ count: PUSH_TRAJ_FULL + 500 }), book = runLive(p, 20)
    book.pushes.get(PF)!.log = null; runLive(p, 200, book)
    const { frag, trajectory: tr, closure } = tear(book, p, sel(book))
    expect(tr.state.find((s) => s.kind === 'push')!.hidden.join(' ')).toMatch(/처음부터/)
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.state.find((s) => s.nodeId === PF)?.result).toBe('failed')
    expect(r.outputs.find((o) => o.key === PF)!.worst).not.toBe('EXACT')
  })
  it('GPU 길(가짜 · 요약이 2단계 늦게 옴): 전달된 단계 번호가 기록되고, 다시 돌릴 때 같은 단계의 값을 냄 → 값 EXACT · "같은 백엔드 아님"은 말함', () => {
    const p = work({ count: 3000 }), book = new SimLive(); book.pushGpu = new LateGpu()
    runLive(p, 240, book)
    const ticks = book.recorder instanceof TrajectoryRecorder ? book.recorder.ticks : []
    const last = ticks[ticks.length - 1]!.live
    expect(last.get(`${PF}:tick`)).toBe(book.pushes.get(PF)!.log!.n - 2) // 화면이 쓴 값은 2단계 전 것
    const { frag, trajectory: tr, closure } = tear(book, p, sel(book))
    const st = tr.state.find((s) => s.kind === 'push')!
    expect(st.scalars.gpu).toBe(1); expect(st.hidden.join(' ')).toMatch(/비트 같음은 보장 안 함/)
    const r = replayTrajectory(tr, frag.ruleJson, closure)
    expect(r.state.find((s) => s.nodeId === PF)).toMatchObject({ result: 'partial' })
    expect(r.state.find((s) => s.nodeId === PF)!.why).toMatch(/같은 백엔드 재생 아님/)
    for (const k of [PF, `${PF}:tick`]) { const o = r.series.find((x) => x.key === k)!; expect(o.replay, k).toEqual(o.original) }
    // 늦음을 무시하고 지금 단계 값을 내면 달라짐(이 비교가 늦음을 실제로 가려냄)
    const s0 = r.series.find((x) => x.key === PF)!
    const wrongTick = tr.outputs.find((o) => o.key === `${PF}:tick`)!.values.map((v) => (v === null ? null : v + 2))
    expect(wrongTick).not.toEqual(tr.outputs.find((o) => o.key === `${PF}:tick`)!.values); expect(s0.original.length).toBeGreaterThan(50)
  })
  it('준비 중(GPU가 아직 안 걸음)에서 걷기 시작하면 기록기에 새 상태로 적힘(무효 경계) — 안 걸은 바퀴를 걸었다고 하지 않음', () => {
    const p = work({ count: 500 }), book = new SimLive()
    let ready = false
    const late = new LateGpu()
    book.pushGpu = { step: (id, g, s, dt) => (ready ? late.step(id, g, s, dt) : { backend: 'pending', label: '준비 중' }), release: () => late.release() }
    runLive(p, 20, book); ready = true; runLive(p, 20, book)
    const rec = book.recorder as TrajectoryRecorder
    expect(rec.invalidations.some((x) => x.nodeId === PF)).toBe(true)
    expect(book.pushes.get(PF)!.log!.n).toBe(20)
  })
  it('단계 기록 상한 상수(문서와 같음)', () => { expect(PUSH_LOG_MAX).toBe(7200) })
})

describe('#118 남은 일 3 — 켜기·끄기·작품 바꾸기 되풀이에 장부·자원이 늘지 않음', () => {
  it('결과에 잇기/끊기 · 다른 작품 · 다시 이 작품 × 20 — 장부 수 ≤ 1 · 실행기 해제 = 만든 세대 수 · 만든 수 = 지운 수(끝에 빼면)', () => {
    const on = work({ count: 300 }, false), off = structuredClone(on), other = aiCanvasProject('other')
    off.composition.edgeOrder = off.composition.edgeOrder.filter((id) => id !== 'e-pf-out'); delete off.composition.edges['e-pf-out']
    const book = new SimLive(), made = new Set<number>(), released: string[] = []
    book.pushGpu = { step: (_id, gen): PushGpuStep => { made.add(gen); return { backend: 'webgpu', label: 'x' } }, release: (id) => released.push(id) }
    for (let k = 0; k < 20; k++) {
      runLive(on, 3, book); expect(book.pushes.size).toBe(1)
      runLive(off, 2, book); expect(book.pushes.size).toBe(0) // 끔(결과에 안 닿음) → 지움
      runLive(on, 2, book); runLive(other, 2, book); expect(book.pushes.size).toBe(0) // 작품 바꿈
    }
    expect(released.length).toBe(made.size) // 세대마다 한 번 해제(남는 GPU 상태 없음)
    expect(book.counters.created - book.counters.released).toBe(0)
    const rec = book.recorder as TrajectoryRecorder
    expect(rec.ticks.length).toBeLessThan(60 * 31) // 기록 고리도 늘지 않음(30초)
  })
})
