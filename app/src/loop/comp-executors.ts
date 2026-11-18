/**
 * CW-302 S1 — 네 영역의 실행기 어댑터(comp-sched.ts 계약). 각자 **이미 있는 실제 길**에 잇는다 — 길은 포트로 받음(화면·장치 없이 시험됨):
 *  - audio-rt: 샘플 정확 예약 v1(sched-msg · 처리기 cw-sched-fm — 31번 결정의 길) — 목표 = 오디오 샘플 번호, 결과 = 처리기가 실행한 샘플(실제)
 *  - gpu-video-3d: 결과 화면 바퀴(result-clock — 그림이 그려지는 바퀴) — 목표 이후 첫 바퀴에 값을 적용, 실제 = 그 바퀴 시각(실제, 바퀴 간격 오차)
 *  - event-control: 조절 그래프(control-graph controlAt — 30Hz 조절 틱) — 같은 모양, 조절 틱에서
 *  - sensor-external: TouchDesigner(tdSet 다리) — 보낸 뒤 확인까지의 왕복(RTT)으로 TD 실행 시각을 추정(±RTT/2) — TD가 자기 시계를 알려 주지 않으므로 '실제'라 하지 않음.
 *    확인이 안 오면 unknown-outcome, 왕복 짝이 없거나 낡았으면 '정확도 모름' 표시하고 계속(사용자 결정).
 * 제품 실행에 Mock 대체 없음 — 길이 없으면 waiting/stopped로 거절(가짜 값 없음).
 */
import { checkRequest, checkResult, type ScheduleRequestSchedule, type ScheduleResult, type SchedLate } from './sched-msg.ts'
import type { Capability, ExecState, Executor, InitResult, Observation, Ticket, TicketStatus } from './comp-sched.ts'

type Sink = (t: Ticket, next: TicketStatus, patch?: Partial<Ticket>) => void

// ------------------------------------------------------------------ 앱 소리(샘플 정확)
export interface AudioPort {
  /** 처리기가 준비됐나(스위치·소리 켜짐·처리기) — 아니면 이유 */
  ready(): { ok: true } | { ok: false; reason: string }
  sampleRate(): number | null
  /** 지금 오디오 샘플 번호와 같은 순간의 작품 시간(초) — 예약하는 순간의 짝(sched-audio와 같은 방식) */
  pair(): { frame: number; comp: number } | null
  epoch(): number
  nodeIds(): string[]
  post(msg: Record<string, unknown>): boolean
  onResult(f: (m: Record<string, unknown>) => void): () => void
}
const AUDIO_PARAM: Record<string, 'modRatio' | 'index'> = { ratio: 'modRatio', modRatio: 'modRatio', index: 'index' }

