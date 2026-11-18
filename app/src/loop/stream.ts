/**
 * 움직임 실시간 내보내기 (2026-11-03, 외부 프로그램 연결을 앞당긴 첫 단계).
 *
 * 3D 물체에 꽂은 움직임이 만드는 "속도 배율"(1 = 물체 원래 속도, 0 = 멈춤)을
 * TouchDesigner로 초당 약 30번 보낸다. 보내는 길은 같은 PC 안(127.0.0.1)의 OSC `/cw/motion` 하나뿐이다.
 *
 * 정직성: UDP는 보내고 끝이라 "보냄"은 TouchDesigner가 받았다는 뜻이 아니다(화면에도 그렇게 쓴다).
 * 실패하면 조용히 계속 다시 보내지 않고 멈춘 뒤 이유를 보여 준다. 앞 전송이 끝나지 않았으면 그 순간 값은
 * 쌓아 두지 않고 건너뛴다(늦은 값이 뒤늦게 몰려가지 않게).
 */

export const MOTION_STREAM_HZ = 30
/** 받는 쪽을 보호하는 상한. 데스크톱 쪽 검사(desktop/connections.cjs MOTION_MAX)와 같은 값이다. */
export const MOTION_MAX = 16
const STATUS_INTERVAL_MS = 250

import { HESITATION_MIN_SECONDS, HESITATION_WIND } from './capture.ts'

/** 3단계: 보낼 수 있는 신호(채널). 주소·범위는 데스크톱(desktop/connections.cjs SIGNAL_CHANNELS)과 같다. */
export type SignalChannel = 'motion' | 'wind' | 'particles' | 'fm' | 'hesitate' | 'sound' | 'swarm' | 'surface'
export const SIGNAL_CHANNELS: Record<SignalChannel, { address: string; max: number; label: string }> = {
  motion: { address: '/cw/motion', max: 16, label: '3D 물체 움직임(속도 배율)' },
  wind: { address: '/cw/wind', max: 2, label: '바람(MOCK 센서, 1 = 보통)' },
  particles: { address: '/cw/particles', max: 16, label: '입자 빠르기(꽂은 움직임 배율)' },
  fm: { address: '/cw/fm', max: 16, label: '소리 FM 세기(꽂은 움직임 배율)' },
  hesitate: { address: '/cw/hesitate', max: 1, label: '멈칫(그동안 1)' },
  // UCR-SLICE-01: 실제 소리 엔진이 지금 쓰는 변조 지수(결과에 이어진 첫 FM 소리, 연결·Mapper·바람·꽂기 반영) — TD도 같은 구조를 따른다
  sound: { address: '/cw/sound', max: 20, label: '실제 소리 변조 지수(듣는 그대로)' },
  // FOUR-01(2026-11-08): 앱 안 실제 계산 값 — TD가 이 값으로 자기 그림을 바꾸고, 잇기로 Blender까지 움직인다
  swarm: { address: '/cw/swarm', max: 1, label: '입자 무리 정렬(실제 계산 0..1)' },
  surface: { address: '/cw/surface', max: 4, label: '3D 표면 출렁임(실제 계산)' },
}
export const SIGNAL_ORDER: readonly SignalChannel[] = ['motion', 'wind', 'particles', 'fm', 'hesitate', 'sound', 'swarm', 'surface']
/** 결과 화면이 매 프레임 주는 신호. 없는 것(예: 3D 물체가 없음)은 null → 보내지 않는다. */
export type Signals = Record<SignalChannel, number | null>

/**
 * 멈칫 사건(실시간): 잡기에서 멈칫을 세는 규칙과 같다 — 바람이 HESITATION_WIND 아래로 HESITATION_MIN_SECONDS 넘게 머문 동안 1.
 * 결과 시계(초) 기준.
 */
export class HesitationDetector {
  private runStart: number | null = null
  push(t: number, wind: number): 0 | 1 {
    if (!(wind < HESITATION_WIND)) { this.runStart = null; return 0 }
    if (this.runStart === null || t < this.runStart) this.runStart = t
    return t - this.runStart >= HESITATION_MIN_SECONDS ? 1 : 0
  }
}

export interface MotionSink {
  streamMotion(input: { target: 'touchdesigner'; value: number }): Promise<unknown>
  /** 여러 채널을 한 번에(데스크톱 streamSignals). 없으면 3D 물체 움직임 하나만 보낼 수 있다. */
  streamSignals?(input: { target: 'touchdesigner' | 'max'; values: Partial<Record<SignalChannel, number>> }): Promise<unknown>
}

export type StreamStatus =
  | { state: 'off'; sent: number }
  | { state: 'unavailable'; sent: number }
  | { state: 'sending'; sent: number; last: number | null; capped: boolean }
  | { state: 'failed'; sent: number; error: string }

export class MotionStreamer {
  private status: StreamStatus
  private listeners = new Set<() => void>()
  private lastSentAt = -Infinity
  private lastNotify = -Infinity
  private inflight = false
  private generation = 0

  private readonly sink: MotionSink | undefined
  private readonly now: () => number

  constructor(sink: MotionSink | undefined, now: () => number = () => performance.now()) {
    this.sink = sink
    this.now = now
    this.status = sink ? { state: 'off', sent: 0 } : { state: 'unavailable', sent: 0 }
  }

  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  getStatus = (): StreamStatus => this.status

