/**
 * LAT-COMP-01 실행기 — 확인 왕복 재기(가짜 다리 · 진짜 시간 재기 규칙) · 시퀀서 출력·월드 시간이 보정 값만큼 미리 나감.
 * 등급: unit(가짜 다리·가짜 재생기 위치 · 진짜 SeqOutPlayer·진짜 월드 시계 규칙). 진짜 TD·Max 왕복은 PC 확인 몫(USER_ACTION_QUEUE).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyMusic } from '../model/music.ts'
import { addTrack } from '../model/music-edit.ts'
import { addNotes, addOut, setSeqKind } from '../model/music-edit-seq.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { worldClock } from '../loop/world-clock.ts'
import { latCompRun } from './lat-comp-run.ts'
import { musicTransport } from './music-shared.ts'
import { registerSeqAdapter, seqOutRun } from './seq-out-run.ts'
import { worldRun } from './world-clock-run.ts'

const G = globalThis as unknown as { creativeConnections?: unknown }
let clock = 0
beforeEach(() => { latCompRun.reset(); clock = 0; latCompRun.now = () => clock })
afterEach(() => { delete G.creativeConnections; latCompRun.now = () => performance.now(); latCompRun.reset(); vi.restoreAllMocks(); vi.useRealTimers() })

describe('LAT-COMP-01 지연 보정 실행기', () => {
  it('TD 재기: 아무것도 안 바꾸는 확인 요청(없는 자리) — 거절 답도 왕복 · 표본 → p50 · 답이 없으면 그만두고 모름', async () => {
    const calls: unknown[] = []
    G.creativeConnections = { tdSet: async (i: unknown) => { calls.push(i); clock += 8; return { status: 'rejected', detail: 'not an operator of the latest snapshot' } } }
    const r = await latCompRun.probe('touchdesigner', 6, 0)
    expect(r).toMatchObject({ ok: 6, tried: 6 })
    expect(calls[0]).toEqual({ path: '/cw_latency_probe', par: 'cwLatencyProbe', value: 0, confirm: true })
    expect(latCompRun.estimate('touchdesigner')).toMatchObject({ n: 6, oneWayP50: 4 })
    expect(latCompRun.lead('touchdesigner').basis).toBe('off') // 재기만 해서는 켜지지 않음(기본 끔)
    latCompRun.setMode('touchdesigner', 'measured')
    expect(latCompRun.lead('touchdesigner')).toMatchObject({ ms: 4, basis: 'measured' })
    G.creativeConnections = { tdSet: async () => ({ status: 'unknown', detail: '3초 안에 답하지 않았어요' }) }
    latCompRun.sampler.clear()
    const r2 = await latCompRun.probe('touchdesigner', 6, 0)
    expect(r2.ok).toBe(0); expect(r2.note).toContain('정확도 모름'); expect(latCompRun.lead('touchdesigner').basis).toBe('unknown')
  })
  it('Max 재기 = 다리 쓰기 기록 읽기(stats) · 다리가 없으면 잴 수 없다고 · Pd는 잴 길 없음 · 설정은 이 컴퓨터에 저장', async () => {
    const got: unknown[] = []
    G.creativeConnections = { maxBridgeWrites: async (i: unknown) => { got.push(i); clock += 3; return { status: 'applied' } } }
    expect((await latCompRun.probe('max', 5, 0)).ok).toBe(5)
    expect(got.every((x) => JSON.stringify(x) === '{"action":"stats"}')).toBe(true)
    delete G.creativeConnections
    expect((await latCompRun.probe('max', 5, 0)).note).toContain('데스크톱')
    expect((await latCompRun.probe('pd', 5, 0)).note).toContain('잴 수 없음')
    latCompRun.setManual('pd', 12); latCompRun.setMode('pd', 'manual')
    expect(JSON.parse(localStorage.getItem('cw.latComp.v1')!).pd).toEqual({ mode: 'manual', manualMs: 12 })
    latCompRun.setMode('pd', 'measured'); expect(latCompRun.getSettings().pd.mode).toBe('off')
  })
  it('시퀀서 출력: Max 출력만 120 ms 앞당기면 Max 음은 120 ms(120 BPM = 960틱) 먼저 · TD는 제때', () => {
    vi.useFakeTimers()
    let n = 0; const id = (p: string) => `${p}${++n}`
    const r = addTrack(emptyMusic(7), 'bass', id)
    let m = setSeqKind(r.music, r.trackId, 'clip')
    m = addNotes(m, r.trackId, [{ tick: 3840, dur: 960, pitch: 60, vel: 127 }], id).music
    m = addOut(m, { track: r.trackId, what: 'note', app: 'max', name: 'note', min: 0, max: 1, on: true }, id).music
    m = addOut(m, { track: r.trackId, what: 'note', app: 'touchdesigner', name: 'note', min: 0, max: 1, on: true }, id).music
    m = { ...m, bpm: 120 }
    const got: { app: string; tick: number; at: number }[] = []
    let heard = 0
    registerSeqAdapter('max', async (l) => { for (const x of l) if (x.args[1]) got.push({ app: 'max', tick: x.tick, at: heard }); return { status: 'ok' } })
    registerSeqAdapter('touchdesigner', async (l) => { for (const x of l) if (x.args[1]) got.push({ app: 'touchdesigner', tick: x.tick, at: heard }); return { status: 'ok' } })
    latCompRun.setManual('max', 125); latCompRun.setMode('max', 'manual') // 125 ms = 960틱
    vi.spyOn(musicTransport, 'heardTickSmooth').mockImplementation(() => heard)
    vi.spyOn(musicTransport, 'heardTick').mockImplementation(() => heard)
    musicTransport.state = 'playing'
    try {
      seqOutRun.setMusic(m)
      for (heard = 0; heard <= 4800; heard += 120) vi.advanceTimersByTime(10)
      expect(got.find((g) => g.app === 'max')).toEqual({ app: 'max', tick: 3840, at: 2880 })
      expect(got.find((g) => g.app === 'touchdesigner')).toEqual({ app: 'touchdesigner', tick: 3840, at: 3840 })
      expect(seqOutRun.getView().leadMs).toEqual({ max: 125, touchdesigner: 0 })
    } finally { musicTransport.state = 'off'; seqOutRun.setMusic(null); registerSeqAdapter('max', null); registerSeqAdapter('touchdesigner', null) }
  })
  it('월드 시간: TD를 직접 100 ms 앞당기면 재생 중 TD에는 0.1초 앞선 초·박 · Max는 그대로 · 멈춰 있으면 둘 다 그대로', async () => {
    vi.useFakeTimers()
    const sent: { target: string; messages: { address: string; args: number[] }[] }[] = []
    G.creativeConnections = { streamSeq: (x: (typeof sent)[number]) => { sent.push(x); return Promise.resolve({ status: 'streamed-unconfirmed' }) } }
    latCompRun.setManual('touchdesigner', 100); latCompRun.setMode('touchdesigner', 'manual')
    const store = createDocumentStore(createSeedProject())
    vi.spyOn(musicTransport, 'play').mockImplementation(async () => { musicTransport.state = 'playing' })
    vi.spyOn(musicTransport, 'stop').mockImplementation(() => { musicTransport.state = 'off' })
    const detach = worldRun.attach(store)
    try {
      worldClock.seek(8); vi.advanceTimersByTime(120); await Promise.resolve()
      const still = sent.filter((s) => s.target === 'touchdesigner').at(-1)!.messages
      expect(still[0]).toEqual({ address: '/cw/world/seconds', args: [4] }) // 멈춤: 앞당기지 않음
      worldClock.play(); await Promise.resolve()
      vi.spyOn(musicTransport, 'heardTickSmooth').mockReturnValue(8 * 3840)
      sent.length = 0; vi.advanceTimersByTime(120); await Promise.resolve()
      const td = sent.filter((s) => s.target === 'touchdesigner').at(-1)!.messages, mx = sent.filter((s) => s.target === 'max').at(-1)!.messages
      expect(td[0]!.args[0]).toBeCloseTo(4.1); expect(td[1]!.args[0]).toBeCloseTo(8.2)
      expect(mx[0]!.args[0]).toBeCloseTo(4); expect(mx[1]!.args[0]).toBeCloseTo(8)
    } finally { detach(); musicTransport.state = 'off'; worldClock.seek(0) }
  })
})
