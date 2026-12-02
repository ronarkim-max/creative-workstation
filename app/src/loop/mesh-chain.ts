/**
 * #119-C(GitHub #119 C절 원문): "시퀀서 트리거 → TD의 제어/계산 → TD의 실제 측정값 → Blender GN 입력 → Blender 측정값 → Max 또는 내장 Pd 파라미터.
 * 핵심은 각 단계에서 실제 적용 및 다음 단계의 실제 입력을 확인하는 것. 경로 끝의 그림이나 소리만으로 가운데 앱까지 확인됐다고 판단하지 않는다."
 * + A절 "사건 ID … 입력 또는 예약 → 호스트 송신 → 외부 앱 수신·적용 → 외부 계산 완료 → 결과 표시를 가능한 구간까지 짝짓는다" ·
 *   "송신, 수신, 실제 적용, 결과 관찰의 증거를 구분한다".
 *
 * 여러 앱을 거치는 그물의 **단계(hop)** = 보내기 노드 하나(프로그램 X의 값) → 그 프로그램을 지나 → 같은 프로그램의 받기 노드(다음 단계의 실제 입력).
 * 받기가 보내기에 이어지는 근거(via): same-value(같은 값을 되읽음) · structure(받은 구조에서 그 OP/상자가 보낸 자리의 아래에 있음) · unknown(구조를 못 받았거나 TD /cw/td처럼 구조에 안 보임 — 그렇게 보임).
 * 구조가 있는데 아래가 아니면 그 받기는 이 단계의 다음 입력이 아님(짝짓지 않음).
 *
 * 사건 추적(ChainTracker — 기존 I119-A 사건 장부 EventLedger·spans·stats를 그대로 씀):
 *  - 받기 값이 바뀌었는데 그 받기로 이어진 보낸 것이 없으면 **새 사건**(입력 — 사람·시퀀서·바깥 앱 스스로).
 *  - 보내기가 보낼 때 그 값에 실제로 쓰인 받기(mesh-eval src)의 사건을 이어받음 = 같은 사건 ID가 다음 앱으로(여러 사건이 합류하면 가장 새 것 + joins).
 *  - 보낸 뒤 그 단계의 받기 값이 바뀌면 '관찰'(same-value이고 보낸 값과 같으면 '되읽기'). 바깥 앱이 사건 ID를 돌려주지 않으므로 **시각 순서로 짝지음**(그렇게 적음).
 *  - 다리 답: applied = 적용 확인(그 시각은 확인이 돌아온 때 — 실제 적용은 그 앞) · sent = 보냄만 · not-connected/refused = 막힘.
 *  - SEEN_MS 안에 다음 입력이 안 바뀌면 '못 봄'(도달 못 했거나 값이 같음 — 둘을 가려 말하지 않음). 막히거나 못 본 단계 뒤는 '도달 못 함'(조용히 넘기지 않음).
 *  - 연속값: 같은 단계의 더 새 보낸 것이 관찰되면 앞의 것은 '덮임'(최신값으로 합쳐짐 — 누락으로 세지 않음).
 * 모든 시각은 앱 단조 시계(ms) 하나 — 바깥 앱 시계를 빼지 않음(그래서 구간 등급은 '실측(앱 시계)'이고, 바깥 앱 안 구간은 나누지 못함).
 */
import type { ExternalBinding, NodeId, Project } from '../model/types.ts'
import type { TdOp, TdStructure } from './td-structure.ts'
import { EventLedger, spans, stats, type Evidence, type Mark, type Span, type Stats } from './latency-events.ts'
import { MESH_NAMES, blendKey, isMeshRead, isMeshWrite, meshDrivenPorts, parseMeasurePort, programOf, upstreamBlendMeasures, upstreamReads, type BlendFeed, type MeshInputs, type MeshProgram } from './mesh.ts'
import { driveId } from './mesh-embed.ts'
import { isBlendNode } from '../model/blend.ts'
const pn = (p: string) => (p in MESH_NAMES ? MESH_NAMES[p as MeshProgram] : p === 'pd' ? '앱 안 Pd' : p)

