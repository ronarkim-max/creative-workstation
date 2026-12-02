/**
 * 음악 재생기(MUSIC-PRO 3 · 보고서 "두 시계" — 시퀀서 시계를 소리 스레드 안으로). 소리 엔진(worklets/music-dsp.ts)을 감싸고 **스스로 계획**한다.
 * - 실시간 처리기(worklets/cw-music.ts, AudioWorklet)와 WAV 내보내기(loop/music-render.ts)가 같은 클래스를 같은 순서로 부른다 → 같은 계획·같은 적용(구조로 동일).
 * - 계획: process()가 남은 계획이 PLAN_REFILL 프레임보다 적으면 지금부터 PLAN_AHEAD 프레임 앞까지 planRange → toEngineEvents → dsp.events.
 *   메인 스레드(화면)가 멈춰도 계획은 소리 스레드가 하므로 놓치지 않는다. 소리 스레드 자체가 늦으면(엔진의 frame이 건너뜀) 지난 켜기는 놓침(missed)으로 세고 몰아 치지 않는다.
 * - 편집(setMusic): 지금 아직 그리지 않은 첫 프레임(dsp.frame)을 경계로, 가장 이른 틱이 경계 뒤인 셀 묶음을 취소하고 새 음 번호로 경계부터 다시 계획 → 다음 블록에 들린다.
 *   BPM이 바뀌면 경계에서 새 구간(tick, frame) — 이미 울린 시간은 그대로.
 * - 조건 상태 규칙(문서화): 회차는 절대 틱에서 계산한다(트랙 길이로 나눈 몫) — 재생 시작·정지·시작 마디는 회차를 바꾸지 않는다(시작 마디 2부터 재생하면 그 마디의 회차).
 *   Fill은 연주 상태(작품 데이터 아님): 각 (트랙, 회차)는 그 회차를 처음 계획할 때의 Fill 값으로 고정된다 → 켜고 끄면 아직 계획하지 않은 다음 회차부터(이미 계획한 회차 안에서는 바뀌지 않음).
 *   재생을 새로 시작하면 고정 기록을 비운다. 편집으로 다시 계획해도 고정 기록은 유지(같은 회차가 편집 때문에 Fill 상태를 바꾸지 않음).
 * - 메인 쪽으로는 보고(report)에 실어 보냄: 새로 계획한 이벤트(일련번호 n·엔진 음 번호 id·목표 프레임), 편집 기록(cutTick·sentFrom), 구간.
 * - 템포 지도(CW-302 S2): music.tempoMap이 있으면(작품 시간축 — model/timeline.ts musicTempoMap) 계획을 템포가 바뀌는 틱에서 끊고 그 틱에서 새 구간(tick, frame, bpm).
 *   없으면 music.bpm 하나(지금처럼). 템포 지도가 편집으로 바뀌면 setMusic 경계부터 새 템포.
 * - 월드 시계 → 앱 안 Pd(ART-TIDEWELL-01에서 찾은 결함 고침): 재생 중 블록마다 Pd 트랙에 [r cw_time] [r cw_beat] [r cw_bpm] [r cw_play]를 이 블록 첫 프레임의 위치로 보낸다.
 *   예전에는 메인 스레드(world-clock-run)가 약 20번/초 보냈다 → WAV 내보내기(같은 재생기)에는 시계가 아예 안 가서 장(場)·시간에 따라 바뀌는 Pd 패치가
 *   실시간과 다른 소리를 냈고, 실시간도 화면이 멈추면 Pd 시계가 멈췄다. 이제 소리 스레드가 보내므로 둘이 같고 블록 정확도. 정지하면 cw_play 0.
 * ASSUMPTION(Claude 2026-11-15 MUSIC-PRO 3): 계획(planRange)은 배열·객체를 만든다 — 소리 스레드에서 약 1024프레임마다 한 번(작은 창). 할당 없는 계획기는 후속(항목 2 감사 범위 밖).
 */
import type { MusicSection } from '../model/music.ts'
import type { MusicDsp } from '../worklets/music-dsp.ts'
import { EventIds, engineGraph, toEngineEvents } from './music-graph.ts'
import { frameToTick, planRange, tickToFrame, type PlanEvent } from './music-plan.ts'
import { worldLaneParamAt, type PdLane } from '../model/world-lanes.ts'

