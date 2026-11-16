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
    const r: ScheduleResult = c.value, p = this.pending.get(r.requestId); if (!p) return
    this.pending.delete(r.requestId)
    const sr = this.port.sampleRate() ?? 48000, forced = this.why.get(r.requestId); this.why.delete(r.requestId)
    if (r.status === 'applied' || r.status === 'deferred-applied') {
      const actual = { seconds: p.on + r.actualFrame! / sr, epoch: p.t.target.epoch }
      return p.sink(p.t, r.status, { actual, actualNative: { unit: 'samples', value: r.actualFrame! }, accuracy: { grade: 'actual', errorMs: 0 }, reason: r.reason })
    }
    const map: Partial<Record<string, TicketStatus>> = { cancelled: forced ?? 'cancelled', 'late-cancelled': 'late-cancelled', 'stale-epoch': 'stale-epoch', 'stale-graph': 'stale-graph', duplicate: 'rejected', rejected: 'rejected' }
    p.sink(p.t, map[r.status] ?? 'rejected', { reason: forced === 'stale-graph' ? '그래프 판이 바뀌어 아직 안 실행한 예약을 정리했어요' : r.reason })
  }
  cancel(t: Ticket) { const k = t.requestId.slice(0, 64); if (!this.pending.has(k)) return false; this.post({ v: 1, kind: 'cancel', requestId: k, graphVersion: this.graph, clockEpoch: this.port.epoch() }); return false /* 결과(cancelled)는 처리기가 알림 */ }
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
  update() { const n = this.pending.size; for (const p of this.pending.values()) p.sink(p.t, 'stale-graph', { reason: '그래프 판이 바뀌어 아직 안 실행한 예약을 정리했어요' }); this.pending.clear(); return { cleaned: n } }
  dispose() { const n = this.live(); this.pending.clear(); this.off?.(); this.off = null; return { released: n } }
}

// ------------------------------------------------------------------ TouchDesigner(외부)
export type TdSetResult = { status: 'applied' | 'rejected' | 'unknown' | 'not-connected' | 'sent'; detail?: string }
export interface TdPort {
  connected(): boolean
  onConnection(f: (on: boolean) => void): () => void
  /** 이 노드의 값이 TD의 어느 자리인가(외부 묶음) — 없으면 null */
  resolve(nodeId: string, param: string): { path: string; par: string } | null
  set(input: { path: string; par: string; value: number }): Promise<TdSetResult>
  /** 앱 단조 시계(ms) */
  nowMs(): number
  /** 작품 시간(초) ↔ 앱 단조 시계(ms) — 결과 바퀴에서 맞춘 관계. 모르면 null(빼서 지어내지 않음) */
  compToMs(s: number): number | null
  msToComp(ms: number): number | null
  setTimer(ms: number, f: () => void): unknown
  clearTimer(h: unknown): void
}
/** 왕복 짝이 이보다 오래되면 낡음(유효 기간 — 설계안 11.3) */
export const RTT_VALID_MS = 10_000
export const RTT_KEEP = 16

