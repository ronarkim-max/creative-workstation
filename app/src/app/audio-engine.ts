/**
 * 실제 소리 출력(Web Audio): 소리 노드마다 고전 FM 한 목소리(반송파 Oscillator의 frequency를 변조파 × 깊이로 흔듦).
 * 목소리들은 한 섞기(mix) → 사람이 정하는 음량(최대 0.5) → 리미터(DynamicsCompressor) → 분석기 → 스피커.
 * 처음에는 꺼져 있고 사람이 켤 때만 소리가 난다(브라우저 자동 재생 규칙상으로도 사람의 조작 뒤에만 시작된다).
 * 작품에서 소리 노드가 사라지거나 결과에서 끊기면 그 목소리는 부드럽게 닫고 지운다.
 */
import type { FmSettings } from '../loop/fm.ts'
import { type ExprVoiceSettings } from '../loop/expr-voice.ts'
// real-app 2026-11-09(사용자 PC, 실행본 295eff8): 처리기를 blob: URL로 올리면 배포본 CSP(script-src 'self')가 막아 소리 고르기 탭·식 소리가
// 조용히 꺼졌다(브라우저 시험은 CSP가 없어 통과). 이제 앱 자신의 파일(vite 플러그인이 내보냄 — 'self')로 올린다.
import { TAP_WORKLET as tapWorkletSource } from '../worklets/cw-tap.ts'
import { workletUrl } from '../worklets/url.ts'
// PK-08: 탭 듣는 쪽은 **타입만** 불러온다(이 파일은 e2e에서 import 줄을 빼고 빈 페이지에 넣어 돌린다 — 실행 시 의존 없음)
import type { ExprVoiceState, TapListener } from '../loop/audio-selection.ts'
// RUE P1.5: 공용 소리 장치(타입만 — 실제 것은 App이 넘김 · 이 파일은 실행 시 다른 모듈을 불러오지 않음)
import type { SharedAudio } from './shared-audio.ts'

export const MAX_VOLUME = 0.5
const GLIDE = 0.03
const STATE_X = 1e6 // 식 소리 x 상한(식 언어의 상태 상한과 같은 크기) // 값이 바뀔 때 따라가는 시간(초) — 딸깍 소리 방지
/** Q-16: Web Audio는 NaN·무한을 받으면 예외를 던져 결과 화면 계산(소리·TD 신호) 전체를 멈춘다 → 들어가기 전에 막는다(안전한 값 + 그 목소리는 조용히). */
const safe = (v: number, lo: number, hi: number): number | null => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null)

export type AudioState = 'off' | 'on' | 'unavailable' | 'failed'
export const HISTORY_SECONDS = 12
interface Chain { carrier: OscillatorNode; modulator: OscillatorNode; depth: GainNode; gate: GainNode; tap: AudioWorkletNode | null; sched?: undefined }
/** 31번(11-15): 샘플 정확 FM 목소리 — 스위치가 켜졌을 때만(cw-sched-fm 처리기 하나 = 목소리 하나) */
interface SchedChain { node: AudioWorkletNode; gate: GainNode; tap: AudioWorkletNode | null; sched: true }
/** 샘플 정확 목소리가 쓰는 범위·상한 — loop/fm.ts의 범위·MAX_INDEX·MAX_DEPTH_HZ와 같은 값(실행 시 불러오지 않으려고 따로 둠 · 같은지 시험 sched-audio.test) */
export const SCHED_FM_LIMITS = { ratioMin: 0.01, ratioMax: 16, indexMin: 0, indexMax: 10, maxIndex: 20, maxDepth: 8000 } as const
/** 처리기가 보낸 실행 결과(v1) 또는 상태 답 — 받는 쪽(sched-audio.ts)이 checkResult로 검사 */
export type SchedMessage = Record<string, unknown>
/** PD-07 식 소리 한 목소리: AudioWorklet(식 트리 해석기) → 문 → (탭) → 섞기 */
interface ExprChain { node: AudioWorkletNode; gate: GainNode; source: string; tap: AudioWorkletNode | null }
/** PK-08 탭: 덩어리 크기(샘플)·미리 만들어 두는 덩어리 수(소리 스레드에서 새로 만들지 않음 — 모자라면 버리고 센다) */
export interface TapOptions { chunk?: number; pool?: number }
const TAP_HEARD = '@heard' // loop/audio-selection.ts TAP_HEARD와 같은 값(실행 시 불러오지 않으려고 따로 둠)
let contextSeq = 0
export interface ExprReport { bad: number; clipped: number; n: number; /** EXPR-CLOSURE-01: 이 보고 구간(n샘플) 동안 식 계산에 든 시간(ms, 소리 스레드가 잼) · 돈 길 */ ms?: number; mode?: 'wasm' | 'closure' | 'interp'; /** 그 시간을 잰 시계 — 'date'는 1ms 눈금이라 낮은 부하에서 거칠다 */ clock?: 'performance' | 'date'; /** PK-09: 그 순간 처리기 상태(새 처리기만) */ state?: ExprVoiceState }
/** 식 계산이 소리 예산(그 샘플들이 차지하는 실제 시간)의 몇 %를 썼나 — 100에 가까우면 끊김. 잰 값이 없으면 null(지어내지 않음) */
export const exprLoadPercent = (r: ExprReport | undefined, sampleRate: number): number | null => r && typeof r.ms === 'number' && Number.isFinite(r.ms) && r.n > 0 && sampleRate > 0 ? (r.ms / ((r.n / sampleRate) * 1000)) * 100 : null