export type HopVia = 'same-value' | 'structure' | 'unknown'
export interface HopRead { read: NodeId; via: HopVia; why: string }
export interface Hop { write: NodeId; program: MeshProgram; reads: HopRead[]; /** 이 보내기가 거슬러 닿는 받기(앞 단계) */ feeds: NodeId[] }

const keyOf = (b: ExternalBinding) => `${b.program === 'td-par' ? 'td' : b.program}\u0000${b.path}\u0000${'par' in b ? b.par : `chan:${b.chan}`}`
/** to 연산자가 연결(inputs·refs)을 거슬러 from에 닿는가 */
function below(ops: readonly TdOp[], from: string, to: string): boolean {
  const by = new Map(ops.map((o) => [o.path, o])), seen = new Set<string>([to]), q = [to]
  while (q.length) { const at = by.get(q.shift()!); if (!at) continue; for (const x of [...at.inputs, ...at.refs]) { if (x === from) return true; if (!seen.has(x)) { seen.add(x); q.push(x) } } }
  return false
}
const STRUCT: Record<Exclude<MeshProgram, 'pd'>, keyof MeshInputs> = { td: 'td', max: 'max', blender: 'blender', live: 'ableton' } // PD-OUT-01: Pd는 쓰는 길이 없어 같은 프로그램 되읽기 단계가 없음
export function hopVia(w: ExternalBinding, r: ExternalBinding, s: MeshInputs): { via: HopVia; why: string } | null {
  const pw = programOf(w), pr = programOf(r)
  if (pw !== pr || pw === 'pd') return null
  if (keyOf(w) === keyOf(r)) return { via: 'same-value', why: '보낸 그 값을 되읽음' }
  if (r.program === 'td' && r.path === '/cw/td') return { via: 'unknown', why: 'TD가 /cw/td로 보내는 값 — TD 안 계산 길은 구조에서 안 보임' }
  const st = s[STRUCT[pw]] as TdStructure | null | undefined
  if (st && (w.path === r.path || below(st.ops, w.path, r.path))) return { via: 'structure', why: w.path === r.path ? `같은 ${pw === 'td' ? 'OP' : '자리'}(${r.path})` : `받은 구조에서 ${r.path}가 ${w.path} 아래` }
  return st ? null /* 받은 구조에서 아래가 아님 = 이 단계의 다음 입력이 아님 */ : { via: 'unknown', why: '구조를 아직 못 받음 — 이어지는지 모름' }
}
export function meshHops(p: Project, s: MeshInputs): Hop[] {
  const c = p.composition, reads = c.nodeOrder.filter((id) => isMeshRead(c.nodes[id])), driven = meshDrivenPorts(p)
  // MESH-EMBED-01: 앱 안 Blender 잰 값 받기(키 = blendKey) — 그물 어디선가 쓰이는 것만
  const blendReads = new Map<string, BlendFeed>()
  for (const id of c.nodeOrder) if (isMeshWrite(c.nodes[id])) for (const f of upstreamBlendMeasures(p, id)) blendReads.set(blendKey(f), f)
  for (const d of driven) for (const f of d.blends) blendReads.set(blendKey(f), f)
  const hops: Hop[] = c.nodeOrder.filter((id) => isMeshWrite(c.nodes[id])).map((w) => {
    const wb = c.nodes[w]!.external!
    return { write: w, program: programOf(wb), feeds: [...upstreamReads(p, w), ...upstreamBlendMeasures(p, w).map(blendKey)],
      reads: reads.flatMap((r) => { const v = hopVia(wb, c.nodes[r]!.external!, s); return v ? [{ read: r, ...v }] : [] }) }
  })
  // 장면 입력 하나를 모는 단계: 다음 입력 = 같은 장면의 잰 값(사이드카가 그 입력을 넣고 평가한 값). 같은 물체면 구조(그 물체의 GN 수정자 입력 → 그 물체 평가 메시)
  for (const d of driven) {
    const n = c.nodes[d.nodeId], obj = isBlendNode(n) ? n.blend.exposed.find((x) => x.param === d.port)?.ref.object : undefined
    hops.push({ write: driveId(d.nodeId, d.port), program: 'blender', feeds: [...d.reads, ...d.blends.map(blendKey)],
      reads: [...blendReads.entries()].filter(([, f]) => f.nodeId === d.nodeId).map(([k, f]) => {
        const m = parseMeasurePort(f.port)
        return m && m.object === obj ? { read: k, via: 'structure' as const, why: `같은 물체(${obj})의 GN 입력 → 앱 안 Blender가 평가한 그 물체 ${m.measure}` }
          : { read: k, via: 'unknown' as const, why: '같은 장면의 다른 물체 값 — 이 입력이 그 값을 바꾸는지는 장면 구조로 확인 안 함' }
      }) })
  }
  return hops
}