export class AudioSchedExecutor implements Executor {
  readonly domain = 'audio-rt' as const
  readonly capability: Capability = { schedule: 'sample', cancellable: true, reportsActualTime: 'exact', rtSafe: true, gpuCompletion: false, hotReload: 'swap' }
  readonly time = { unit: 'samples' as const, clock: 'audio' }
  readonly effects = ['sound'] as const
  readonly cost = { basis: 'unknown' as const }
  readonly recover = 'restart' as const
  readonly kinds = ['audio']
  late: SchedLate = 'asap'
  private pending = new Map<string, { t: Ticket; sink: Sink; req: ScheduleRequestSchedule; on: number }>()
  private why = new Map<string, TicketStatus>()
  /** 다시 맞춘 예약: 옛 처리기 id → 새 id(옛 것의 cancelled 결과는 버림 — 옛 것이 먼저 실행됐으면 그 결과를 쓰고 새 것을 취소) */
  private moved = new Map<string, string>()
  private ignore = new Set<string>()
  private rseq = 0
  private off: (() => void) | null = null
  private graph = 0
  readonly id: string
  private readonly port: AudioPort
  constructor(id: string, port: AudioPort) { this.id = id; this.port = port }
  init(): InitResult { if (!this.off) this.off = this.port.onResult((m) => this.result(m)); const r = this.port.ready(); return r.ok ? { ok: true, state: 'ready' } : { ok: false, state: 'waiting', reason: r.reason } }
  state(): ExecState { return this.off ? (this.port.ready().ok ? 'ready' : 'waiting') : 'stopped' }
  read(): Observation { const p = this.port.pair(); return { values: {}, at: p ? { seconds: p.comp, epoch: 0 } : null, basis: p ? 'actual' : 'unknown' } }
  live() { return this.pending.size + (this.off ? 1 : 0) }
  write(t: Ticket, sink: Sink) {
    const r = this.port.ready(), sr = this.port.sampleRate(), pr = this.port.pair(), param = AUDIO_PARAM[t.change.param]
    if (!r.ok) return sink(t, 'rejected', { reason: `앱 소리 기다리는 중: ${r.reason}` })
    if (!sr || !pr) return sink(t, 'rejected', { reason: '소리 시계를 읽지 못했어요' })
    if (!param) return sink(t, 'rejected', { reason: `미지원: 앱 소리 예약은 변조 비·변조 지수만(${t.change.param})` })
    if (!this.port.nodeIds().includes(t.change.nodeId)) return sink(t, 'rejected', { reason: '그 소리 노드가 지금 소리를 내지 않아요' })
    const targetFrame = pr.frame + Math.max(0, Math.round((t.target.seconds - pr.comp) * sr))
    const req: ScheduleRequestSchedule = { v: 1, kind: 'schedule', requestId: t.requestId.slice(0, 64), graphVersion: Math.max(this.graph, t.graphVersion), clockEpoch: this.port.epoch(), targetFrame, nodeId: t.change.nodeId, change: { param, value: t.change.value }, late: this.late }
    const c = checkRequest(req)
    if (!c.ok) return sink(t, 'rejected', { reason: `v1 예약 규칙에 맞지 않아요(${c.reason})` })
    if (!this.port.post(req as unknown as Record<string, unknown>)) return sink(t, 'rejected', { reason: '처리기에 보내지 못했어요' })
    sink(t, 'accepted'); sink(t, 'scheduled', { targetNative: { unit: 'samples', value: targetFrame } })
    this.pending.set(req.requestId, { t, sink, req, on: pr.comp - pr.frame / sr })
  }
  private result(m: Record<string, unknown>) {
    if (m.kind) return // released·state 같은 다른 알림
    const c = checkResult(m); if (!c.ok) return
    const r: ScheduleResult = c.value
    if (this.ignore.delete(r.requestId)) return
    const nk = this.moved.get(r.requestId)
    if (nk !== undefined) {
      this.moved.delete(r.requestId)
      if (r.status !== 'applied' && r.status !== 'deferred-applied') { this.pending.delete(r.requestId); return } // 옛 것이 취소됨 — 새 것을 기다림
      this.pending.delete(nk); this.ignore.add(nk); this.post({ v: 1, kind: 'cancel', requestId: nk, graphVersion: this.graph, clockEpoch: this.port.epoch() }) // 옛 시각에 먼저 실행됨 — 그 결과를 씀
    }
    const p = this.pending.get(r.requestId); if (!p) return
    this.pending.delete(r.requestId)
    const sr = this.port.sampleRate() ?? 48000, forced = this.why.get(r.requestId); this.why.delete(r.requestId)
    if (r.status === 'applied' || r.status === 'deferred-applied') {
      const actual = { seconds: p.on + r.actualFrame! / sr, epoch: p.t.target.epoch }
      return p.sink(p.t, r.status, { actual, actualNative: { unit: 'samples', value: r.actualFrame! }, accuracy: { grade: 'actual', errorMs: 0 }, reason: r.reason })
    }
    const map: Partial<Record<string, TicketStatus>> = { cancelled: forced ?? 'cancelled', 'late-cancelled': 'late-cancelled', 'stale-epoch': 'stale-epoch', 'stale-graph': 'stale-graph', duplicate: 'rejected', rejected: 'rejected' }
    p.sink(p.t, map[r.status] ?? 'rejected', { reason: forced === 'stale-graph' ? '그래프 판이 바뀌어 아직 안 실행한 예약을 정리했어요' : r.reason })
  }
  /** 템포가 바뀜 — 새 샘플 번호로 새 요청을 보내고 옛 요청을 취소(처리기 v1에는 옮기기가 없어서) */
  retarget(t: Ticket) {
    const k = this.keyOf(t); if (k === null) return false
    const p = this.pending.get(k)!, sr = this.port.sampleRate(), pr = this.port.pair()
    if (!sr || !pr || !this.port.ready().ok) return false
    const targetFrame = pr.frame + Math.max(0, Math.round((t.target.seconds - pr.comp) * sr))
    const nk = `${t.requestId.slice(0, 56)}~r${(++this.rseq).toString(36)}`.slice(0, 64)
    const req: ScheduleRequestSchedule = { ...p.req, requestId: nk, targetFrame, clockEpoch: this.port.epoch() }
    if (!checkRequest(req).ok || !this.port.post(req as unknown as Record<string, unknown>)) return false
    this.post({ v: 1, kind: 'cancel', requestId: k, graphVersion: this.graph, clockEpoch: this.port.epoch() })
    this.moved.set(k, nk)
    this.pending.set(nk, { t, sink: p.sink, req, on: pr.comp - pr.frame / sr })
    t.targetNative = { unit: 'samples', value: targetFrame }
    return true
  }
  private keyOf(t: Ticket): string | null { for (const [k, p] of this.pending) if (p.t === t && !this.moved.has(k)) return k; return null }
  cancel(t: Ticket) { const k = this.keyOf(t); if (k === null) return false; this.post({ v: 1, kind: 'cancel', requestId: k, graphVersion: this.graph, clockEpoch: this.port.epoch() }); return false /* 결과(cancelled)는 처리기가 알림 */ }
  update(graphVersion: number) {
    this.graph = graphVersion
    this.port.post({ kind: 'graph', graphVersion })
    const n = this.pending.size
    for (const k of this.pending.keys()) { this.why.set(k, 'stale-graph'); this.post({ v: 1, kind: 'cancel', requestId: k, graphVersion, clockEpoch: this.port.epoch() }) }
    return { cleaned: n }
  }
  dispose() { const n = this.live(); for (const k of [...this.pending.keys()]) this.post({ v: 1, kind: 'cancel', requestId: k, graphVersion: this.graph, clockEpoch: this.port.epoch() }); this.pending.clear(); this.off?.(); this.off = null; return { released: n } }
  private post(m: Record<string, unknown>) { this.port.post(m) }
}

