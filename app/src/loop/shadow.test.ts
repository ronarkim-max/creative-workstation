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
  // ---- SHADOW-TICK-01(사용자 2026-11-14, 요청 표 22번 "코드로"): 준비 끝난 시각 ≠ 적용을 처리한 바퀴
  it('준비가 제때 끝났으면: 느린 화면 바퀴(0.1초 간격)가 목표 4.00초를 1/30초 넘게 지나 처음 닿아도 그 바퀴에서 한 번만 적용 — 6.00초로 밀리지 않고 목표·실제·지연량이 남는다', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 2.45, ready: 2.45 })
    rt.arm(t.id, { kind: 'boundary', every: 2 }, 2.45)
    expect(t.target).toBeCloseTo(4, 9)
    const applied: number[] = []
    for (let k = 1; k <= 40; k++) { const now = 2.45 + 0.1 * k; if (rt.tick(now).some((x) => x.state === 'committed')) applied.push(now) } // 3.95 → 4.05 → … 6.45
    expect(applied).toHaveLength(1); expect(applied[0]).toBeCloseTo(4.05, 9) // 4.00을 0.05초(> 1/30초) 지나 처음 닿은 바퀴
    expect(t.state).toBe('committed'); expect(t.times.deferred).toBe(0)
    expect(t.times.target!.value).toBeCloseTo(4, 9); expect(t.times.committed!.value).toBeCloseTo(4.05, 9); expect(t.times.lateBy).toBeCloseTo(0.05, 9)
    expect(t.times.ready!.value).toBeCloseTo(2.45, 9) // 준비 끝난 시각은 따로 남음
    expect(store.getHistory().past).toHaveLength(1) // 기록 한 칸(두 번 적용 없음)
  })
  it('0.1초씩 더한 시계의 반올림(3.9999… / 4.0000…1) 어느 쪽이어도 목표 바로 뒤 첫 바퀴에서 적용된다', () => {
    for (const start of [2.4, 2.3, 2.0, 2.05, 3.97]) {
      const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
      const t = rt.prepare(flip, { requested: start }); rt.arm(t.id, { kind: 'boundary', every: 2 }, start)
      let now = start, at: number | null = null
      for (let k = 0; k < 45 && at === null; k++) { now += 0.1; if (rt.tick(now).length) at = now }
      expect(t.state, `시작 ${start}`).toBe('committed'); expect(t.times.deferred).toBe(0)
      expect(at! - t.times.target!.value, `시작 ${start}`).toBeLessThan(0.1 + 1e-6); expect(at!).toBeLessThan(t.times.target!.value + 2 - 0.5) // 다음 마디가 아님
    }
  })
  it('준비 자체가 목표를 넘겨 끝났으면 기존대로 다음 마디로 미룬다(미룬 횟수 남김) — 그사이 바퀴에서는 적용하지 않음', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 3.5, ready: 4.05 }) // 3.5초에 요청했지만 준비는 4.05초에 끝남(목표 4.00초를 넘김)
    rt.arm(t.id, { kind: 'boundary', every: 2 }, 3.5)
    expect(t).toMatchObject({ state: 'armed', times: { deferred: 1 } }); expect(t.target).toBeCloseTo(6, 9)
    for (let now = 4.05; now < 5.99; now += 0.1) expect(rt.tick(now)).toEqual([])
    expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeDefined() // 아직 원본 그대로
    rt.tick(6.05)
    expect(t.state).toBe('committed'); expect(t.times.target!.value).toBeCloseTo(6, 9); expect(t.times.lateBy).toBeCloseTo(0.05, 9)
  })
  it('바퀴가 멈췄다 돌아와 목표를 지나쳤으면(긴 정지) TIME-01대로 명시적 정책: 여러 마디를 건너뛰어도 몰래 적용하지 않고 돌아온 뒤의 다음 마디로 · 취소를 골랐으면 취소', () => {
    const store = createDocumentStore(simExampleProject()), rt = new ShadowRuntime(store)
    const t = rt.prepare(flip, { requested: 3.5 }); rt.arm(t.id, { kind: 'boundary', every: 2 }, 3.5)
    rt.tick(3.9); expect(rt.tick(9.3)).toEqual([]) // 4·6·8초 마디를 통째로 건너뜀(5.4초 정지)
    expect(t).toMatchObject({ state: 'armed', times: { deferred: 1 } }); expect(t.target).toBeCloseTo(10, 9)
    expect(store.getSnapshot().document.composition.edges['edge-sim-fm']).toBeDefined()
    rt.tick(9.4); rt.tick(9.95); rt.tick(10.05)
    expect(t.state).toBe('committed'); expect(t.times.target!.value).toBeCloseTo(10, 9)
    const s2 = createDocumentStore(simExampleProject()), r2 = new ShadowRuntime(s2), u = r2.prepare(flip, { requested: 3.5 })
    r2.arm(u.id, { kind: 'boundary', every: 2 }, 3.5, 'cancel'); r2.tick(3.9); r2.tick(4.6)
    expect(u.state).toBe('late-cancelled'); expect(s2.getHistory().past).toHaveLength(0)
    // 취소 정책이어도 바퀴가 이어서 돌다 조금 지나 닿은 것은 늦음이 아니다(적용)
    const s3 = createDocumentStore(simExampleProject()), r3 = new ShadowRuntime(s3), w = r3.prepare(flip, { requested: 3.5 })
    r3.arm(w.id, { kind: 'boundary', every: 2 }, 3.5, 'cancel'); r3.tick(3.6); r3.tick(3.7); r3.tick(3.8); r3.tick(3.9); r3.tick(3.96); r3.tick(4.06)
    expect(w.state).toBe('committed')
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
