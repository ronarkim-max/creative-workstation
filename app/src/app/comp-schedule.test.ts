// CW-302 S1(사용자 결정 CW302-C-S1, 11-16) — 원문 독립 검증 증거 4종(executor contract · unsupported kind · hot reload cleanup · cross-domain connect 음성)
// + "동일 Composition에서 스케줄" + 허용 오차·정확도 모름 + leader 끊김 멈춤/재맞춤 + Mock 대체 없음.
// 앱 소리는 **진짜 처리기 코드**(SCHED_FM_WORKLET 글을 그대로 돌림 — 브라우저 대신 블록을 손으로), 그림·조절은 진짜 작품 기록(param.set · Undo),
// TD는 가짜 다리(tdSet 답을 손으로 — 기존 다리 시험 방식). 실제 TD 시각 측정은 요청 표.
import { describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { writeNode } from '../loop/mesh.ts'
import { SCHED_FM_WORKLET } from '../worklets/cw-sched-fm.ts'
import { CompSchedule, TRANSITIONS, checkCrossDomain, type Ticket } from '../loop/comp-sched.ts'
import { TdExecutor, type TdSetResult } from '../loop/comp-executors.ts'
import { createCompScheduleApp } from './comp-schedule.ts'
import type { FmVoice } from './audio-engine.ts'

const SR = 48000, BLOCK = 128, TICK = SR / 30 // 결과 바퀴 1/30초 = 1600샘플

/** 진짜 처리기 글을 그대로 실행(전역 currentFrame·sampleRate만 바꿔 끼움) */
function realWorklet() {
  const scope = { currentFrame: 0, sampleRate: SR }
  let Cls: (new (o: unknown) => { port: { onmessage: ((m: { data: unknown }) => void) | null; postMessage(m: unknown): void }; process(i: unknown, o: Float32Array[][], p: Record<string, Float32Array>): boolean }) | null = null
  const listeners = new Set<(m: Record<string, unknown>) => void>()
  class AWP { port = { onmessage: null as ((m: { data: unknown }) => void) | null, postMessage: (m: unknown) => { for (const f of [...listeners]) f(m as Record<string, unknown>) } } }
  const src = SCHED_FM_WORKLET.replace(/\bcurrentFrame\b/g, 'scope.currentFrame').replace(/\bsampleRate\b/g, 'scope.sampleRate')
  new Function('AudioWorkletProcessor', 'registerProcessor', 'scope', src)(AWP, (_n: string, c: typeof Cls) => { Cls = c }, scope)
  const proc = new Cls!({ processorOptions: { clockEpoch: 0, graphVersion: 0 } })
  const P = { carrier: new Float32Array([220]), ratio: new Float32Array([1]), indexBase: new Float32Array([2.5]), indexMul: new Float32Array([1]) }
  const block = () => { proc.process([], [[new Float32Array(BLOCK)]], P); scope.currentFrame += BLOCK }
  const handoffs: unknown[] = [], releases: unknown[] = []
  const engine = {
    state: 'on', clockEpoch: 0, schedEngine: 'ready', getSampleSched: () => true, schedOn: () => true, getIds: () => ['node-audio-fm'],
    schedFrame: () => scope.currentFrame, sampleRate: () => SR,
    sendSched: (_id: string, m: unknown) => { proc.port.onmessage?.({ data: m }); return true },
    onSched: (f: (id: string, m: unknown) => void) => { const g = (m: Record<string, unknown>) => f('node-audio-fm', m); listeners.add(g); return () => { listeners.delete(g) } },
    schedHandoff: (...a: unknown[]) => { handoffs.push(a) }, schedRelease: (...a: unknown[]) => { releases.push(a); return true },
  }
  return { scope, block, engine: engine as unknown as FmVoice, handoffs, releases, listeners }
}

function fakeClock() {
  const ls = new Set<(t: number) => void>()
  return { now: null as number | null, on(f: (t: number) => void) { ls.add(f); return () => { ls.delete(f) } }, tick(t: number) { this.now = t; for (const f of [...ls]) f(t) }, count: () => ls.size }
}

function fakeTd() {
  let connected = true, ms = 0
  const conn = new Set<(on: boolean) => void>(), sent: { input: unknown; at: number; resolve: (r: TdSetResult) => void }[] = []
  return {
    get ms() { return ms }, advance(d: number) { ms += d },
    ext: { tdSet: (input: { path: string; par: string; value: number }) => new Promise<TdSetResult>((resolve) => { sent.push({ input, at: ms, resolve }) }), tdConnected: () => connected, onTdConnection: (f: (on: boolean) => void) => { conn.add(f); return () => { conn.delete(f) } } },
    set(on: boolean) { connected = on; for (const f of [...conn]) f(on) }, sent, conn,
    /** 자동 확인: 보낸 지 ms가 지나면 applied(가짜 TD 왕복) — null이면 손으로 */
    autoAck: null as number | null,
    pump() { if (this.autoAck === null) return; for (const x of [...sent]) if (ms - x.at >= this.autoAck) { sent.splice(sent.indexOf(x), 1); x.resolve({ status: 'applied' }) } },
  }
}

function project() {
  const p = firstArtworkProject()
  p.composition.nodes['node-td-probe'] = writeNode('node-td-probe', { program: 'td-par', path: '/project1/cw_probe/c', par: 'value0', label: 'value0' }, 'value0') // 외부 값 쓰기 노드(MESH-01과 같은 모양)
  p.composition.nodeOrder.push('node-td-probe'); p.layout.nodes['node-td-probe'] = { x: 900, y: 40 }
  return p
}

/** 같은 진짜 시계로 돌림: 블록마다 소리, 1600샘플마다 결과 바퀴(작품 시간 = 샘플/SR), TD 가짜 시계 ms도 같이 */
function rig() {
  const store = createDocumentStore(project()), w = realWorklet(), clock = fakeClock(), td = fakeTd()
  // 가짜 TD 시계(ms)에 맞춘 타이머 — 블록마다 기한이 된 것을 부름
  let tq: { at: number; f: () => void; id: number }[] = [], tid = 0
  const timers = { set: (ms: number, f: () => void) => { const id = ++tid; tq.push({ at: td.ms + ms, f, id }); return id }, clear: (h: unknown) => { tq = tq.filter((x) => x.id !== h) } }
  const fire = () => { const due = tq.filter((x) => x.at <= td.ms + 1e-9); tq = tq.filter((x) => x.at > td.ms + 1e-9); for (const x of due) x.f() }
  const app = createCompScheduleApp(store, { clock, engine: () => w.engine, ext: () => td.ext, nowMs: () => td.ms, timers })
  const run = async (seconds: number, onTick?: () => void) => {
    const end = w.scope.currentFrame + Math.round(seconds * SR)
    while (w.scope.currentFrame < end) {
      w.block()
      td.advance((BLOCK / SR) * 1000); fire(); td.pump()
      if (w.scope.currentFrame % TICK < BLOCK) { clock.tick(w.scope.currentFrame / SR); onTick?.() }
      await Promise.resolve()
    }
  }
  return { store, w, clock, td, app, sched: app.sched, run }
}
const legal = (t: Ticket) => t.history.every((s, i) => i === 0 || TRANSITIONS[t.history[i - 1]!].includes(s))
const par = (store: ReturnType<typeof createDocumentStore>, n: string, p: string) => store.getCommittedState().document.composition.nodes[n]!.params.find((q) => q.id === p)!.base

describe('CW-302 S1 공통 예약 — 동일 Composition', () => {
  it('같은 작품 시간 하나를 네 영역에 예약 — 실행기마다 자기 단위로 실행하고 실제 시각을 등급과 함께 돌려줌(허용 오차 판정)', async () => {
    const r = rig()
    await r.run(0.5)
    // TD 왕복 짝 쌓기(유효 기간 안 · 2개 이상) — 가짜 TD는 보낸 지 8ms 뒤 확인
    r.td.autoAck = 8
    const td = r.sched.executor('td') as TdExecutor
    for (let i = 0; i < 3; i++) { r.sched.schedule(r.sched.now(), [{ kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: i } }]); await r.run(0.05) }
    expect(td.oneWay()).not.toBeNull()
    const at = { seconds: r.sched.now().seconds + 0.25, epoch: r.sched.now().epoch }
    const out = r.sched.schedule(at, [
      { kind: 'audio', change: { nodeId: 'node-audio-fm', param: 'index', value: 4 } },
      { kind: 'visual', change: { nodeId: 'node-particles-sim', param: 'speed', value: 2 } },
      { kind: 'mapper', change: { nodeId: 'node-mapper', param: 'amount', value: 0.9 } },
      { kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: 7 } },
    ])
    expect(out.tickets.map((t) => [t.domain, t.status])).toEqual([['audio-rt', 'scheduled'], ['gpu-video-3d', 'scheduled'], ['event-control', 'scheduled'], ['sensor-external', 'scheduled']])
    await r.run(0.4)
    const [a, g, c, x] = out.tickets
    // 앱 소리: 처리기가 목표 샘플에서 실행(차 ≤ 1샘플) · 작품에도 같은 값
    expect(a!.status).toBe('applied'); expect(a!.accuracy).toEqual({ grade: 'actual', errorMs: 0 })
    expect(Math.abs(a!.actualNative!.value - a!.targetNative!.value)).toBeLessThanOrEqual(1); expect(a!.withinTolerance).toBe(true)
    expect(par(r.store, 'node-audio-fm', 'index')).toBe(4); expect(r.w.handoffs.length).toBe(1)
    // 앱 그림·조절: 목표 이후 첫 바퀴(≤ 33ms) · 작품 값 바뀜
    for (const t of [g!, c!]) { expect(t.status).toBe('applied'); expect(t.actual!.seconds - t.target.seconds).toBeGreaterThanOrEqual(-1e-9); expect(t.actual!.seconds - t.target.seconds).toBeLessThanOrEqual(1 / 30 + 1e-9); expect(t.withinTolerance).toBe(true) }
    expect(par(r.store, 'node-particles-sim', 'speed')).toBe(2); expect(par(r.store, 'node-mapper', 'amount')).toBe(0.9)
    // TD: 지연을 빼고 미리 보냄 · 확인 왕복으로 추정(실제라 하지 않음)
    expect(x!.status).toBe('applied'); expect(x!.sent).toBe(true); expect(x!.accuracy!.grade).toBe('estimated')
    expect(x!.accuracy).toMatchObject({ errorMs: expect.any(Number) }); expect((x!.accuracy as { errorMs: number }).errorMs).toBeLessThanOrEqual(20); expect(x!.withinTolerance).toBe(true) // ±20ms 안(가짜 TD 왕복 약 8ms)
    for (const t of out.tickets) expect(legal(t)).toBe(true)
    r.app.stop()
  })

  it('TD 시각을 확인 못 하면(왕복 짝 없음·확인 안 옴) "정확도 모름" — 멈추지 않고 계속(사용자 결정)', async () => {
    const r = rig(); await r.run(0.2)
    const t = r.sched.schedule({ seconds: r.sched.now().seconds + 0.1, epoch: r.sched.now().epoch }, [{ kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: 1 } }]).tickets[0]!
    expect(t.status).toBe('scheduled'); expect(t.reason).toMatch(/정확도 모름/)
    await r.run(0.2)
    r.td.sent.splice(0).forEach((s) => s.resolve({ status: 'unknown' }))
    await new Promise((f) => setTimeout(f, 0))
    expect(t.status).toBe('unknown-outcome'); expect(t.sent).toBe(true)
    // 다른 실행기는 그대로 돈다
    const g = r.sched.schedule({ seconds: r.sched.now().seconds + 0.05, epoch: r.sched.now().epoch }, [{ kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 0.5 } }]).tickets[0]!
    await r.run(0.1); expect(g.status).toBe('applied')
    r.app.stop()
  })
})

