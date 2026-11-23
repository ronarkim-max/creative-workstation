// 31번(11-15): 샘플 정확 예약을 앱의 "다음 박에 FM 변조 바꾸기"에 잇는 부분(sched-audio.ts)의 뜻 — 가짜 소리 엔진(처리기 대신 결과를 손으로 돌려줌). 등급 unit.
// 진짜 처리기·진짜 브라우저 샘플 확인은 e2e/sched-worklet.spec.ts.
import { afterEach, describe, expect, it } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { transaction } from './editing.ts'
import { firstArtworkProject } from '../loop/artwork.ts'
import { MAX_DEPTH_HZ, MAX_INDEX } from '../loop/fm.ts'
import { checkRequest } from '../loop/sched-msg.ts'
import { SCHED_FM_LIMITS, type FmVoice } from './audio-engine.ts'
import { audioEligible, scheduleOnAudio, setSchedEngine } from './sched-audio.ts'
import { resultClock } from './result-clock.ts'

const TIMING = { on: true, bpm: 120, beatsPerBar: 4 } as never
function fake() {
  const sent: Record<string, unknown>[] = [], handoffs: unknown[] = [], releases: unknown[] = []
  const listen = new Set<(id: string, m: Record<string, unknown>) => void>(), subs = new Set<() => void>() // 진짜 엔진처럼 여럿
  const e = {
    state: 'on', clockEpoch: 0, schedEngine: 'ready', frame: 48000 as number | null, on: true,
    getSampleSched: () => e.on, schedOn: () => e.on, getIds: () => ['node-audio-fm'], schedFrame: () => e.frame, sampleRate: () => 48000,
    onSched(f: (id: string, m: Record<string, unknown>) => void) { listen.add(f); return () => { listen.delete(f) } }, subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
    sendSched(_id: string, m: Record<string, unknown>) { sent.push(m); return true },
    schedHandoff: (...a: unknown[]) => handoffs.push(a), schedRelease: (...a: unknown[]) => { releases.push(a); return true },
  }
  const each = (m: Record<string, unknown>) => { for (const f of [...listen]) f('node-audio-fm', m) }
  const reply = (m: Record<string, unknown>) => each({ v: 1, deferred: 0, reason: null, actualFrame: null, ...m })
  const raw = (m: Record<string, unknown>) => each(m)
  return { e, sent, handoffs, releases, reply, raw, poke: () => { for (const f of [...subs]) f() } }
}
const setRatio = (v: number) => transaction([{ type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: 'ratio', base: v } }], '변조 비')
function workWithRatio() { const p = firstArtworkProject(); p.composition.nodes['node-audio-fm']!.params.unshift({ id: 'ratio', label: '변조 비', base: 1, min: 0.01, max: 16 } as never); return p }
const ratioOf = (s: ReturnType<typeof createDocumentStore>) => s.getCommittedState().document.composition.nodes['node-audio-fm']!.params.find((q) => q.id === 'ratio')!.base

afterEach(() => { setSchedEngine(null); resultClock.stop() })

