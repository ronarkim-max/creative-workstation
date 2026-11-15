/**
 * 음악 실시간 재생(MUSIC-V1 · 기본 명세 4절 "시간과 실제 출력"). 메인 스레드 = 계획·예약, 소리 스레드(cw-music) = 목표 프레임에서 적용.
 * - 오디오 시계 기준 lookahead: 25ms마다 앞으로 200ms까지 계획해 목표 프레임과 함께 보냄. 화면(메인 스레드)이 멈춰도 이미 보낸 것은 그 프레임에 울림.
 *   예약 여유를 넘긴 정지는 소리 스레드가 늦은 음 켜기를 놓침(missed)으로 세고 몰아 치지 않음.
 * - 편집: 작품이 바뀌면 그래프를 다시 보내고, 지금 + 30ms 뒤에 가장 이른 틱이 있는 셀 묶음을 취소하고 그 틱부터 다시 계획(새 음 번호 — 옛 끄기와 섞이지 않음).
 *   BPM은 그 경계에서 새 구간(tick, frame)을 시작 — 이미 울린 시간은 그대로.
 * - 장치: 우리 AudioContext 하나(앱 소리 켜기와 따로 — 음악만 울림). 세대(epoch) = 새 AudioContext마다 +1, 옛 세대 메시지는 처리기가 버림.
 *   듣기 보호는 앱 FM 소리와 같은 설정(볼륨 상한 MAX_VOLUME · 리미터 -12dB/12:1)을 지남. ASSUMPTION(Claude 2026-11-15): 앱 FM 소리 엔진과 섞지 않고 따로 둠 — 음악만 듣게.
 */
import type { MusicSection } from '../model/music.ts'
import { EventIds, engineGraph, samplesFor, toEngineEvents } from '../loop/music-graph.ts'
import { frameToTick, planRange, tickToFrame, type PlanEvent } from '../loop/music-plan.ts'
import type { Pcm } from '../loop/music-samples.ts'
import { MAX_VOLUME } from './audio-engine.ts'
import { workletUrl } from '../worklets/url.ts'

export const LOOKAHEAD_S = 0.2
export const TICK_MS = 25
export const EDIT_GUARD_S = 0.03
export const START_LEAD_S = 0.08

export interface MusicReport { frame: number; missed: number; late: number; overflow: number; clipped: number; applied: number; voices: number; queued: number; staleMessages?: number; meters: [string, number][]
  /** 마스터 계량(MUSIC-PRO 5): 단기·순간 LUFS(근사), 보고 사이 최대 트루피크 dBTP, 리미터 최소 이득 dB, 리미터 지연 프레임 */
  master?: { lufsM: number; lufsS: number; tpDb: number; grDb: number; latency: number } }
export interface AppliedNote { note: string; target: number; actual: number; epoch: number }
export type TransportState = 'off' | 'starting' | 'playing' | 'failed'

/** 세션 보관함: 가져온 WAV(sha256 → PCM). 작품 파일에는 이름·크기·지문만 */
export const sessionSamples = new Map<string, Pcm>()

export class MusicTransport {
  ctx: AudioContext | null = null
  private node: AudioWorkletNode | null = null
  private volume: GainNode | null = null
  epoch = 0
  state: TransportState = 'off'
  error = ''
  private music: MusicSection | null = null
  private seg = { tick: 0, frame: 0 }
  private scheduledTo = 0
  private timer: ReturnType<typeof setInterval> | null = null
  private ids = new EventIds()
  /** 보낸 셀 묶음: 묶음 번호 → 가장 이른 틱(취소 판단) */
  private groups = new Map<number, number>()
  private sentSamples = new Set<string>()
  private listeners = new Set<() => void>()
  fill = false
  /** Fill을 계획한 회차(트랙 → 회차): 같은 회차는 계획 때의 상태로 고정(경계 기록) */
  private fillLog = new Map<string, Map<number, boolean>>()
  report: MusicReport | null = null
  /** 실제 적용(최근 2000개) · 보낸 계획(최근 4000개) — 화면의 "예정/적용/놓침"과 시험 */
  applied: AppliedNote[] = []
  missed: { note: string; target: number; at: number }[] = []
  sent: (PlanEvent & { frame: number; epoch: number; n: number })[] = []
  /** 보낸 이벤트 일련번호(n)와 편집 기록 — 편집 뒤에 새로 계획한 것을 편집 전에 보낸 것과 가려 보기 위해(시험·진단) */
  private sentCount = 0
  edits: { cutTick: number; sentFrom: number }[] = []
  vol = 0.3