it('TD 왕복이 길면(60ms) 추정 오차가 ±20ms를 넘어 "허용 오차 밖"으로 판정 — 실행은 됨(멈추지 않음)', async () => {
  const r = rig(); await r.run(0.2)
  r.td.autoAck = 60
  for (let i = 0; i < 3; i++) {
    const t = r.sched.schedule(r.sched.now(), [{ kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: i } }]).tickets[0]!
    await r.run(0.1)
    expect(t.status).toBe('applied')
  }
  const last = r.sched.all().filter((t) => t.domain === 'sensor-external').at(-1)!
  expect(last.accuracy!.grade).toBe('estimated'); expect(last.withinTolerance).toBe(false)
  r.app.stop()
})

describe('원문 증거 ① executor contract tests', () => {
  it('네 영역 실행기: init → write → read → update → dispose가 capability대로 · 상태 전이 표 밖 전이는 일어나지 않음', async () => {
    const r = rig(); await r.run(0.1)
    const ex = r.sched.executors()
    expect([...new Set(ex.map((e) => e.domain))].sort()).toEqual(['audio-rt', 'event-control', 'gpu-video-3d', 'sensor-external'])
    expect(ex.map((e) => e.id)).toEqual(['app-audio', 'app-picture', 'app-control', 'td', 'blender', 'live', 'max']) // S3: 외부 앱 넷이 같은 계약
    for (const e of ex) { expect(e.state()).toBe(['blender', 'live', 'max'].includes(e.id) ? 'waiting' : 'ready'); expect(['restart', 'reconnect', 'wait', 'stop']).toContain(e.recover) } // 제품 실행에 fallback-mock 없음 — 다리가 없는 앱은 기다림(가짜 값 없음)
    expect(r.sched.executor('app-audio')!.capability).toMatchObject({ schedule: 'sample', reportsActualTime: 'exact', cancellable: true })
    expect(r.sched.executor('td')!.capability).toMatchObject({ schedule: 'on-receive', reportsActualTime: 'observed', cancellable: false })
    expect(Object.keys(r.sched.executor('app-control')!.read().values)).toContain('node-mapper.amount')
    // 전이 표: 마지막 상태에서는 더 못 감 · 표 밖 전이는 거절
    const t = r.sched.schedule(r.sched.now(), [{ kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 0.1 } }]).tickets[0]!
    await r.run(0.05); expect(t.status).toBe('applied')
    expect(r.sched.move(t, 'cancelled')).toBe(false); expect(t.status).toBe('applied')
    // 같은 requestId 다시 = duplicate 거절
    const d1 = r.sched.schedule(r.sched.now(), [{ kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 0.2 } }], 'same-id')
    const d2 = r.sched.schedule(r.sched.now(), [{ kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 0.3 } }], 'same-id')
    expect(d1.tickets[0]!.status).toBe('scheduled'); expect(d2.tickets[0]!.status).toBe('rejected'); expect(d2.tickets[0]!.reason).toMatch(/duplicate/)
    // 취소: 앱 그림은 취소 가능 · 처리기는 결과(cancelled)로 알림
    const c1 = r.sched.schedule({ seconds: r.sched.now().seconds + 1, epoch: r.sched.now().epoch }, [{ kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 0.4 } }, { kind: 'audio', change: { nodeId: 'node-audio-fm', param: 'index', value: 3 } }])
    r.sched.cancel(c1.requestId); await r.run(0.01)
    expect(c1.tickets.map((x) => x.status)).toEqual(['cancelled', 'cancelled'])
    // 늦은 예약(지난 시각) — 바퀴: 다음 바퀴에 적용하고 늦었다고 적음 · 처리기: asap
    const late = r.sched.schedule({ seconds: r.sched.now().seconds - 0.2, epoch: r.sched.now().epoch }, [{ kind: 'mapper', change: { nodeId: 'node-mapper', param: 'offset', value: 0.1 } }]).tickets[0]!
    await r.run(0.05); expect(late.status).toBe('applied'); expect(late.reason).toMatch(/늦게/); expect(late.withinTolerance).toBe(false)
    for (const x of r.sched.all()) expect(legal(x)).toBe(true)
    const before = ex.reduce((n, e) => n + e.live(), 0)
    expect(before).toBeGreaterThan(0)
    r.app.stop()
    expect(ex.reduce((n, e) => n + e.live(), 0)).toBe(0) // dispose 뒤 자원 0
    expect(r.clock.count()).toBe(0) // 결과 시계 구독도 남지 않음
  })
})

