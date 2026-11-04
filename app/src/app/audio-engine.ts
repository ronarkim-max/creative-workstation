/**
 * 실제 소리 출력(Web Audio): 반송파 Oscillator의 frequency를 변조파 Oscillator × 깊이(Gain)로 흔드는 고전 FM 한 목소리.
 * 출력 앞에 리미터(DynamicsCompressor)와 사람이 정하는 음량(최대 0.5)을 둔다. 처음에는 꺼져 있고 사람이 켤 때만 소리가 난다
 * (브라우저 자동 재생 규칙상으로도 사람의 조작 뒤에만 시작된다).
 */
import type { FmSettings } from '../loop/fm.ts'

export const MAX_VOLUME = 0.5
const GLIDE = 0.03 // 값이 바뀔 때 따라가는 시간(초) — 딸깍 소리 방지

export type AudioState = 'off' | 'on' | 'unavailable' | 'failed'

export class FmVoice {
  private ctx: AudioContext | null = null
  private carrier: OscillatorNode | null = null
  private modulator: OscillatorNode | null = null
  private depth: GainNode | null = null
  private gate: GainNode | null = null
  private volumeNode: GainNode | null = null
  private analyser: AnalyserNode | null = null
  private buf: Float32Array<ArrayBuffer> | null = null
  private listeners = new Set<() => void>()
  state: AudioState = typeof AudioContext === 'undefined' ? 'unavailable' : 'off'
  error = ''
  volume = 0.2
  /** 마지막으로 넣은 설정(화면 표시용) */
  last: FmSettings | null = null

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  getState = () => this.state
  private emit() { this.listeners.forEach((f) => f()) }

  async start(): Promise<void> {
    if (this.state === 'unavailable' || this.state === 'on') return
    try {
      const ctx = this.ctx ?? new AudioContext()
      this.ctx = ctx
      if (!this.carrier) {
        const carrier = ctx.createOscillator(), modulator = ctx.createOscillator(), depth = ctx.createGain(), gate = ctx.createGain()
        const volumeNode = ctx.createGain(), limiter = ctx.createDynamicsCompressor(), analyser = ctx.createAnalyser()
        depth.gain.value = 0; gate.gain.value = 0; volumeNode.gain.value = this.volume
        limiter.threshold.value = -12; limiter.ratio.value = 12
        analyser.fftSize = 1024
        modulator.connect(depth).connect(carrier.frequency)
        carrier.connect(gate).connect(volumeNode).connect(limiter).connect(analyser).connect(ctx.destination)
        carrier.start(); modulator.start()
        Object.assign(this, { carrier, modulator, depth, gate, volumeNode, analyser, buf: new Float32Array(analyser.fftSize) })
      }
      await ctx.resume()
      this.state = 'on'; this.error = ''
    } catch (e) {
      this.state = 'failed'; this.error = e instanceof Error ? e.message : String(e)
    }
    this.emit()
  }

  async stop(): Promise<void> {
    if (this.state !== 'on' || !this.ctx) return
    const t = this.ctx.currentTime
    this.gate?.gain.setTargetAtTime(0, t, GLIDE)
    this.state = 'off'
    this.emit()
    await new Promise((r) => setTimeout(r, 150))
    if (this.state === 'off') await this.ctx.suspend().catch(() => undefined)
  }

  setVolume(v: number) {
    this.volume = Math.min(MAX_VOLUME, Math.max(0, Number.isFinite(v) ? v : 0))
    if (this.ctx && this.volumeNode) this.volumeNode.gain.setTargetAtTime(this.volume, this.ctx.currentTime, GLIDE)
    this.emit()
  }

  /** 결과 화면이 매 프레임 부른다. 켜져 있을 때만 소리 설정을 바꾼다. active가 아니면 조용히(문은 닫음). */
  update(s: FmSettings) {
    this.last = s
    if (this.state !== 'on' || !this.ctx || !this.carrier || !this.modulator || !this.depth || !this.gate) return
    const t = this.ctx.currentTime
    this.carrier.frequency.setTargetAtTime(s.carrier, t, GLIDE)
    this.modulator.frequency.setTargetAtTime(s.modFreq, t, GLIDE)
    this.depth.gain.setTargetAtTime(s.active ? s.depth : 0, t, GLIDE)
    this.gate.gain.setTargetAtTime(s.active ? 1 : 0, t, GLIDE)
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
