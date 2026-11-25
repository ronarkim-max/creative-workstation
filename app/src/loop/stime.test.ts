/**
 * STIME-01(가이드 P0-02 · 상태표 후보 6): 공통 시간축 마무리 — 진짜 재생기·진짜 소리 엔진·진짜 계획기로 확인(가짜는 박을 적는 랙 껍데기와 Pd 메시지 기록뿐).
 *  (a) 되풀이 구간은 작품에 하나: 편곡 구간·타임라인 구간을 같은 함수가 읽고 고침 · 고치면 사본이 안 남음 · 재생기가 타임라인 구간도 넘김
 *  (b) 이음매 샘플 단위: 되풀이 끝 프레임 = 다음 바퀴 첫 프레임 · 엔진의 박(랙 박·템포)이 이음매 앞에서 미리 바뀌지 않음 · Pd 시계도 같음 · 템포 경계도 같음
 *  (d) 시퀀서 출력이 되풀이 처음으로 돌아가면 걸린 음을 끄고 다시 냄
 */
import { describe, expect, it } from 'vitest'
import { addTrack, paintSteps } from '../model/music-edit.ts'
import { emptyMusic, TICKS_PER_BAR, type MusicSection } from '../model/music.ts'
import { defaultRack } from '../model/music-rack.ts'
import { defaultTimeline } from '../model/timeline.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { loopToBeats, worldLoop, worldLoopOps } from '../model/world-loop.ts'
import { rackKernel } from '../worklets/rack-dsp.ts'
import { RACK_IMPLS } from '../worklets/rack-impls.ts'
import { musicDsp } from '../worklets/music-dsp.ts'
import { segTimeline } from '../worklets/music-timing.ts'
import { MusicPlayer, type PlayMusic, type SentEvent } from './music-player.ts'
import { tickToFrame } from './music-plan.ts'
import { playMusicOf } from './play-music.ts'
import { SeqOutPlayer } from './seq-out.ts'

let n = 0
const id = (p: string) => `${p}${++n}`
const SR = 48000
const kick = (cells: number[]): MusicSection => { let m = addTrack(emptyMusic(), 'kick', id).music; m = paintSteps(m, m.tracks[0]!.id, cells, 'on'); return m }
const withMusic = (m: MusicSection | undefined, loop: Project['timeline'] extends infer T ? T extends { loop: infer L } ? L : never : never): Project => {
  const p0 = createSeedProject()
  const p = { ...p0, ...(m ? { music: m } : {}) } as Project
  return { ...p, timeline: { ...defaultTimeline(p), loop } }
}
const apply = (p: Project, ops: ReturnType<typeof worldLoopOps>): Project => ops.reduce((q, o) => (o.type === 'timeline.set' ? { ...q, timeline: o.args.timeline ?? undefined } : o.type === 'music.set' ? { ...q, music: o.args.music ?? undefined } : q) as Project, p)
function run(p: MusicPlayer, from: number, to: number, block = 128) { const L = new Float32Array(block), R = new Float32Array(block); for (let f = from; f < to; f += block) p.process(L, R, block, f) }