// ------------------------------------------------------------------ 바퀴 실행기(앱 그림 · 조절)
export interface TickPort {
  /** 바퀴마다 작품 시간(초)으로 부름 — 결과 화면이 안 돌면 부르지 않음 */
  onTick(f: (compSeconds: number) => void): () => void
  running(): boolean
  /** 값 바꾸기(실제 작품 — 작품 기록·Undo 한 칸). 거절이면 이유 */
  apply(c: { nodeId: string; param: string; value: number }): { ok: true } | { ok: false; reason: string }
  read?(): Record<string, number>
  hasNode(nodeId: string): boolean
}
export class TickExecutor implements Executor {
  readonly capability: Capability
  readonly time = { unit: 'frames' as const, clock: 'result' }
  readonly effects: readonly string[]
  readonly cost = { basis: 'unknown' as const }
  readonly recover = 'wait' as const
  private pending = new Map<string, { t: Ticket; sink: Sink }>()
  private off: (() => void) | null = null
  readonly id: string
  readonly domain: 'gpu-video-3d' | 'event-control'
  readonly kinds: readonly string[]
  private readonly port: TickPort
  constructor(id: string, domain: 'gpu-video-3d' | 'event-control', kinds: readonly string[], port: TickPort) {
    this.id = id; this.domain = domain; this.kinds = kinds; this.port = port
    this.capability = { schedule: domain === 'gpu-video-3d' ? 'frame' : 'tick', cancellable: true, reportsActualTime: 'exact', rtSafe: false, gpuCompletion: false, hotReload: 'swap' }
    this.effects = domain === 'gpu-video-3d' ? ['image'] : ['control']
  }
  init(): InitResult { if (!this.off) this.off = this.port.onTick((s) => this.tick(s)); return this.port.running() ? { ok: true, state: 'ready' } : { ok: false, state: 'waiting', reason: '결과 화면이 돌 때만 바퀴가 가요' } }
  state(): ExecState { return !this.off ? 'stopped' : this.port.running() ? 'ready' : 'waiting' }
  read(): Observation { return { values: this.port.read?.() ?? {}, at: null, basis: this.port.read ? 'actual' : 'unknown' } }
  live() { return this.pending.size + (this.off ? 1 : 0) }
  write(t: Ticket, sink: Sink) {
    if (!this.port.hasNode(t.change.nodeId)) return sink(t, 'rejected', { reason: '그 노드가 작품에 없어요' })
    sink(t, 'accepted'); sink(t, 'scheduled', { targetNative: { unit: 'seconds', value: t.target.seconds } })
    this.pending.set(t.requestId, { t, sink })
  }
  private tick(s: number) {
    for (const [k, p] of [...this.pending]) {
      if (s + 1e-9 < p.t.target.seconds) continue
      this.pending.delete(k)
      const r = this.port.apply(p.t.change)
      if (!r.ok) { p.sink(p.t, 'rejected', { reason: r.reason }); continue }
      p.sink(p.t, 'applied', { actual: { seconds: s, epoch: p.t.target.epoch }, actualNative: { unit: 'seconds', value: s }, accuracy: { grade: 'actual', errorMs: 0 }, reason: s - p.t.target.seconds > 1 / 30 + 1e-9 ? `늦게 닿음: 목표 ${p.t.target.seconds.toFixed(3)}초 → ${s.toFixed(3)}초 바퀴` : null })
    }
  }
  cancel(t: Ticket) { const p = this.pending.get(t.requestId); if (!p) return false; this.pending.delete(t.requestId); return true }
  flush(until: number) { this.tick(until) }
  /** 바퀴가 목표 초를 그때그때 봄 — 새 초만 적으면 됨 */
  retarget(t: Ticket) { if (!this.pending.has(t.requestId)) return false; t.targetNative = { unit: 'seconds', value: t.target.seconds }; return true }
  update() { const n = this.pending.size; for (const p of this.pending.values()) p.sink(p.t, 'stale-graph', { reason: '그래프 판이 바뀌어 아직 안 실행한 예약을 정리했어요' }); this.pending.clear(); return { cleaned: n } }
  dispose() { const n = this.live(); this.pending.clear(); this.off?.(); this.off = null; return { released: n } }
}