export type StepState = 'scheduled' | 'sent' | 'applied' | 'seen' | 'not-seen' | 'superseded' | 'blocked'
export interface ChainStep {
  key: string; event: string; write: NodeId; program: string; value: number; sentAt: number
  state: StepState; why?: string; traceId?: string
  /** 그 값의 원인(앞 단계 관찰 또는 입력) → 보냄: 앱 안(법칙·게이트·지연) 시간 */
  appMs?: number
  seenBy?: { read: NodeId; at: number; value: number; evidence: 'readback' | 'observed' }
  /** 박에 맞춰 예약(CW-302 공통 시간표) — 같은 박의 보내기는 같은 requestId */
  sched?: { requestId: string; beat?: number; status: string; accuracy?: string; within?: boolean | null }
}
export interface ChainEvent { id: string; gen: string; origin: { kind: 'read' | 'app' | 'beat' | 'side'; node?: NodeId; label: string; at: number }; steps: ChainStep[]; joins: string[]
  /** D4(FC-7): 단계 상한(STEP_MAX)으로 지운 오래된 단계 수(끝난 단계만 지움 — 기다리는 단계는 남김) */ cut?: number }
/** D4: 사건 하나의 단계 상한(고리 사건 하나가 끝없이 자라지 않게 — 지운 수는 cut으로 셈·보임) · 보관 사건 수 */
export const STEP_MAX = 1000
export const EVENT_KEEP = 200
/**
 * D4-T08 짝짓기 등급(관측 사실과 인과 짝짓기를 가름): confirmed = 다리가 적용을 확인함(그 보냄이 그 앱에 적용됨 — 다음 단계 인과는 아님) ·
 * inferred = 다음 입력의 변화와 **시각 순서로** 짝지음(바깥 앱이 사건 ID를 돌려주지 않음 — 추정) · unknown = 그 밖(보냄만·예약·막힘·못 봄).
 */
export type Correlation = 'confirmed' | 'inferred' | 'unknown'
export const correlationOf = (s: ChainStep): Correlation => (s.seenBy ? 'inferred' : s.state === 'applied' ? 'confirmed' : 'unknown')
export const SEEN_MS = 3000
const CAUSE_HIST = 256 // 받기마다 원인 차례(10 Hz 바뀜 25초 — 지연 기록 HISTORY_S 10초보다 김)
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(a))

