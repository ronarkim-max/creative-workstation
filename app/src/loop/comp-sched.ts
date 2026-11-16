/**
 * CW-302 S1 — 공통 실행 계약 · 공통 예약(사용자 결정 CW302-C-S1, 11-16: 설계안 `docs/working/CW302_COMMON_SCHEDULE_DESIGN_20261116.md` C안의 첫 단계만).
 *
 * 지금 Composition·지금 시계를 그대로 두고(작품 파일 형식 변화 없음) 네 영역의 실행기를 같은 계약으로 묶는다:
 *  - Executor: init / update(그래프 판 — hot reload) / read / write(작품 시간 예약 → Ticket) / dispose + time·effects·cost·recover + capability
 *  - Ticket 상태 기계(설계안 11.1): requested → accepted | rejected → scheduled → applied | deferred-applied | cancelled | late-cancelled | stale-epoch | stale-graph | unknown-outcome
 *    write는 즉시 accepted/rejected, 결과는 나중(통지). 같은 requestId = duplicate(rejected). 취소는 cancellable일 때만 — 아니면 "이미 보냄".
 *  - 작품 시간(CompTime)을 실행기마다 자기 단위로 바꿈 · 실제 실행 시각을 실제/추정/모름으로 돌려받음
 *  - 허용 오차(사용자 결정): 앱 안 소리끼리 1샘플 · 앱 그림 1프레임(33 ms) · 외부 앱 ±20 ms — 넘거나 확인 못 하면 "정확도 모름" 표시하고 계속(멈추지 않음)
 *  - leader(박자를 이끄는 쪽): 작품마다 고름(기본 app-result — 지금 동작). leader 외부 앱이 끊기면 **작품 시간 멈춤**(이미 보낸 명령은 남김) → 다시 이어지면 지금 작품 시간으로 다시 맞춤(epoch +1)
 *  - 제품 실행에 Mock 대체 없음(EXTERNAL-BASE-01): recover = restart | reconnect | wait | stop. 대기·정지·미지원은 statusLines()로 같은 글.
 * 이 파일은 화면·장치에 기대지 않음(시험됨). 실제 길과 잇는 것은 comp-executors.ts(어댑터)와 app/comp-schedule.ts.
 */
import { Transport } from './time.ts'

export type ExecutorDomain = 'audio-rt' | 'gpu-video-3d' | 'event-control' | 'sensor-external'
export const DOMAINS: readonly ExecutorDomain[] = ['audio-rt', 'gpu-video-3d', 'event-control', 'sensor-external']
export const DOMAIN_LABEL: Record<ExecutorDomain, string> = { 'audio-rt': '앱 소리', 'gpu-video-3d': '그림·영상·3D', 'event-control': '조절', 'sensor-external': '센서·외부 앱' }

/** 실행기마다 선언 — 공통 메서드가 같은 능력이라고 가정하지 않음(Codex 11-16) */
export interface Capability {
  schedule: 'sample' | 'block' | 'frame' | 'tick' | 'on-receive' | 'none'
  cancellable: boolean
  reportsActualTime: 'exact' | 'observed' | 'none'
  rtSafe: boolean
  gpuCompletion: boolean
  hotReload: 'swap' | 'restart' | 'none'
}

/** 작품 시간 — 지금 단계는 결과 시계 초(+ 반복 epoch). 박·프레임 단위 예약은 S2(작품 시간축 저장) 뒤 */
export interface CompTime { seconds: number; epoch: number }