// ------------------------------------------------------------------ 외부 앱(TouchDesigner · Blender · Ableton Live · Max)
export type TdSetResult = { status: 'applied' | 'rejected' | 'unknown' | 'not-connected' | 'sent'; detail?: string }
export type ExternalProgram = 'td' | 'blender' | 'live' | 'max'
export interface TdPort {
  connected(): boolean
  onConnection(f: (on: boolean) => void): () => void
  /** 이 노드의 값이 그 앱의 어느 자리인가(외부 묶음) — 없으면 null */
  resolve(nodeId: string, param: string): { path: string; par: string } | null
  set(input: { path: string; par: string; value: number }): Promise<TdSetResult>
  /** 앱 단조 시계(ms) */
  nowMs(): number
  /** 작품 시간(초) ↔ 앱 단조 시계(ms) — 결과 바퀴에서 맞춘 관계. 모르면 null(빼서 지어내지 않음) */
  compToMs(s: number): number | null
  msToComp(ms: number): number | null
  setTimer(ms: number, f: () => void): unknown
  clearTimer(h: unknown): void
  /** Live만: 마지막으로 받은 Live 곡 위치(박)·템포·재생 중·받은 때(앱 ms, CWV1 10번/초). 없으면 null */
  liveBeat?(): { beat: number; bpm: number; playing: boolean; atMs: number } | null
  /** 템포 주인(작품 시간축) — Live 템포 쓰기 막기에 씀 */
  tempoOwner?(): 'app' | 'live'
}
export type ExternalPort = TdPort
/** 왕복 짝이 이보다 오래되면 낡음(유효 기간 — 설계안 11.3) */
export const RTT_VALID_MS = 10_000
export const RTT_KEEP = 16
/** Live 값(CWV1)이 이보다 오래되면 Live 박 환산을 하지 않음 */
export const LIVE_FRESH_MS = 1000
/** Max transport 틱(1박 = 480 — Max 기본 PPQ) */
export const MAX_PPQ = 480