  private makeContext: () => AudioContext
  constructor(makeContext: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' })) { this.makeContext = makeContext }
  subscribe(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private emit() { for (const f of this.listeners) f() }

  private async ensure(): Promise<boolean> {
    if (this.ctx && this.node && this.ctx.state !== 'closed') { if (this.ctx.state === 'suspended') await this.ctx.resume(); return true }
    try {
      const ctx = this.makeContext()
      this.epoch++
      await ctx.audioWorklet.addModule(workletUrl('cw-music'))
      const node = new AudioWorkletNode(ctx, 'cw-music', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { epoch: this.epoch } })
      const volume = ctx.createGain(), limiter = ctx.createDynamicsCompressor()
      volume.gain.value = Math.min(MAX_VOLUME, this.vol); limiter.threshold.value = -12; limiter.ratio.value = 12
      node.connect(volume).connect(limiter).connect(ctx.destination)
      const epoch = this.epoch
      node.port.onmessage = (m) => this.onMessage(m.data as Record<string, unknown>, epoch)
      ctx.onstatechange = () => { if (ctx.state === 'closed' && this.ctx === ctx) this.lost() }
      this.ctx = ctx; this.node = node; this.volume = volume; this.sentSamples.clear()
      if (ctx.state === 'suspended') await ctx.resume()
      return true
    } catch (e) {
      this.state = 'failed'; this.error = `음악 소리를 못 켬: ${e instanceof Error ? e.message : String(e)}`; this.emit(); return false
    }
  }
  /** 장치를 잃음(닫힘): 기다리던 예약은 그 세대와 함께 무효. 다음 재생은 새 세대 */
  private lost() {
    this.stopTimer(); this.node = null; this.ctx = null; this.groups.clear()
    if (this.state === 'playing') { this.state = 'off'; this.error = '오디오 장치가 닫혀 재생을 멈췄어요 — 다시 재생하면 새로 시작해요' }
    this.emit()
  }
  /** 시험·장치 바꾸기: 지금 장치를 닫고 세대를 넘김 */
  async restartDevice(): Promise<void> {
    const was = this.state === 'playing', music = this.music
    const c = this.ctx
    this.stopTimer(); this.node = null; this.ctx = null; this.groups.clear(); this.state = 'off'
    if (c) await c.close().catch(() => undefined)
    this.emit()
    if (was && music) await this.play(music, this.positionTick())
  }
  private onMessage(d: Record<string, unknown>, epoch: number) {
    if (epoch !== this.epoch) return
    if (d.kind === 'report') {
      const r = d as unknown as MusicReport & { applied: number[]; missedLog: number[] }
      this.report = r
      if ((r as unknown as { probe?: number[] }).probe) this.probeData = (r as unknown as { probe: number[] }).probe
      for (let i = 0; i < r.applied.length; i += 3) this.applied.push({ note: this.ids.noteText.get(r.applied[i]!) ?? String(r.applied[i]), target: r.applied[i + 1]!, actual: r.applied[i + 2]!, epoch })
      for (let i = 0; i < r.missedLog.length; i += 3) this.missed.push({ note: this.ids.noteText.get(r.missedLog[i]!) ?? String(r.missedLog[i]), target: r.missedLog[i + 1]!, at: r.missedLog[i + 2]! })
      if (this.applied.length > 2000) this.applied.splice(0, this.applied.length - 2000)
      if (this.missed.length > 2000) this.missed.splice(0, this.missed.length - 2000)
      this.emit()
    }
  }
  /** 스코프(MUSIC-RACK): 이 트랙 랙의 단자 하나를 처리기가 보고에 실어 보냄(모듈 순번·쪽 0 입력/1 출력·단자 순번). null이면 끔 */
  probe: { track: string; probe: { m: number; side: number; port: number } | null } | null = null
  /** 마지막으로 받은 스코프 표본(약 1024개, 오래된 것부터) */
  probeData: number[] = []
  setProbe(track: string, probe: { m: number; side: number; port: number } | null) { this.probe = { track, probe }; this.probeData = []; this.post({ kind: 'probe', track, probe }); this.emit() }
  private post(msg: Record<string, unknown>, transfer: Transferable[] = []) { this.node?.port.postMessage({ ...msg, epoch: this.epoch }, transfer) }
  private nowFrame(): number { return this.ctx ? Math.round(this.ctx.currentTime * this.ctx.sampleRate) : 0 }
  /** 지금 재생기가 아는 작품 음악(시험·화면 읽기) */
  get current(): MusicSection | null { return this.music }
  get segment(): { tick: number; frame: number } { return this.seg }
  get sampleRate(): number { return this.ctx?.sampleRate ?? 48000 }
  /** 지금 들리는 위치(틱) — 화면 재생 표시 */
  positionTick(): number { return this.state === 'playing' && this.music ? Math.max(0, frameToTick(this.nowFrame(), this.music.bpm, this.sampleRate, this.seg)) : 0 }

  private sendSamples(music: MusicSection): string[] {
    const { pcm, missing } = samplesFor(music, (h) => sessionSamples.get(h) ?? null)
    for (const [id, p] of pcm) {
      const key = `${id}:${p.rate}:${p.ch[0]?.length}`
      if (this.sentSamples.has(key)) continue
      this.sentSamples.add(key)
      this.post({ kind: 'sample', id, rate: p.rate, ch: p.ch.map((c) => c.slice()) })
    }
    return missing
  }
  private fillFn = (track: string, cycle: number): boolean => {
    let m = this.fillLog.get(track)
    if (!m) { m = new Map(); this.fillLog.set(track, m) }
    if (!m.has(cycle)) m.set(cycle, this.fill)
    return m.get(cycle)!
  }

  async play(music: MusicSection, fromTick = 0): Promise<void> {
    this.state = 'starting'; this.emit()
    if (!(await this.ensure())) return
    this.post({ kind: 'stop' })
    this.music = music; this.ids.fresh(); this.groups.clear(); this.fillLog.clear()
    const start = this.nowFrame() + Math.round(START_LEAD_S * this.sampleRate)
    this.seg = { tick: fromTick, frame: start }
    this.sendSamples(music)
    this.post({ kind: 'graph', graph: engineGraph(music, this.seg) })
    if (this.probe) this.post({ kind: 'probe', ...this.probe })
    this.scheduledTo = fromTick
    this.state = 'playing'; this.error = ''
    this.schedule(fromTick)
    this.stopTimer(); this.timer = setInterval(() => this.schedule(), TICK_MS)
    this.emit()
  }
  /** 정지: 큐 비움 · 모든 음 놓음 · 락 풂(처리기가 10ms 안에) */
  stop(): void {
    this.stopTimer(); this.post({ kind: 'stop' }); this.groups.clear()
    if (this.state !== 'off') { this.state = 'off'; this.emit() }
  }
  private stopTimer() { if (this.timer) clearInterval(this.timer); this.timer = null }

  private schedule(restoreAt?: number) {
    if (this.state !== 'playing' || !this.music || !this.ctx) return
    const horizon = frameToTick(this.nowFrame() + Math.round(LOOKAHEAD_S * this.sampleRate), this.music.bpm, this.sampleRate, this.seg)
    const to = Math.floor(horizon)
    if (to <= this.scheduledTo) return
    const plan = planRange(this.music, this.scheduledTo, to, { fill: this.fillFn, ...(restoreAt !== undefined && restoreAt > 0 ? { restoreAt } : {}) })
    this.submit(plan)
    this.scheduledTo = to
  }
  private submit(plan: PlanEvent[]) {
    if (!this.music || !plan.length) return
    const ev = toEngineEvents(this.music, plan, this.sampleRate, this.seg, this.ids)
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i]!, p = plan[i]!
      const g = this.groups.get(e.g)
      if (g === undefined || p.tick < g) this.groups.set(e.g, p.tick)
      this.sent.push({ ...p, frame: e.f, epoch: this.epoch, n: this.sentCount++ })
    }
    if (this.sent.length > 4000) this.sent.splice(0, this.sent.length - 4000)
    this.post({ kind: 'events', events: ev })
  }
  /** 작품이 바뀜(편집·실행 취소): 경계(지금 + 30ms) 뒤를 다시 계획. 재생 중이 아니면 그래프만 */
  update(music: MusicSection): string[] {
    const prev = this.music
    this.music = music
    if (!this.node || !prev) return []
    const missing = this.sendSamples(music)
    if (this.state !== 'playing') { this.post({ kind: 'graph', graph: engineGraph(music, this.seg, prev.tracks.map((t) => t.id)) }); return missing }
    const cutFrame = this.nowFrame() + Math.round(EDIT_GUARD_S * this.sampleRate)
    const cutTick = Math.ceil(frameToTick(cutFrame, prev.bpm, this.sampleRate, this.seg))
    if (music.bpm !== prev.bpm) this.seg = { tick: cutTick, frame: tickToFrame(cutTick, prev.bpm, this.sampleRate, this.seg) }
    this.edits.push({ cutTick, sentFrom: this.sentCount }); if (this.edits.length > 200) this.edits.shift()
    const drop: number[] = []
    for (const [g, tick] of this.groups) if (tick >= cutTick) { drop.push(g); this.groups.delete(g) }
    this.post({ kind: 'cancel', groups: drop })
    this.post({ kind: 'graph', graph: engineGraph(music, this.seg, prev.tracks.map((t) => t.id)) })
    this.ids.fresh(); this.groups.clear()
    this.scheduledTo = Math.min(this.scheduledTo, cutTick)
    this.schedule()
    return missing
  }
  setVolume(v: number) { this.vol = Math.min(MAX_VOLUME, Math.max(0, v)); if (this.volume && this.ctx) this.volume.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.02); this.emit() }
  setFill(on: boolean) { this.fill = on; this.emit() }
  async dispose() { this.stop(); await this.ctx?.close().catch(() => undefined); this.ctx = null; this.node = null }
}