export type TicketStatus = 'requested' | 'accepted' | 'rejected' | 'scheduled' | 'applied' | 'deferred-applied' | 'cancelled' | 'late-cancelled' | 'stale-epoch' | 'stale-graph' | 'unknown-outcome'
export const FINAL: ReadonlySet<TicketStatus> = new Set(['rejected', 'applied', 'deferred-applied', 'cancelled', 'late-cancelled', 'stale-epoch', 'stale-graph', 'unknown-outcome'])
/** 상태 전이 표(설계안 11.1) — 이 밖의 전이는 계약 위반(시험이 전부 확인) */
export const TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]> = {
  requested: ['accepted', 'rejected'],
  accepted: ['scheduled', 'rejected', 'cancelled', 'stale-graph', 'stale-epoch'],
  scheduled: ['applied', 'deferred-applied', 'cancelled', 'late-cancelled', 'stale-epoch', 'stale-graph', 'unknown-outcome', 'rejected' /* 실행 때 거절(바깥 앱이 그 값 칸을 거절 등) */],
  rejected: [], applied: [], 'deferred-applied': [], cancelled: [], 'late-cancelled': [], 'stale-epoch': [], 'stale-graph': [], 'unknown-outcome': [],
}

/** 실제 실행 시각의 근거 — 실제(실행기가 정확히 앎) · 추정(받은 확인 시각 ± 오차) · 모름 */
export type Accuracy = { grade: 'actual'; errorMs: 0 } | { grade: 'estimated'; errorMs: number } | { grade: 'unknown'; why: string }
/** 사용자 결정 허용 오차 */
export const TOLERANCE_MS: Record<ExecutorDomain, number> = { 'audio-rt': 0, 'gpu-video-3d': 1000 / 30, 'event-control': 1000 / 30, 'sensor-external': 20 }
/** 앱 안 소리끼리 1샘플 — 샘플 단위(시각 ms가 아니라 프레임 번호 차이로 봄) */
export const AUDIO_TOLERANCE_SAMPLES = 1

export interface Change { nodeId: string; param: string; value: number }
export interface Ticket {
  requestId: string; executorId: string; domain: ExecutorDomain
  status: TicketStatus; history: TicketStatus[]
  target: CompTime; graphVersion: number
  change: Change
  /** 실행기 자기 단위로 바꾼 목표(샘플·바퀴 초·보낸 앱 시각) — 정직: 무엇으로 바꿨는지 함께 */
  targetNative: { unit: string; value: number } | null
  /** 실행기 자기 단위의 실제 실행 시각(샘플·바퀴 초·확인 받은 앱 시각) */
  actualNative: { unit: string; value: number } | null
  /** 실제로 실행한 작품 시간(모르면 null) */
  actual: CompTime | null
  accuracy: Accuracy | null
  /** 허용 오차 안인가 — 모르면 null("정확도 모름") */
  withinTolerance: boolean | null
  /** 이미 보냄(취소 불가로 바깥에 나감 — epoch·판이 바뀌어도 무효가 아님) */
  sent: boolean
  reason: string | null
}

export type ExecState = 'ready' | 'waiting' | 'stopped' | 'unsupported'
export interface Observation { values: Record<string, number>; at: CompTime | null; basis: 'actual' | 'estimated' | 'unknown' }
export interface InitResult { ok: boolean; state: ExecState; reason?: string }

/**
 * 실행기 계약(원문: init/update/read/write/dispose · time unit · state effect · resource cost · error recovery).
 * write는 그 자리에서 accepted/rejected만 정하고(받기), 실행 결과는 sink(t, 다음 상태)로 나중에 알린다.
 */
export interface Executor {
  readonly id: string
  readonly domain: ExecutorDomain
  readonly capability: Capability
  readonly time: { unit: 'samples' | 'frames' | 'seconds' | 'ticks'; clock: string }
  readonly effects: readonly string[] | null
  readonly cost: { cpu?: number; memMB?: number; basis: 'measured' | 'estimated' | 'unknown' }
  readonly recover: 'restart' | 'reconnect' | 'wait' | 'stop'
  /** 이 실행기가 받는 노드 종류(모르는 종류는 unsupported로 거절) */
  readonly kinds: readonly string[]
  init(): InitResult
  state(): ExecState
  /** 그래프 판 바뀜 — 아직 안 실행한 예약은 stale-graph로 끝내고 이전 판 자원을 정리. 돌려주는 값 = 정리한 자원 수(시험이 셈) */
  update(graphVersion: number): { cleaned: number }
  read(): Observation
  /** 예약 받기 — Ticket을 채워 accepted 또는 rejected(이유). 실행 결과는 sink로 */
  write(t: Ticket, sink: (t: Ticket, next: TicketStatus, patch?: Partial<Ticket>) => void): void
  cancel(t: Ticket): boolean
  dispose(): { released: number }
  /** 살아 있는 자원 수(예약 칸·타이머·구독) — hot reload cleanup 시험 */
  live(): number
}