/** 앱마다 다른 것: 이름·자기 시계 단위·정확도의 근거(설계안 6.3 · 11.4) */
export const EXTERNAL_INFO: Record<ExternalProgram, { label: string; clock: string; unit: string; note: string }> = {
  td: { label: 'TouchDesigner', clock: 'external:td', unit: 'app-ms', note: '받는 즉시 적용 — 보낸 뒤 확인 왕복으로 실행 시각 추정(±RTT/2)' },
  blender: { label: 'Blender', clock: 'external:blender-frame', unit: 'blender-frame', note: '프레임 예약은 목표 프레임 번호를 적고 그 시각에 보냄 — Blender 재생 프레임과 맞는지는 확인 왕복 추정' },
  live: { label: 'Ableton Live', clock: 'external:live-beat', unit: 'live-beat', note: 'Live 곡 위치(박, CWV1 10번/초)로 목표를 Live 박으로 환산 — Live 템포에는 쓰지 않음(템포 주인 규칙)' },
  max: { label: 'Max', clock: 'external:max-transport', unit: 'max-ticks', note: '〔미확인 — Max transport 실측 전〕 박 예약은 Max 틱(480/박)으로 적음 · 확인이 안 오면 실행 여부 모름' },
}

/**
 * 외부 앱 실행기 하나(같은 계약·같은 끊김 규칙 — S3). 받는 즉시 적용하는 다리(tdSet·blenderSet·abletonSet·maxSet)라
 * 목표 시각 − 한쪽 지연(RTT/2)에 보냄 · 확인 왕복으로 실행 시각 추정 · 확인이 안 오면 unknown-outcome · 짝이 없거나 낡았으면 정확도 모름.
 * 자기 단위 목표: Blender = 프레임 번호(프레임 예약일 때), Live = Live 박(받은 곡 위치로 환산), Max = transport 틱(박 예약일 때), TD = 앱 ms.
 */