/** 계획을 지금부터 이만큼(프레임) 앞까지 채움 · 남은 계획이 이보다 적으면 다시 채움 */
export const PLAN_AHEAD = 2048
export const PLAN_REFILL = 1024
/** 소리 스레드가 이보다(초) 오래 멈췄다 돌아오면 그 사이는 계획하지 않고 건너뜀(jumps로 셈) — 몰아 치지도, 수천 개를 한꺼번에 놓침 처리하지도 않음 */
export const MAX_CATCHUP_S = 2

/** 재생기가 받는 음악 — 작품 음악 + (시간축이 있으면) 템포 지도(틱 = 박 × 3840, 첫 점 0틱). 저장 형식이 아님(재생 때 만든 것) */
export type PlayMusic = MusicSection & { tempoMap?: readonly { tick: number; bpm: number }[]
  /** ART-TIDEWELL-01 고리 5: 월드 타임라인 값 레인 가운데 Pd [r 이름]을 겨눈 것(model/world-lanes.ts pdLanesOf) — 블록마다 그 박의 값을 보냄 */
  pdLanes?: readonly PdLane[] }
/** 그 틱의 템포(지도가 없으면 music.bpm) */
export function tempoAtTick(m: PlayMusic, tick: number): number {
  let bpm = m.tempoMap?.[0]?.bpm ?? m.bpm
  for (const p of m.tempoMap ?? []) { if (p.tick <= tick) bpm = p.bpm; else break }
  return bpm
}
const nextChange = (m: PlayMusic, tick: number) => m.tempoMap?.find((p) => p.tick > tick) ?? null
/** fromTick → toTick 사이 프레임 수(템포 지도의 구간마다) — WAV 길이 */
export function framesBetween(m: PlayMusic, fromTick: number, toTick: number, sampleRate: number): number {
  let f = 0, t = fromTick
  while (t < toTick) { const nc = nextChange(m, t), end = Math.min(toTick, nc?.tick ?? Infinity); f += Math.round(((end - t) * sampleRate * 60) / (3840 * tempoAtTick(m, t))); t = end } // 구간마다 반올림 — 재생기의 구간 경계(seg.frame)와 같은 수
  return f
}

const pdTrackIds = (m: PlayMusic): string[] => m.tracks.filter((t) => t.pd).map((t) => t.id)

export interface SentEvent extends PlanEvent { frame: number; n: number; id: number }
export interface PlayerEdit { cutTick: number; sentFrom: number; frame: number }
export interface PlayerOptions {
  /** Fill 바꿔 끼우기(WAV 내보내기: 회차 목록). 없으면 연주 상태 fill로(회차마다 고정) */
  fill?: (track: string, cycle: number) => boolean
  /** 계획한 이벤트를 모두 받음(WAV 내보내기). 없으면 다음 보고까지 모아 둠 */
  onSent?: (e: SentEvent) => void
  /** 이 틱에서 계획을 끝냄(WAV 길이) */
  endTick?: number
  /** music.loop를 따르지 않음(WAV 내보내기 — 범위를 곧게 그림) */
  noLoop?: boolean
}

export class MusicPlayer {
  readonly dsp: MusicDsp
  readonly sampleRate: number
  private music: PlayMusic | null = null
  /** 지금 구간의 템포(템포 지도면 구간마다 바뀜) */
  bpm = 120
  playing = false
  seg = { tick: 0, frame: 0 }
  private scheduledTo = 0
  private restoreAt: number | undefined
  /** ARRANGE-01 되풀이 구간: 이번 재생 위치가 구간 끝보다 앞에서 출발했으면 켜짐(끝 뒤에서 시작하면 그냥 앞으로 — 에이블톤과 같음) */
  private loopOn = false
  /** 되풀이로 넘어간 횟수(보고) */
  loops = 0
  private ids = new EventIds()
  /** 계획한 셀 묶음 번호 → 가장 이른 틱(편집 취소 판단) */
  private groups = new Map<number, { tick: number; frame: number }>()
  fill = false
  private fillLog = new Map<string, Map<number, boolean>>()
  private sentCount = 0
  private outSent: SentEvent[] = []
  private outEdits: PlayerEdit[] = []
  jumps = 0
  private o: PlayerOptions
  /** Pd 트랙 ID들(월드 시계를 블록마다 보냄) — 작품이 바뀔 때 다시 셈 */
  private pdIds: string[] = []
  /** STIME-01: 지나온·앞날 구간(계획은 소리보다 앞서 구간을 넘김 — 블록마다 보내는 Pd 시계와 편집 경계는 '그 프레임의' 구간을 써야 함) */
  private hist: { seg: { tick: number; frame: number }; bpm: number; loops: number }[] = []
  private mark(reset = false) { if (reset) this.hist = []; this.hist.push({ seg: this.seg, bpm: this.bpm, loops: this.loops }); if (this.hist.length > 32) this.hist.shift() }
  /** 그 프레임에 들리는 구간(지난 것은 버림) */
  private segAt(f: number) {
    while (this.hist.length > 1 && this.hist[1]!.seg.frame <= f) this.hist.shift()
    return this.hist[0] ?? { seg: this.seg, bpm: this.bpm, loops: this.loops }
  }

