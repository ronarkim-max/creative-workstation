/**
 * CW-402 Shadow 준비 → arm → commit (RT-01 D 승인 DL-068 · TIME-01 D+E 승인 DL-069 · DOMINO-008 사례 A·C).
 *
 * 구조 변경(연결·노드·여러 값을 한꺼번에 — 사람이든 AI든)은 지금 작품을 건드리지 않고 **복사본에서 먼저 준비**한다:
 *   prepare : 지금 문서 + 변경 → 명령 실행(원자적) · 실행 판정 · 저장 가능 검사 · 실행 계획. 실패면 표(ticket)는 'failed', 작품 그대로.
 *   arm     : 언제 적용할지 정함 — 지금 / 다음 경계(예: 4초 반복의 시작, 1/30초 조절 틱) / 작품 위치 몇 초(몇 번째 반복) / 검토 뒤(사람이 누를 때만).
 *   commit  : 결과 화면 바퀴가 그 시각에 닿으면, 준비한 때 이후 **같은 곳을 누가 바꿨는지**(읽은·쓴 키 ∩ 그 뒤 바뀐 키) 검사하고
 *             겹치지 않으면 진짜 기록(store.dispatch, 실행 취소 한 칸)으로 적용. 겹치면 적용하지 않고 'conflict' — 사람 손 조작을 덮어쓰지 않음.
 * 늦음(late) — SHADOW-TICK-01(사용자 2026-11-14 12:06, 요청 표 22번 "코드로"): **준비가 끝난 시각**과 **적용을 처리한 바퀴**를 구분한다.
 *   · 준비가 목표 전에 끝났고 바퀴가 이어서 돌고 있었다면(앞 바퀴와의 간격 ≤ stallGap), 바퀴가 경계를 조금 지나 닿아도 **처음 닿은 그 바퀴에서 한 번** 적용한다.
 *     늦음이 아니다 — 화면이 초당 30장보다 느려 바퀴 간격이 클 뿐. 목표 시각·실제 적용 시각·지연량(lateBy)을 그대로 남긴다(목표에 맞았다고 꾸미지 않음).
 *   · 준비 자체가 목표를 넘겨 끝났거나, 바퀴가 멈췄다가(간격 > stallGap — 창이 가려짐·긴 정지) 목표를 지나서 돌아오면 늦음 →
 *     TIME-01(DL-069 "늦은/불완전 준비 시 원본 유지하고 다음 경계로 연기/취소 등 **명시적** 정책 · 몰래 다음 반복 금지")대로 표의 정책을 따른다:
 *     'defer'(다음 경계로 — 경계가 정해진 경우만, 몇 번 미뤘는지 남김), 'cancel'(적용 안 함, 원본 유지), 'asap'(가능한 즉시 — 명시적으로 고른 때만).
 *   기본은 'defer'(SHADOW-LATE-01, 사용자 2026-11-08 "권장하는 대로": 하려던 변경이 사라지지 않게 다음 순간으로 미룸).
 *   정해진 경계가 없는 'at'·'now'는 미룰 곳이 없어 취소(원본 유지). 특정 순간만 의미 있으면 'cancel'을 직접 고른다.
 *   늦음 허용 폭을 사람이 고르는 설정은 없다(사용자 결정).
 * 기록: 표마다 요청·준비 완료·목표·실제 적용 시각을 **각 시계 이름과 함께** 남긴다(CW-400) — "준비됨 ≠ 적용됨".
 *
 * 정직: 이 앱의 실시간 처리는 브라우저 메인 스레드의 결과 바퀴 + Web Audio 매개변수(이미 GLIDE로 부드럽게)다. "작업 스레드에서 컴파일"과
 * 오디오 callback 안 교체·xrun 측정은 하지 않는다(코드 노드·DSP 컴파일이 생기는 P7 뒤, 실제 장치 측정은 사용자 PC — G3).
 * 적용 단위는 결과 바퀴(약 16ms)이며 샘플 정확 적용이 아니다.
 */
import { executeTransaction, type Op, type Transaction } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { plan, type Plan } from './plan.ts'
import type { Stamp } from './time.ts'

export type ApplyAt =
  | { kind: 'now' }
  /** 결과 시계에서 every초마다 오는 경계(반복 시작·마디·틱). offset = 경계의 위상 */
  | { kind: 'boundary'; every: number; offset?: number }
  /** 결과 시계 at초(한 번). */
  | { kind: 'at'; at: number }
  /** 사람이 적용을 누를 때만 */
  | { kind: 'review' }