describe('STIME-01 (a) 되풀이 구간 하나', () => {
  it('읽기: 타임라인 구간이 먼저(옛 작품 우선순위 그대로) · 없으면 편곡 구간 · 박/틱 같은 수', () => {
    const m = { ...kick([0]), loop: { from: 0, to: 2 * TICKS_PER_BAR } }
    expect(worldLoop(withMusic(m, null))).toEqual({ from: 0, to: 2 * TICKS_PER_BAR })
    expect(worldLoop(withMusic(m, { startBeat: 4, lengthBeats: 8 }))).toEqual({ from: 4 * 3840, to: 12 * 3840 })
    expect(loopToBeats({ from: 4 * 3840, to: 12 * 3840 })).toEqual({ startBeat: 4, lengthBeats: 8 })
  })
  it('쓰기: 어느 화면에서 고쳐도 구간이 사는 자리 하나에 · 다른 자리의 사본은 지움 · 끄기도 같은 구간을 끔', () => {
    const m = kick([0])
    // 편곡 구간이 있는 작품에서 타임라인이 고침 → 편곡 구간을 고침(타임라인에 따로 안 생김)
    let p = withMusic({ ...m, loop: { from: 0, to: TICKS_PER_BAR } }, null)
    p = apply(p, worldLoopOps(p, { from: TICKS_PER_BAR, to: 3 * TICKS_PER_BAR }, 'timeline'))
    expect(p.music!.loop).toEqual({ from: TICKS_PER_BAR, to: 3 * TICKS_PER_BAR }); expect(p.timeline!.loop).toBeNull()
    // 타임라인 구간이 사는 작품(옛 작품: 둘 다 있음)에서 편곡이 고침 → 타임라인 구간을 고치고 가려진 편곡 사본은 지움
    let q = withMusic({ ...m, loop: { from: 0, to: TICKS_PER_BAR } }, { startBeat: 8, lengthBeats: 4 })
    q = apply(q, worldLoopOps(q, { from: 0, to: 2 * TICKS_PER_BAR }, 'music'))
    expect(q.timeline!.loop).toEqual({ startBeat: 0, lengthBeats: 8 }); expect(q.music!.loop).toBeUndefined()
    expect(worldLoop(q)).toEqual({ from: 0, to: 2 * TICKS_PER_BAR })
    // 편곡 화면에서 끄기 = 타임라인에 사는 구간을 끔(예전: 편곡에는 구간이 없어 '켬'이 되어 버림)
    q = apply(q, worldLoopOps(q, null, 'music'))
    expect(worldLoop(q)).toBeNull()
    // 구간이 없으면 고친 화면의 자리(타임라인 → timeline.loop · 편곡 → music.loop)
    const e = withMusic(m, null)
    expect(apply(e, worldLoopOps(e, { from: 0, to: TICKS_PER_BAR }, 'timeline')).timeline!.loop).toEqual({ startBeat: 0, lengthBeats: 4 })
    expect(apply(e, worldLoopOps(e, { from: 0, to: TICKS_PER_BAR }, 'music')).music!.loop).toEqual({ from: 0, to: TICKS_PER_BAR })
    // 음악이 없는 작품: 타임라인에
    const nm = withMusic(undefined, null)
    expect(apply(nm, worldLoopOps(nm, { from: 0, to: 3840 }, 'music')).timeline!.loop).toEqual({ startBeat: 0, lengthBeats: 1 })
  })
  it('재생: 타임라인 구간도 재생기가 받음(PlayMusic.loop) → 화면 바퀴가 다시 켜지 않고 재생기가 넘김(loops)', () => {
    const p = withMusic(kick([0, 4, 8, 12]), { startBeat: 0, lengthBeats: 4 })
    const pm = playMusicOf(p)
    expect(pm.loop).toEqual({ from: 0, to: TICKS_PER_BAR })
    const player = new MusicPlayer(SR, () => musicDsp(SR, 0, (r) => rackKernel(r, RACK_IMPLS)))
    player.play(pm, 0, 0)
    run(player, 0, Math.round(SR * 4.2)) // 120 BPM 한 마디 = 2초 → 두 번 넘음
    expect(player.loops).toBe(2)
    expect((player.dsp.report() as { missed: number }).missed).toBe(0)
  })
})

