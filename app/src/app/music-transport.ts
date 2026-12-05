/**
 * 음악 실시간 재생(MUSIC-V1 · 기본 명세 4절 "시간과 실제 출력" · MUSIC-PRO 3 "시퀀서 시계를 소리 스레드 안으로").
 * - 계획은 소리 스레드(cw-music 처리기의 MusicPlayer)가 한다: 블록마다 남은 계획이 1024프레임보다 적으면 2048프레임 앞까지. 메인 스레드(화면)는
 *   작품(music)·재생·정지·Fill·샘플·스코프만 보낸다 → 화면이 오래 멈춰도 음을 놓치지 않는다(예전: 메인이 25ms마다 200ms 앞까지 계획 — 200ms 넘게 멈추면 놓침).
 * - 편집: 작품을 보내면 처리기가 다음에 그릴 프레임을 경계로 그 뒤 셀 묶음을 취소하고 다시 계획(새 음 번호) → 다음 블록에 들림. BPM은 경계에서 새 구간.
 * - 보고(약 4096프레임마다): 실제 적용(목표·실제 프레임)·놓침·새로 계획한 이벤트(일련번호 n·엔진 음 번호)·편집 기록·구간. 이 클래스의 공개 칸
 *   (applied·missed·sent·edits·report·epoch·current·segment) 모양은 예전과 같다 — 화면과 시험이 읽는다.
 * - 장치: 우리 AudioContext 하나(앱 소리 켜기와 따로 — 음악만 울림). 세대(epoch) = 새 AudioContext마다 +1, 옛 세대 메시지는 처리기가 버림.
 *   듣기 보호는 앱 FM 소리와 같은 설정(볼륨 상한 MAX_VOLUME · 리미터 -12dB/12:1)을 지남. ASSUMPTION(Claude 2026-11-15): 앱 FM 소리 엔진과 섞지 않고 따로 둠 — 음악만 듣게.
 */
import type { SharedAudio } from './shared-audio.ts'
import type { PdHealthReport } from './pd-health-text.ts'
import { cardinalBytes, loadCardinal } from './cardinal-wasm-load.ts'
import { loadPd, pdBytes } from './pd-wasm-load.ts'
import type { MusicSection } from '../model/music.ts'
import { samplesFor } from '../loop/music-graph.ts'
import { frameToTick } from '../loop/music-plan.ts'
import type { SentEvent } from '../loop/music-player.ts'
import { budget, musicLatencyParts, type ClockMap, type LatencyBudget } from '../loop/latency.ts'
import { MAX_VOLUME } from './audio-engine.ts'
import { workletUrl } from '../worklets/url.ts'
import { pdOut } from '../loop/pd-out.ts'
import { restoreSamples, sessionSamples } from './music-sample-store.ts'

/** 재생 시작을 지금보다 이만큼 뒤로(장치 출력 지연 안에서 첫 음이 잘리지 않게). 계획 자체는 처리기가 함 */
export const START_LEAD_S = 0.08
/** 음 번호 → 글 기억 상한(SOAK-01) */
export const NOTE_TEXT_MAX = 4000

export interface MusicReport { frame: number; missed: number; late: number; overflow: number; clipped: number; applied: number; voices: number; queued: number; staleMessages?: number; meters: [string, number][]
  /** 마스터 계량(MUSIC-PRO 5): 단기·순간 LUFS(근사), 보고 사이 최대 트루피크 dBTP, 리미터 최소 이득 dB, 리미터 지연 프레임 */
  master?: { lufsM: number; lufsS: number; tpDb: number; grDb: number; latency: number }
  /** CARDINAL-WASM-01: 처리기가 카디널 엔진 wasm 모듈을 받았나 */
  cardinalWasm?: boolean
  /** PD-LITE-01: 처리기가 Pd wasm을 받았나 · Pd 트랙의 [s cw_out_…] 값(트랙 id → 이름 → 값) */
  pdWasm?: boolean; trackOut?: Record<string, Record<string, number>>
  /** W1 검토 ①④: Pd 트랙 건강(트랙 id → 미리 못 보내 늦게 보낸 음 수 · 시계 넘침 수 · 다시 짓기 거절/실패 이유) — 문제 있는 트랙만 */
  pdHealth?: Record<string, PdHealthReport> }