export type LatePolicy = 'cancel' | 'defer' | 'asap'

export type TicketState = 'failed' | 'prepared' | 'armed' | 'committed' | 'conflict' | 'cancelled' | 'late-cancelled'
export interface Ticket {
  id: string
  tx: Transaction
  baseRevision: number
  state: TicketState
  /** 준비한 결과(적용 전 미리보기 — 원본 아님) */
  prepared?: { document: Project; plan: Plan; readKeys: readonly string[]; writeKeys: readonly string[]; blocked: number }
  problem?: string
  applyAt?: ApplyAt
  late?: LatePolicy
  /** 목표 결과 시각(arm 때 정해짐; defer면 갱신) */
  target?: number
  /** 시각 기록(시계 이름과 함께): requested · ready(준비 끝) · target(목표) · committed(적용을 처리한 바퀴) · lateBy(= committed − target, 초) · deferred(미룬 횟수) */
  times: { requested?: Stamp; ready?: Stamp; target?: Stamp; committed?: Stamp; lateBy?: number; deferred: number }
  /** 이 표를 마지막으로 본 바퀴의 시각(arm 때 = 그때의 지금) — 바퀴가 이어서 돌았는지(간격) 판단용 */
  seenAt?: number
  conflictKeys?: readonly string[]
}

/** 정해진 경계에서 지금(now) 이후 첫 경계(같으면 지금). */
export const nextBoundary = (now: number, every: number, offset = 0) => offset + Math.ceil((now - offset - 1e-9) / every) * every

export class ShadowRuntime {
  private readonly tickets = new Map<string, Ticket>()
  private seq = 0
  /** 결과 바퀴 한 번(약 16ms) — 이만큼 늦은 것은 늦음이 아니라 같은 바퀴로 본다 */
  readonly frameSlack: number
  /**
   * 바퀴가 "이어서 돌고 있다"고 보는 가장 긴 간격(초). 결과 바퀴는 한 번에 앱 시간을 최대 0.1초만 올리므로(느린 화면에서도) 그보다 넉넉히 —
   * 이보다 긴 간격으로 목표를 지나쳤으면 멈췄다 돌아온 것(늦음 정책). ASSUMPTION(0.25초) — 사람이 고르는 설정 아님.
   */
  readonly stallGap: number
  private readonly store: DocumentStore
  /**
   * 적용하는 **그 순간**에 덧붙일 명령(같은 칸 — 실행 취소 한 번). after = 지금 문서에 이 변경을 넣은 결과.
   * 앱은 WORLD-LANE-TOUCH(사용자 확정 11-23 08:12 '그 자리에 점')를 줌: 타임라인이 잡은 값이면 적용하는 때의 재생 막대 자리에 점 —
   * 준비할 때가 아니라 적용할 때 셈(그사이 바뀐 시간축 위 · 박자 경계의 자리).
   */
  private readonly also: ((after: Project, tx: Transaction) => Op[]) | undefined
  constructor(store: DocumentStore, frameSlack = 1 / 30, stallGap = 0.25, also?: (after: Project, tx: Transaction) => Op[]) { this.store = store; this.frameSlack = frameSlack; this.stallGap = stallGap; this.also = also }

  list(): Ticket[] { return [...this.tickets.values()] }
  get(id: string): Ticket | undefined { return this.tickets.get(id) }

  /** 지금 문서 복사본에서 준비. 작품은 바뀌지 않는다. requested·ready는 결과 시계 기준. */
  prepare(tx: Transaction, at: { requested: number; ready?: number }): Ticket {
    const snap = this.store.getCommittedState()
    const id = `shadow-${++this.seq}`
    const t: Ticket = { id, tx: structuredClone(tx), baseRevision: snap.revision, state: 'failed', times: { requested: { clock: 'result', value: at.requested, epoch: 0 }, deferred: 0 } }
    const r = executeTransaction(snap, tx)
    if (!r.ok) { t.problem = r.error.message; this.tickets.set(id, t); return t }
    const blocked = r.execution.ok ? r.execution.edges.filter((e) => e.status === 'blocked').length : 0
    t.prepared = { document: r.state.document, plan: plan(r.state.document), readKeys: r.entry.readKeys, writeKeys: r.entry.writeKeys, blocked }
    t.state = 'prepared'
    t.times.ready = { clock: 'result', value: at.ready ?? at.requested, epoch: 0 }
    this.tickets.set(id, t)
    return t
  }