describe('STIME-01 (b) 이음매 샘플 단위', () => {
  it('엔진 구간 대기열: 앞날 구간은 그 프레임에 · 지난 것을 보내면 대기 버림', () => {
    const t = segTimeline()
    t.set({ tick: 0, frame: 100, bpm: 120 }, 100)
    t.set({ tick: 0, frame: 1000, bpm: 90 }, 200)
    expect(t.at(999)).toEqual({ tick: 0, frame: 100, bpm: 120 }); expect(t.next()).toBe(1000)
    expect(t.at(1000)).toEqual({ tick: 0, frame: 1000, bpm: 90 }); expect(t.next()).toBe(Infinity)
    t.set({ tick: 5, frame: 3000, bpm: 100 }, 1200); t.set({ tick: 7, frame: 1200, bpm: 80 }, 1200)
    expect(t.next()).toBe(Infinity); expect(t.cur.bpm).toBe(80)
  })
  it('되풀이: 다음 바퀴 첫 음 프레임 = 구간 끝 프레임(샘플 하나 어긋남 없음) · 엔진의 랙 박은 이음매 프레임에서 정확히 구간 시작으로(앞에서 미리 안 튐)', () => {
    let m = kick([0, 4, 8, 12])
    m = { ...m, tracks: m.tracks.map((t) => ({ ...t, rack: defaultRack(id) })), loop: { from: TICKS_PER_BAR, to: 2 * TICKS_PER_BAR } }
    const log: { f: number; beat: number; n: number }[] = []
    const mkRack = (r: number) => { const k = rackKernel(r, RACK_IMPLS); return { ...k, process: (rk: unknown, L: Float32Array, R: Float32Array, o: number, n: number, tr: { beat0: number; frame0: number }) => { log.push({ f: tr.frame0, beat: tr.beat0, n }); return (k.process as (...a: unknown[]) => unknown)(rk, L, R, o, n, tr) } } }
    const sent: SentEvent[] = []
    const p = new MusicPlayer(SR, () => musicDsp(SR, 0, mkRack as never), { onSent: (e) => sent.push(e) })
    p.play(m, TICKS_PER_BAR, 0)
    const wrapF = tickToFrame(2 * TICKS_PER_BAR, 120, SR, { tick: TICKS_PER_BAR, frame: 0 }) // = 96000
    run(p, 0, wrapF + 4096, 100) // 블록 크기 100: 이음매(96000)가 블록 안(95900..96000 경계 · 이음매가 블록 경계와 다르게 하려고 128 아님)
    const second = sent.filter((e) => e.kind === 'on' && e.frame >= wrapF)
    expect(second[0]!.frame).toBe(wrapF) // 다음 바퀴 첫 킥 = 구간 끝 프레임 그대로
    expect(second[0]!.tick).toBe(TICKS_PER_BAR)
    // 엔진이 그린 조각마다 박 = 그 조각 첫 프레임의 박. 이음매 앞 조각은 2마디(8박) 쪽, 이음매 뒤는 4박부터 — 어느 조각도 4박보다 앞서지 않음
    for (const x of log) {
      const want = x.f < wrapF ? 4 + ((x.f - 0) * 120) / (60 * SR) : 4 + ((x.f - wrapF) * 120) / (60 * SR)
      expect(Math.abs(x.beat - want)).toBeLessThan(1e-9)
      if (x.f < wrapF) expect(x.f + x.n).toBeLessThanOrEqual(wrapF) // 이음매를 걸친 조각 없음(그 프레임에서 쪼갬)
    }
    expect(log.some((x) => x.f === wrapF)).toBe(true)
  })
  it('템포 경계: 엔진의 템포는 경계 프레임에서 바뀜(계획이 2048프레임 앞서 넘겨도)', () => {
    let m: PlayMusic = kick([0, 4, 8, 12])
    m = { ...m, tracks: m.tracks.map((t) => ({ ...t, rack: defaultRack(id) })), tempoMap: [{ tick: 0, bpm: 120 }, { tick: TICKS_PER_BAR, bpm: 90 }] }
    const log: { f: number; bpm: number }[] = []
    const mkRack = (r: number) => { const k = rackKernel(r, RACK_IMPLS); return { ...k, process: (rk: unknown, L: Float32Array, R: Float32Array, o: number, n: number, tr: { bpm: number; frame0: number }) => { log.push({ f: tr.frame0, bpm: tr.bpm }); return (k.process as (...a: unknown[]) => unknown)(rk, L, R, o, n, tr) } } }
    const p = new MusicPlayer(SR, () => musicDsp(SR, 0, mkRack as never))
    p.play(m, 0, 0)
    const edge = tickToFrame(TICKS_PER_BAR, 120, SR) // 96000
    run(p, 0, edge + 4096)
    expect(log.filter((x) => x.f < edge).every((x) => x.bpm === 120)).toBe(true)
    expect(log.filter((x) => x.f >= edge).every((x) => x.bpm === 90)).toBe(true)
    expect(log.some((x) => x.f === edge)).toBe(true)
  })
  it('Pd 시계([r cw_beat]): 이음매 앞 블록은 구간 끝 쪽 박 · 뒤 블록은 구간 시작부터 — 예전에는 이음매 앞 약 2048프레임 동안 구간 시작보다 앞 박이 갔음', () => {
    let m = kick([0, 4, 8, 12])
    m = { ...m, tracks: m.tracks.map((t) => ({ ...t, pd: { patch: '#N canvas 0 0 100 100 10;\n' } as never })), loop: { from: TICKS_PER_BAR, to: 2 * TICKS_PER_BAR } }
    const beats: number[] = []
    // 진짜 엔진 · Pd 트랙의 랙만 빼고(이 시험은 재생기가 보내는 [r cw_beat] 값만 봄) · 보낸 메시지를 적음
    const mk = () => { const d = musicDsp(SR, 0, (r) => rackKernel(r, RACK_IMPLS)), o = Object.create(d) as typeof d
      o.graph = (g: Parameters<typeof d.graph>[0]) => d.graph({ ...g, tracks: g.tracks.map((t: { rack?: unknown }) => ({ ...t, rack: undefined })) })
      o.rackMessage = ((_t: string, msg: { send: string; v: number }) => { if (msg.send === 'cw_beat') beats.push(msg.v) }) as typeof d.rackMessage
      return o }
    const p = new MusicPlayer(SR, mk as never)
    p.play(m, TICKS_PER_BAR, 0)
    const wrapF = 96000
    const L = new Float32Array(128), R = new Float32Array(128), frames: number[] = []
    for (let f = 0; f < wrapF + 4096; f += 128) { frames.push(f); p.process(L, R, 128, f) }
    expect(beats.length).toBe(frames.length)
    beats.forEach((v, i) => {
      const f = frames[i]!, want = f < wrapF ? 4 + (f * 2) / SR : 4 + ((f - wrapF) * 2) / SR
      expect(Math.abs(v - want)).toBeLessThan(1e-9)
      expect(v).toBeGreaterThanOrEqual(4) // 구간 시작(4박) 앞으로 안 감
    })
  })
  it('이음매 바로 앞에서 고치면(계획은 이미 다음 바퀴): 경계 프레임의 구간으로 되돌려 다시 계획 — 다음 바퀴에 미리 넣은 음도 고친 대로 · 이음매 프레임 그대로 · 놓침 없음', () => {
    const m0 = { ...kick([0, 4, 8, 12]), loop: { from: 0, to: TICKS_PER_BAR } }
    const sent: SentEvent[] = []
    const p = new MusicPlayer(SR, () => musicDsp(SR, 0, (r) => rackKernel(r, RACK_IMPLS)), { onSent: (e) => sent.push(e) })
    p.play(m0, 0, 0)
    const wrapF = 96000
    run(p, 0, wrapF - 1024) // 계획은 이미 이음매를 넘음(PLAN_AHEAD 2048) — 다음 바퀴 첫 킥(프레임 96000)이 엔진에 들어가 있음
    expect(p.loops).toBe(1)
    expect(sent.some((e) => e.kind === 'on' && e.frame === wrapF)).toBe(true)
    const t = m0.tracks[0]!.id, n0 = sent.length
    p.setMusic(paintSteps(m0, t, [0], 'off')) // 첫 박 끄기 — 다음 바퀴의 그 음은 아직 안 들림
    run(p, wrapF - 1024, wrapF + SR)
    expect(p.loops).toBe(1) // 이음매를 한 번만 넘음(되돌린 뒤 다시)
    const after = sent.slice(n0).filter((e) => e.kind === 'on')
    expect(after.some((e) => e.tick === 0)).toBe(false) // 고친 대로
    expect(after[0]!.tick).toBe(3840); expect(after[0]!.frame).toBe(wrapF + 24000) // 다음 바퀴 둘째 박 = 이음매 + 0.5초(샘플 그대로)
    const r = p.dsp.report() as { applied: number[]; missed: number }
    const targets: number[] = []; for (let i = 0; i < r.applied.length; i += 3) targets.push(r.applied[i + 1]!)
    expect(targets.includes(wrapF)).toBe(false) // 엔진에 미리 넣은 음은 지워짐(울리지 않음)
    expect(r.missed).toBe(0)
  })
})