export class ExternalExecutor implements Executor {
  readonly domain = 'sensor-external' as const
  readonly capability: Capability = { schedule: 'on-receive', cancellable: false, reportsActualTime: 'observed', rtSafe: false, gpuCompletion: false, hotReload: 'none' }
  readonly time: { unit: 'seconds'; clock: string }
  readonly effects = ['external-write'] as const
  readonly cost = { basis: 'unknown' as const }
  readonly recover = 'reconnect' as const
  readonly kinds = ['source', 'external']
  /** 최근 왕복(ms)과 잰 때 — 유효 기간·오차 범위 */
  readonly rtt: { ms: number; at: number }[] = []
  private pending = new Map<string, { t: Ticket; sink: Sink; timer: unknown; at: { path: string; par: string } }>()
  private inflight = new Set<string>()
  private offConn: (() => void) | null = null
  onLeaderConnection: ((on: boolean) => void) | null = null
  readonly id: string
  readonly program: ExternalProgram
  private readonly port: ExternalPort
  constructor(id: string, port: ExternalPort, program: ExternalProgram = 'td') { this.id = id; this.port = port; this.program = program; this.time = { unit: 'seconds', clock: EXTERNAL_INFO[program].clock } }
  private get label() { return EXTERNAL_INFO[this.program].label }
  init(): InitResult {
    if (!this.offConn) this.offConn = this.port.onConnection((on) => this.onLeaderConnection?.(on))
    return this.port.connected() ? { ok: true, state: 'ready' } : { ok: false, state: 'waiting', reason: `${this.label} 연결을 기다리는 중` }
  }
  state(): ExecState { return !this.offConn ? 'stopped' : this.port.connected() ? 'ready' : 'waiting' }
  read(): Observation {
    const lb = this.port.liveBeat?.()
    if (lb) { const comp = this.port.msToComp(lb.atMs); return { values: { beat: lb.beat, bpm: lb.bpm, playing: lb.playing ? 1 : 0 }, at: comp === null ? null : { seconds: comp, epoch: 0 }, basis: 'estimated' } }
    return { values: {}, at: null, basis: 'unknown' }
  }
  live() { return this.pending.size + this.inflight.size + (this.offConn ? 1 : 0) }
  /** 지금 쓸 수 있는 한쪽 지연 추정(RTT/2)과 오차 — 짝이 없거나 낡았으면 null */
  oneWay(): { ms: number; errorMs: number } | null {
    const now = this.port.nowMs(), fresh = this.rtt.filter((r) => now - r.at <= RTT_VALID_MS)
    if (fresh.length < 2) return null
    const xs = fresh.map((r) => r.ms).sort((a, b) => a - b), med = xs[Math.floor(xs.length / 2)]!
    const spread = xs[xs.length - 1]! - xs[0]!
    return { ms: med / 2, errorMs: med / 2 + spread / 2 } // 받은 때는 보낸 뒤 0~RTT 사이 — 가운데로 보고 그 반 + 흔들림을 오차로
  }
  /** 자기 단위 목표(Blender 프레임 · Live 박 · Max 틱 · 그 밖은 앱 ms) */
  private native(t: Ticket, targetMs: number | null): { unit: string; value: number } | null {
    if (this.program === 'blender' && t.target.frame !== undefined) return { unit: 'blender-frame', value: t.target.frame }
    if (this.program === 'max' && t.target.beat !== undefined) return { unit: 'max-ticks', value: Math.round(t.target.beat * MAX_PPQ) }
    if (this.program === 'live' && targetMs !== null) { const b = this.liveBeatAt(targetMs); if (b !== null) return { unit: 'live-beat', value: b } }
    return targetMs === null ? null : { unit: 'app-ms', value: targetMs }
  }
  /** 그 앱 ms에 Live가 있을 곡 위치(박) — 재생 중·값이 새것일 때만(아니면 지어내지 않음) */
  private liveBeatAt(ms: number): number | null {
    const lb = this.port.liveBeat?.()
    if (!lb || !lb.playing || this.port.nowMs() - lb.atMs > LIVE_FRESH_MS) return null
    return lb.beat + ((ms - lb.atMs) / 1000) * (lb.bpm / 60)
  }
  write(t: Ticket, sink: Sink) {
    if (!this.port.connected()) return sink(t, 'rejected', { reason: `${this.label} 기다리는 중 — 연결되면 예약할 수 있어요(가짜 값 없음)` })
    const at = this.port.resolve(t.change.nodeId, t.change.param)
    if (!at) return sink(t, 'rejected', { reason: `미지원: 이 노드 값이 ${this.label}의 어느 자리인지 묶여 있지 않아요` })
    if (this.program === 'live' && at.par === 'tempo') return sink(t, 'rejected', { reason: `Live 템포에는 쓰지 않아요(템포 주인 규칙 — Live 자동화 우선${this.port.tempoOwner?.() === 'live' ? ', 지금 템포 주인 = Live: Live에서 바꾸면 작품이 따라감' : ''})` })
    sink(t, 'accepted')
    this.arm(t, sink, at)
  }
  private arm(t: Ticket, sink: Sink | null, at: { path: string; par: string }) {
    const targetMs = this.port.compToMs(t.target.seconds), ow = this.oneWay(), now = this.port.nowMs()
    const sendAt = targetMs === null ? now : targetMs - (ow?.ms ?? 0)
    const native = this.native(t, targetMs)
    const why = targetMs === null ? '작품 시간 ↔ 앱 시계 관계를 몰라 바로 보냄(정확도 모름)' : ow ? null : '왕복 짝이 없거나 낡아 지연을 빼지 못함(정확도 모름)'
    const liveWhy = this.program === 'live' && native?.unit !== 'live-beat' ? 'Live 곡 위치를 몰라(재생 안 함·값 낡음) Live 박으로 환산하지 못함' : null
    const reason = [why, liveWhy].filter(Boolean).join(' · ') || null
    if (sink) sink(t, 'scheduled', { targetNative: native, reason })
    else { t.targetNative = native; t.reason = reason }
    const timer = this.port.setTimer(Math.max(0, sendAt - now), () => this.fire(t.requestId))
    this.pending.set(t.requestId, { t, sink: sink ?? this.pending.get(t.requestId)!.sink, timer, at })
  }
  /** 아직 안 보낸 것만 새 시각으로(보낸 것은 취소 불가) */
  retarget(t: Ticket) {
    const p = this.pending.get(t.requestId); if (!p) return false
    this.port.clearTimer(p.timer)
    this.arm(t, null, p.at)
    return true
  }
  private fire(id: string) {
    const p = this.pending.get(id); if (!p) return
    this.pending.delete(id); this.inflight.add(id)
    const sentMs = this.port.nowMs(), ow = this.oneWay(), at = p.at
    p.t.sent = true
    this.port.set({ path: at.path, par: at.par, value: p.t.change.value }).then((r) => {
      this.inflight.delete(id)
      const ackMs = this.port.nowMs()
      if (r.status === 'applied') {
        const rtt = ackMs - sentMs; this.rtt.push({ ms: rtt, at: ackMs }); if (this.rtt.length > RTT_KEEP) this.rtt.shift()
        const execMs = sentMs + rtt / 2, comp = this.port.msToComp(execMs)
        const accuracy = comp === null ? { grade: 'unknown' as const, why: '작품 시간 ↔ 앱 시계 관계를 몰라요' } : ow ? { grade: 'estimated' as const, errorMs: Math.max(rtt / 2, ow.errorMs) } : { grade: 'estimated' as const, errorMs: rtt / 2 }
        const lb = this.program === 'live' ? this.liveBeatAt(execMs) : null
        const actualNative = lb !== null ? { unit: 'live-beat', value: lb } : p.t.targetNative && p.t.targetNative.unit !== 'app-ms' && comp !== null ? { unit: p.t.targetNative.unit, value: p.t.targetNative.unit === 'blender-frame' ? Math.round(comp * (p.t.target.fps ?? 0)) : p.t.targetNative.value } : { unit: 'app-ms', value: execMs }
        p.sink(p.t, 'applied', { actual: comp === null ? null : { seconds: comp, epoch: p.t.target.epoch }, actualNative, accuracy, reason: r.detail ?? null })
      } else if (r.status === 'rejected') p.sink(p.t, 'rejected', { reason: `${this.label}가 거절: ${r.detail ?? ''}` })
      else p.sink(p.t, 'unknown-outcome', { reason: r.status === 'not-connected' ? '보내는 중 연결이 끊겨 실행됐는지 몰라요' : r.status === 'sent' ? `${this.label}에 보냈지만 실행 확인을 받지 못했어요(실행 여부 모름)` : `${this.label}가 실행했는지 확인을 못 받았어요` })
    }, () => { this.inflight.delete(id); p.sink(p.t, 'unknown-outcome', { reason: '보내기 실패 — 실행됐는지 몰라요' }) })
  }
  cancel(t: Ticket) { const p = this.pending.get(t.requestId); if (!p) return false; this.port.clearTimer(p.timer); this.pending.delete(t.requestId); return true }
  update() { const n = this.pending.size; for (const p of this.pending.values()) { this.port.clearTimer(p.timer); p.sink(p.t, 'stale-graph', { reason: '그래프 판이 바뀌어 아직 안 보낸 예약을 정리했어요' }) } this.pending.clear(); return { cleaned: n } }
  dispose() { const n = this.live(); for (const p of this.pending.values()) this.port.clearTimer(p.timer); this.pending.clear(); this.offConn?.(); this.offConn = null; return { released: n } }
}

/** S1 이름 그대로(TouchDesigner) */
export class TdExecutor extends ExternalExecutor {
  constructor(id: string, port: TdPort) { super(id, port, 'td') }
}
