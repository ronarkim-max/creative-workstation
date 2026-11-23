// CW-302 S2·S3(사용자 결정 CW302-C-S1, 11-16 21:59 승인) — 작품 시간축(템포 지도·반복·leader·템포 주인) + 외부 앱 실행기 넷.
// 단위: 템포 변경 재계산 · seek/반복 epoch · 저장 왕복 · Undo · 옛 작품 같음 · 템포 하나(timing·music·timeline) · 음악 재생기 템포 지도 · S3 실행기 계약 4종.
// 외부 앱은 가짜 다리(set 답을 손으로 — 기존 다리 시험 방식). 실제 앱 시각 실측은 요청 표 50.
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { createDocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { parseProject, serializeProject } from '../model/format.ts'
import { emptyMusic } from '../model/music.ts'
import { musicExample } from '../model/music-examples.ts'
import { beatGrid, beatToSeconds, defaultTimeline, musicOrEmpty, musicTempoMap, secondsToBeat, timelineProblem } from '../model/timeline.ts'
import type { CompTimeline, Project } from '../model/types.ts'
import { CompSchedule } from './comp-sched.ts'
import { ExternalExecutor, TickExecutor, type ExternalProgram, type TdPort, type TdSetResult } from './comp-executors.ts'
import { renderMusic } from './music-render.ts'
import { sceneStartAt, timingOf } from './scene.ts'

const TL = (o: Partial<CompTimeline> = {}): CompTimeline => ({ tempo: [{ atBeat: 0, bpm: 120 }], beatsPerBar: 4, loop: null, leader: 'app-result', tempoOwner: 'app', ...o })
const tx = (ops: Op[], label = 't') => ({ id: `t-${Math.random()}`, label, origin: 'user' as const, ops })
const run = (doc: Project, ops: Op[]) => { const r = executeTransaction({ document: doc, revision: 0 }, tx(ops)); if (!r.ok) throw new Error(r.error.message); return r.state.document }

describe('작품 시간축 — 템포 지도 계산', () => {
  const tempo = [{ atBeat: 0, bpm: 120 }, { atBeat: 8, bpm: 60 }]
  it('박 ↔ 초: 구간마다 고정 bpm · 왕복 같음', () => {
    expect(beatToSeconds(tempo, 4)).toBeCloseTo(2, 9)
    expect(beatToSeconds(tempo, 8)).toBeCloseTo(4, 9)
    expect(beatToSeconds(tempo, 10)).toBeCloseTo(6, 9) // 8박 뒤는 60 BPM(1박 = 1초)
    for (const b of [0, 1.5, 7.99, 8, 8.01, 33]) expect(secondsToBeat(tempo, beatToSeconds(tempo, b))).toBeCloseTo(b, 9)
  })
  it('장면·박자 예약 격자도 같은 템포 지도(그림 쪽이 음악과 같은 박) · 시간축 없으면 옛 계산 그대로', () => {
    const t = { on: true, bpm: 120, beatsPerBar: 4 }
    expect(sceneStartAt(4.2, 'beat', t, tempo)).toBeCloseTo(5, 9) // 60 BPM 구간: 다음 박 = 5초(9박)
    expect(sceneStartAt(1.1, 'beat', t, tempo)).toBeCloseTo(1.5, 9)
    expect(sceneStartAt(4.2, 'bar', t, tempo)).toBeCloseTo(8, 9) // 다음 마디 = 12박 = 4 + 4초
    expect(sceneStartAt(1.1, 'bar', t)).toBeCloseTo(2, 9) // 옛 작품(시간축 없음) — S1 이전과 같은 값
    expect(beatGrid(t, 'beat', 1.1)).toEqual({ every: 0.5, offset: 0 })
  })
  it('검사: 첫 점 0박 · 박 순서 · 범위 · 모르는 칸 거절', () => {
    expect(timelineProblem(TL())).toBeNull()
    expect(timelineProblem(TL({ tempo: [{ atBeat: 1, bpm: 120 }] }))).toMatch(/tempo\[0\]\.atBeat must be 0/)
    expect(timelineProblem(TL({ tempo: [{ atBeat: 0, bpm: 120 }, { atBeat: 0, bpm: 90 }] }))).toMatch(/after the previous/)
    expect(timelineProblem(TL({ tempo: [{ atBeat: 0, bpm: 999 }] }))).toMatch(/20\.\.400/)
    expect(timelineProblem({ ...TL(), extra: 1 })).toMatch(/exactly/)
    expect(timelineProblem(TL({ leader: 'nope' as never }))).toMatch(/leader/)
  })
})

describe('템포 하나 — timing · music · timeline(명령 · Undo · 저장)', () => {
  const withMusic = () => run(createSeedProject(), [{ type: 'music.set', args: { music: { ...emptyMusic(3), bpm: 110 } } }, { type: 'timing.set', args: { timing: { on: true, bpm: 110, beatsPerBar: 4 } } }])
  it('옛 작품(시간축 없음): timing.set·music.set이 서로를 바꾸지 않음(지금 그대로)', () => {
    const d = run(withMusic(), [{ type: 'timing.set', args: { timing: { on: true, bpm: 77, beatsPerBar: 3 } } }])
    expect(d.music!.bpm).toBe(110); expect(d.timeline).toBeUndefined()
    const e = run(withMusic(), [{ type: 'music.set', args: { music: { ...emptyMusic(3), bpm: 90 } } }])
    expect(e.timing!.bpm).toBe(110); expect(timingOf(e).bpm).toBe(110)
  })
  it('시간축을 넣으면 0박 템포 = 음악 BPM = 박자 BPM · 어느 길로 바꿔도 셋이 같이', () => {
    let d = run(withMusic(), [{ type: 'timeline.set', args: { timeline: TL({ tempo: [{ atBeat: 0, bpm: 96 }], beatsPerBar: 3 }) } }])
    expect([d.timeline!.tempo[0]!.bpm, d.music!.bpm, d.timing!.bpm, d.timing!.beatsPerBar]).toEqual([96, 96, 96, 3])
    d = run(d, [{ type: 'timing.set', args: { timing: { on: true, bpm: 132, beatsPerBar: 4 } } }]) // 장면 막대
    expect([d.timeline!.tempo[0]!.bpm, d.music!.bpm, d.timeline!.beatsPerBar]).toEqual([132, 132, 4])
    d = run(d, [{ type: 'music.set', args: { music: { ...d.music!, bpm: 140 } } }]) // 음악 편집기
    expect([d.timeline!.tempo[0]!.bpm, d.timing!.bpm, timingOf(d).bpm]).toEqual([140, 140, 140])
  })
  it('Undo 한 칸 = 시간축·음악·박자 함께 되돌림 · 쓴 자원 키에 timeline', () => {
    const s = createDocumentStore(withMusic())
    expect(s.dispatch(tx([{ type: 'timeline.set', args: { timeline: TL({ tempo: [{ atBeat: 0, bpm: 96 }] }) } }])).ok).toBe(true)
    const r = s.dispatch(tx([{ type: 'timing.set', args: { timing: { on: true, bpm: 150, beatsPerBar: 4 } } }]))
    expect(r.ok).toBe(true)
    expect(s.getSnapshot().document.music!.bpm).toBe(150)
    expect(s.undo().ok).toBe(true)
    const d = s.getSnapshot().document
    expect([d.timeline!.tempo[0]!.bpm, d.music!.bpm, d.timing!.bpm]).toEqual([96, 96, 96])
    expect(s.undo().ok).toBe(true)
    expect(s.getSnapshot().document.timeline).toBeUndefined(); expect(s.getSnapshot().document.music!.bpm).toBe(110)
  })
  it('저장 왕복: 시간축(템포 지도·반복·leader·템포 주인) 그대로 · 옛 파일은 timeline 칸 없음 그대로 · 틀린 시간축 파일은 거절', () => {
    const tl = TL({ tempo: [{ atBeat: 0, bpm: 90 }, { atBeat: 16, bpm: 140 }], loop: { startBeat: 4, lengthBeats: 8 }, leader: 'live', tempoOwner: 'live' })
    const d = run(createSeedProject(), [{ type: 'timeline.set', args: { timeline: tl } }])
    const back = parseProject(serializeProject(d))
    expect(back.ok && back.document.timeline).toEqual(tl)
    const old = createSeedProject(), oldBack = parseProject(serializeProject(old))
    expect(oldBack.ok && 'timeline' in oldBack.document).toBe(false)
    expect(serializeProject(old)).not.toContain('timeline')
    const raw = JSON.parse(serializeProject(d)); raw.timeline.tempo[1].atBeat = 0
    const bad = parseProject(JSON.stringify(raw)); expect(bad.ok).toBe(false)
  })
  it('틀린 timeline.set은 아무것도 안 바뀜 · null = 시간축 빼기(옛 작품처럼)', () => {
    const r = executeTransaction({ document: createSeedProject(), revision: 0 }, tx([{ type: 'timeline.set', args: { timeline: TL({ beatsPerBar: 0 }) } }]))
    expect(r.ok).toBe(false)
    const d = run(run(createSeedProject(), [{ type: 'timeline.set', args: { timeline: TL() } }]), [{ type: 'timeline.set', args: { timeline: null } }])
    expect(d.timeline).toBeUndefined()
  })
  it('빈 음악도 작품 템포로 시작(트랙을 처음 더해도 작품 템포가 120으로 바뀌지 않음) · 재생기 템포 지도(틱 = 박 × 3840)', () => {
    const d = run(createSeedProject(), [{ type: 'timeline.set', args: { timeline: TL({ tempo: [{ atBeat: 0, bpm: 90 }, { atBeat: 4, bpm: 150 }] }) } }])
    expect(musicOrEmpty(d).bpm).toBe(90)
    expect(musicTempoMap(d)).toEqual([{ tick: 0, bpm: 90 }, { tick: 4 * 3840, bpm: 150 }])
    expect(musicTempoMap(createSeedProject())).toBeUndefined()
    expect(defaultTimeline(withMusic()).tempo).toEqual([{ atBeat: 0, bpm: 110 }])
  })
})

describe('음악 재생기 — 템포 지도(같은 재생기·같은 엔진: WAV와 실시간)', () => {
  it('4박에서 120 → 60: 계획한 켜기의 프레임이 구간 템포대로 · WAV 길이도 · 지도 없으면 지금과 같은 값', { timeout: 60_000 }, () => {
    let n = 0
    const m = musicExample('basic', (p) => `${p}${++n}`), sr = 48000
    const plain = renderMusic(m, { sampleRate: sr, bars: 2 })
    const mapped = renderMusic({ ...m, bpm: 120, tempoMap: [{ tick: 0, bpm: 120 }, { tick: 4 * 3840, bpm: 60 }] }, { sampleRate: sr, bars: 2 })
    const expectFrame = (tick: number) => (tick <= 4 * 3840 ? Math.round((tick * sr * 60) / (3840 * 120)) : sr * 2 + Math.round(((tick - 4 * 3840) * sr * 60) / (3840 * 60)))
    expect(mapped.plan.length).toBeGreaterThan(4)
    for (const e of mapped.plan) expect(e.frame, `tick ${e.tick}`).toBe(expectFrame(e.tick))
    expect(mapped.frames).toBe(sr * 2 + sr * 4) // 4박 × 0.5초 + 4박 × 1초
    expect(mapped.stats.missed).toBe(0)
    const sameTempo = renderMusic({ ...m, tempoMap: [{ tick: 0, bpm: m.bpm }] }, { sampleRate: sr, bars: 2 })
    expect(sameTempo.L).toEqual(plain.L) // 지도가 한 점이면 옛 재생과 샘플까지 같음
    for (const a of mapped.applied) expect(a.actual).toBe(a.target)
  })
})

// ------------------------------------------------------------------ 공통 예약(S2 규칙)
function tickRig() {
  const ls = new Set<(s: number) => void>(), applied: { nodeId: string; at: number }[] = []
  let now = 0
  const sched = new CompSchedule()
  const port = { onTick: (f: (s: number) => void) => { ls.add(f); return () => { ls.delete(f) } }, running: () => true, apply: (c: { nodeId: string }) => { applied.push({ nodeId: c.nodeId, at: now }); return { ok: true as const } }, hasNode: () => true }
  sched.add(new TickExecutor('app-picture', 'gpu-video-3d', ['visual'], port))
  const step = (dt: number) => { sched.advance(dt); now = sched.now().seconds; for (const f of [...ls]) f(now) }
  return { sched, applied, step }
}
const ch = (nodeId = 'n') => [{ kind: 'visual', change: { nodeId, param: 'p', value: 1 } }]

describe('공통 예약 — 박 예약·템포 변경·epoch', () => {
  it('박으로 예약한 것은 템포가 바뀌면 그 박의 새 초로(다시 계산) · 초로 예약한 것은 그 초에', () => {
    const r = tickRig()
    r.sched.setTimeline(TL())
    const byBeat = r.sched.schedule(r.sched.at({ beat: 4 }), ch('beat')).tickets[0]!
    const bySec = r.sched.schedule(r.sched.at({ seconds: 2 }), ch('sec')).tickets[0]!
    expect(byBeat.target.seconds).toBeCloseTo(2, 9)
    const out = r.sched.setTimeline(TL({ tempo: [{ atBeat: 0, bpm: 60 }] }))
    expect(out).toEqual({ retargeted: 1, cancelled: 0, keptSent: 0 })
    expect(byBeat.target).toMatchObject({ beat: 4, seconds: 4 })
    expect(bySec.target.seconds).toBe(2)
    for (let i = 0; i < 150; i++) r.step(1 / 30)
    expect(r.applied.find((a) => a.nodeId === 'sec')!.at).toBeCloseTo(2, 1)
    expect(r.applied.find((a) => a.nodeId === 'beat')!.at).toBeGreaterThanOrEqual(4 - 1e-9)
    expect(byBeat.withinTolerance).toBe(true)
  })
  it('템포를 바꿔도 지금 박 자리는 그대로(음악 재생기와 같은 규칙) · epoch 유지', () => {
    const r = tickRig(); r.sched.setTimeline(TL())
    for (let i = 0; i < 60; i++) r.step(1 / 30) // 2초 = 4박
    const e0 = r.sched.now().epoch
    r.sched.setTimeline(TL({ tempo: [{ atBeat: 0, bpm: 60 }] }))
    expect(r.sched.now().beat).toBeCloseTo(4, 6); expect(r.sched.now().seconds).toBeCloseTo(4, 6); expect(r.sched.now().epoch).toBe(e0)
  })
  it('마디·프레임 단위 예약: 마디 = 마디당 박 · 프레임 = frame / fps', () => {
    const r = tickRig(); r.sched.setTimeline(TL({ beatsPerBar: 3 }))
    expect(r.sched.at({ bar: 2 })).toMatchObject({ beat: 6, seconds: 3 })
    expect(r.sched.at({ frame: 48, fps: 24 })).toMatchObject({ seconds: 2, frame: 48, fps: 24 })
  })
  it('seek = epoch +1: 아직 안 보낸 예약은 stale-epoch · 옛 세대로 새 예약은 거절 · 일시정지는 epoch 유지', () => {
    const r = tickRig(); r.sched.setTimeline(TL())
    const t = r.sched.schedule(r.sched.at({ beat: 8 }), ch()).tickets[0]!
    const e = r.sched.now().epoch
    r.sched.transport.pause(); r.sched.transport.play(); expect(r.sched.now().epoch).toBe(e)
    expect(r.sched.seek(1)).toEqual({ staled: 1, keptSent: 0 })
    expect(t.status).toBe('stale-epoch'); expect(r.sched.now().epoch).toBe(e + 1)
    const late = r.sched.schedule({ seconds: 3, epoch: e }, ch()).tickets[0]!
    expect(late.status).toBe('rejected'); expect(late.reason).toMatch(/stale-epoch/)
  })
  it('반복: 반복 끝에 닿으면 반복 시작으로 · epoch +1 · 다음 반복은 새 세대로 예약', () => {
    const r = tickRig(); r.sched.setTimeline(TL({ loop: { startBeat: 0, lengthBeats: 4 } })) // 120 BPM 4박 = 2초
    const t = r.sched.schedule(r.sched.at({ beat: 3.99 }), ch()).tickets[0]!
    const pending = r.sched.schedule(r.sched.at({ seconds: 5 }), ch('never')).tickets[0]! // 반복 밖(초) — 닿기 전에 반복이 돌아감
    for (let i = 0; i < 61; i++) r.step(1 / 30)
    expect(t.status).toBe('applied')
    expect(r.sched.now().epoch).toBe(1); expect(r.sched.now().seconds).toBeLessThan(0.1)
    expect(pending.status).toBe('stale-epoch')
  })
})

// ------------------------------------------------------------------ S3 외부 앱 실행기 계약(4종)
function extRig(program: ExternalProgram, o: { live?: { beat: number; bpm: number; playing: boolean } } = {}) {
  let ms = 0, connected = true, compBase = { comp: 0, ms: 0 }
  const conn = new Set<(on: boolean) => void>(), sent: { input: { path: string; par: string; value: number }; resolve: (r: TdSetResult) => void }[] = []
  let tq: { at: number; f: () => void; id: number }[] = [], tid = 0
  const port: TdPort = {
    connected: () => connected, onConnection: (f) => { conn.add(f); return () => { conn.delete(f) } },
    resolve: (id, par) => (id === 'bound' ? { path: program === 'live' && par === 'tempo' ? 'live_set' : `/${program}/x`, par } : null),
    set: (input) => new Promise((resolve) => { sent.push({ input, resolve }) }),
    nowMs: () => ms, compToMs: (s) => compBase.ms + (s - compBase.comp) * 1000, msToComp: (m) => compBase.comp + (m - compBase.ms) / 1000,
    setTimer: (d, f) => { const id = ++tid; tq.push({ at: ms + d, f, id }); return id }, clearTimer: (h) => { tq = tq.filter((x) => x.id !== h) },
    ...(o.live ? { liveBeat: () => ({ ...o.live!, atMs: ms }) } : {}),
  }
  const ex = new ExternalExecutor(program, port, program)
  const sched = new CompSchedule()
  sched.add(ex)
  const tick = async (d: number) => { ms += d; sched.advance(d / 1000); compBase = { comp: sched.now().seconds, ms }; const due = tq.filter((x) => x.at <= ms); tq = tq.filter((x) => x.at > ms); for (const x of due) x.f(); await Promise.resolve() }
  return { ex, sched, sent, tick, setConn(on: boolean) { connected = on; for (const f of [...conn]) f(on) }, get ms() { return ms } }
}
const ext = (param = 'value', value = 0.5) => [{ kind: 'external', change: { nodeId: 'bound', param, value } }]

describe('S3 외부 앱 실행기 — 같은 계약(TD·Blender·Live·Max)', () => {
  for (const program of ['td', 'blender', 'live', 'max'] as const) {
    it(`${program}: 받기 → 예약 → 목표 시각에 보냄 → 확인 왕복으로 추정 · 확인 없으면 unknown-outcome · 연결 없으면 거절(가짜 값 없음) · 보낸 뒤 취소 불가`, async () => {
      const r = extRig(program, program === 'live' ? { live: { beat: 10, bpm: 120, playing: true } } : {})
      expect(r.ex.capability).toMatchObject({ schedule: 'on-receive', cancellable: false, reportsActualTime: 'observed' })
      expect(r.ex.init().state).toBe('ready')
      const t = r.sched.schedule(r.sched.at({ seconds: 0.1 }), ext()).tickets[0]!
      expect(t.history).toEqual(['requested', 'accepted', 'scheduled'])
      for (let i = 0; i < 12; i++) await r.tick(10)
      expect(r.sent).toHaveLength(1); expect(r.sent[0]!.input).toEqual({ path: `/${program}/x`, par: 'value', value: 0.5 })
      expect(t.sent).toBe(true)
      expect(r.sched.cancel(t.requestId)[0]!.reason).toMatch(/이미 보냄/)
      r.sent[0]!.resolve({ status: 'applied' }); await r.tick(4)
      expect(t.status).toBe('applied'); expect(t.accuracy?.grade).toBe('estimated')
      // 확인 없음(Max는 'sent'만 올 수 있음 — 〔미확인〕) → 실행 여부 모름
      const u = r.sched.schedule(r.sched.at({ seconds: r.sched.now().seconds + 0.05 }), ext()).tickets[0]!
      for (let i = 0; i < 8; i++) await r.tick(10)
      r.sent[1]!.resolve({ status: 'sent' }); await r.tick(1)
      expect(u.status).toBe('unknown-outcome'); expect(u.reason).toMatch(/확인/)
      r.setConn(false)
      const w = r.sched.schedule(r.sched.now(), ext()).tickets[0]!
      expect(w.status).toBe('rejected'); expect(w.reason).toMatch(/기다리는 중/)
      expect(r.sched.schedule(r.sched.now(), [{ kind: 'external', change: { nodeId: 'unbound', param: 'v', value: 1 } }]).tickets[0]!.status).toBe('rejected')
    })
  }
  it('자기 단위 목표: Blender = 프레임 번호 · Max = transport 틱(480/박) · Live = Live 박(받은 곡 위치로) · TD = 앱 ms', () => {
    const b = extRig('blender'); b.sched.setTimeline(TL())
    expect(b.sched.schedule(b.sched.at({ frame: 48, fps: 24 }), ext()).tickets[0]!.targetNative).toEqual({ unit: 'blender-frame', value: 48 })
    const m = extRig('max'); m.sched.setTimeline(TL())
    const mt = m.sched.schedule(m.sched.at({ beat: 2.5 }), ext()).tickets[0]!
    expect(mt.targetNative).toEqual({ unit: 'max-ticks', value: 1200 })
    const l = extRig('live', { live: { beat: 10, bpm: 120, playing: true } })
    const lt = l.sched.schedule(l.sched.at({ seconds: 1 }), ext()).tickets[0]!
    expect(lt.targetNative!.unit).toBe('live-beat'); expect(lt.targetNative!.value).toBeCloseTo(12, 6) // 지금 Live 10박 + 1초 × 2박/초
    const ls = extRig('live', { live: { beat: 10, bpm: 120, playing: false } })
    const lst = ls.sched.schedule(ls.sched.at({ seconds: 1 }), ext()).tickets[0]!
    expect(lst.targetNative!.unit).toBe('app-ms'); expect(lst.reason).toMatch(/Live 박으로 환산하지 못함/) // 재생 안 함 — 지어내지 않음
    const td = extRig('td')
    expect(td.sched.schedule(td.sched.at({ seconds: 1 }), ext()).tickets[0]!.targetNative!.unit).toBe('app-ms')
  })
  it('Live 템포 주인 규칙: 어느 쪽이든 Live 템포에 쓰지 않음 · 템포 주인이 Live면 작품 시간이 Live 템포를 따라감(박 예약 다시 계산 · 작품 파일 그대로)', async () => {
    const r = extRig('live', { live: { beat: 0, bpm: 120, playing: true } })
    const t = r.sched.schedule(r.sched.now(), ext('tempo', 100)).tickets[0]!
    expect(t.status).toBe('rejected'); expect(t.reason).toMatch(/Live 템포에는 쓰지 않아요/)
    const tl = TL({ tempoOwner: 'live' })
    r.sched.setTimeline(tl)
    const beatT = r.sched.schedule(r.sched.at({ beat: 8 }), ext()).tickets[0]!
    expect(beatT.target.seconds).toBeCloseTo(4, 9)
    expect(r.sched.followLiveTempo(60)).toEqual({ retargeted: 1, cancelled: 0, keptSent: 0 })
    expect(beatT.target.seconds).toBeCloseTo(8, 9)
    expect(tl.tempo[0]!.bpm).toBe(120) // 작품 파일(시간축)은 그대로
    expect(r.sched.followLiveTempo(60)).toBeNull() // 같은 값은 다시 안 함
    r.sched.setTimeline(TL({ tempoOwner: 'app' }))
    expect(r.sched.followLiveTempo(90)).toBeNull() // 템포 주인이 작품이면 따라가지 않음
  })
  it('박 예약을 보낸 뒤 템포가 바뀌면 그대로(취소 불가 — 옛 시각으로 실행) · 아직 안 보낸 것만 다시 맞춤', async () => {
    const r = extRig('max'); r.sched.setTimeline(TL())
    const early = r.sched.schedule(r.sched.at({ beat: 0.1 }), ext()).tickets[0]!
    const later = r.sched.schedule(r.sched.at({ beat: 8 }), ext()).tickets[0]!
    for (let i = 0; i < 10; i++) await r.tick(10)
    expect(early.sent).toBe(true); expect(later.sent).toBe(false)
    expect(r.sched.setTimeline(TL({ tempo: [{ atBeat: 0, bpm: 60 }] }))).toEqual({ retargeted: 1, cancelled: 0, keptSent: 1 })
    expect(early.reason).toMatch(/이미 보냄/)
  })
  for (const program of ['td', 'blender', 'live', 'max'] as const) {
    it(`leader = ${program}: 끊기면 작품 시간 멈춤(이미 보낸 명령은 남김) → 다시 이어지면 지금 위치에서 다시 맞춤(epoch +1) — 같은 규칙`, async () => {
      const r = extRig(program)
      r.sched.setTimeline(TL({ leader: program }))
      expect(r.sched.leader).toEqual({ kind: program, executorId: program })
      await r.tick(100)
      const pos = r.sched.now().seconds, e = r.sched.now().epoch
      r.setConn(false)
      expect(r.sched.paused).toMatch(/끊겨 작품 시간을 멈췄어요/)
      await r.tick(500); expect(r.sched.now().seconds).toBeCloseTo(pos, 9)
      r.setConn(true)
      expect(r.sched.paused).toBeNull(); expect(r.sched.now().epoch).toBe(e + 1)
    })
  }
})