describe('STIME-01 (d) 시퀀서 출력이 되풀이를 따름', () => {
  it('들리는 틱이 구간 처음으로 돌아가면 켜진 음을 끄고 그 틱부터 다시 냄(예전: 지난 계획 끝까지 조용 · 음이 걸려 남음)', () => {
    let m = addTrack(emptyMusic(), 'bass', id).music
    const t = m.tracks[0]!.id
    m = paintSteps(m, t, [0, 8], 'on')
    m = { ...m, outs: [{ id: 'o1', app: 'max', track: t, what: 'note', name: 'n', min: 0, max: 1, on: true }] }
    const sp = new SeqOutPlayer()
    sp.reset(0)
    const all = [] as { args: number[]; tick: number }[]
    for (let tick = 0; tick <= TICKS_PER_BAR - 10; tick += 400) all.push(...sp.advance(m, tick))
    const firstPass = all.filter((x) => x.args[1]! > 0).length
    expect(firstPass).toBeGreaterThanOrEqual(2)
    const back = sp.advance(m, 100) // 되풀이 처음으로
    const later: typeof all = []
    for (let tick = 500; tick <= TICKS_PER_BAR - 10; tick += 400) later.push(...sp.advance(m, tick))
    expect([...back, ...later].filter((x) => x.args[1]! > 0).length).toBeGreaterThanOrEqual(firstPass) // 두 번째 바퀴도 같은 음이 나감
  })
})
