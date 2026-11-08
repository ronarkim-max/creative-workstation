// CW-402 Shadow 준비 → arm → commit. 등급 unit(진짜 store·명령·계획; 결과 바퀴는 시각 숫자로 흉내).
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import type { Transaction } from '../model/commands.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { ShadowRuntime, nextBoundary } from './shadow.ts'

const coupling = (s: ReturnType<typeof createDocumentStore>) => s.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'coupling')!.base
// "입자 결합을 뒤집어" = 구조 변경 예: 정렬도 → 소리 연결을 끊고 결합을 높임(한 번에)
const flip: Transaction = { id: 'ai-flip', label: '결합 뒤집기', origin: 'ai', ops: [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } }, { type: 'param.set', args: { nodeId: SIM, paramId: 'noise', base: 0.1 } }] }
const human = (v: number): Transaction => ({ id: `h-${v}`, label: '노브', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: SIM, paramId: 'noise', base: v } }] })
const frames = (from: number, to: number, f: (t: number) => void) => { for (let t = from; t <= to + 1e-9; t += 1 / 60) f(t) }

describe('CW-402', () => {
  it('준비는 작품을 바꾸지 않는다 → 다음 4초 경계에서 정확히 그 바퀴에 적용(실행 취소 한 칸) · 준비됨 ≠ 적용됨', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 5.1, ready: 5.3 })
    expect(t.state).toBe('prepared')
    expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeDefined()
    expect(t.prepared!.document.composition.edges['edge-sim-fm']).toBeUndefined()
    rt.arm(t.id, { kind: 'boundary', every: 4 }, 5.3)
    expect(t.target).toBe(8)
    let at: number | null = null
    frames(5.3, 9, (now) => { if (rt.tick(now).length && at === null) at = now })
    expect(t.state).toBe('committed')
    expect(at! - 8).toBeGreaterThanOrEqual(-1e-9); expect(at! - 8).toBeLessThan(1 / 60 + 1e-9)
    expect(t.times).toMatchObject({ requested: { clock: 'result', value: 5.1 }, ready: { value: 5.3 }, target: { value: 8 } })
    expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeUndefined()
    expect(store.getHistory().past.length).toBe(1)
    store.undo(); expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeDefined()
  })
  it('준비한 뒤 사람이 같은 값(Noise)을 끌었으면 적용하지 않는다(conflict) — 사람 조작을 덮어쓰지 않음', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 1 })
    rt.arm(t.id, { kind: 'at', at: 2 }, 1)
    store.dispatch(human(0.7))
    frames(1, 3, (now) => rt.tick(now))
    expect(t.state).toBe('conflict')
    expect(t.conflictKeys!.some((k) => k.includes('noise'))).toBe(true)
    expect(coupling(store)).toBe(0.1)
    expect(store.getSnapshot().document.composition.nodes[SIM]!.params.find((p) => p.id === 'noise')!.base).toBe(0.7)
    expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeDefined()
  })
  it('겹치지 않는 사람 조작(Coupling) 뒤에는 그 위에 적용된다', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 1 })
    rt.arm(t.id, { kind: 'now' }, 1)
    store.dispatch({ id: 'h', label: 'c', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: SIM, paramId: 'coupling', base: 0.4 } }] })
    rt.tick(1)
    expect(t.state).toBe('committed')
    expect(coupling(store)).toBe(0.4)
    expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeUndefined()
  })
  it('늦음: 정해진 시각(at)을 놓치면 미룰 경계가 없어 취소(원본 유지)', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 1, ready: 2.5 })
    rt.arm(t.id, { kind: 'at', at: 2 }, 2.5)
    expect(t.state).toBe('late-cancelled')
    frames(2.5, 4, (now) => rt.tick(now))
    expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeDefined()
  })
  it('늦음 기본 = 미루기(SHADOW-LATE-01, 경계일 때): 바퀴가 경계를 지나쳐 버리면(멈춤 등) 다음 경계로 미루고 몇 번 미뤘는지 남긴다 · asap은 바로', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 0.5 })
    rt.arm(t.id, { kind: 'boundary', every: 1 }, 0.5) // SHADOW-LATE-01: 기본이 미루기
    rt.tick(0.5); rt.tick(1.5) // 1초 경계를 0.5초 넘겨서야 바퀴가 옴
    expect(t).toMatchObject({ state: 'armed', target: 2, times: { deferred: 1 } })
    rt.tick(2)
    expect(t.state).toBe('committed')
    const s2 = createDocumentStore(simExampleProject()), r2 = new ShadowRuntime(s2), u = r2.prepare(flip, { requested: 0 })
    r2.arm(u.id, { kind: 'at', at: 1 }, 0, 'asap'); r2.tick(3)
    expect(u.state).toBe('committed')
  })
  it('검토 뒤: 바퀴가 지나가도 적용하지 않고, 사람이 누를 때만', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 0 })
    rt.arm(t.id, { kind: 'review' }, 0)
    frames(0, 5, (now) => rt.tick(now))
    expect(t.state).toBe('armed')
    rt.approve(t.id, 5)
    expect(t.state).toBe('committed')
  })
  it('실패한 변경(없는 연결)은 준비 단계에서 failed — 작품 그대로', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare({ ...flip, ops: [{ type: 'edge.disconnect', args: { edgeId: 'nope' } }] }, { requested: 0 })
    expect(t.state).toBe('failed'); expect(t.problem).toBeTruthy()
    expect(rt.arm(t.id, { kind: 'now' }, 0)!.state).toBe('failed')
  })
  it('100번: 준비·arm·취소·중복 적용을 섞어도 적용은 표마다 최대 한 번, 취소한 것은 절대 적용 안 됨, 기록 수 = 적용 수', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    let r = 7, now = 0
    const rnd = () => { r = (r * 48271) % 2147483647; return r / 2147483647 }
    for (let i = 0; i < 100; i++) {
      const v = Math.round(rnd() * 100) / 100
      const t = rt.prepare({ id: `p${i}`, label: 'p', origin: 'ai', ops: [{ type: 'param.set', args: { nodeId: SIM, paramId: 'speed', base: v * 5 } }] }, { requested: now })
      rt.arm(t.id, rnd() < 0.5 ? { kind: 'boundary', every: 0.25 } : { kind: 'now' }, now, rnd() < 0.5 ? 'defer' : 'cancel')
      if (rnd() < 0.3) rt.cancel(t.id)
      now += rnd() * 0.2; rt.tick(now); rt.tick(now) // 같은 바퀴 두 번(중복 적용 시도)
    }
    now += 1; rt.tick(now)
    const all = rt.list()
    expect(all.filter((t) => t.state === 'cancelled').every((t) => !t.times.committed)).toBe(true)
    const committed = all.filter((t) => t.state === 'committed').length
    expect(store.getHistory().past.length).toBe(committed)
    expect(committed).toBeGreaterThan(10)
  })
  it('nextBoundary: 위상(offset)·정확히 경계 위', () => {
    expect(nextBoundary(8, 4)).toBe(8); expect(nextBoundary(8.01, 4)).toBe(12); expect(nextBoundary(1, 4, 0.5)).toBe(4.5)
  })
})