describe('원문 증거 ② unsupported kind', () => {
  it('모르는 종류·묶이지 않은 외부 값은 이유와 함께 거절 · 같은 예약의 다른 부분은 계속 · 조용히 무시·가짜 값 없음', async () => {
    const r = rig(); await r.run(0.1)
    const out = r.sched.schedule(r.sched.now(), [
      { kind: 'blender-modifier', change: { nodeId: 'x', param: 'y', value: 1 } },
      { kind: 'source', change: { nodeId: 'node-sensor-noise', param: 'rate', value: 0.7 } }, // 앱 소스 — TD에 묶이지 않음
      { kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 0.9 } },
    ])
    expect(out.tickets[0]!.status).toBe('rejected'); expect(out.tickets[0]!.reason).toMatch(/미지원/)
    expect(out.tickets[1]!.status).toBe('rejected'); expect(out.tickets[1]!.reason).toMatch(/미지원: 이 노드 값이 TouchDesigner/)
    expect(out.tickets[2]!.status).toBe('scheduled')
    await r.run(0.05); expect(out.tickets[2]!.status).toBe('applied')
    expect(par(r.store, 'node-sensor-noise', 'rate')).toBe(0.5) // 거절한 값은 작품에 안 들어감
    r.app.stop()
  })
})

describe('원문 증거 ③ hot reload cleanup', () => {
  it('구조가 바뀌면 아직 안 실행한 예약은 stale-graph로 끝나고 자원이 남지 않음 · 이미 보낸 TD 명령은 "보냄"으로 남음 · 값 바꾸기는 hot reload 아님', async () => {
    const r = rig(); await r.run(0.1)
    const ex = r.sched.executors(), base = ex.reduce((n, e) => n + e.live(), 0)
    const now = r.sched.now()
    const sentTd = r.sched.schedule(now, [{ kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: 2 } }]).tickets[0]!
    await r.run(0.02); expect(sentTd.sent).toBe(true) // 바로 보냄(관계는 알지만 왕복 짝 없음)
    const out = r.sched.schedule({ seconds: now.seconds + 2, epoch: now.epoch }, [
      { kind: 'audio', change: { nodeId: 'node-audio-fm', param: 'index', value: 5 } },
      { kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 1 } },
      { kind: 'mapper', change: { nodeId: 'node-mapper', param: 'amount', value: 0.2 } },
      { kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: 3 } },
    ])
    expect(ex.reduce((n, e) => n + e.live(), 0)).toBe(base + 4 + 1 /* 보낸 TD 하나가 확인 기다림 */)
    // 값 바꾸기(사람 편집)는 구조가 아님 — 예약 그대로
    r.store.dispatch({ id: 'u1', label: '값', origin: 'user', ops: [{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'offset', base: 0.3 } }] })
    expect(out.tickets.every((t) => t.status === 'scheduled')).toBe(true)
    // 구조 바꾸기(노드 하나 지움) → hot reload
    const del = r.store.dispatch({ id: 'u2', label: '지움', origin: 'user', ops: [{ type: 'node.remove', args: { nodeId: 'node-osc-beat' } }] } as never)
    expect(del.ok).toBe(true)
    await r.run(0.01) // 처리기가 취소를 처리
    expect(out.tickets.map((t) => t.status)).toEqual(['stale-graph', 'stale-graph', 'stale-graph', 'stale-graph'])
    expect(ex.reduce((n, e) => n + e.live(), 0)).toBe(base + 1) // 보낸 TD 하나만(취소 불가 — 이미 보냄)
    expect(sentTd.status).toBe('scheduled'); expect(sentTd.sent).toBe(true)
    r.td.sent.splice(0).forEach((s) => s.resolve({ status: 'applied' })); await new Promise((f) => setTimeout(f, 0))
    expect(sentTd.status).toBe('applied'); expect(ex.reduce((n, e) => n + e.live(), 0)).toBe(base)
    // 이미 보낸 것은 취소 불가 — 이유와 함께
    const s2 = r.sched.schedule(r.sched.now(), [{ kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: 4 } }])
    await r.run(0.02); const after = r.sched.cancel(s2.requestId)[0]!
    expect(after.status).toBe('scheduled'); expect(after.reason).toMatch(/이미 보냄/)
    r.app.stop()
  })
})