export class ChainTracker {
  readonly ledger = new EventLedger('shown')
  private evs: ChainEvent[] = []
  private seq = 0
  /** D4-T06: 보관 상한(EVENT_KEEP)으로 지운 사건 수 */
  dropped = 0
  private cause = new Map<NodeId, { event: string; at: number }>()
  /** 받기마다 원인이 바뀐 차례(8차 mesh-delay: 지연된 보내기는 그 값을 읽은 때의 원인을 이어받음 — 지금 원인이 아니라) */
  private causeHist = new Map<NodeId, { event: string; at: number }[]>()
  private setCause(read: NodeId, c: { event: string; at: number }) { this.cause.set(read, c); const a = this.causeHist.get(read) ?? []; a.push(c); if (a.length > CAUSE_HIST) a.splice(0, a.length - CAUSE_HIST); this.causeHist.set(read, a) }
  /** ms(앱 시계) 때 그 받기의 원인 — 그때까지 바뀐 마지막 것(없으면 없음) */
  causeAt(read: NodeId, ms: number): { event: string; at: number } | undefined { const a = this.causeHist.get(read); if (!a) return undefined; for (let i = a.length - 1; i >= 0; i--) if (a[i]!.at <= ms + 1e-3) return a[i]; return undefined }
  private last = new Map<NodeId, number>()
  private labels = new Map<NodeId, string>()
  private lastSent = new Map<NodeId, number>()
  private hops: Hop[] = []
  gen = ''
  superseded = 0
  rests = new Map<NodeId, { why: string; closed: boolean }>()
  /** 지난 바퀴에 본 게이트 열림 */
  gates = new Map<NodeId, boolean>()
  setHops(h: Hop[], gen: string) { this.hops = h; if (gen !== this.gen) { this.gen = gen; this.cause.clear(); this.causeHist.clear(); this.lastSent.clear(); for (const e of this.evs) for (const s of e.steps) if (s.state === 'sent' || s.state === 'applied' || s.state === 'scheduled') { s.state = 'not-seen'; s.why = '작품 그물이 바뀜' } } }
  events(): readonly ChainEvent[] { return this.evs }
  event(id: string) { return this.evs.find((e) => e.id === id) }
  private open(kind: ChainEvent['origin']['kind'], label: string, at: number, node?: NodeId): ChainEvent {
    const e: ChainEvent = { id: `e${(++this.seq).toString(36)}`, gen: this.gen, origin: { kind, label, at, ...(node ? { node } : {}) }, steps: [], joins: [] }
    this.evs.push(e); if (this.evs.length > EVENT_KEEP) { this.dropped += this.evs.length - EVENT_KEEP; this.evs.splice(0, this.evs.length - EVENT_KEEP) }
    return e
  }
  /** 받기 값 하나(받은 그대로 · 없으면 null) */
  observe(read: NodeId, value: number | null, at: number, label = read) {
    if (value === null || !Number.isFinite(value)) return
    const prev = this.last.get(read)
    this.last.set(read, value); this.labels.set(read, label)
    if (prev !== undefined && near(prev, value)) return
    if (prev === undefined) return // 처음 받은 값은 변화가 아님(기준)
    // 이 받기로 이어진 단계의 기다리는 보낸 것(가장 새 것) — same-value면 보낸 값과 같아야 짝
    let best: ChainStep | null = null, via: HopVia | null = null
    for (const h of this.hops) {
      const hr = h.reads.find((x) => x.read === read); if (!hr) continue
      for (const e of this.evs) for (const s of e.steps) {
        if (s.write !== h.write || (s.state !== 'sent' && s.state !== 'applied' && s.state !== 'scheduled') || s.sentAt > at) continue
        if (hr.via === 'same-value' && !near(s.value, value)) continue
        if (!best || s.sentAt > best.sentAt) { best = s; via = hr.via }
      }
    }
    if (!best) { const e = this.open('read', label, at, read); this.setCause(read, { event: e.id, at }); this.ledger.begin({ id: `${e.id}>in`, gen: this.gen, route: 'input' }, { stage: 'input', clock: 'app', ms: at, evidence: 'observed', note: label }); return }
    const ev: Evidence = via === 'same-value' ? 'readback' : 'observed'
    best.state = 'seen'; best.seenBy = { read, at, value, evidence: ev }
    this.ledger.mark(this.gen, best.key, { stage: 'shown', clock: 'app', ms: at, evidence: ev, note: '시각 순서로 짝지음(바깥 앱이 사건 ID를 돌려주지 않음)' })
    for (const e of this.evs) for (const s of e.steps) if (s !== best && s.write === best.write && s.sentAt < best.sentAt && (s.state === 'sent' || s.state === 'applied')) { s.state = 'superseded'; s.why = '더 새 값에 덮임(연속값 — 최신값으로 합쳐짐)'; this.superseded++ }
    this.setCause(read, { event: best.event, at })
  }
  /**
   * 보내기 하나가 값을 보냄(같은 값을 다시 보내는 1초 새로고침은 부르지 않음 — 변화가 없어 관찰할 것도 없음).
   * from = 그 값에 실제로 쓰인 받기들. 박 예약이면 sched. fromAt = 받기마다 그 값을 읽은 앱 시각(ms — 지연된 보내기: 지금 − 지연) → 그때의 원인을 이어받음(8차).
   */
  send(write: NodeId, program: string, value: number, at: number, from: readonly NodeId[], opts: { traceId?: string; sched?: ChainStep['sched']; originLabel?: string; fromAt?: Readonly<Record<NodeId, number>> } = {}): ChainStep {
    const causes = from.map((r) => (opts.fromAt?.[r] !== undefined ? this.causeAt(r, opts.fromAt[r]!) : this.cause.get(r))).filter((x): x is { event: string; at: number } => !!x).sort((a, b) => b.at - a.at)
    let e = causes[0] ? this.event(causes[0].event) : undefined
    if (!e && from.length && !opts.originLabel) { // 받은 값이 있지만 그 값을 바꾼 사건을 못 봄(처음 받은 값 · 그물 시작) — 그 받기에서 시작한 사건으로
      e = this.open('read', `${this.labels.get(from[0]!) ?? from[0]} (처음 받은 값 — 바뀐 때를 못 봄)`, at, from[0])
      for (const r of from) this.setCause(r, { event: e.id, at })
    }
    if (!e) e = this.open(opts.sched ? 'beat' : opts.originLabel ? 'side' : 'app', opts.originLabel ?? (opts.sched ? `박 예약 ${opts.sched.beat ?? ''}` : '앱 계산(받기 없음 — 내장 Blender 잰 값·앱 상태)'), at)
    for (const c of causes.slice(1)) if (c.event !== e.id && !e.joins.includes(c.event)) e.joins.push(c.event)
    const key = `${e.id}>${write}#${e.steps.length}`
    const step: ChainStep = { key, event: e.id, write, program, value, sentAt: at, state: opts.sched ? 'scheduled' : 'sent', ...(causes[0] ? { appMs: at - causes[0].at } : {}), ...(opts.traceId ? { traceId: opts.traceId } : {}), ...(opts.sched ? { sched: opts.sched } : {}) }
    e.steps.push(step)
    if (e.steps.length > STEP_MAX) { // D4-T06: 가장 오래된 끝난 단계부터 지움(기다리는 단계는 남김) — 지운 수를 셈
      const i = e.steps.findIndex((x) => x.state !== 'sent' && x.state !== 'applied' && x.state !== 'scheduled')
      e.steps.splice(i >= 0 ? i : 0, 1); e.cut = (e.cut ?? 0) + 1
    }
    const marks: Mark[] = []
    if (causes[0]) marks.push({ stage: 'input', clock: 'app', ms: causes[0].at, evidence: 'observed', note: '앞 단계 관찰·입력' })
    this.ledger.begin({ id: key, gen: this.gen, route: program }, marks[0] ?? { stage: 'send', clock: 'app', ms: at, evidence: 'sent' })
    if (marks[0]) this.ledger.mark(this.gen, key, { stage: 'send', clock: 'app', ms: at, evidence: 'sent', ...(opts.sched ? { note: '예약 박 시각(실행기는 한쪽 지연만큼 앞에서 보냄)' } : {}) })
    this.lastSent.set(write, value)
    return step
  }
  /** 같은 값의 되보냄인가(관찰할 변화 없음) */
  repeats(write: NodeId, value: number) { const v = this.lastSent.get(write); return v !== undefined && near(v, value) }
  /** 다리 답 */
  result(step: ChainStep, status: string, at: number, detail?: string) {
    if (step.state === 'seen' || step.state === 'superseded') { if (status === 'applied') this.ledger.mark(this.gen, step.key, { stage: 'applied', clock: 'app', ms: at, evidence: 'applied', note: '확인이 돌아온 때(실제 적용은 그 앞)' }); return }
    if (status === 'applied') { step.state = 'applied'; this.ledger.mark(this.gen, step.key, { stage: 'applied', clock: 'app', ms: at, evidence: 'applied', note: '확인이 돌아온 때(실제 적용은 그 앞)' }) }
    else if (status === 'not-connected' || status === 'refused' || status === 'rejected') { step.state = 'blocked'; step.why = detail ?? (status === 'not-connected' ? '안 이어짐' : '거절됨') }
  }
  /** 박 예약 표(Ticket)의 상태가 바뀜 */
  ticket(step: ChainStep, status: string, at: number, accuracy?: string, within?: boolean | null, reason?: string | null) {
    if (step.sched) Object.assign(step.sched, { status, ...(accuracy ? { accuracy } : {}), ...(within !== undefined ? { within } : {}) })
    if (status === 'applied' || status === 'deferred-applied') { if (step.state === 'scheduled') step.sentAt = Math.min(step.sentAt, at); this.result(step, 'applied', at) }
    else if (status === 'unknown-outcome') { if (step.state === 'scheduled') step.state = 'sent'; step.why = reason ?? '보냈지만 실행 확인을 받지 못함' }
    else if (['rejected', 'cancelled', 'late-cancelled', 'stale-epoch', 'stale-graph'].includes(status)) { step.state = 'blocked'; step.why = reason ?? status }
  }
  /** 그물 밖 곁길(예: TD /cw/td → 앱 안 Pd [r 이름]) — 보냄까지만(적용 확인 길 없음) */
  side(read: NodeId | null, program: string, label: string, value: number, at: number, why: string, write: NodeId = `side:${label}`): ChainStep {
    const st = this.send(write, program, value, at, read ? [read] : [], { originLabel: label }) // W2-AI: write = 단계 id(pd-chain pdInWrite — 그 단계의 다음 입력이 있으면 관찰로 짝)
    st.why = why
    return st
  }
  expire(now: number) {
    for (const e of this.evs) for (const s of e.steps) if ((s.state === 'sent' || s.state === 'applied') && now - s.sentAt > SEEN_MS) {
      const h = this.hops.find((x) => x.write === s.write)
      if (!h) continue // 곁길(Pd 등)은 다음 입력이 없음 — '보냄'으로 둠
      s.state = 'not-seen'; s.why = h.reads.length ? `${SEEN_MS / 1000}초 안에 다음 입력(${h.reads.map((r) => r.read).join(', ')})이 안 바뀜 — 도달 못 했거나 값이 같음` : '이 앱에서 되읽는 받기가 없음 — 적용을 다음 입력으로 확인할 수 없음'
    }
    this.ledger.expire(now, SEEN_MS * 2)
  }
  /** 한 단계의 구간(같은 앱 시계 — 실측) */
  spansOf(step: ChainStep): Span[] { const ev = this.ledger.get(this.gen, step.key) ?? this.ledger.list().find((x) => x.id === step.key); return ev ? spans(ev.marks) : [] }
  /** 보내기마다 최근 관찰된 단계의 송신 → 관찰(ms) */
  hopStats(write: NodeId, n = 60): Stats {
    const xs: number[] = []
    for (let i = this.evs.length - 1; i >= 0 && xs.length < n; i--) for (const s of this.evs[i]!.steps) if (s.write === write && s.state === 'seen' && s.seenBy) xs.push(s.seenBy.at - s.sentAt)
    return stats(xs.reverse())
  }
  reset() { this.dropped = 0; this.evs = []; this.cause.clear(); this.causeHist.clear(); this.last.clear(); this.lastSent.clear(); this.superseded = 0; this.rests.clear() }
}