describe('샘플 정확 예약 — 앱 쪽 뜻', () => {
  it('처리기 범위·상한이 fm.ts와 같음(따로 적어 둔 값이 어긋나지 않게)', () => {
    expect(SCHED_FM_LIMITS).toMatchObject({ ratioMin: 0.01, ratioMax: 16, indexMin: 0, indexMax: 10, maxIndex: MAX_INDEX, maxDepth: MAX_DEPTH_HZ })
  })
  it('쓸 수 있는 경우만: 스위치 꺼짐·소리 꺼짐·변경 둘·다른 값·소리 안 내는 노드는 이유와 함께 지금 길로', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    expect(audioEligible(setRatio(2))).toMatchObject({ ok: true, param: 'modRatio', value: 2 })
    expect(audioEligible(transaction([{ type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: 'index', base: 4 } }], 'x'))).toMatchObject({ ok: true, param: 'index' })
    expect(audioEligible(transaction([{ type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: 'carrier', base: 300 } }], 'x'))).toMatchObject({ ok: false, reason: expect.stringMatching(/변조 비/) })
    expect(audioEligible(transaction([...setRatio(2).ops, ...setRatio(3).ops], 'x'))).toMatchObject({ ok: false, reason: expect.stringMatching(/하나/) })
    expect(audioEligible(transaction([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: 'ratio', base: 2 } }], 'x'))).toMatchObject({ ok: false, reason: expect.stringMatching(/소리를 내지 않아요/) })
    f.e.on = false; expect(audioEligible(setRatio(2))).toMatchObject({ ok: false, reason: expect.stringMatching(/스위치/) })
    f.e.on = true; f.e.state = 'off'; expect(audioEligible(setRatio(2))).toMatchObject({ ok: false, reason: expect.stringMatching(/소리가 꺼져/) })
  })
  it('예약: 결과 시계의 다음 박을 예약 순간의 짝으로 오디오 샘플로 옮김 · 요청은 v1 · 적용 결과가 와야 작품에 적용(실행 취소 한 칸) · 처리기 값 넘겨주기', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let done = ''
    const r = scheduleOnAudio(store, setRatio(2.5), 'beat', TIMING, 'defer', (_t, text) => { done = text })
    expect(r.ok).toBe(true); if (!r.ok) return
    const q = r.schedule.request
    expect(checkRequest(q).ok).toBe(true)
    // 다음 박 = 10.5초(120BPM) → 0.3초 = 14400샘플 뒤
    expect(q).toMatchObject({ targetFrame: 48000 + 14400, boundaryFrames: 24000, late: 'defer', change: { param: 'modRatio', value: 2.5 }, clockEpoch: 0 })
    expect(ratioOf(store)).toBe(1) // 아직 작품 그대로
    resultClock.tick(11) // 화면 바퀴가 박을 지나도 작품은 처리기 결과 전엔 안 바뀜
    expect(ratioOf(store)).toBe(1)
    f.reply({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: 0, status: 'applied', targetFrame: q.targetFrame, actualFrame: q.targetFrame })
    expect(ratioOf(store)).toBe(2.5)
    expect(f.handoffs).toEqual([['node-audio-fm', q.requestId, 'modRatio', 2.5]])
    expect(done).toMatch(/오디오 샘플 62400\(= 목표\).*실행 취소 한 칸/)
    store.undo(); expect(ratioOf(store)).toBe(1)
  })
  it('늦음: 미뤄 적용(deferred-applied)은 미룬 수와 함께 적용 · 늦어 취소(late-cancelled)·취소·무효는 작품 그대로', () => {
    for (const [status, extra, want, applied] of [['deferred-applied', { actualFrame: 86400, deferred: 1 }, /1번 미룬 뒤/, true], ['late-cancelled', {}, /늦게 닿아 취소/, false], ['cancelled', {}, /예약을 취소/, false], ['stale-epoch', {}, /장치가 바뀌어/, false]] as const) {
      const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
      const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
      let done = ''
      const r = scheduleOnAudio(store, setRatio(3), 'beat', TIMING, 'defer', (_t, text) => { done = text }); if (!r.ok) throw new Error(r.reason)
      f.reply({ requestId: r.schedule.request.requestId, graphVersion: r.schedule.request.graphVersion, clockEpoch: 0, status, targetFrame: r.schedule.request.targetFrame, ...extra })
      expect(done, status).toMatch(want); expect(ratioOf(store), status).toBe(applied ? 3 : 1)
    }
  })
  it('준비 뒤 사람이 같은 값을 바꾸면 그 자리에서 처리기에 취소를 보내고 끝남(덮어쓰지 않음) · 상관없는 곳이 바뀌면 그대로 기다림', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let done = ''
    const r = scheduleOnAudio(store, setRatio(3), 'beat', TIMING, 'defer', (_t, text) => { done = text }); if (!r.ok) throw new Error(r.reason)
    store.dispatch(transaction([{ type: 'param.set', args: { nodeId: 'node-mapper', paramId: store.getCommittedState().document.composition.nodes['node-mapper']!.params[0]!.id, base: 0.3 } }], '다른 곳'))
    expect(done).toBe('')
    store.dispatch(setRatio(7))
    expect(f.sent.at(-1)).toMatchObject({ kind: 'cancel', requestId: r.schedule.request.requestId })
    expect(done, '처리기 답 전에는 끝났다고 하지 않음').toBe('')
    const q = r.schedule.request
    f.reply({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: 0, status: 'cancelled', targetFrame: q.targetFrame })
    expect(done).toMatch(/같은 곳이 바뀌어 예약을 취소했어요.*\(원본 그대로\)/)
    expect(ratioOf(store)).toBe(7) // 사람의 값 그대로
  })
  it('소리 장치가 바뀌면(세대가 오름) 기다리던 예약은 무효 · 소리를 끄면 취소 · 처리기 적용 뒤 작품 충돌이면 소리도 되돌림(release)', () => {
    const a = fake(); setSchedEngine(a.e as unknown as FmVoice)
    const s1 = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let d1 = ''; const r1 = scheduleOnAudio(s1, setRatio(3), 'beat', TIMING, 'defer', (_t, t) => { d1 = t }); if (!r1.ok) throw new Error(r1.reason)
    a.e.clockEpoch = 1; a.poke()
    expect(d1).toMatch(/stale-epoch: 세대 0 → 1/); expect(ratioOf(s1)).toBe(1)
    const b = fake(); setSchedEngine(b.e as unknown as FmVoice)
    let d2 = ''; const r2 = scheduleOnAudio(s1, setRatio(3), 'beat', TIMING, 'defer', (_t, t) => { d2 = t }); if (!r2.ok) throw new Error(r2.reason)
    b.e.frame = null; b.poke(); expect(d2).toMatch(/소리를 꺼서/)
    // 적용 결과가 왔는데 그 사이(구독보다 먼저) 작품이 바뀐 경우: approve가 충돌로 막음 → 소리 되돌림
    const c = fake(); setSchedEngine(c.e as unknown as FmVoice)
    const s3 = createDocumentStore(workWithRatio())
    let d3 = ''; const r3 = scheduleOnAudio(s3, setRatio(3), 'beat', TIMING, 'defer', (_t, t) => { d3 = t }); if (!r3.ok) throw new Error(r3.reason)
    const before = s3.subscribe; void before
    // 구독을 거치지 않고 충돌을 만들기 위해 결과를 먼저 보내기 전에 처리기 메시지 안에서 바꾼 효과를 흉내: 같은 값 바꾸기를 구독 콜백보다 먼저 처리할 수 없으니,
    // 여기서는 v1 규칙에 맞지 않는 결과를 보내 "적용하지 않음 + release" 길을 확인
    c.reply({ requestId: r3.schedule.request.requestId, graphVersion: r3.schedule.request.graphVersion, clockEpoch: 0, status: 'applied', targetFrame: r3.schedule.request.targetFrame, actualFrame: null })
    expect(c.releases).toEqual([['node-audio-fm', r3.schedule.request.requestId]]); expect(d3, '처리기 확인 전에는 되돌렸다고 하지 않음').toBe('')
    c.raw({ kind: 'released', requestId: r3.schedule.request.requestId, released: true })
    expect(d3).toMatch(/v1 규칙에 맞지 않아 적용하지 않았어요.*되돌렸어요\(처리기 확인\)/); expect(ratioOf(s3)).toBe(1)
  })
  it('예약 취소(사람): 처리기에 v1 취소를 보내고 cancelled 결과로 끝남', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let done = ''; const r = scheduleOnAudio(store, setRatio(3), 'beat', TIMING, 'cancel', (_t, t) => { done = t }); if (!r.ok) throw new Error(r.reason)
    r.schedule.cancel()
    const c = f.sent.at(-1)!; expect(checkRequest(c).ok).toBe(true); expect(c).toMatchObject({ kind: 'cancel', requestId: r.schedule.request.requestId })
    f.reply({ requestId: r.schedule.request.requestId, graphVersion: r.schedule.request.graphVersion, clockEpoch: 0, status: 'cancelled', targetFrame: r.schedule.request.targetFrame })
    expect(done).toMatch(/예약을 취소/); expect(ratioOf(store)).toBe(1)
  })
})