describe('원문 증거 ④ cross-domain connect 음성', () => {
  it('소리 스트림 → 외부 앱 값 칸 바로 · 단위 다른 영역 넘기 · 0 지연 고리는 거절, 변환 노드를 넣으면 통과', () => {
    expect(checkCrossDomain({ domain: 'audio-rt', stream: 'audio' }, { domain: 'sensor-external', accepts: 'control' }, 'direct')).toMatchObject({ ok: false, reason: expect.stringMatching(/외부 앱 값 칸/) })
    expect(checkCrossDomain({ domain: 'audio-rt', stream: 'audio' }, { domain: 'gpu-video-3d', accepts: 'image' }, 'direct').ok).toBe(false)
    expect(checkCrossDomain({ domain: 'event-control', stream: 'control' }, { domain: 'gpu-video-3d', accepts: 'image' }, 'direct').ok).toBe(false)
    expect(checkCrossDomain({ domain: 'event-control', stream: 'control' }, { domain: 'event-control', accepts: 'control' }, 'direct', true)).toMatchObject({ ok: false, reason: expect.stringMatching(/0 지연 고리/) })
    // 변환을 넣으면 통과
    expect(checkCrossDomain({ domain: 'audio-rt', stream: 'audio' }, { domain: 'sensor-external', accepts: 'control' }, 'convert').ok).toBe(true)
    expect(checkCrossDomain({ domain: 'event-control', stream: 'control' }, { domain: 'sensor-external', accepts: 'control' }, 'direct').ok).toBe(true)
  })
})