  /** 언제 적용할지. 'review'는 approve()로만. now = 지금 결과 시각. */
  arm(id: string, when: ApplyAt, now: number, late: LatePolicy = 'defer'): Ticket | undefined {
    const t = this.tickets.get(id)
    if (!t || t.state !== 'prepared') return t
    t.applyAt = when; t.late = late; t.state = 'armed'
    t.target = when.kind === 'now' ? now : when.kind === 'at' ? when.at : when.kind === 'boundary' ? nextBoundary(now, when.every, when.offset) : undefined
    if (t.target !== undefined) t.times.target = { clock: 'result', value: t.target, epoch: 0 }
    t.seenAt = now
    // 준비가 목표보다 늦게 끝났다면(이미 지난 목표) 늦음 규칙 — 미룰 경계는 준비가 끝난 시각 뒤의 것
    if (t.target !== undefined && t.times.ready && t.times.ready.value > t.target + this.frameSlack) this.onLate(t, Math.max(now, t.times.ready.value))
    return t
  }

  cancel(id: string): void { const t = this.tickets.get(id); if (t && (t.state === 'armed' || t.state === 'prepared' || t.state === 'conflict')) t.state = 'cancelled' }

  /** 검토 뒤 적용(사람이 누름): 지금 바로 commit 시도. */
  approve(id: string, now: number): Ticket | undefined {
    const t = this.tickets.get(id)
    if (!t || t.state !== 'armed' || t.applyAt?.kind !== 'review') return t
    this.commit(t, now)
    return t
  }

  /** 결과 바퀴마다. 목표에 닿은 표를 commit. 반환 = 이번 바퀴에 상태가 바뀐 표. */
  tick(now: number): Ticket[] {
    const changed: Ticket[] = []
    for (const t of this.tickets.values()) {
      if (t.state !== 'armed' || t.target === undefined) continue
      const gap = now - (t.seenAt ?? now); t.seenAt = now
      if (now + 1e-9 < t.target) continue
      // 목표를 지남. 바퀴가 이어서 돌다 닿은 것이면(간격이 작음) 조금 지났어도 이 바퀴가 "처음 처리할 수 있는 바퀴" — 한 번 적용(지연량 기록).
      // 멈췄다 돌아와 지나친 것이면(간격이 큼) 늦음 정책(TIME-01: 명시적 — 미룸/취소/즉시).
      if (now > t.target + this.frameSlack && gap > this.stallGap) { this.onLate(t, now); if (t.state !== 'armed') { changed.push(t); continue } if (now + 1e-9 < t.target!) continue }
      this.commit(t, now); changed.push(t)
    }
    return changed
  }

  private onLate(t: Ticket, now: number): void {
    if (t.late === 'asap') { t.target = now; t.times.target = { clock: 'result', value: now, epoch: 0 }; return }
    if (t.late === 'defer' && t.applyAt?.kind === 'boundary') {
      t.target = nextBoundary(now, t.applyAt.every, t.applyAt.offset); t.times.target = { clock: 'result', value: t.target, epoch: 0 }; t.times.deferred++
      return
    }
    t.state = 'late-cancelled' // 'at'·'now'에 defer는 갈 곳이 없음 → 취소(원본 유지)
  }

  private commit(t: Ticket, now: number): void {
    const since = this.store.getChangesSince(t.baseRevision)
    if (since === null) { t.state = 'conflict'; t.problem = '준비한 뒤 기록이 너무 많이 지나 비교할 수 없어요'; return }
    const touched = new Set([...(t.prepared?.readKeys ?? []), ...(t.prepared?.writeKeys ?? [])])
    const overlap = since.filter((k) => touched.has(k))
    if (overlap.length) { t.state = 'conflict'; t.conflictKeys = overlap; t.problem = '준비한 뒤 같은 곳이 바뀌어(사람 손 조작 등) 적용하지 않았어요'; return }
    // 겹치지 않는 변경은 그 사이 들어온 것 위에 다시 실행(바뀐 문서 기준) — 실패하면 원본 그대로
    let tx = t.tx
    if (this.also) { const ran = executeTransaction(this.store.getCommittedState(), tx), extra = ran.ok ? this.also(ran.state.document, tx) : []; if (extra.length) tx = { ...tx, ops: [...tx.ops, ...extra] } }
    const r = this.store.dispatch(tx)
    if (!r.ok) { t.state = 'conflict'; t.problem = r.error.message; return }
    t.state = 'committed'; t.times.committed = { clock: 'result', value: now, epoch: 0 }
    if (t.target !== undefined) t.times.lateBy = Math.max(0, now - t.target)
  }
}
