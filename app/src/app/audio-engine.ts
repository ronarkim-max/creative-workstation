/**
 * 실제 소리 출력(Web Audio): 소리 노드마다 고전 FM 한 목소리(반송파 Oscillator의 frequency를 변조파 × 깊이로 흔듦).
 * 목소리들은 한 섞기(mix) → 사람이 정하는 음량(최대 0.5) → 리미터(DynamicsCompressor) → 분석기 → 스피커.
 * 처음에는 꺼져 있고 사람이 켤 때만 소리가 난다(브라우저 자동 재생 규칙상으로도 사람의 조작 뒤에만 시작된다).
 * 작품에서 소리 노드가 사라지거나 결과에서 끊기면 그 목소리는 부드럽게 닫고 지운다.
 */
import type { FmSettings } from '../loop/fm.ts'
import { EXPR_VOICE_WORKLET, type ExprVoiceSettings } from '../loop/expr-voice.ts'

export const MAX_VOLUME = 0.5
const GLIDE = 0.03
const STATE_X = 1e6 // 식 소리 x 상한(식 언어의 상태 상한과 같은 크기) // 값이 바뀔 때 따라가는 시간(초) — 딸깍 소리 방지
/** Q-16: Web Audio는 NaN·무한을 받으면 예외를 던져 결과 화면 계산(소리·TD 신호) 전체를 멈춘다 → 들어가기 전에 막는다(안전한 값 + 그 목소리는 조용히). */
const safe = (v: number, lo: number, hi: number): number | null => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null)

export type AudioState = 'off' | 'on' | 'unavailable' | 'failed'
export const HISTORY_SECONDS = 12
interface Chain { carrier: OscillatorNode; modulator: OscillatorNode; depth: GainNode; gate: GainNode }
/** PD-07 식 소리 한 목소리: AudioWorklet(식 트리 해석기) → 문 → 섞기 */
interface ExprChain { node: AudioWorkletNode; gate: GainNode; source: string }
export interface ExprReport { bad: number; clipped: number; n: number }

export class FmVoice {
  /**
   * @param makeContext 소리를 그릴 곳(기본: 스피커로 나가는 AudioContext). 시험은 OfflineAudioContext를 넣어
   * **진짜 브라우저 Web Audio**로 같은 코드가 만든 소리를 그려 보고 파형을 잰다(Q-16, e2e/audio-real.spec.ts).
   */
  private readonly makeContext: () => BaseAudioContext
  constructor(makeContext: () => BaseAudioContext = () => new AudioContext()) { this.makeContext = makeContext }
  private ctx: BaseAudioContext | null = null
  private mix: GainNode | null = null
  private volumeNode: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private buf: Float32Array<ArrayBuffer> | null = null
  private chains = new Map<string, Chain>()
  private exprChains = new Map<string, ExprChain>()
  /** PD-07: 식 소리 처리기(AudioWorklet) 준비 — 'ready' | 이유 글 */
  exprEngine: 'not-started' | 'ready' | string = 'not-started'
  /** 식 소리 목소리마다 소리 스레드가 0.25초마다 알려 준 깨진·잘린 샘플 수(마지막 보고) */
  readonly exprReports = new Map<string, ExprReport>()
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

  async start(): Promise<void> {
    if (this.state === 'unavailable' || this.state === 'on') return
    try {
      const ctx = this.ctx ?? this.makeContext()
      this.ctx = ctx
      if (!this.mix) {
        const mix = ctx.createGain(), volumeNode = ctx.createGain(), limiter = ctx.createDynamicsCompressor(), analyser = ctx.createAnalyser()
        volumeNode.gain.value = this.volume
        limiter.threshold.value = -12; limiter.ratio.value = 12
        analyser.fftSize = 1024
        mix.connect(volumeNode).connect(limiter).connect(analyser).connect(ctx.destination)
        Object.assign(this, { mix, volumeNode, analyser, buf: new Float32Array(analyser.fftSize) })
      }
      if (this.exprEngine === 'not-started') {
        // PD-07: 식 소리 처리기 — 이 파일 안의 글(식 트리 해석기)만 올린다(바깥 주소 없음). 안 되면 FM 소리는 그대로, 식 소리만 이유와 함께 조용히
        try {
          if (!ctx.audioWorklet) throw new Error('이 브라우저에는 AudioWorklet이 없어요')
          const url = URL.createObjectURL(new Blob([EXPR_VOICE_WORKLET], { type: 'text/javascript' }))
          try { await ctx.audioWorklet.addModule(url) } finally { URL.revokeObjectURL(url) }
          this.exprEngine = 'ready'
        } catch (e) { this.exprEngine = `식 소리를 못 켬: ${e instanceof Error ? e.message : String(e)}` }
      }
      if (!('startRendering' in ctx)) await (ctx as AudioContext).resume() // 오프라인(시험)은 그릴 때 시작
      this.state = 'on'; this.error = ''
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
    this.state = 'off'
    this.emit()
    await new Promise((r) => setTimeout(r, 150))
    if (this.state === 'off' && 'suspend' in this.ctx && !('startRendering' in this.ctx)) await (this.ctx as AudioContext).suspend().catch(() => undefined)
  }

  setVolume(v: number) {
    this.volume = Math.min(MAX_VOLUME, Math.max(0, Number.isFinite(v) ? v : 0))
    if (this.ctx && this.volumeNode) this.volumeNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, GLIDE)
    this.emit()
  }