describe('leader · 끊김 · Mock 없음', () => {
  it('TD가 leader일 때 끊기면 작품 시간 멈춤(이미 보낸 명령은 남김) → 다시 이어지면 지금 위치에서 다시 맞춤(epoch +1)', async () => {
    const r = rig(); await r.run(0.2)
    expect(r.sched.setLeader({ kind: 'td', executorId: 'td' }).ok).toBe(true)
    const sent = r.sched.schedule(r.sched.now(), [{ kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: 9 } }]).tickets[0]!
    await r.run(0.02); expect(sent.sent).toBe(true)
    const e0 = r.sched.now().epoch, pos = r.sched.now().seconds
    r.td.set(false)
    expect(r.sched.paused).toMatch(/멈췄어요/)
    await r.run(0.5); expect(r.sched.now().seconds).toBe(pos) // 멈춤
    expect(r.sched.statusLines().join('\n')).toMatch(/멈췄어요.*이미 보낸 명령은 남아/)
    expect(sent.status).toBe('scheduled'); expect(sent.sent).toBe(true) // 지우지 않음
    // 끊긴 동안 TD 예약은 기다림 — 가짜 값 없이 거절
    const w = r.sched.schedule(r.sched.now(), [{ kind: 'external', change: { nodeId: 'node-td-probe', param: 'value0', value: 1 } }]).tickets[0]!
    expect(w.status).toBe('rejected'); expect(w.reason).toMatch(/기다리는 중.*가짜 값 없음/)
    expect(r.sched.statusLines().join('\n')).toMatch(/센서·외부 앱\(td\): 기다리는 중 — 가짜 값으로 채우지 않아요/)
    r.td.set(true)
    expect(r.sched.paused).toBeNull(); expect(r.sched.now().epoch).toBe(e0 + 1); expect(r.sched.now().seconds).toBe(pos)
    await r.run(0.2); expect(r.sched.now().seconds).toBeGreaterThan(pos)
    // 다시 맞춘 뒤 옛 세대 시각으로 예약하면 거절(stale-epoch)
    const old = r.sched.schedule({ seconds: pos, epoch: e0 }, [{ kind: 'visual', change: { nodeId: 'node-form3d', param: 'spin', value: 0 } }]).tickets[0]!
    expect(old.status).toBe('rejected'); expect(old.reason).toMatch(/stale-epoch/)
    r.app.stop()
  })
  it('기본 leader = 결과 바퀴(지금 동작): TD가 끊겨도 작품 시간은 멈추지 않음', async () => {
    const r = rig(); await r.run(0.1)
    const pos = r.sched.now().seconds
    r.td.set(false); await r.run(0.2)
    expect(r.sched.paused).toBeNull(); expect(r.sched.now().seconds).toBeGreaterThan(pos)
    r.app.stop()
  })
  it('앱 소리가 꺼져 있으면 예약은 기다림으로 거절 — 지금 길(가짜 소리) 대체 없음', async () => {
    const r = rig(); await r.run(0.05)
    ;(r.w.engine as unknown as { state: string }).state = 'off'
    const t = r.sched.schedule(r.sched.now(), [{ kind: 'audio', change: { nodeId: 'node-audio-fm', param: 'index', value: 1 } }]).tickets[0]!
    expect(t.status).toBe('rejected'); expect(t.reason).toMatch(/소리가 꺼져/)
    r.app.stop()
  })
})

it('CompSchedule 단독: 실행기 id 겹침 거절', () => {
  const s = new CompSchedule(), td = fakeTd()
  const port = { connected: () => true, onConnection: () => () => {}, resolve: () => null, set: td.ext.tdSet, nowMs: () => 0, compToMs: () => null, msToComp: () => null, setTimer: () => 0, clearTimer: () => {} }
  expect(s.add(new TdExecutor('x', port)).ok).toBe(true)
  expect(s.add(new TdExecutor('x', port))).toMatchObject({ ok: false, reason: expect.stringMatching(/같은 id/) })
})