export interface AppliedNote { note: string; target: number; actual: number; epoch: number }
export type TransportState = 'off' | 'starting' | 'playing' | 'failed'

// 세션 보관함(sha256 → PCM)·앱 관리 사본 다시 연결은 music-sample-store.ts(FX-05) — 예전 이름 그대로 여기서도 엶
export { sessionSamples } from './music-sample-store.ts'

type Sent = Omit<SentEvent, 'id'> & { epoch: number }

export interface MusicHealth {
  policy: 'off' | 'running' | 'suspended' | 'closed'
  failure: string
  load: { missed: number; late: number; overflow: number; jumps: number }
  loudness: { tpDb: number; grDb: number; lufsS: number } | null
  memory: { sampleBytes: number }
  latency: LatencyBudget
  clocks: ClockMap[]
}

export class MusicTransport {
  ctx: AudioContext | null = null
  private node: AudioWorkletNode | null = null
  private volume: GainNode | null = null
  epoch = 0
  state: TransportState = 'off'
  error = ''
  private music: MusicSection | null = null
  private seg = { tick: 0, frame: 0 }
  /** PLAY-START-01: 재생 번호(play마다 +1) — 처리기가 구간·보고에 되돌려 실음. 재생 자리의 주인은 play가 정한 seg 하나 */
  private run = 0
  /** 처리기가 알린 지금 구간 템포(템포 지도면 구간마다 — CW-302 S2). 모르면 music.bpm */
  private segBpm: number | null = null
  /** 처리기가 알려 준 음 번호 → 음 ID 글(적용 기록을 글로 보이기) */
  private noteText = new Map<number, string>()
  private sentSamples = new Set<string>()
  private listeners = new Set<() => void>()
  fill = false
  report: MusicReport | null = null
  /** CARDINAL-WASM-01: 카디널 엔진 wasm을 처리기에 보냈나(실패면 이유) */
  cardinal = 'not-sent'
  /** 실제 적용(최근 2000개) · 보낸 계획(최근 4000개) — 화면의 "예정/적용/놓침"과 시험 */
  applied: AppliedNote[] = []
  missed: { note: string; target: number; at: number }[] = []
  sent: Sent[] = []
  /** 처리기가 계획한 이벤트 일련번호(n)와 편집 기록 — 편집 뒤에 새로 계획한 것을 편집 전 계획과 가려 보기 위해(시험·진단) */
  edits: { cutTick: number; sentFrom: number; frame: number }[] = []
  vol = 0.3
  /** D3: 마이크 모니터링 허락(런타임 — 작품·Undo에 없음). 거짓이면 마이크 실시간이 닿는 트랙은 스피커로 안 감(music-graph micFedTracks) */
  micMonitor = false
  /** D3 M3: 지운 녹음 — 처리기에 보낸 PCM도 버림(다시 보내지 않음: 세션 메모리에서도 지워져 있어야) */
  dropSample(assetId: string) { for (const k of [...this.sentSamples]) if (k.startsWith(`${assetId}:`)) this.sentSamples.delete(k); this.post({ kind: 'drop', id: assetId }) }
  setMicMonitor(on: boolean) { if (this.micMonitor === on) return; this.micMonitor = on; this.post({ kind: 'mic', monitor: on }); this.emit() }