  /** makeDsp: 엔진을 만드는 함수(실시간 처리기·WAV가 같은 인자로 musicDsp를 부름 — 엔진 인자가 늘어도 재생기는 그대로) */
  constructor(sampleRate: number, makeDsp: () => MusicDsp, o: PlayerOptions = {}) {
    this.sampleRate = sampleRate; this.o = o
    this.dsp = makeDsp()
  }
  get current(): PlayMusic | null { return this.music }
  private withBpm(m: PlayMusic): MusicSection { return m.bpm === this.bpm ? m : { ...m, bpm: this.bpm } }
  noteText(id: number): string | undefined { return this.ids.noteText.get(id) }

  private fillOf = (track: string, cycle: number): boolean => {
    if (this.o.fill) return this.o.fill(track, cycle)
    let m = this.fillLog.get(track)
    if (!m) { m = new Map(); this.fillLog.set(track, m) }
    if (!m.has(cycle)) m.set(cycle, this.fill)
    return m.get(cycle)!
  }

  /** 재생 시작: fromTick을 startFrame(없거나 이미 지났으면 다음에 그릴 프레임)에. 시작점을 덮는 지속음·락은 시작점에서 다시(계획기 restoreAt) */
  play(music: PlayMusic, fromTick = 0, startFrame?: number): void {
    this.dsp.stop()
    this.music = music; this.pdIds = pdTrackIds(music); this.ids.fresh(); this.groups.clear(); this.fillLog.clear()
    const now = this.dsp.frame
    this.seg = { tick: fromTick, frame: startFrame !== undefined && startFrame > now ? startFrame : now }
    this.bpm = tempoAtTick(music, fromTick)
    this.dsp.graph(engineGraph(this.withBpm(music), this.seg, undefined, this.micOpt()))
    this.scheduledTo = fromTick
    this.restoreAt = fromTick > 0 ? fromTick : undefined
    this.loopOn = this.loopOf(music, fromTick); this.loops = 0; this.mark(true)
    this.playing = true
    this.plan(now)
  }
  private loopOf(m: PlayMusic, tick: number): boolean { return !this.o.noLoop && !!m.loop && m.loop.to > m.loop.from && tick < m.loop.to }
  /** 정지: 큐 비움 · 모든 음 놓음 · 락 풂(엔진이 10ms 안에) */
  stop(): void { this.playing = false; this.dsp.stop(); this.groups.clear(); for (const id of this.pdIds) this.dsp.rackMessage(id, { send: 'cw_play', v: 0 }) }
  setFill(on: boolean): void { this.fill = on }