export class FmVoice {
  /**
   * @param makeContext 소리를 그릴 곳(기본: 스피커로 나가는 AudioContext). 시험은 OfflineAudioContext를 넣어
   * **진짜 브라우저 Web Audio**로 같은 코드가 만든 소리를 그려 보고 파형을 잰다(Q-16, e2e/audio-real.spec.ts).
   */
  private readonly makeContext: () => BaseAudioContext
  private readonly tapOptions: Required<TapOptions>
  /** RUE P1.5: 공용 소리 장치(음악과 같은 AudioContext 하나) — 주면 그것을 쓰고(makeContext는 무시), 끌 때 음악이 쓰는 중이면 장치를 쉬게 하지 않으며, 섞기(음량 앞)를 앱 그래프 소리 버스에 잇는다 */
  private readonly shared: SharedAudio | null
  constructor(makeContext: () => BaseAudioContext = () => new AudioContext(), tapOptions: TapOptions = {}, shared: SharedAudio | null = null) {
    this.shared = shared
    this.makeContext = shared ? () => shared.context() : makeContext
    this.tapOptions = { chunk: Math.max(32, Math.floor(tapOptions.chunk ?? 2048)), pool: Math.max(2, Math.floor(tapOptions.pool ?? 8)) }
  }
  /**
   * PK-08 목소리별 탭(섞기 전) + 들린 소리 탭(리미터 뒤): 소리 스레드의 샘플 번호(currentFrame)를 붙여 덩어리로 보낸다.
   * 'ready' | 이유. 안 되면 소리는 그대로(탭 없이 바로 섞기) — 고르기만 "기록 없음"이 된다.
   */
  tapEngine: 'not-started' | 'ready' | string = 'not-started'
  private tapListener: TapListener | null = null
  private heardTap: AudioWorkletNode | null = null
  private clockId = ''
  /** 탭을 받을 곳을 붙이거나(고르기 화면) 떼기(null — 탭은 지나가기만 하고 보내지 않음) */
  setTaps(l: TapListener | null) {
    this.tapListener = l
    for (const n of this.tapNodes()) n.port.postMessage({ on: !!l })
    if (l && this.ctx) { l.context(this.clockId, this.ctx.sampleRate); l.device(this.deviceState()) }
  }
  getTaps(): TapListener | null { return this.tapListener }
  private tapNodes(): AudioWorkletNode[] { return [...[...this.chains.values()].map((c) => c.tap), ...[...this.exprChains.values()].map((c) => c.tap), this.heardTap].filter((x): x is AudioWorkletNode => !!x) }
  /** 소리 장치 상태: AudioContext.state('running'·'suspended'·'closed'·'interrupted') · 꺼짐 = 'off' */
  deviceState(): string { const st = (this.ctx as AudioContext | null)?.state; return this.state !== 'on' ? (st && st !== 'running' ? st : 'off') : st ?? 'unknown' }
  private makeTap(id: string): AudioWorkletNode | null {
    if (this.tapEngine !== 'ready' || !this.ctx) return null
    try {
      const node = new AudioWorkletNode(this.ctx, 'cw-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit', processorOptions: { ...this.tapOptions, on: !!this.tapListener } })
      node.port.onmessage = (m: MessageEvent<{ frame: number; n: number; data: Float32Array | null; dropped: number; disconnected: boolean }>) => {
        const d = m.data, at = typeof performance !== 'undefined' ? performance.now() : Date.now()
        if (!d.data) { this.tapListener?.chunk(id, d.frame, new Float32Array(0), 0, { dropped: d.dropped, receivedAt: at }); return } // 버린 수만 온 알림(돌려줄 덩어리 없음)
        this.tapListener?.chunk(id, d.frame, d.data, d.n, { dropped: d.dropped, disconnected: d.disconnected, receivedAt: at })
        node.port.postMessage({ give: d.data }, [d.data.buffer]) // 덩어리를 돌려준다(소리 스레드가 새로 만들지 않게)
      }
      return node
    } catch { return null }
  }
  private ctx: BaseAudioContext | null = null
  private mix: GainNode | null = null
  private volumeNode: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private buf: Float32Array<ArrayBuffer> | null = null
  private chains = new Map<string, Chain | SchedChain>()
  private exprChains = new Map<string, ExprChain>()
  /** PD-07: 식 소리 처리기(AudioWorklet) 준비 — 'ready' | 이유 글 */
  exprEngine: 'not-started' | 'ready' | string = 'not-started'
  /** 식 소리 목소리마다 소리 스레드가 0.25초마다 알려 준 깨진·잘린 샘플 수(마지막 보고) */
  readonly exprReports = new Map<string, ExprReport>()
  /** EXPR-CLOSURE-01: true면 새로 만드는 식 소리 처리기가 예전 해석기로 돈다(견주기·문제 때). 만드는 쪽(App)이 정함 — 이 파일은 실행 시 다른 모듈을 불러오지 않는다 */
  exprInterp = false
  private listeners = new Set<() => void>()
  state: AudioState = typeof AudioContext === 'undefined' ? 'unavailable' : 'off'
  /** CW-400: 소리 장치 시계(AudioContext.currentTime, 초). 켜져 있을 때만 — 꺼져 있으면 null(멈춘 시계를 읽지 않음) */
  deviceTime(): number | null { return this.state === 'on' && this.ctx ? this.ctx.currentTime : null }
  error = ''
  volume = 0.2
  /** 듣기 설정(작품에는 저장하지 않음, DAW의 solo/mute처럼): 이것만 듣기 하나, 잠깐 끄기 여럿. */
  solo: string | null = null
  muted = new Set<string>()
  private ids: readonly string[] = []
  /** 목소리마다 최근 변조 지수 기록(결과 시계 초, 최근 HISTORY_SECONDS초) — "소리에서 움직임 뜯기"용 */
  private history = new Map<string, { t: number[]; index: number[] }>()
  /** 지금 소리를 내는 소리 노드 ID들(바뀔 때만 새 배열) */
  getIds = () => this.ids

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getState = () => this.state
  private emit() { this.version++; this.listeners.forEach((f) => f()) }
  /** 지금 소리를 내는 목소리 수 */
  get voices(): number { return this.chains.size }

  // ── 31번(11-15) 샘플 정확 FM 예약 — 스위치(기본 꺼짐 · Windows 실기기 확인 전 실험). 예약·결과의 뜻은 sched-audio.ts가 맡음
  /** 'ready' | 이유 */
  schedEngine: 'not-started' | 'ready' | string = 'not-started'
  /** 오디오 시계 세대: 소리 장치(AudioContext)를 새로 만들 때마다 +1 — 그 전 세대의 샘플 번호 예약은 뜻이 없음(stale-epoch) */
  clockEpoch = 0
  private contexts = 0
  private sampleSched = false
  private readonly schedListeners = new Set<(nodeId: string, m: SchedMessage) => void>()
  /** 스위치를 바꾸면 소리 목소리를 새로 만든다(다음 바퀴부터 새 길) — 기다리던 예약은 sched-audio가 먼저 정리 */
  setSampleSched(on: boolean) {
    if (on === this.sampleSched) return
    this.sampleSched = on
    const t = this.ctx?.currentTime ?? 0
    for (const [id, c] of this.chains) {
      this.chains.delete(id); c.gate.gain.setTargetAtTime(0, t, GLIDE)
      setTimeout(() => { try { if (c.sched) c.node.disconnect(); else { c.carrier.stop(); c.modulator.stop() } c.gate.disconnect(); c.tap?.disconnect() } catch { /* 이미 멈춤 */ } }, 200)
    }
    this.emit()
  }
  getSampleSched(): boolean { return this.sampleSched }
  /** 지금 실제로 샘플 정확 목소리를 쓰나(스위치 + 처리기 준비) */
  schedOn(): boolean { return this.sampleSched && this.schedEngine === 'ready' }
  onSched(f: (nodeId: string, m: SchedMessage) => void): () => void { this.schedListeners.add(f); return () => { this.schedListeners.delete(f) } }
  /** 지금 오디오 시계의 샘플 번호(켜져 있을 때만) */
  schedFrame(): number | null { return this.state === 'on' && this.ctx ? Math.round(this.ctx.currentTime * this.ctx.sampleRate) : null }
  sampleRate(): number | null { return this.ctx ? this.ctx.sampleRate : null }
  /** 그 소리 노드의 샘플 정확 처리기에 보냄(목소리가 없거나 지금 길이면 false) */
  sendSched(nodeId: string, msg: unknown): boolean { const c = this.chains.get(nodeId); if (!c?.sched) return false; c.node.port.postMessage(msg); return true }
  /** 작품에 적용한 값을 처리기 AudioParam에 바로 넣음(서서히 아님 — 소리는 이미 그 값) → 처리기가 덮어쓰기를 놓고 다시 AudioParam을 따름 */
  schedHandoff(nodeId: string, requestId: string, param: 'modRatio' | 'index', value: number) {
    const c = this.chains.get(nodeId); if (!c?.sched || !this.ctx) return
    const p = c.node.parameters.get(param === 'modRatio' ? 'ratio' : 'indexBase')!, t = this.ctx.currentTime
    p.cancelScheduledValues(t); p.setValueAtTime(value, t)
    c.node.port.postMessage({ kind: 'handoff', requestId }) // 그 예약이 주인일 때만 처리기가 놓음
  }
  /** 작품에 적용하지 못한 덮어쓰기를 놓음 → AudioParam(작품의 지금 값)을 다시 따름. 처리기가 { kind:'released', released } 로 답함(주인이 아니면 false) */
  schedRelease(nodeId: string, requestId: string): boolean { return this.sendSched(nodeId, { kind: 'release', requestId }) }
  /** 소리 장치가 닫힘(장치를 바꾸거나 잃음) — 다음 켜기는 새 장치·새 세대. 기다리던 샘플 번호 예약은 뜻을 잃음(sched-audio가 stale-epoch로) */
  private lostContext(ctx: BaseAudioContext) {
    if (this.ctx !== ctx) return
    this.ctx = null; this.mix = null; this.volumeNode = null; this.analyser = null; this.buf = null; this.heardTap = null
    this.chains.clear(); this.exprChains.clear()
    this.tapEngine = 'not-started'; this.exprEngine = 'not-started'; this.schedEngine = 'not-started'
    this.clockEpoch = this.contexts // 다음 장치의 세대 — 기다리던 예약은 지금 바로 stale-epoch(sched-audio)
    if (this.state === 'on') this.state = 'off'
    this.emit()
  }

  async start(): Promise<void> {
    if (this.state === 'unavailable' || this.state === 'on') return
    try {
      const fresh = !this.ctx
      const ctx = this.ctx ?? this.makeContext()
      this.ctx = ctx
      if (fresh) {
        this.clockId = `app-audio:${++contextSeq}`
        this.clockEpoch = this.contexts++
        ;(ctx as AudioContext).addEventListener?.('statechange', () => { this.tapListener?.device(this.deviceState()); if ((ctx as AudioContext).state === 'closed' && !('startRendering' in ctx)) this.lostContext(ctx) }) // RUE P1.5: 듣기를 더함(공용 장치에서 음악의 듣기를 덮지 않게 — 전에는 onstatechange 대입) // 오프라인(시험·WAV 내보내기)은 다 그리면 'closed'가 됨 — 장치를 잃은 것이 아님(전체 검사가 찾음: audio-select 탭이 'not-started'로 돌아가던 것)
      }
      if (this.tapEngine === 'not-started') {
        try {
          if (!ctx.audioWorklet) throw new Error('이 브라우저에는 AudioWorklet이 없어요')
          await ctx.audioWorklet.addModule(workletUrl('cw-tap'))
          this.tapEngine = 'ready'
        } catch (e) { this.tapEngine = `소리 고르기 탭을 못 켬: ${e instanceof Error ? e.message : String(e)}` }
      }
      if (!this.mix) {
        const mix = ctx.createGain(), volumeNode = ctx.createGain(), limiter = ctx.createDynamicsCompressor(), analyser = ctx.createAnalyser()
        volumeNode.gain.value = this.volume
        limiter.threshold.value = -12; limiter.ratio.value = 12
        analyser.fftSize = 1024
        this.heardTap = this.makeTap(TAP_HEARD)
        const afterLimiter: AudioNode = this.heardTap ? limiter.connect(this.heardTap) : limiter
        mix.connect(volumeNode).connect(limiter); afterLimiter.connect(analyser).connect(ctx.destination)
        if (this.shared) afterLimiter.connect(this.shared.meter(ctx)) // BAND-LINK-01: 스피커로 나가는 소리를 잼(갈래 하나 — 소리 길 그대로)
        if (this.shared) mix.connect(this.shared.bus(ctx)) // RUE P1.5: 앱 그래프 소리 버스(음량 앞 — 듣는 음량과 무관) → 음악 처리기 입력(Pd [adc~] '@app')
        Object.assign(this, { mix, volumeNode, analyser, buf: new Float32Array(analyser.fftSize) })
      }
      if (this.exprEngine === 'not-started') {
        // PD-07: 식 소리 처리기 — 이 파일 안의 글(식 트리 해석기)만 올린다(바깥 주소 없음). 안 되면 FM 소리는 그대로, 식 소리만 이유와 함께 조용히
        try {
          if (!ctx.audioWorklet) throw new Error('이 브라우저에는 AudioWorklet이 없어요')
          await ctx.audioWorklet.addModule(workletUrl('cw-expr-voice'))
          this.exprEngine = 'ready'
        } catch (e) { this.exprEngine = `식 소리를 못 켬: ${e instanceof Error ? e.message : String(e)}` }
      }
      if (this.schedEngine === 'not-started') {
        // 31번: 샘플 정확 FM 처리기 — 스위치와 상관없이 올려 둔다(켜면 바로 쓰게). 안 되면 스위치를 켜도 지금 길(발진기) 그대로, 이유와 함께
        try {
          if (!ctx.audioWorklet) throw new Error('이 브라우저에는 AudioWorklet이 없어요')
          await ctx.audioWorklet.addModule(workletUrl('cw-sched-fm'))
          this.schedEngine = 'ready'
        } catch (e) { this.schedEngine = `샘플 정확 소리를 못 켬: ${e instanceof Error ? e.message : String(e)}` }
      }
      if (!('startRendering' in ctx)) await (ctx as AudioContext).resume() // 오프라인(시험)은 그릴 때 시작
      this.state = 'on'; this.error = ''; this.shared?.hold('graph', true)
      this.tapListener?.context(this.clockId, ctx.sampleRate); this.tapListener?.device(this.deviceState())
    } catch (e) {
      this.state = 'failed'; this.error = e instanceof Error ? e.message : String(e)
    }
    this.emit()
  }

  async stop(): Promise<void> {
    if (this.state !== 'on' || !this.ctx) return
    const t = this.ctx.currentTime
    for (const c of this.chains.values()) c.gate.gain.setTargetAtTime(0, t, GLIDE)
    for (const c of this.exprChains.values()) c.gate.gain.setTargetAtTime(0, t, GLIDE)
    this.state = 'off'; this.shared?.hold('graph', false) // P1.5 검토 1차: 끄는 즉시 놓음(150 ms 안에 다시 켜면 start가 다시 잡음 — 늦게 놓아 켜진 소리의 막음을 빼지 않게)
    this.emit()
    this.tapListener?.device(this.deviceState())
    await new Promise((r) => setTimeout(r, 150))
    const c = this.ctx // P1.5 검토 1차 N1: 기다리는 사이 공용 장치가 닫히면(장치 잃음·음악이 장치를 다시 켬) lostContext가 ctx를 비움 — 없으면 쉬게 할 것도 없음
    if (c && this.state === 'off' && !this.shared?.othersHold('graph') && 'suspend' in c && !('startRendering' in c)) await (c as AudioContext).suspend().catch(() => undefined) // RUE P1.5: 음악이 쓰는 중이면 쉬게 하지 않음
    this.tapListener?.device(this.deviceState())
  }

  setVolume(v: number) {
    this.volume = Math.min(MAX_VOLUME, Math.max(0, Number.isFinite(v) ? v : 0))
    if (this.ctx && this.volumeNode) this.volumeNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, GLIDE)
    this.emit()
  }

  private chain(id: string): Chain | SchedChain {
    const have = this.chains.get(id)
    if (have) return have
    const ctx = this.ctx!
    if (this.schedOn()) {
      const node = new AudioWorkletNode(ctx, 'cw-sched-fm', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { clockEpoch: this.clockEpoch, amp: 1, ...SCHED_FM_LIMITS } }), gate = ctx.createGain()
      gate.gain.value = 0
      node.port.onmessage = (m: MessageEvent<SchedMessage>) => { for (const f of this.schedListeners) f(id, m.data) }
      const tap = this.makeTap(id)
      if (tap) node.connect(gate).connect(tap).connect(this.mix!); else node.connect(gate).connect(this.mix!)
      const c: SchedChain = { node, gate, tap, sched: true }
      this.chains.set(id, c)
      return c
    }
    const carrier = ctx.createOscillator(), modulator = ctx.createOscillator(), depth = ctx.createGain(), gate = ctx.createGain()
    depth.gain.value = 0; gate.gain.value = 0
    modulator.connect(depth).connect(carrier.frequency)
    const tap = this.makeTap(id)
    if (tap) carrier.connect(gate).connect(tap).connect(this.mix!) // 탭은 그대로 지나가게(소리는 같음) — 섞기 전 이 목소리만의 소리를 기록
    else carrier.connect(gate).connect(this.mix!)
    carrier.start(); modulator.start()
    const c = { carrier, modulator, depth, gate, tap }
    this.chains.set(id, c)
    return c
  }

  /**
   * 결과 화면이 매 프레임 부른다. 켜져 있을 때만 바꾼다. voices = 소리 노드 ID → 설정.
   * 없어진 목소리는 문을 닫고 잠시 뒤 지운다. 여러 목소리는 1/√n로 줄여 섞는다(합쳐도 갑자기 커지지 않게).
   */
  update(voices: ReadonlyMap<string, FmSettings>, clock?: number, exprs: ReadonlyMap<string, ExprVoiceSettings> = new Map()) {
    if (this.tapListener && this.state === 'on' && this.ctx) {
      // PK-08: 이 순간 샘플 번호 ↔ 결과 시각 짝 + 실제로 넣은 규칙 값(메인 스레드 — 소리 스레드와 무관)
      const fm = new Map<string, { active: boolean; carrier: number; modFreq: number; index: number; depth: number }>()
      for (const [id, s] of voices) fm.set(id, { active: s.active, carrier: s.carrier, modFreq: s.modFreq, index: s.index, depth: s.depth })
      const expr = new Map<string, { source: string; x: number; level: number }>()
      for (const [id, s] of exprs) expr.set(id, { source: s.source, x: s.x, level: s.level })
      const audible = [...voices.keys(), ...exprs.keys()].filter((id) => this.audible(id))
      this.tapListener.control({ frame: Math.round(this.ctx.currentTime * this.ctx.sampleRate), ...(clock !== undefined && Number.isFinite(clock) ? { resultT: clock } : {}), fm, expr, audible, volume: this.volume })
    }
    if (clock !== undefined && Number.isFinite(clock)) {
      for (const [id, s] of voices) {
        const h = this.history.get(id) ?? { t: [], index: [] }
        if (h.t.length && clock < h.t[h.t.length - 1]!) { h.t.length = 0; h.index.length = 0 } // 시계가 되돌아가면(다시 시작) 새로
        h.t.push(clock); h.index.push(s.active ? s.index : 0)
        while (h.t.length && clock - h.t[0]! > HISTORY_SECONDS) { h.t.shift(); h.index.shift() }
        this.history.set(id, h)
      }
      for (const id of [...this.history.keys()]) if (!voices.has(id)) this.history.delete(id)
    }
    if (this.state !== 'on' || !this.ctx || !this.mix) return
    const t = this.ctx.currentTime
    const heard = [...voices.keys(), ...exprs.keys()].filter((id) => this.audible(id)), share = heard.length ? 1 / Math.sqrt(heard.length) : 1
    const ids = [...voices.keys(), ...exprs.keys()]
    if (ids.join('\u0000') !== this.ids.join('\u0000')) {
      this.ids = ids
      if (this.solo && !voices.has(this.solo) && !exprs.has(this.solo)) this.solo = null
      for (const m of [...this.muted]) if (!voices.has(m) && !exprs.has(m)) this.muted.delete(m)
      queueMicrotask(() => this.emit())
    }
    for (const [id, s] of voices) {
      const c = this.chain(id)
      const carrier = safe(s.carrier, 20, 2000), modFreq = safe(s.modFreq, 0, 32000), depth = safe(s.depth, 0, 8000)
      const bad = carrier === null || modFreq === null || depth === null
      if (c.sched) {
        // 샘플 정확 목소리: 같은 값을 처리기의 AudioParam으로(서서히 — 지금 길과 같은 GLIDE). 예약 덮어쓰기는 처리기 안에서 목표 샘플에
        const P = c.node.parameters, ratio = safe(s.ratio, 0.01, 16), base = safe(s.indexBase ?? s.index, 0, 64), mul = safe(s.indexMul ?? 1, 0, 64)
        if (!bad && ratio !== null && base !== null && mul !== null) {
          P.get('carrier')!.setTargetAtTime(carrier, t, GLIDE); P.get('ratio')!.setTargetAtTime(ratio, t, GLIDE)
          P.get('indexBase')!.setTargetAtTime(base, t, GLIDE); P.get('indexMul')!.setTargetAtTime(s.active ? mul : 0, t, GLIDE)
        }
        c.gate.gain.setTargetAtTime(s.active && !bad && this.audible(id) ? share : 0, t, GLIDE)
        continue
      }
      if (!bad) { c.carrier.frequency.setTargetAtTime(carrier, t, GLIDE); c.modulator.frequency.setTargetAtTime(modFreq, t, GLIDE) }
      c.depth.gain.setTargetAtTime(s.active && !bad ? depth! : 0, t, GLIDE)
      c.gate.gain.setTargetAtTime(s.active && !bad && this.audible(id) ? share : 0, t, GLIDE)
    }
    for (const [id, c] of this.chains) {
      if (voices.has(id)) continue
      this.chains.delete(id)
      c.gate.gain.setTargetAtTime(0, t, GLIDE)
      setTimeout(() => { try { if (c.sched) c.node.disconnect(); else { c.carrier.stop(); c.modulator.stop() } c.gate.disconnect(); c.tap?.disconnect() } catch { /* 이미 멈춤 */ } }, 200)
    }
    this.exprUpdate(exprs, t, share)
  }

  private exprUpdate(exprs: ReadonlyMap<string, ExprVoiceSettings>, t: number, share: number) {
    const ctx = this.ctx!
    if (this.exprEngine === 'ready') for (const [id, s] of exprs) {
      let c = this.exprChains.get(id)
      if (!c) {
        const node = new AudioWorkletNode(ctx, 'cw-expr-voice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { prog: s.prog, interp: this.exprInterp, wasm: s.wasm ?? null } }), gate = ctx.createGain()
        const tap = this.makeTap(id)
        gate.gain.value = 0
        if (tap) node.connect(gate).connect(tap).connect(this.mix!); else node.connect(gate).connect(this.mix!)
        node.port.onmessage = (m: MessageEvent<ExprReport>) => {
          // 화면의 "계산 N%"는 10% 칸이 바뀔 때만 다시 그린다(0.25초마다 오는 보고로 화면을 흔들지 않음)
          const before = this.exprLoad(id), bucket = (v: number | null) => (v === null ? -1 : Math.floor(v / 10))
          this.exprReports.set(id, m.data); if (m.data?.state) this.tapListener?.exprState?.(id, m.data.state)
          if (bucket(before) !== bucket(this.exprLoad(id))) this.emit()
        }
        c = { node, gate, source: s.source, tap }; this.exprChains.set(id, c)
      }
      if (c.source !== s.source) { c.node.port.postMessage({ prog: s.prog, wasm: s.wasm ?? null }); c.source = s.source }
      const x = safe(s.x, -STATE_X, STATE_X), level = safe(s.level, 0, 1)
      c.node.parameters.get('x')!.setTargetAtTime(x ?? 0, t, GLIDE)
      c.node.parameters.get('level')!.setTargetAtTime(level ?? 0, t, GLIDE)
      c.gate.gain.setTargetAtTime(s.prog && this.audible(id) ? share : 0, t, GLIDE)
    }
    for (const [id, c] of this.exprChains) {
      if (exprs.has(id) && this.exprEngine === 'ready') continue
      this.exprChains.delete(id); this.exprReports.delete(id)
      c.gate.gain.setTargetAtTime(0, t, GLIDE)
      setTimeout(() => { try { c.node.disconnect(); c.gate.disconnect(); c.tap?.disconnect() } catch { /* 이미 끊김 */ } }, 200)
    }
  }

  /** EXPR-CLOSURE-01: 이 식 소리의 계산 부하(%) — 소리 스레드가 잰 마지막 0.25초. 식 소리가 아니거나 아직 잰 값이 없으면 null */
  exprLoad(id: string): number | null { return exprLoadPercent(this.exprReports.get(id), this.ctx?.sampleRate ?? 0) }

  /** 이 소리 노드의 최근 seconds초 변조 지수 기록(소리가 꺼져 있어도 결과가 도는 동안 쌓임) */
  historyOf(id: string, seconds: number): { t: number[]; index: number[] } {
    const h = this.history.get(id)
    if (!h || !h.t.length) return { t: [], index: [] }
    const end = h.t[h.t.length - 1]!, from = h.t.findIndex((x) => x >= end - seconds)
    return { t: h.t.slice(from), index: h.index.slice(from) }
  }

  /** 이 목소리가 지금 들리는 설정인가(이것만 듣기·잠깐 끄기 반영) */
  audible(id: string): boolean { return this.solo ? this.solo === id : !this.muted.has(id) }
  setSolo(id: string | null) { this.solo = this.solo === id ? null : id; this.emit() }
  toggleMute(id: string) { if (this.muted.has(id)) this.muted.delete(id); else this.muted.add(id); this.emit() }
  private version = 0
  /** 화면 갱신용: 듣기 설정이 바뀔 때마다 바뀜 */
  getVersion = () => this.version

  /** 지금 실제로 나가는 소리가 1초에 0을 지나는 횟수의 반(대략의 높이, Hz) — 분석기의 마지막 1024샘플. 꺼져 있으면 0. 시험·관찰용 사실 */
  zeroCrossHz(): number {
    if (this.state !== 'on' || !this.analyser || !this.buf || !this.ctx) return 0
    this.analyser.getFloatTimeDomainData(this.buf)
    let zc = 0
    for (let i = 1; i < this.buf.length; i++) if ((this.buf[i - 1]! < 0) !== (this.buf[i]! < 0)) zc++
    return zc / 2 / (this.buf.length / this.ctx.sampleRate)
  }

  /** 지금 실제로 나가는 소리의 세기(RMS, 0..1). 꺼져 있으면 0. */
  level(): number {
    if (this.state !== 'on' || !this.analyser || !this.buf) return 0
    this.analyser.getFloatTimeDomainData(this.buf)
    let sum = 0
    for (const v of this.buf) sum += v * v
    return Math.sqrt(sum / this.buf.length)
  }
}