export type RowState = StepState | 'resting' | 'unreached' | 'waiting'
export interface ChainRow { hop: Hop; step?: ChainStep; state: RowState; why: string
  /** D4: 이 사건 안에서 이 보내기를 지난 횟수(0 = 아직 안 지남 — 도달 못 함·기다림·쉼) */ visits: number }
/**
 * 한 사건의 단계 줄: 사건 안 단계(보낸 차례) + 그 사건이 닿았어야 할 다음 단계(앞 단계의 받기에 이어진 보내기)를 '도달 못 함'으로.
 * 앞 단계가 아직 기다리는 중이면 그 뒤는 '기다림'. 쉬는 보내기(게이트 닫힘·값 없음)는 '쉼'과 그 이유.
 */
export function chainRows(t: ChainTracker, ev: ChainEvent, hops: readonly Hop[]): ChainRow[] {
  const rows: ChainRow[] = [], done = new Set<NodeId>()
  const reach = (reads: readonly NodeId[], why: string, waiting: boolean) => {
    for (const h of hops) if (!done.has(h.write) && h.feeds.some((r) => reads.includes(r))) {
      done.add(h.write)
      const rest = t.rests.get(h.write)
      rows.push({ hop: h, state: rest ? 'resting' : waiting ? 'waiting' : 'unreached', why: rest ? rest.why : why, visits: 0 })
      reach(h.reads.map((r) => r.read), `앞 단계(${pn(h.program)})에 이 사건이 닿지 않음`, waiting)
    }
  }
  // D4(FC-7 · MESH_CHAIN_ROWS_FEATURE_MEMO): 보내기마다 그 사건의 **가장 최근 단계**(전에는 첫 단계만 — 고리가 도는 사건은 뒤 바퀴의 관찰·막힘이 안 보였음) + 지난 횟수.
  //   줄 차례는 처음 지난 차례 그대로. 모든 방문은 chainVisits(전체 보기).
  const latest = new Map<NodeId, ChainStep>(), count = new Map<NodeId, number>()
  for (const s of ev.steps) { latest.set(s.write, s); count.set(s.write, (count.get(s.write) ?? 0) + 1) }
  for (const s0 of ev.steps) {
    if (done.has(s0.write)) continue
    done.add(s0.write)
    const s = latest.get(s0.write)!, h = hops.find((x) => x.write === s.write)
    rows.push({ hop: h ?? { write: s.write, program: s.program as MeshProgram, reads: [], feeds: [] }, step: s, state: s.state, why: s.why ?? '', visits: count.get(s.write)! })
  }
  for (const r of [...rows]) {
    const s = r.step; if (!s) continue
    if (s.state === 'seen' && s.seenBy) reach([s.seenBy.read], '', false)
    else if (s.state === 'sent' || s.state === 'applied' || s.state === 'scheduled') reach(r.hop.reads.map((x) => x.read), `앞 단계(${pn(r.hop.program)})의 결과를 아직 못 봄`, true)
    else reach(r.hop.reads.map((x) => x.read), s.state === 'blocked' ? `앞 단계(${pn(r.hop.program)})가 막힘: ${s.why ?? ''}` : `앞 단계(${pn(r.hop.program)})의 결과를 못 봄`, false)
  }
  // 관찰된 단계 뒤인데 아직 그 사건으로 안 보낸 단계(그 다음 바퀴를 기다림 또는 쉼)
  for (const r of rows) if (r.state === 'unreached' && !r.why) r.why = '앞 단계는 관찰됐는데 이 보내기가 아직 이 사건으로 안 보냄'
  if (ev.origin.node) reach([ev.origin.node], '', false)
  return rows
}