describe('Codex 6차 — 취소와 적용이 엇갈릴 때 · 결과 뜻 대조 · 소리 끔 뒤 늦은 적용', () => {
  it('사람이 같은 곳을 바꿔 취소를 보냈는데 처리기가 이미 바꿨다는 결과가 먼저 옴 → 작품에는 넣지 않고 소리를 되돌림(처리기 확인 뒤 완료)', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let done = ''; const r = scheduleOnAudio(store, setRatio(3), 'beat', TIMING, 'defer', (_t, t) => { done = t }); if (!r.ok) throw new Error(r.reason)
    const q = r.schedule.request
    store.dispatch(setRatio(7)) // 취소를 보냄
    f.reply({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: 0, status: 'applied', targetFrame: q.targetFrame, actualFrame: q.targetFrame }) // 취소보다 먼저 적용됐다는 답
    expect(ratioOf(store)).toBe(7) // 작품 = 사람의 값(예약 값 3을 넣지 않음)
    expect(f.releases).toEqual([['node-audio-fm', q.requestId]])
    expect(done).toBe('')
    f.raw({ kind: 'released', requestId: q.requestId, released: true })
    expect(done).toMatch(/이미 바뀌었지만 그사이 같은 곳이 바뀌어.*작품은 그대로 — 소리를 작품의 지금 값으로 되돌렸어요\(처리기 확인\)/)
  })
  it('주인이 아니면 처리기가 놓지 않음 → "다른 예약이 이미 덮어씀"이라고 정직하게', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let done = ''; const r = scheduleOnAudio(store, setRatio(3), 'beat', TIMING, 'defer', (_t, t) => { done = t }); if (!r.ok) throw new Error(r.reason)
    const q = r.schedule.request
    store.dispatch(setRatio(7))
    f.reply({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: 0, status: 'applied', targetFrame: q.targetFrame, actualFrame: q.targetFrame })
    f.raw({ kind: 'released', requestId: q.requestId, released: false })
    expect(done).toMatch(/다른 예약이 이미 덮어써/)
  })
  it('결과의 세대·판·목표가 요청과 다르면 적용하지 않음(겉모양이 v1이어도)', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let done = ''; const r = scheduleOnAudio(store, setRatio(3), 'beat', TIMING, 'defer', (_t, t) => { done = t }); if (!r.ok) throw new Error(r.reason)
    const q = r.schedule.request
    f.reply({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: 0, status: 'applied', targetFrame: q.targetFrame + 1, actualFrame: q.targetFrame + 1 })
    f.raw({ kind: 'released', requestId: q.requestId, released: true })
    expect(done).toMatch(/세대·판·목표가 요청과 다름/); expect(ratioOf(store)).toBe(1)
  })
  it('소리를 끄면 바로 취소로 끝내지만, 멈췄던 처리기가 뒤늦게 "적용"을 보내면 작품에는 넣지 않고 소리만 되돌림', () => {
    const f = fake(); setSchedEngine(f.e as unknown as FmVoice)
    const store = createDocumentStore(workWithRatio()); resultClock.tick(10.2)
    let done = ''; const r = scheduleOnAudio(store, setRatio(3), 'beat', TIMING, 'defer', (_t, t) => { done = t }); if (!r.ok) throw new Error(r.reason)
    const q = r.schedule.request
    f.e.frame = null; f.poke()
    expect(done).toMatch(/소리를 꺼서 예약을 취소/)
    f.reply({ requestId: q.requestId, graphVersion: q.graphVersion, clockEpoch: 0, status: 'applied', targetFrame: q.targetFrame, actualFrame: q.targetFrame })
    expect(ratioOf(store)).toBe(1); expect(f.releases).toEqual([['node-audio-fm', q.requestId]])
  })
})