export type LeaderKind = 'app-result' | 'app-audio' | 'td' | 'free'
export interface Leader { kind: LeaderKind; executorId?: string }

let seq = 0
const rid = () => `cs-${(++seq).toString(36)}`

/** 노드 종류 → 영역(CW-307 타입 규칙과 같은 뜻의 최소판) */
export function domainOfKind(kind: string): ExecutorDomain | null {
  if (kind === 'audio') return 'audio-rt'
  if (kind === 'visual' || kind === 'output') return 'gpu-video-3d'
  if (kind === 'mapper' || kind === 'control') return 'event-control'
  if (kind === 'source' || kind === 'external') return 'sensor-external'
  return null
}

export interface ConnectCheck { ok: boolean; reason?: string }
/**
 * 영역 사이 연결 규칙(원문 증거 "cross-domain connect 음성 시험"): 소리 스트림을 외부 앱 값 칸에 바로 · 단위·레이트 변환 없는 영역 넘기 · 0 지연 고리를 거절.
 * 변환 노드(rate: 'convert')를 사이에 두면 통과.
 */
export function checkCrossDomain(from: { domain: ExecutorDomain; stream: 'audio' | 'control' | 'image' }, to: { domain: ExecutorDomain; accepts: 'audio' | 'control' | 'image' }, via: 'direct' | 'convert', zeroDelayCycle = false): ConnectCheck {
  if (zeroDelayCycle) return { ok: false, reason: '0 지연 고리 — 같은 순간에 서로를 기다려 정할 수 없어요(지연을 넣어 주세요)' }
  if (from.domain === to.domain && from.stream === to.accepts) return { ok: true }
  if (via === 'convert') return { ok: true }
  if (from.stream === 'audio' && to.domain === 'sensor-external') return { ok: false, reason: '소리 스트림(샘플마다)을 외부 앱 값 칸에 바로 잇지 않아요 — 따라가기·평균 같은 변환을 넣어 조절 값으로' }
  if (from.stream !== to.accepts) return { ok: false, reason: `단위·빠르기가 달라요(${from.stream} → ${to.accepts}) — 변환 노드가 필요해요` }
  if (from.domain !== to.domain && from.stream === 'audio') return { ok: false, reason: '소리 스트림을 다른 영역으로 바로 넘기지 않아요 — 변환 노드로' }
  return { ok: true }
}

export interface ScheduleOutcome { requestId: string; tickets: Ticket[] }

/**
 * 한 작품(Composition)의 공통 예약 — 같은 작품 시간을 여러 실행기에 예약하고 Ticket으로 결과를 모음.
 * 작품 시간 = Transport(time.ts)의 위치. leader가 시간을 냄: app-result면 결과 바퀴(advance), td면 TD가 이어진 동안만 감.
 */
export class CompSchedule {
  readonly transport = new Transport(null)
  private readonly execs = new Map<string, Executor>()
  private readonly tickets = new Map<string, Ticket>()
  private readonly byRequest = new Map<string, string[]>()
  private graph = 0
  leader: Leader = { kind: 'app-result' }
  /** leader가 끊겨 멈춘 이유(멈춤 중이면 글) */
  paused: string | null = null
  private readonly listeners = new Set<(t: Ticket) => void>()