/**
 * PK-08 탭 처리기 원문(소리 스레드). 들어온 소리를 **그대로** 내보내고(소리 바뀌지 않음), 켜져 있으면 덩어리에 모아 메인으로 보낸다.
 *  - 샘플 번호 = AudioWorkletGlobalScope의 currentFrame(이 블록 첫 샘플) — 받은 시각이 아님(§9).
 *  - 블록 길이는 실제 출력 길이(out.length) — 128을 가정하지 않음(WEB-06).
 *  - process() 안에서 배열을 새로 만들지 않는다: 덩어리는 생성자에서 pool개 미리 만들고, 메인이 돌려주면(give) 다시 쓴다.
 *    모자라면 그 샘플은 버리고 센다(dropped — 메인이 끊김으로 보여 줌, 0으로 채워 소리라고 하지 않음). 블록이 이어지지 않으면(currentFrame 건너뜀) 덩어리를 끊어 보낸다.
 *  - 입력 연결이 없으면(inputs[0] 채널 0) 0을 내보내고 그 덩어리를 disconnected로 표시.
 *  - 메시지 객체(postMessage)는 덩어리마다 하나 생긴다(2048샘플마다, 48kHz에서 초당 약 23번) — SharedArrayBuffer는 교차 출처 격리가 필요해 쓰지 않음(한계).
 */
/** 탭 처리기 원문 — src/worklets/cw-tap.ts(시험은 이 글을 가짜 AudioWorkletGlobalScope에서 돌림) */
export const TAP_WORKLET: string = tapWorkletSource