  /** CARDINAL-WASM-01: 엔진 쪽 준비물(카디널 wasm 모듈)이 늦게 와서 같은 작품의 그래프를 다시 짓기만(계획·음 번호는 그대로) */
  /** D3: 마이크 모니터링 허락(런타임 — 작품에 없음 · 화면이 'mic' 메시지로) */
  micMonitor = false
  private micOpt() { return { micMonitor: this.micMonitor } }
  refreshGraph(): void { const m = this.music; if (m) this.dsp.graph(engineGraph(this.withBpm(m), this.seg, m.tracks.map((t) => t.id), this.micOpt())) }
  /** 작품이 바뀜(편집·실행 취소). 재생 중이면 다음에 그릴 프레임을 경계로 다시 계획 */
  setMusic(music: PlayMusic): void {
    const prev = this.music
    this.music = music; this.pdIds = pdTrackIds(music)
    if (!prev) return
    const prevIds = prev.tracks.map((t) => t.id)
    if (!this.playing) { this.bpm = tempoAtTick(music, this.seg.tick); this.mark(true); this.dsp.graph(engineGraph(this.withBpm(music), this.seg, prevIds, this.micOpt())); return }
    const cutFrame = this.dsp.frame, sr = this.sampleRate
    // STIME-01: 계획이 이미 앞날 구간(되풀이 다음 바퀴·템포 경계)으로 넘어갔으면 경계 프레임의 구간으로 되돌리고 그 뒤 계획을 모두 지움 → 경계부터 다시 계획(이음매를 다시 넘음)
    const pf = this.seg.frame > cutFrame ? this.seg.frame : null
    if (pf !== null) { const a = this.segAt(cutFrame); this.seg = a.seg; this.bpm = a.bpm; this.loops = a.loops; this.hist = this.hist.filter((h) => h.seg.frame <= cutFrame); this.scheduledTo = Infinity; this.restoreAt = undefined }
    const cutTick = Math.max(this.seg.tick, Math.ceil(frameToTick(cutFrame, this.bpm, sr, this.seg)))
    const nb = tempoAtTick(music, cutTick)
    if (nb !== this.bpm || nextChange(music, this.seg.tick)?.tick !== nextChange(prev, this.seg.tick)?.tick) { this.seg = { tick: cutTick, frame: tickToFrame(cutTick, this.bpm, sr, this.seg) }; this.bpm = nb; this.mark() }
    this.outEdits.push({ cutTick, sentFrom: this.sentCount, frame: cutFrame })
    const drop: number[] = []
    for (const [g, x] of this.groups) if (x.tick >= cutTick || (pf !== null && x.frame >= pf)) drop.push(g)
    this.dsp.cancel(drop)
    this.dsp.graph(engineGraph(this.withBpm(music), this.seg, prevIds, this.micOpt()))
    this.ids.fresh(); this.groups.clear()
    this.scheduledTo = Math.min(this.scheduledTo, cutTick)
    this.loopOn = this.loopOf(music, cutTick)
    if (this.restoreAt !== undefined && this.restoreAt >= cutTick) this.restoreAt = undefined
    this.plan(cutFrame)
  }

  /** 지금(now = 다음에 그릴 프레임)부터 PLAN_AHEAD 앞까지 계획 */
  private plan(now: number): void {
    for (let guard = 0; guard < 16; guard++) if (!this.planSegment(now)) return // 템포 경계·되풀이 끝을 넘으면 새 구간에서 이어 계획
  }

  /** 지금 구간 안에서만 계획 — 템포 경계에 닿으면 구간을 넘기고 true(한 번 더) */
  private planSegment(now: number): boolean {
    const music = this.music
    if (!this.playing || !music) return false
    const sr = this.sampleRate, bpm = this.bpm
    let from = this.scheduledTo
    const nowTick = frameToTick(now, bpm, sr, this.seg)
    if (nowTick - from > (MAX_CATCHUP_S * bpm * 3840) / 60) { this.jumps++; from = Math.floor(nowTick); this.restoreAt = undefined }
    let to = Math.floor(frameToTick(now + PLAN_AHEAD, bpm, sr, this.seg))
    if (this.o.endTick !== undefined) to = Math.min(to, this.o.endTick)
    const nc = nextChange(music, this.seg.tick), cross = !!nc && to >= nc.tick
    if (nc && cross) to = nc.tick
    // ARRANGE-01 되풀이: 구간 끝에서 계획을 끊고(끝을 넘는 음·락은 끝에서 끊음) 구간 시작으로 새 구간 — 표본 정확(끝 틱의 프레임 = 시작 틱의 프레임)
    const lp = this.loopOn ? music.loop! : null, wrap = !!lp && to >= lp.to
    if (lp && wrap) to = lp.to
    if (to > from) {
      const m = this.withBpm(music)
      let plan = planRange(m, from, to, { fill: this.fillOf, ...(this.restoreAt !== undefined ? { restoreAt: this.restoreAt } : {}) })
      if (lp) { const gone = new Set<string>(); for (const e of plan) if (e.kind === 'on' && e.tick >= lp.to && e.note) gone.add(e.note); plan = plan.filter((e) => !(e.note && gone.has(e.note)) && !(e.kind === 'lock' && e.tick >= lp.to)).map((e) => ((e.kind === 'off' || e.kind === 'unlock') && e.tick > lp.to ? { ...e, tick: lp.to } : e)) }
      if (this.restoreAt !== undefined && from <= this.restoreAt && this.restoreAt < to) this.restoreAt = undefined
      this.scheduledTo = to
      if (plan.length) {
        const ev = toEngineEvents(m, plan, sr, this.seg, this.ids)
        for (let i = 0; i < ev.length; i++) {
          const e = ev[i]!, p = plan[i]!
          const g = this.groups.get(e.g)
          if (g === undefined || p.tick < g.tick) this.groups.set(e.g, { tick: p.tick, frame: e.f })
          const s: SentEvent = { ...p, frame: e.f, n: this.sentCount++, id: e.id }
          if (this.o.onSent) this.o.onSent(s); else this.outSent.push(s)
        }
        if (this.outSent.length > 4000) this.outSent.splice(0, this.outSent.length - 4000)
        this.dsp.events(ev)
      }
    } else this.scheduledTo = Math.max(this.scheduledTo, from)
    if (lp && wrap && this.scheduledTo >= lp.to && !(nc && cross && nc.tick < lp.to)) {
      this.seg = { tick: lp.from, frame: tickToFrame(lp.to, bpm, sr, this.seg) }; this.bpm = tempoAtTick(music, lp.from)
      this.scheduledTo = lp.from; this.restoreAt = lp.from > 0 ? lp.from : undefined; this.loops++; this.mark()
      this.ids.fresh() // 같은 음 글이 다음 바퀴에 다시 나옴 — 새 번호로(앞 바퀴의 끄기와 섞이지 않게)
      this.dsp.graph(engineGraph(this.withBpm(music), this.seg, undefined, this.micOpt()))
      return true
    }
    if (!nc || !cross || this.scheduledTo < nc.tick) return false
    this.seg = { tick: nc.tick, frame: tickToFrame(nc.tick, bpm, sr, this.seg) }; this.bpm = nc.bpm; this.mark()
    this.dsp.graph(engineGraph(this.withBpm(music), this.seg, undefined, this.micOpt()))
    return true
  }