  add(e: Executor): InitResult {
    if (this.execs.has(e.id)) return { ok: false, state: 'unsupported', reason: `같은 id의 실행기가 이미 있어요(${e.id})` }
    this.execs.set(e.id, e)
    const w = e as Executor & { onLeaderConnection?: ((on: boolean) => void) | null }
    if ('onLeaderConnection' in w) w.onLeaderConnection = (on) => { if (this.leader.executorId === e.id) this.leaderConnection(on) }
    return e.init()
  }
  executors(): Executor[] { return [...this.execs.values()] }
  executor(id: string) { return this.execs.get(id) }
  on(f: (t: Ticket) => void) { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  get graphVersion() { return this.graph }
  now(): CompTime { return { seconds: this.transport.position, epoch: this.transport.epoch } }

  /** leader 시계 한 걸음(app-result면 결과 바퀴 dt) — 멈춤 중이면 가지 않음 */
  advance(dt: number) { if (!this.paused) this.transport.advance(dt) }

  setLeader(l: Leader): { ok: boolean; reason?: string } {
    if (l.executorId && !this.execs.has(l.executorId)) return { ok: false, reason: `그런 실행기가 없어요(${l.executorId})` }
    this.leader = l; this.transport.seek(this.transport.position) // leader 바꿈 = epoch +1(끊김을 넘어 바꿔 계산하지 않음 — time.ts 규칙)
    return { ok: true }
  }

  /** leader 실행기의 연결이 바뀜 — 외부 leader가 끊기면 작품 시간 멈춤, 다시 이어지면 지금 위치에서 다시 맞춤(epoch +1) */
  leaderConnection(connected: boolean, why = '') {
    if (this.leader.kind !== 'td') return
    if (!connected && !this.paused) { this.paused = `박자를 이끄는 TouchDesigner가 끊겨 작품 시간을 멈췄어요${why ? `(${why})` : ''} — 이미 보낸 명령은 남아 있어요`; this.transport.pause() }
    else if (connected && this.paused) { this.paused = null; this.transport.seek(this.transport.position); this.transport.play() }
  }

  /** 그래프 판 바뀜(hot reload) — 모든 실행기에 알리고 정리한 자원 수를 돌려줌 */
  updateGraph(version: number): { cleaned: number } {
    this.graph = version
    let cleaned = 0
    for (const e of this.execs.values()) cleaned += e.update(version).cleaned
    return { cleaned }
  }

  /**
   * 같은 작품 시간 at에 changes를 예약. 노드 종류로 실행기를 고르고(모르는 종류 = 미지원 거절, 다른 것은 계속), 실행기마다 Ticket 하나.
   * 같은 requestId를 다시 보내면 duplicate로 거절.
   */
  schedule(at: CompTime, changes: { executorId?: string; kind: string; change: Change }[], requestId = rid()): ScheduleOutcome {
    const tickets: Ticket[] = []
    if (this.byRequest.has(requestId)) {
      for (const c of changes) tickets.push(this.fresh(requestId, c.executorId ?? '?', 'event-control', at, c.change, 'rejected', 'duplicate: 같은 requestId가 이미 있어요(한 번만)'))
      return { requestId, tickets }
    }
    const ids: string[] = []
    changes.forEach((c, i) => {
      const sub = changes.length > 1 ? `${requestId}.${i}` : requestId
      const dom = domainOfKind(c.kind)
      const e = c.executorId ? this.execs.get(c.executorId) : [...this.execs.values()].find((x) => x.domain === dom && x.kinds.includes(c.kind))
      if (!dom || !e || !e.kinds.includes(c.kind)) { tickets.push(this.fresh(sub, c.executorId ?? '?', dom ?? 'event-control', at, c.change, 'rejected', `미지원: '${c.kind}' 종류를 받는 실행기가 없어요(조용히 무시하지 않음)`)); return }
      if (at.epoch !== this.transport.epoch) { tickets.push(this.fresh(sub, e.id, e.domain, at, c.change, 'rejected', `stale-epoch: 지금 작품 시간 세대 ${this.transport.epoch} ≠ 예약 세대 ${at.epoch}`)); return }
      const st = e.state()
      if (st === 'unsupported' || st === 'stopped') { tickets.push(this.fresh(sub, e.id, e.domain, at, c.change, 'rejected', `${DOMAIN_LABEL[e.domain]} 실행기가 ${st === 'stopped' ? '멈춰' : '지원 안 돼'} 있어요`)); return }
      const t = this.fresh(sub, e.id, e.domain, at, c.change, 'requested', null)
      this.tickets.set(sub, t); ids.push(sub); tickets.push(t)
      e.write(t, (x, next, patch) => this.move(x, next, patch))
      if (t.status === 'requested') this.move(t, 'rejected', { reason: '실행기가 받기/거절을 정하지 않았어요(계약 위반)' })
    })
    this.byRequest.set(requestId, ids)
    return { requestId, tickets }
  }

  cancel(requestId: string): Ticket[] {
    const out: Ticket[] = []
    for (const id of this.byRequest.get(requestId) ?? []) {
      const t = this.tickets.get(id)!; if (FINAL.has(t.status)) { out.push(t); continue }
      const e = this.execs.get(t.executorId)
      if (!e?.capability.cancellable && t.sent) { t.reason = '이미 보냄 — 이 실행기는 보낸 명령을 취소할 수 없어요'; out.push(t); continue }
      if (e?.cancel(t)) this.move(t, 'cancelled', { reason: '취소했어요' })
      out.push(t)
    }
    return out
  }

  ticket(id: string) { return this.tickets.get(id) }
  all(): Ticket[] { return [...this.tickets.values()] }

  /** 상태 줄(대기·정지·미지원·정확도 모름 — 결과 화면·구조 보기·외부 연결이 같은 글을 씀) */
  statusLines(): string[] {
    const out: string[] = []
    if (this.paused) out.push(this.paused)
    for (const e of this.execs.values()) {
      const st = e.state()
      if (st !== 'ready') out.push(`${DOMAIN_LABEL[e.domain]}(${e.id}): ${st === 'waiting' ? '기다리는 중' : st === 'stopped' ? '멈춤' : '지원 안 됨'} — 가짜 값으로 채우지 않아요`)
    }
    const unknown = this.all().filter((t) => t.status === 'applied' && t.withinTolerance === null).length
    if (unknown) out.push(`정확도 모름 ${unknown}건 — 실행은 계속(실제 실행 시각을 확인하지 못함)`)
    return out
  }

  private fresh(requestId: string, executorId: string, domain: ExecutorDomain, at: CompTime, change: Change, status: TicketStatus, reason: string | null): Ticket {
    return { requestId, executorId, domain, status, history: [status], target: { ...at }, graphVersion: this.graph, change, targetNative: null, actualNative: null, actual: null, accuracy: null, withinTolerance: null, sent: false, reason }
  }

  /** 상태 전이 — 표 밖이면 바꾸지 않고 false(계약 위반은 시험이 잡음) */
  move(t: Ticket, next: TicketStatus, patch?: Partial<Ticket>): boolean {
    if (!TRANSITIONS[t.status].includes(next)) return false
    if (patch) Object.assign(t, patch)
    t.status = next; t.history.push(next)
    if (next === 'applied' || next === 'deferred-applied') t.withinTolerance = judge(t)
    for (const f of [...this.listeners]) f(t)
    return true
  }
}

/** 허용 오차 판정 — 실제면 차이로, 추정이면 오차 범위까지 넣어, 모르면 null */
export function judge(t: Ticket): boolean | null {
  if (!t.actual || !t.accuracy || t.accuracy.grade === 'unknown') return null
  if (t.status === 'deferred-applied') return true // 늦음 정책으로 다음 경계 — 오차가 아니라 사람이 고른 미룸
  if (t.domain === 'audio-rt') { // 앱 안 소리끼리 1샘플 — 샘플 번호로(초로 바꾸면 반올림이 섞임)
    if (!t.targetNative || !t.actualNative || t.targetNative.unit !== 'samples' || t.actualNative.unit !== 'samples') return null
    return Math.abs(t.actualNative.value - t.targetNative.value) <= AUDIO_TOLERANCE_SAMPLES
  }
  const diffMs = Math.abs(t.actual.seconds - t.target.seconds) * 1000 + (t.accuracy.grade === 'estimated' ? t.accuracy.errorMs : 0)
  return diffMs <= TOLERANCE_MS[t.domain] + 1e-9
}