  private chain(id: string): Chain {
    const have = this.chains.get(id)
    if (have) return have
    const ctx = this.ctx!, carrier = ctx.createOscillator(), modulator = ctx.createOscillator(), depth = ctx.createGain(), gate = ctx.createGain()
    depth.gain.value = 0; gate.gain.value = 0
    modulator.connect(depth).connect(carrier.frequency)
    carrier.connect(gate).connect(this.mix!)
    carrier.start(); modulator.start()
    const c = { carrier, modulator, depth, gate }
    this.chains.set(id, c)
    return c
  }

  /**
   * 결과 화면이 매 프레임 부른다. 켜져 있을 때만 바꾼다. voices = 소리 노드 ID → 설정.
   * 없어진 목소리는 문을 닫고 잠시 뒤 지운다. 여러 목소리는 1/√n로 줄여 섞는다(합쳐도 갑자기 커지지 않게).
   */
  update(voices: ReadonlyMap<string, FmSettings>, clock?: number, exprs: ReadonlyMap<string, ExprVoiceSettings> = new Map()) {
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
      if (!bad) { c.carrier.frequency.setTargetAtTime(carrier, t, GLIDE); c.modulator.frequency.setTargetAtTime(modFreq, t, GLIDE) }
      c.depth.gain.setTargetAtTime(s.active && !bad ? depth! : 0, t, GLIDE)
      c.gate.gain.setTargetAtTime(s.active && !bad && this.audible(id) ? share : 0, t, GLIDE)
    }
    for (const [id, c] of this.chains) {
      if (voices.has(id)) continue
      this.chains.delete(id)
      c.gate.gain.setTargetAtTime(0, t, GLIDE)
      setTimeout(() => { try { c.carrier.stop(); c.modulator.stop(); c.gate.disconnect() } catch { /* 이미 멈춤 */ } }, 200)
    }
    this.exprUpdate(exprs, t, share)
  }

  private exprUpdate(exprs: ReadonlyMap<string, ExprVoiceSettings>, t: number, share: number) {
    const ctx = this.ctx!
    if (this.exprEngine === 'ready') for (const [id, s] of exprs) {
      let c = this.exprChains.get(id)
      if (!c) {
        const node = new AudioWorkletNode(ctx, 'cw-expr-voice', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { prog: s.prog } }), gate = ctx.createGain()
        gate.gain.value = 0; node.connect(gate).connect(this.mix!)
        node.port.onmessage = (m: MessageEvent<ExprReport>) => { this.exprReports.set(id, m.data) }
        c = { node, gate, source: s.source }; this.exprChains.set(id, c)
      }
      if (c.source !== s.source) { c.node.port.postMessage({ prog: s.prog }); c.source = s.source }
      const x = safe(s.x, -STATE_X, STATE_X), level = safe(s.level, 0, 1)
      c.node.parameters.get('x')!.setTargetAtTime(x ?? 0, t, GLIDE)
      c.node.parameters.get('level')!.setTargetAtTime(level ?? 0, t, GLIDE)
      c.gate.gain.setTargetAtTime(s.prog && this.audible(id) ? share : 0, t, GLIDE)
    }
    for (const [id, c] of this.exprChains) {
      if (exprs.has(id) && this.exprEngine === 'ready') continue
      this.exprChains.delete(id); this.exprReports.delete(id)
      c.gate.gain.setTargetAtTime(0, t, GLIDE)
      setTimeout(() => { try { c.node.disconnect(); c.gate.disconnect() } catch { /* 이미 끊김 */ } }, 200)
    }
  }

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
