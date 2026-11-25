/** WORLD-TIME-01 월드 시계 실행기 — 운전대(음악 재생기)와 따라가기(TD·Max OSC · Pd · Blender 프레임). 등급: unit(가짜 다리·가짜 재생기 상태 · 진짜 저장소·진짜 시계 규칙). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { addTrack, paintSteps } from '../model/music-edit.ts'
import { emptyMusic } from '../model/music.ts'
import { seqOutRun } from './seq-out-run.ts'
import { defaultTimeline } from '../model/timeline.ts'
import { structureStores, type TdStructure } from '../loop/td-structure.ts'
import { worldClock } from '../loop/world-clock.ts'
import { musicTransport } from './music-shared.ts'
import { blendSync } from './blend-client.ts'
import { worldRun } from './world-clock-run.ts'
import { arrangePos } from './arrange-view-state.ts'

type Sent = { target: string; messages: { address: string; args: number[] }[] }
const G = globalThis as unknown as { creativeConnections?: unknown }
const STRUCT = { v: 1, root: '/cw_probe/out', ops: [] } as unknown as TdStructure
let sent: Sent[] = [], detach: (() => void) | null = null
const tx = (ops: unknown[]) => ({ id: `t-${Math.random()}`, label: 't', origin: 'user' as const, ops: ops as never })

beforeEach(() => {
  vi.useFakeTimers(); sent = []
  G.creativeConnections = { streamSeq: (x: Sent) => { sent.push(x); return Promise.resolve({ status: 'streamed-unconfirmed' }) } }
})
afterEach(() => { detach?.(); detach = null; musicTransport.state = 'off'; structureStores.td.set(null); structureStores.max.set(null); delete G.creativeConnections; vi.restoreAllMocks(); vi.useRealTimers(); worldClock.seek(0) })

describe('WORLD-TIME-01 월드 시계 실행기', () => {
  it('작품의 템포·마디당 박·반복이 월드 시계로 · 재생 = 음악 재생기를 잡아 둔 박부터(틱 = 박 × 3840) · 멈추기 = 재생기 멈춤', async () => {
    const store = createDocumentStore(createSeedProject())
    const play = vi.spyOn(musicTransport, 'play').mockImplementation(async () => { musicTransport.state = 'playing' })
    const stop = vi.spyOn(musicTransport, 'stop').mockImplementation(() => { musicTransport.state = 'off' })
    detach = worldRun.attach(store)
    const doc = store.getSnapshot().document
    expect(store.dispatch(tx([{ type: 'timeline.set', args: { timeline: { ...defaultTimeline(doc), tempo: [{ atBeat: 0, bpm: 90 }], beatsPerBar: 3, loop: { startBeat: 3, lengthBeats: 6 } } } }])).ok).toBe(true)
    expect(worldClock.get()).toMatchObject({ bpm: 90, beatsPerBar: 3, loop: { startBeat: 3, lengthBeats: 6 } })
    worldClock.seek(4.5); worldClock.play(); await Promise.resolve()
    expect(play).toHaveBeenCalledTimes(1); expect(play.mock.calls[0]![1]).toBe(17280)
    expect((play.mock.calls[0]![0] as { tempoMap?: { tick: number; bpm: number }[] }).tempoMap).toEqual([{ tick: 0, bpm: 90 }]) // 시퀀서와 같은 템포 지도
    vi.spyOn(musicTransport, 'heardTickSmooth').mockReturnValue(6 * 3840)
    vi.advanceTimersByTime(40)
    expect(worldClock.get()).toMatchObject({ playing: true, positionBeats: 6, positionSeconds: 4 })
    worldClock.stop(); expect(stop).toHaveBeenCalled(); expect(worldClock.get()).toMatchObject({ playing: false, positionBeats: 6 })
  })
  it('반복 구간(STIME-01): 타임라인 구간도 재생기가 샘플 단위로 넘김 — 재생기가 받는 음악에 그 구간(틱) · 끝을 넘어도 다시 켜지 않음(예전 WORLD-LOOP-GAP)', async () => {
    const store = createDocumentStore(createSeedProject())
    const play = vi.spyOn(musicTransport, 'play').mockImplementation(async () => { musicTransport.state = 'playing' })
    vi.spyOn(musicTransport, 'stop').mockImplementation(() => { musicTransport.state = 'off' })
    detach = worldRun.attach(store)
    store.dispatch(tx([{ type: 'timeline.set', args: { timeline: { ...defaultTimeline(store.getSnapshot().document), loop: { startBeat: 4, lengthBeats: 4 } } } }]))
    worldClock.seek(4); worldClock.play(); await Promise.resolve()
    expect(play.mock.calls.at(-1)![0].loop).toEqual({ from: 4 * 3840, to: 8 * 3840 })
    const calls = play.mock.calls.length
    const heard = vi.spyOn(musicTransport, 'heardTickSmooth').mockReturnValue(7.9 * 3840)
    vi.advanceTimersByTime(40)
    heard.mockReturnValue(4.1 * 3840); vi.advanceTimersByTime(40) // 재생기가 넘김 → 들리는 자리가 구간 처음 쪽
    expect(play.mock.calls.length).toBe(calls)
    expect(worldClock.get().positionBeats).toBeCloseTo(4.1, 9)
  })
  it('INTERPLAY-01 결함: 시퀀서 출력(SEQ-OUT-01)은 음악 편집 화면 없이 타임라인 재생에서도 나감 — 월드 실행기가 작품 음악을 알려 줌', async () => {
    const store = createDocumentStore(createSeedProject())
    let k = 0
    const nid = (x: string) => `${x}-ip${++k}`
    let m = addTrack(emptyMusic(), 'bass', nid).music
    const t = m.tracks[0]!.id
    m = paintSteps(m, t, [0, 4, 8, 12], 'on')
    m = { ...m, tracks: m.tracks.map((tr) => ({ ...tr, steps: tr.steps.map((s, i) => ({ ...s, id: `s-ip-${i}` })) })) }
    m = { ...m, outs: [{ id: 'o-ip', app: 'touchdesigner', track: t, what: 'note', name: 'ip_pulse', min: 0, max: 1, on: true }] }
    const r = store.dispatch(tx([{ type: 'music.set', args: { music: { ...m, bpm: 120 } } }])); expect(r.ok, JSON.stringify(r)).toBe(true)
    vi.spyOn(musicTransport, 'play').mockImplementation(async () => { musicTransport.state = 'playing'; (musicTransport as unknown as { emit(): void }).emit() })
    vi.spyOn(musicTransport, 'stop').mockImplementation(() => { musicTransport.state = 'off'; (musicTransport as unknown as { emit(): void }).emit() })
    const heard = vi.spyOn(musicTransport, 'heardTickSmooth').mockReturnValue(0)
    detach = worldRun.attach(store) // 음악 편집 화면(music-editor)은 이 시험에 없음
    worldClock.seek(0); worldClock.play(); await Promise.resolve()
    expect(seqOutRun.getView().running).toBe(true)
    heard.mockReturnValue(3840 * 4); vi.advanceTimersByTime(200); await Promise.resolve()
    const seq = sent.filter((x) => x.target === 'touchdesigner').flatMap((x) => x.messages).filter((x) => x.address === '/cw/seq/ip_pulse')
    expect(seq.length).toBeGreaterThan(0)
    worldClock.stop(); expect(seqOutRun.getView().running).toBe(false)
  })
  it('TouchDesigner·Max(WORLD-UDP-01): 다리가 안 이어져도 /cw/world/seconds·beat·bpm·playing을 UDP로 보냄(받는 패치만 있으면 따라감) · 다리 상태는 글로 · 받았는지는 모름', async () => {
    const store = createDocumentStore(createSeedProject())
    detach = worldRun.attach(store)
    structureStores.td.set(STRUCT)
    worldClock.seek(8); vi.advanceTimersByTime(120); await Promise.resolve(); await Promise.resolve()
    expect(sent.map((s) => s.target).sort()).toEqual(['max', 'touchdesigner'])
    expect(sent[0]!.messages).toEqual([{ address: '/cw/world/seconds', args: [4] }, { address: '/cw/world/beat', args: [8] }, { address: '/cw/world/bpm', args: [120] }, { address: '/cw/world/playing', args: [0] }])
    expect(worldRun.getView().td.state).toBe('following'); expect(worldRun.getView().td.sent).toBeGreaterThan(0); expect(worldRun.getView().td.why).toContain('받았는지는 모름')
    expect(worldRun.getView().td.why).not.toContain('다리는 안 이어짐')
    expect(worldRun.getView().max.state).toBe('following'); expect(worldRun.getView().max.sent).toBeGreaterThan(0); expect(worldRun.getView().max.why).toContain('Max 다리는 안 이어짐')
    structureStores.max.set(STRUCT); sent = []
    worldClock.seek(2); vi.advanceTimersByTime(120); await Promise.resolve(); await Promise.resolve()
    expect(sent.map((s) => s.target).sort()).toEqual(['max', 'touchdesigner'])
    expect(sent.find((s) => s.target === 'max')!.messages[1]).toEqual({ address: '/cw/world/beat', args: [2] })
    sent = []; vi.advanceTimersByTime(300); expect(sent).toEqual([]) // 안 움직이면 안 보냄
  })
  it('Pure Data(앱 안): 재생 중에만 따라감(시계는 소리 엔진이 블록마다 — 여기서는 안 보냄) · Pd 트랙이 없으면 그렇다고', async () => {
    const store = createDocumentStore(createSeedProject())
    detach = worldRun.attach(store)
    worldClock.seek(1); vi.advanceTimersByTime(120)
    expect(worldRun.getView().pd).toMatchObject({ state: 'off', why: 'Pd 트랙이 없어요' })
    let n = 0
    const a = addTrack(undefined, 'bass', (p) => `${p}-${++n}`)
    const music = { ...a.music, tracks: a.music.tracks.map((t) => ({ ...t, pd: { patch: 'obj 10 10 osc~ 220;\n' } })) }
    const r = store.dispatch(tx([{ type: 'music.set', args: { music } }])); expect(r.ok).toBe(true)
    const pd = vi.spyOn(musicTransport, 'pdSend').mockImplementation(() => undefined)
    worldClock.seek(2); vi.advanceTimersByTime(120)
    expect(pd).not.toHaveBeenCalled(); expect(worldRun.getView().pd.why).toContain('재생 중에만')
    vi.spyOn(musicTransport, 'play').mockImplementation(async () => { musicTransport.state = 'playing' })
    vi.spyOn(musicTransport, 'heardTickSmooth').mockReturnValue(3 * 3840)
    worldClock.play(); await Promise.resolve(); vi.advanceTimersByTime(120)
    // ART-TIDEWELL-01: 시계는 소리 엔진의 재생기가 블록마다 보냄(music-player pdClock) — 메인 스레드는 또 보내지 않음(늦은 값이 끼면 박이 뒤로 감)
    expect(pd).not.toHaveBeenCalled()
    expect(worldRun.getView().pd.state).toBe('following'); expect(worldRun.getView().pd.why).toContain('소리 엔진이 블록마다')
  })
  it('앱 안 Blender: 장면 노드가 있으면 월드 초를 장면 프레임으로(사이드카 frame) · 없으면 안 보냄', async () => {
    const store = createDocumentStore(createSeedProject())
    const frame = vi.spyOn(blendSync, 'frame').mockResolvedValue({ frame: 49, fps: 24 })
    detach = worldRun.attach(store)
    worldClock.seek(4); vi.advanceTimersByTime(300); await Promise.resolve()
    expect(frame).not.toHaveBeenCalled(); expect(worldRun.getView().blender).toMatchObject({ state: 'off', why: '앱 안 3D 장면이 없어요' })
    const seedNode = Object.values(store.getSnapshot().document.composition.nodes)[0]!
    const node = { ...seedNode, id: 'node-blend', kind: 'visual' as const, label: '장면', params: [], ports: [], blend: { asset: { copy: 'blend/x.blend', source: { name: 'x.blend', sha256: 'a'.repeat(64) }, blenderVersion: '5.0' }, edits: [], exposed: [] } }
    const add = store.dispatch(tx([{ type: 'node.add', args: { node, position: { x: 0, y: 0 } } }]))
    expect(add.ok, add.ok ? '' : add.error.message).toBe(true)
    worldClock.seek(2); vi.advanceTimersByTime(300); await Promise.resolve(); await Promise.resolve()
    expect(frame).toHaveBeenCalledWith('node-blend', 1)
    expect(worldRun.getView().blender).toMatchObject({ state: 'following' }); expect(worldRun.getView().blender.why).toContain('프레임 49')
  })
  it('ARRANGE-01 ↔ 월드 시계: 편곡의 시작 자리(arrangePos · 틱)와 월드 자리는 같은 수 — 어느 쪽에서 옮겨도 같이 가고, 멈추면 시작 자리로 돌아감(에이블톤식)', async () => {
    const store = createDocumentStore(createSeedProject())
    const emit = () => (musicTransport as unknown as { emit(): void }).emit()
    const play = vi.spyOn(musicTransport, 'play').mockImplementation(async () => { musicTransport.state = 'playing'; emit() })
    vi.spyOn(musicTransport, 'stop').mockImplementation(() => { musicTransport.state = 'off'; emit() })
    detach = worldRun.attach(store)
    arrangePos.set(8 * 3840); expect(worldClock.get().positionBeats).toBe(8) // 편곡 눈금자를 누름 → 월드 재생 선
    worldClock.seek(12); expect(arrangePos.get()).toBe(12 * 3840) // 월드 타임라인에서 옮김 → 편곡 시작 자리
    worldClock.play(); await Promise.resolve(); expect(play.mock.calls.at(-1)![1]).toBe(12 * 3840)
    vi.spyOn(musicTransport, 'heardTickSmooth').mockReturnValue(20 * 3840); vi.advanceTimersByTime(40)
    expect(worldClock.get()).toMatchObject({ playing: true, positionBeats: 20 }); expect(arrangePos.get()).toBe(12 * 3840) // 재생 중에는 시작 자리를 건드리지 않음
    musicTransport.stop() // 시퀀서 화면의 정지 단추와 같은 길
    expect(worldClock.get()).toMatchObject({ playing: false, positionBeats: 12 }); expect(arrangePos.get()).toBe(12 * 3840)
    // 타임라인의 멈추기(월드 시계)는 그 자리에 머묾 → 시작 자리도 그 자리(이어서 재생)
    worldClock.play(); await Promise.resolve(); vi.advanceTimersByTime(40)
    worldClock.stop()
    expect(worldClock.get()).toMatchObject({ playing: false, positionBeats: 20 }); expect(arrangePos.get()).toBe(20 * 3840)
    arrangePos.set(0)
  })
  it('편곡의 되풀이 구간(music.loop · 틱)이 월드 타임라인에 그대로 보이고, 넘기기는 재생기가 함(월드 시계가 다시 켜지 않음) · timeline.loop가 있으면 그것이 먼저', async () => {
    const base = createSeedProject()
    const music = { ...addTrack(base.music, 'kick', ((n) => (p: string) => `${p}-${++n}`)(0)).music, loop: { from: 4 * 3840, to: 12 * 3840 } }
    const store = createDocumentStore({ ...base, music } as never)
    const play = vi.spyOn(musicTransport, 'play').mockImplementation(async () => { musicTransport.state = 'playing' })
    detach = worldRun.attach(store)
    expect(worldClock.get().loop).toEqual({ startBeat: 4, lengthBeats: 8 })
    worldClock.seek(4); worldClock.play(); await Promise.resolve(); const calls = play.mock.calls.length
    vi.spyOn(musicTransport, 'heardTickSmooth').mockReturnValue(12.2 * 3840); vi.advanceTimersByTime(80)
    expect(play.mock.calls.length).toBe(calls) // 다시 켜지 않음(재생기가 샘플 단위로 넘김)
    const r = store.dispatch(tx([{ type: 'timeline.set', args: { timeline: { ...defaultTimeline(store.getSnapshot().document), loop: { startBeat: 0, lengthBeats: 2 } } } }]))
    expect(r).toMatchObject({ ok: true })
    expect(worldClock.get().loop).toEqual({ startBeat: 0, lengthBeats: 2 })
  })
})