/** D4-T01 전체 보기: 사건 안 모든 단계를 보낸 차례대로 — visit = 이 사건에서 그 보내기의 몇 번째 지남(같은 앱 방문을 빠짐없이 · '바퀴' 번호는 매기지 않음: 갈래가 있으면 근거가 없음) */
export interface ChainVisit { step: ChainStep; visit: number; correlation: Correlation }
export function chainVisits(ev: ChainEvent): ChainVisit[] {
  const n = new Map<NodeId, number>()
  return ev.steps.map((s) => { const v = (n.get(s.write) ?? 0) + 1; n.set(s.write, v); return { step: s, visit: v, correlation: correlationOf(s) } })
}
/** D4-T02 요약: 프로그램마다(처음 나온 차례) 최신 단계 · 단계 수 · **모든 방문의** 오류(막힘·못 봄 — 뒤 방문 것도) */
export interface ChainSummary { program: string; steps: number; latest: ChainStep; errors: { state: 'blocked' | 'not-seen'; n: number }[] }
export function chainSummary(ev: ChainEvent): ChainSummary[] {
  const by = new Map<string, ChainSummary>()
  for (const s of ev.steps) {
    let x = by.get(s.program); if (!x) { x = { program: s.program, steps: 0, latest: s, errors: [] }; by.set(s.program, x) }
    x.steps++; x.latest = s
    if (s.state === 'blocked' || s.state === 'not-seen') { const e = x.errors.find((y) => y.state === s.state); if (e) e.n++; else x.errors.push({ state: s.state, n: 1 }) }
  }
  return [...by.values()]
}