  private makeContext: () => AudioContext
  /** RUE P1.5: 공용 소리 장치(그래프 소리와 같은 AudioContext 하나 — shared-audio.ts). 주면 makeContext 대신 그것 · 처리기 입력 하나 = 앱 그래프 소리 버스(Pd [adc~] '@app') */
  private readonly shared: SharedAudio | null
  constructor(makeContext: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' }), shared: SharedAudio | null = null) { this.makeContext = makeContext; this.shared = shared }
  subscribe(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  private emit() { if (this.state !== 'playing') pdOut.clear(); for (const f of this.listeners) f() } // PD-OUT-01: 멈추면 Pd 값을 지움(남은 값으로 움직이는 척 안 함)

  private async ensure(): Promise<boolean> {
    if (this.ctx && this.node && this.ctx.state !== 'closed') { if (this.ctx.state === 'suspended') await this.ctx.resume(); return true }
    try {
      const ctx = this.shared ? this.shared.context() : this.makeContext()
      this.epoch++
      await ctx.audioWorklet.addModule(workletUrl('cw-music'))
      const node = new AudioWorkletNode(ctx, 'cw-music', { numberOfInputs: this.shared ? 2 : 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { epoch: this.epoch } })
      if (this.shared) { this.shared.bus(ctx).connect(node, 0, 0); this.shared.micBus(ctx).connect(node, 0, 1); this.shared.hold('music', true) } // D3: 둘째 입력 = 마이크 버스(Pd '@mic' — 권한·Live일 때만 mic-device가 소스를 이음) // RUE P1.5: 앱 그래프 소리 → 처리기 입력(같은 장치라 같은 렌더 묶음 — 더한 지연 0) · 음악이 쓰는 동안 그래프 소리를 꺼도 장치를 쉬게 하지 않음
      const volume = ctx.createGain(), limiter = ctx.createDynamicsCompressor()
      volume.gain.value = Math.min(MAX_VOLUME, this.vol); limiter.threshold.value = -12; limiter.ratio.value = 12
      node.connect(volume).connect(limiter).connect(ctx.destination)
      if (this.shared) limiter.connect(this.shared.meter(ctx)) // BAND-LINK-01: 스피커로 나가는 음악도 같은 분석기로
      const epoch = this.epoch
      node.port.onmessage = (m) => this.onMessage(m.data as Record<string, unknown>, epoch)
      if (this.micMonitor) node.port.postMessage({ kind: 'mic', epoch, monitor: true }) // D3: 새 처리기도 지금 허락 그대로(작품이 아니라 런타임)
      // CARDINAL-WASM-01: 카디널 엔진 wasm 모듈을 처리기에 — 오면 처리기가 그래프를 다시 지어 카디널 트랙이 소리를 냄
      void loadCardinal().then((mod) => { if (!mod || this.node !== node) return; try { node.port.postMessage({ kind: 'cardinal-wasm', epoch, bytes: cardinalBytes() }) /* 모듈 자체는 처리기 쪽에서 풀리지 않아(messageerror — Chrome 실측) 바이트를 보내 처리기에서 컴파일 */; this.cardinal = 'sent' } catch (e) { this.cardinal = `post failed: ${e instanceof Error ? e.message : String(e)}` } this.emit() })
      void loadPd().then((mod) => { if (!mod || this.node !== node) return; try { node.port.postMessage({ kind: 'pd-wasm', epoch, bytes: pdBytes() }) } catch { /* 처리기가 닫힘 — 다음 켜기 때 다시 */ } }) // PD-LITE-01
      const onState = () => { if (this.ctx !== ctx) return; if (ctx.state === 'closed') this.lost(); else this.emit() }
      if (this.shared) ctx.addEventListener('statechange', onState); else ctx.onstatechange = onState // RUE P1.5: 공용 장치에서는 듣기를 더함(그래프 소리의 듣기를 덮지 않게) // 멈춤(정책·장치)도 화면에 바로(CW-404 정직한 상태)
      this.ctx = ctx; this.node = node; this.volume = volume; this.sentSamples.clear(); this.sampleBytes = 0
      if (ctx.state === 'suspended') await ctx.resume()
      return true
    } catch (e) {
      this.state = 'failed'; this.error = `음악 소리를 못 켬: ${e instanceof Error ? e.message : String(e)}`; this.emit(); return false
    }
  }
  /** 장치를 잃음(닫힘): 기다리던 예약은 그 세대와 함께 무효. 다음 재생은 새 세대 */
  private lost() {
    this.node = null; this.ctx = null
    if (this.state === 'playing') { this.state = 'off'; this.error = '오디오 장치가 닫혀 재생을 멈췄어요 — 다시 재생하면 새로 시작해요' }
    this.emit()
  }
  /** 시험·장치 바꾸기: 지금 장치를 닫고 세대를 넘김 */
  async restartDevice(): Promise<void> {
    const was = this.state === 'playing', music = this.music
    const c = this.ctx
    this.node = null; this.ctx = null; this.state = 'off'
    if (this.shared) await this.shared.close() // RUE P1.5: 장치 하나 — 바꾸면 그래프 소리도 함께 새 장치(각자 'closed'를 듣고 정리)
    else if (c) await c.close().catch(() => undefined)
    this.emit()
    if (was && music) await this.play(music, this.positionTick())
  }
  private onMessage(d: Record<string, unknown>, epoch: number) {
    if (d.kind === 'rec' || d.kind === 'rec-end') { this.recListener?.(d); return } // FX-12 녹음은 세대와 상관없이 세션 id로(검토 11-26: 장치를 다시 켠 뒤 옛 세대의 끝 알림이 버려지던 것)
    if (epoch !== this.epoch) return
    // PLAY-START-01: 구간은 지금 재생(run)의 것만 — 처리기가 새 play를 읽기 전에 보낸 보고·구간(지난 재생의 시작 박 + 그동안 흐른 시간)이 늦게 와도 재생 자리를 덮지 않음
    if (d.kind === 'seg') { if (d.run !== this.run) return; this.setSeg(d.seg as { tick: number; frame: number }, typeof d.bpm === 'number' ? d.bpm : null); this.emit(); return }
    if (d.kind === 'report') {
      const r = d as unknown as MusicReport & { applied: number[]; missedLog: number[]; sent?: SentEvent[]; edits?: { cutTick: number; sentFrom: number; frame: number }[]; seg?: { tick: number; frame: number }; bpm?: number; probe?: number[] }
      this.report = r
      if (typeof r.frame === 'number') pdOut.clock(r.frame, this.ctx?.sampleRate ?? 48000) // D4: 사건 연산의 '지금'(처리기 시계)
      if (r.trackOut) pdOut.receive(r.trackOut) // PD-OUT-01: 메인 스레드에서만 — 잇기·그물이 읽음
      if ((r as { trackEv?: unknown }).trackEv) pdOut.receiveEv((r as { trackEv?: unknown }).trackEv) // RUE P1-msg: Pd 사건(칸은 돌려주지 않음 — pd-ev.ts)
      if (r.probe) this.probeData = r.probe
      if (r.seg && this.state === 'playing' && (r as { run?: number }).run === this.run) this.setSeg(r.seg, typeof r.bpm === 'number' ? r.bpm : this.segBpm)
      for (const s of r.sent ?? []) {
        if (s.note && s.id >= 0) this.noteText.set(s.id, s.note)
        const { id: _id, ...rest } = s
        this.sent.push({ ...rest, epoch })
      }
      for (const e of r.edits ?? []) { this.edits.push(e); if (this.edits.length > 200) this.edits.shift() }
      for (let i = 0; i < r.applied.length; i += 3) this.applied.push({ note: this.noteText.get(r.applied[i]!) ?? String(r.applied[i]), target: r.applied[i + 1]!, actual: r.applied[i + 2]!, epoch })
      for (let i = 0; i < r.missedLog.length; i += 3) this.missed.push({ note: this.noteText.get(r.missedLog[i]!) ?? String(r.missedLog[i]), target: r.missedLog[i + 1]!, at: r.missedLog[i + 2]! })
      if (this.sent.length > 4000) this.sent.splice(0, this.sent.length - 4000)
      // SOAK-01: 번호 → 음 글은 가장 오래된 것부터 버림(Map은 넣은 차례) — 예전엔 2만 개까지 쌓았다가 통째로 비워 ① 1시간 넘게 힙이 오르고(약 0.16 MB/분 · 소리 시험 작품)
      // ② 비운 바로 그 보고의 적용 음이 번호 글로 보였다. 계획은 적용보다 몇 초 앞설 뿐이라 보낸 계획 기록(sent)과 같은 4000개면 넉넉함.
      if (this.noteText.size > NOTE_TEXT_MAX + 256) { let n = this.noteText.size - NOTE_TEXT_MAX; for (const k of this.noteText.keys()) { if (n-- <= 0) break; this.noteText.delete(k) } }
      if (this.applied.length > 2000) this.applied.splice(0, this.applied.length - 2000)
      if (this.missed.length > 2000) this.missed.splice(0, this.missed.length - 2000)
      this.emit()
    }
  }
  /** 스코프(MUSIC-RACK): 이 트랙 랙의 단자 하나를 처리기가 보고에 실어 보냄(모듈 순번·쪽 0 입력/1 출력·단자 순번). null이면 끔 */
  probe: { track: string; probe: { m: number; side: number; port: number } | null } | null = null
  /** 마지막으로 받은 스코프 표본(약 1024개, 오래된 것부터) */
  probeData: number[] = []
  /** PD-LITE-01: Pd 트랙의 [r 이름]에 수 하나(작품 연결 — 예 3D 면적 → Pd) */
  /** 처리기(소리 스레드)에 실제로 보냈으면 true — 처리기가 없거나(재생 전·장치 닫힘) 수가 아니면 false(FX-11: 보낸 수를 부풀리지 않게) */
  pdSend(track: string, name: string, v: number, from: 'link' | 'hand' = 'link'): boolean { if (!Number.isFinite(v) || !this.node) return false; this.post({ kind: 'pd-send', track, name, v }); if (from === 'hand') this.handPdSent.set(track, { patch: this.music?.tracks.find((t) => t.id === track)?.pd?.patch ?? '', work: this.work }); return true }
  /** FX-12: 이 세션에 손(Pd 칸 보내기)·AI(__send)로 Pd에 보낸 트랙 — 작품에 남지 않는 실시간 값이라 오프라인 WAV에 없음(내보내기 경고) */
  readonly handPdSent = new Map<string, { patch: string; work: string }>()
  /** 지금 작품 식별자(Project.id) — 다른 작품으로 바뀌면 손·AI Pd 값 표시를 모두 지움(검토 3차) */
  private work = ''
  setWork(id: string) { if (id === this.work) return; this.work = id; this.handPdSent.clear() }
  /** 그 트랙이 없어졌거나 Pd가 아니거나 **패치를 바꿔 끼웠거나**(앞 글에 이어 붙인 것이 아니면 pd-kernel이 새로 지음 — 보낸 값 없어짐) 다른 작품이면 지움(검토 2·3차) */
  private pruneHandPd(music: MusicSection) { if (!this.handPdSent.size) return; const pd = new Map(music.tracks.filter((t) => !!t.pd?.patch).map((t) => [t.id, t.pd!.patch])); for (const [id, v] of [...this.handPdSent]) { const now = pd.get(id); if (now === undefined || v.work !== this.work || !now.startsWith(v.patch)) this.handPdSent.delete(id); else if (now !== v.patch) v.patch = now /* 앞 패치에 이어 붙임 = 처리기가 이어 지음(값 그대로) */ } }
  setProbe(track: string, probe: { m: number; side: number; port: number } | null) { this.probe = { track, probe }; this.probeData = []; this.post({ kind: 'probe', track, probe }); this.emit() }
  /** FX-12: 처리기 마스터 출력 녹음 — 조각을 받는 쪽(하나) · 녹음 메시지 보내기 · 지금 녹음할 수 있나(처리기가 있음) */
  recListener: ((d: Record<string, unknown>) => void) | null = null
  recPost(msg: Record<string, unknown>, transfer: Transferable[] = []) { this.post(msg, transfer) }
  get recordable(): boolean { return !!this.node && this.state === 'playing' }
  private post(msg: Record<string, unknown>, transfer: Transferable[] = []) { this.node?.port.postMessage({ ...msg, epoch: this.epoch }, transfer) }
  private nowFrame(): number { return this.ctx ? Math.round(this.ctx.currentTime * this.ctx.sampleRate) : 0 }
  /** 지금 재생기가 아는 작품 음악(시험·화면 읽기) */
  get current(): MusicSection | null { return this.music }
  get segment(): { tick: number; frame: number } { return this.seg }
  get sampleRate(): number { return this.ctx?.sampleRate ?? 48000 }
  /** 지금 들리는 위치(틱) — 화면 재생 표시 */
  /**
   * 지금 **들리는** 위치(틱) — 화면 재생 표시용(MUSIC-SEQ-DESIGN). positionTick은 소리 스레드가 그리는 프레임(오디오 시계)이고,
   * 귀에 닿는 것은 그보다 출력 지연(장치 outputLatency, 없으면 baseLatency)과 마스터 리미터 지연(report.master.latency)만큼 늦다.
   */
  heardTick(): number {
    if (this.state !== 'playing' || !this.music || !this.ctx) return 0
    const c = this.ctx as AudioContext & { outputLatency?: number }
    const lat = Math.round(((c.outputLatency || c.baseLatency || 0) as number) * this.sampleRate) + (this.report?.master?.latency ?? 0)
    return Math.max(0, this.tickAt(this.nowFrame() - lat))
  }
  private bpmNow(): number { return this.segBpm ?? this.music?.bpm ?? 120 }
  /**
   * ARRANGE-01: 처리기는 구간(템포 경계·되풀이)을 **계획할 때** 미리 넘긴다(소리보다 수십 ms 앞) — 새 구간의 시작 프레임이 아직 안 왔으면 앞 구간으로 위치를 계산
   * (되풀이 직전에 위치가 구간 시작 앞으로 튀지 않게).
   */
  private prevSeg: { seg: { tick: number; frame: number }; bpm: number } | null = null
  private setSeg(seg: { tick: number; frame: number }, bpm: number | null) {
    if (seg.tick !== this.seg.tick || seg.frame !== this.seg.frame) this.prevSeg = seg.frame > this.seg.frame ? { seg: this.seg, bpm: this.bpmNow() } : null
    this.seg = seg; this.segBpm = bpm
  }
  private tickAt(frame: number): number {
    const p = this.prevSeg
    if (p && frame < this.seg.frame) return frameToTick(frame, p.bpm, this.sampleRate, p.seg)
    return frameToTick(frame, this.bpmNow(), this.sampleRate, this.seg)
  }
  /**
   * SEQ-OUT-01: heardTick을 화면 시계로 매끄럽게 — currentTime은 처리 묶음(128프레임 이상)마다 뛰므로, 출력 시각표(getOutputTimestamp: 소리 시각 ↔ performance.now)로
   * '지금 이 순간'을 메움. 출력 장치 시각이 없으면(가짜 장치 등) heardTick 그대로.
   */
  heardTickSmooth(perfNow = performance.now()): number {
    if (this.state !== 'playing' || !this.music || !this.ctx) return 0
    const c = this.ctx as AudioContext & { getOutputTimestamp?: () => { contextTime?: number; performanceTime?: number } }
    const ts = c.getOutputTimestamp?.()
    if (!ts || !(ts.contextTime! > 0) || !(ts.performanceTime! > 0)) return this.heardTick()
    const t = ts.contextTime! + (perfNow - ts.performanceTime!) / 1000 // 그 순간 스피커에서 나오는 소리 시각
    const frame = Math.round(t * this.sampleRate) - (this.report?.master?.latency ?? 0)
    return Math.max(0, this.tickAt(frame))
  }
  positionTick(): number { return this.state === 'playing' && this.music ? Math.max(0, this.tickAt(this.nowFrame())) : 0 }

  private sendSamples(music: MusicSection): string[] {
    const { pcm, missing } = samplesFor(music, (h) => sessionSamples.get(h) ?? null)
    for (const [id, p] of pcm) {
      const key = `${id}:${p.rate}:${p.ch[0]?.length}`
      if (this.sentSamples.has(key)) continue
      this.sentSamples.add(key)
      this.post({ kind: 'sample', id, rate: p.rate, ch: p.ch.map((c) => c.slice()) })
      this.sampleBytes += p.ch.reduce((b, c) => b + c.byteLength, 0)
    }
    // FX-05: 빠진 파일 샘플은 앱 관리 사본(없으면 원래 경로)에서 다시 연결해 보고, 들어오면 같은 작품을 다시 보냄(음악 편집을 안 열고 재생해도)
    if (missing.length) void restoreSamples(music).then((r) => { if (r.restored.length && this.music === music && this.node) this.sendSamples(music) })
    return missing
  }
  async play(music: MusicSection, fromTick = 0): Promise<void> {
    this.state = 'starting'; this.emit()
    if (!(await this.ensure())) return
    this.music = music
    this.pruneHandPd(music)
    const start = this.nowFrame() + Math.round(START_LEAD_S * this.sampleRate)
    this.run++
    this.prevSeg = null; this.segBpm = null; this.seg = { tick: fromTick, frame: start } // 처리기가 실제 구간을 곧 알려 줌(seg)
    this.sendSamples(music)
    this.post({ kind: 'fill', on: this.fill })
    this.post({ kind: 'play', music, fromTick, startFrame: start, run: this.run })
    if (this.probe) this.post({ kind: 'probe', ...this.probe })
    this.state = 'playing'; this.error = ''
    this.emit()
  }
  /** 정지: 처리기가 큐 비움 · 모든 음 놓음 · 락 풂(10ms 안에) */
  stop(): void {
    this.post({ kind: 'stop' })
    if (this.state !== 'off') { this.state = 'off'; this.emit() }
  }
  /** 작품이 바뀜(편집·실행 취소): 처리기가 다음 블록 경계 뒤를 다시 계획. 재생 중이 아니면 그래프만 */
  update(music: MusicSection): string[] {
    const prev = this.music
    this.music = music
    this.pruneHandPd(music)
    if (!this.node || !prev) return []
    const missing = this.sendSamples(music)
    this.post({ kind: 'music', music })
    return missing
  }
  setVolume(v: number) { this.vol = Math.min(MAX_VOLUME, Math.max(0, v)); if (this.volume && this.ctx) this.volume.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.02); this.emit() }
  setFill(on: boolean) { this.fill = on; this.post({ kind: 'fill', on }); this.emit() }
  /** 오디오 장치 상태(화면이 바뀜을 알게 — 보고가 끊겨도) */
  get audioState(): string { return this.ctx?.state ?? 'off' }
  /** 소리 스레드에 보낸 샘플 PCM(바이트) — 처리기 쪽 메모리 몫(CW-108: 메모리 문제를 다른 문제와 나눠 보임) */
  sampleBytes = 0
  /**
   * CW-108·CW-403·CW-404(자동 범위): 엔진 상태를 문제 종류별로 나눠 정직하게 — 브라우저 정책(소리 켜기 막힘) · 실패 · 부하(놓침·늦음·넘침·건너뜀) ·
   * 음량 안전(리미터·트루피크) · 메모리(샘플) · 지연(부품별 — loop/latency.ts, 브라우저 보고값은 "보고", 장치 실측은 "모름").
   * 장치에서 실제로 잰 값은 여기 없다(실기기 — 요청 표).
   */
  health(): MusicHealth {
    const ctx = this.ctx, r = this.report as (MusicReport & { jumps?: number }) | null, sr = this.sampleRate
    const ctxAny = ctx as (AudioContext & { renderQuantumSize?: number }) | null
    const parts = musicLatencyParts({ sampleRate: sr, quantum: ctxAny?.renderQuantumSize ?? 128, limiterFrames: r?.master?.latency ?? 0, baseLatency: ctx?.baseLatency, outputLatency: ctx?.outputLatency })
    let clocks: ClockMap[] = []
    try { const ts = ctx?.getOutputTimestamp?.(); if (ts && typeof ts.contextTime === 'number' && typeof ts.performanceTime === 'number' && ts.performanceTime > 0) clocks = [{ a: 'audio', b: 'app', at: [ts.contextTime, ts.performanceTime / 1000] }] } catch { clocks = [] }
    return {
      policy: !ctx ? 'off' : ctx.state === 'suspended' ? 'suspended' : ctx.state === 'closed' ? 'closed' : 'running',
      failure: this.state === 'failed' ? this.error : '',
      load: { missed: r?.missed ?? 0, late: r?.late ?? 0, overflow: r?.overflow ?? 0, jumps: r?.jumps ?? 0 },
      loudness: r?.master ? { tpDb: r.master.tpDb, grDb: r.master.grDb, lufsS: r.master.lufsS } : null,
      memory: { sampleBytes: this.sampleBytes },
      latency: budget(parts),
      clocks,
    }
  }
  async dispose() { this.stop(); if (this.shared) { this.shared.hold('music', false); try { this.node?.disconnect() } catch { /* 이미 끊김 */ } } else await this.ctx?.close().catch(() => undefined); this.ctx = null; this.node = null } // RUE P1.5: 공용 장치는 닫지 않음(그래프 소리가 씀)
}