  get available(): boolean { return !!this.sink }
  /** 여러 채널을 보낼 수 있는지(데스크톱이 streamSignals를 줄 때). */
  get multi(): boolean { return !!this.sink?.streamSignals }
  private channelList: SignalChannel[] = ['motion']
  /** AI-XBUILD-01: 같은 신호를 Max 쪽 포트(데스크톱 7405)로도 — AI가 Max MCP로 지은 받는 물체가 있을 때만 켬 */
  private toMax = false
  setAlsoMax(on: boolean): void { this.toMax = on && this.multi; for (const fn of this.listeners) fn() }
  get alsoMax(): boolean { return this.toMax }
  getChannels = (): readonly SignalChannel[] => this.channelList
  /** 보낼 채널 고르기(하나 이상). 보내는 중이면 다음 틱부터. */
  setChannels(list: readonly SignalChannel[]): void {
    const next = SIGNAL_ORDER.filter((c) => list.includes(c) && (c === 'motion' || this.multi))
    if (!next.length) return
    this.channelList = next
    for (const fn of this.listeners) fn()
  }
  /**
   * 여러 신호 중 고른 채널만 보낸다. 고른 것이 3D 물체 움직임 하나면 예전 길(streamMotion) 그대로.
   * 고른 채널 값이 모두 없으면 보내지 않는다.
   */
  offerSignals(sig: Signals): boolean {
    if (this.channelList.length === 1 && this.channelList[0] === 'motion') return this.offer(sig.motion)
    const s = this.status
    if (s.state !== 'sending' || !this.sink?.streamSignals) return false
    const t = this.now()
    if (this.inflight || t - this.lastSentAt < 900 / MOTION_STREAM_HZ) return false
    const values: Partial<Record<SignalChannel, number>> = {}
    let capped = false
    for (const c of this.channelList) {
      const v = sig[c]
      if (v === null || !Number.isFinite(v)) continue
      const max = SIGNAL_CHANNELS[c].max
      if (v > max) capped = true
      values[c] = Math.round(Math.min(max, Math.max(0, v)) * 10000) / 10000
    }
    if (!Object.keys(values).length) return false
    this.lastSentAt = t
    this.inflight = true
    const gen = this.generation, shown = values.motion ?? Object.values(values)[0]!
    if (this.toMax) void this.sink.streamSignals({ target: 'max', values }).catch(() => undefined) // 보내고 끝(받았는지는 모름 — TD 쪽 상태만 셈)
    this.sink.streamSignals({ target: 'touchdesigner', values }).then(() => {
      if (gen !== this.generation) return
      this.inflight = false
      const cur = this.status
      if (cur.state !== 'sending') return
      this.set({ state: 'sending', sent: cur.sent + 1, last: shown, capped: cur.capped || capped })
    }, (error: unknown) => {
      if (gen !== this.generation) return
      this.inflight = false
      this.generation++
      this.set({ state: 'failed', sent: this.status.sent, error: error instanceof Error ? error.message : '보내지 못했어요.' }, true)
    })
    return true
  }
  get on(): boolean { return this.status.state === 'sending' }

  start(): void {
    if (!this.sink) return
    this.generation++
    this.inflight = false
    this.lastSentAt = -Infinity
    this.set({ state: 'sending', sent: 0, last: null, capped: false }, true)
  }

  stop(): void {
    if (!this.sink) return
    this.generation++
    this.inflight = false
    this.set({ state: 'off', sent: this.status.sent }, true)
  }

  /**
   * 결과 화면이 매 프레임 부른다. factor가 null이면(3D 물체 없음) 보내지 않는다.
   * 보낸 경우 true(시험·확인용).
   */
  offer(factor: number | null): boolean {
    const s = this.status
    if (s.state !== 'sending' || !this.sink || factor === null || !Number.isFinite(factor)) return false
    const t = this.now()
    // 화면 프레임 간격에 맞물려 반올림 오차로 한 프레임씩 밀리면 60fps에서 초당 20번으로 떨어지므로 10% 여유를 둔다.
    if (this.inflight || t - this.lastSentAt < 900 / MOTION_STREAM_HZ) return false
    const value = Math.round(Math.min(MOTION_MAX, Math.max(0, factor)) * 10000) / 10000
    const capped = factor > MOTION_MAX
    this.lastSentAt = t
    this.inflight = true
    const gen = this.generation
    this.sink.streamMotion({ target: 'touchdesigner', value }).then(() => {
      if (gen !== this.generation) return
      this.inflight = false
      const cur = this.status
      if (cur.state !== 'sending') return
      this.set({ state: 'sending', sent: cur.sent + 1, last: value, capped: cur.capped || capped })
    }, (error: unknown) => {
      if (gen !== this.generation) return
      this.inflight = false
      this.generation++
      this.set({ state: 'failed', sent: this.status.sent, error: error instanceof Error ? error.message : '보내지 못했어요.' }, true)
    })
    return true
  }

  private set(next: StreamStatus, force = false): void {
    this.status = next
    const t = this.now()
    if (!force && t - this.lastNotify < STATUS_INTERVAL_MS) return
    this.lastNotify = t
    for (const fn of this.listeners) fn()
  }
}