export class TdExecutor implements Executor {
  readonly domain = 'sensor-external' as const
  readonly capability: Capability = { schedule: 'on-receive', cancellable: false, reportsActualTime: 'observed', rtSafe: false, gpuCompletion: false, hotReload: 'none' }
  readonly time = { unit: 'seconds' as const, clock: 'external:td' }
  readonly effects = ['external-write'] as const
  readonly cost = { basis: 'unknown' as const }
  readonly recover = 'reconnect' as const
  readonly kinds = ['source', 'external']
  /** 최근 왕복(ms)과 잰 때 — 유효 기간·오차 범위 */
  readonly rtt: { ms: number; at: number }[] = []
  private pending = new Map<string, { t: Ticket; sink: Sink; timer: unknown }>()
  private inflight = new Set<string>()
  private offConn: (() => void) | null = null
  onLeaderConnection: ((on: boolean) => void) | null = null
  readonly id: string
  private readonly port: TdPort
  constructor(id: string, port: TdPort) { this.id = id; this.port = port }
  init(): InitResult {
    if (!this.offConn) this.offConn = this.port.onConnection((on) => this.onLeaderConnection?.(on))
    return this.port.connected() ? { ok: true, state: 'ready' } : { ok: false, state: 'waiting', reason: 'TouchDesigner 연결을 기다리는 중' }
  }
  state(): ExecState { return !this.offConn ? 'stopped' : this.port.connected() ? 'ready' : 'waiting' }
  read(): Observation { return { values: {}, at: null, basis: 'unknown' } }
  live() { return this.pending.size + this.inflight.size + (this.offConn ? 1 : 0) }
  /** 지금 쓸 수 있는 한쪽 지연 추정(RTT/2)과 오차 — 짝이 없거나 낡았으면 null */
  oneWay(): { ms: number; errorMs: number } | null {
    const now = this.port.nowMs(), fresh = this.rtt.filter((r) => now - r.at <= RTT_VALID_MS)
    if (fresh.length < 2) return null
    const xs = fresh.map((r) => r.ms).sort((a, b) => a - b), med = xs[Math.floor(xs.length / 2)]!
    const spread = xs[xs.length - 1]! - xs[0]!
    return { ms: med / 2, errorMs: med / 2 + spread / 2 } // TD가 받은 때는 보낸 뒤 0~RTT 사이 — 가운데로 보고 그 반 + 흔들림을 오차로
  }
  write(t: Ticket, sink: Sink) {
    if (!this.port.connected()) return sink(t, 'rejected', { reason: 'TouchDesigner 기다리는 중 — 연결되면 예약할 수 있어요(가짜 값 없음)' })
    const at = this.port.resolve(t.change.nodeId, t.change.param)
    if (!at) return sink(t, 'rejected', { reason: '미지원: 이 노드 값이 TouchDesigner의 어느 자리인지 묶여 있지 않아요' })
    const targetMs = this.port.compToMs(t.target.seconds), ow = this.oneWay()
    sink(t, 'accepted')
    const now = this.port.nowMs()
    const sendAt = targetMs === null ? now : targetMs - (ow?.ms ?? 0)
    sink(t, 'scheduled', { targetNative: targetMs === null ? null : { unit: 'app-ms', value: targetMs }, reason: targetMs === null ? '작품 시간 ↔ 앱 시계 관계를 몰라 바로 보냄(정확도 모름)' : ow ? null : '왕복 짝이 없거나 낡아 지연을 빼지 못함(정확도 모름)' })
    const timer = this.port.setTimer(Math.max(0, sendAt - now), () => this.fire(t.requestId, at))
    this.pending.set(t.requestId, { t, sink, timer })
  }
  private fire(id: string, at: { path: string; par: string }) {
    const p = this.pending.get(id); if (!p) return
    this.pending.delete(id); this.inflight.add(id)
    const sentMs = this.port.nowMs(), ow = this.oneWay()
    p.t.sent = true
    this.port.set({ path: at.path, par: at.par, value: p.t.change.value }).then((r) => {
      this.inflight.delete(id)
      const ackMs = this.port.nowMs()
      if (r.status === 'applied') {
        const rtt = ackMs - sentMs; this.rtt.push({ ms: rtt, at: ackMs }); if (this.rtt.length > RTT_KEEP) this.rtt.shift()
        const execMs = sentMs + rtt / 2, comp = this.port.msToComp(execMs)
        const accuracy = comp === null ? { grade: 'unknown' as const, why: '작품 시간 ↔ 앱 시계 관계를 몰라요' } : ow ? { grade: 'estimated' as const, errorMs: Math.max(rtt / 2, ow.errorMs) } : { grade: 'estimated' as const, errorMs: rtt / 2 }
        p.sink(p.t, 'applied', { actual: comp === null ? null : { seconds: comp, epoch: p.t.target.epoch }, actualNative: { unit: 'app-ms', value: execMs }, accuracy, reason: r.detail ?? null })
      } else if (r.status === 'rejected') p.sink(p.t, 'rejected', { reason: `TouchDesigner가 거절: ${r.detail ?? ''}` })
      else p.sink(p.t, 'unknown-outcome', { reason: r.status === 'not-connected' ? '보내는 중 연결이 끊겨 실행됐는지 몰라요' : 'TouchDesigner가 실행했는지 확인을 못 받았어요' })
    }, () => { this.inflight.delete(id); p.sink(p.t, 'unknown-outcome', { reason: '보내기 실패 — 실행됐는지 몰라요' }) })
  }
  cancel(t: Ticket) { const p = this.pending.get(t.requestId); if (!p) return false; this.port.clearTimer(p.timer); this.pending.delete(t.requestId); return true }
  update() { const n = this.pending.size; for (const p of this.pending.values()) { this.port.clearTimer(p.timer); p.sink(p.t, 'stale-graph', { reason: '그래프 판이 바뀌어 아직 안 보낸 예약을 정리했어요' }) } this.pending.clear(); return { cleaned: n } }
  dispose() { const n = this.live(); for (const p of this.pending.values()) this.port.clearTimer(p.timer); this.pending.clear(); this.offConn?.(); this.offConn = null; return { released: n } }
}