  /** 한 블록: 필요하면 먼저 계획을 채우고 엔진이 그림 */
  process(L: Float32Array, R: Float32Array, n: number, now: number): void {
    if (this.playing && this.music && tickToFrame(this.scheduledTo, this.bpm, this.sampleRate, this.seg) < now + n + PLAN_REFILL) this.plan(now)
    if (this.playing && this.music && this.pdIds.length) this.pdClock(now)
    this.dsp.process(L, R, n, now)
  }
  /** 이 블록 첫 프레임의 월드 위치 → Pd 트랙마다(월드 시계 이름과 같음 — world-clock-run의 OSC /cw/world/…와 같은 뜻) */
  private pdClock(now: number): void {
    // STIME-01: 이 블록에 들리는 구간으로(계획이 앞서 넘긴 되풀이·템포 구간이 아니라) — 예전에는 이음매 앞 약 2048프레임 동안 박이 구간 시작 앞으로 튀었음
    const a = this.segAt(now), m = this.music!, tick = Math.max(0, frameToTick(now, a.bpm, this.sampleRate, a.seg)), whole = Math.floor(tick)
    const sec = (framesBetween(m, 0, whole, this.sampleRate) + ((tick - whole) * this.sampleRate * 60) / (3840 * a.bpm)) / this.sampleRate
    for (const id of this.pdIds) {
      this.dsp.rackMessage(id, { send: 'cw_time', v: sec }); this.dsp.rackMessage(id, { send: 'cw_beat', v: tick / 3840 })
      this.dsp.rackMessage(id, { send: 'cw_bpm', v: a.bpm }); this.dsp.rackMessage(id, { send: 'cw_play', v: 1 })
    }
    // 월드 타임라인 레인 → Pd [r 이름](ART-TIDEWELL-01 고리 5): 시계와 같은 블록·같은 박 — 실시간과 WAV가 같은 값
    const lanes = m.pdLanes
    if (lanes) for (const l of lanes) {
      if (!this.pdIds.includes(l.track)) continue
      const v = worldLaneParamAt(l, tick / 3840)
      if (v !== null) this.dsp.rackMessage(l.track, { send: l.name, v })
    }
  }

  /** 보고: 엔진 보고 + 새로 계획한 것·편집·구간(메인 화면·시험). 모아 둔 것은 비움 */
  report(): Record<string, unknown> {
    const r = this.dsp.report() as Record<string, unknown>
    r.sent = this.outSent; r.edits = this.outEdits; r.seg = this.seg; r.bpm = this.music ? this.bpm : 120; r.playing = this.playing; r.jumps = this.jumps; r.loops = this.loops
    this.outSent = []; this.outEdits = []
    return r
  }
}
