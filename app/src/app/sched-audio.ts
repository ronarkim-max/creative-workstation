/**
 * 31번 결정(사용자 11-15 07:34 "31번은 AudioWorklet으로 진행해 … Windows 실기기 확인 전까지는 스위치로 켜고 끌 수 있게 해"):
 * "다음 박/마디에 FM 변조 관계(변조 비 ratio · 변조 지수 index) 바꾸기"를 **오디오 시계의 샘플 번호**로 예약해 그 샘플에서 한 번 바꾼다.
 *
 * 길(스위치가 켜졌고 예약이 그 모양일 때만 — 아니면 지금 길(shadow-apply.scheduleAt, 결과 화면 바퀴)로, 이유와 함께):
 *  1. 지금 문서 복사본에서 준비(ShadowRuntime.prepare — 작품은 그대로) · 다음 박 = 결과 시계의 박 경계(작품 템포)
 *  2. 그 박을 **예약하는 순간의 짝**(결과 시각 ↔ 오디오 샘플)으로 오디오 샘플 번호로 옮겨 고정 — 그 뒤 화면이 버벅여도 목표 샘플은 그대로
 *  3. v1 예약 요청(sched-msg.ts — 보내기 전 검사)을 그 목소리의 처리기(cw-sched-fm)로 → 처리기가 목표 샘플에서 한 번 바꾸고 결과를 보냄(받은 뒤 검사)
 *  4. 적용 결과가 오면 그때 작품에 적용(진짜 기록 · 실행 취소 한 칸 — 준비 뒤 같은 곳이 바뀌었으면 적용하지 않고 소리도 되돌림) · 처리기 값 넘겨주기
 *  늦음 = TIME-01 그대로(처리기가 닿은 샘플로 판단: defer 다음 박 · cancel 원본 · asap 닿은 첫 샘플) · 취소 = 적용 전이면 처리기에서 지움 ·
 *  준비 뒤 사람이 같은 곳을 바꾸면 바로 취소(덮어쓰지 않음) · 소리를 끄거나 장치가 바뀌면(세대가 바뀜) 기다리던 예약은 무효(stale-epoch).
 * 정직: 목표 샘플은 "예약 순간의 짝으로 옮긴 박"이다(결과 시계와 오디오 시계는 따로 흐름 — 그 뒤 어긋남은 따라가지 않음).
 *       실제 장치(WASAPI 등)의 출력 지연·xrun은 이 파일이 재지 않음(요청 표 32).
 */
import { beatGrid } from '../model/timeline.ts'
import type { DocumentStore } from '../model/history.ts'
import type { Transaction } from '../model/commands.ts'
import type { Timing } from '../model/types.ts'
import { ShadowRuntime, nextBoundary, type LatePolicy, type Ticket } from '../loop/shadow.ts'
import { checkRequest, checkResult, type ScheduleRequestSchedule, type ScheduleResult } from '../loop/sched-msg.ts'
import type { FmVoice } from './audio-engine.ts'
import { resultClock } from './result-clock.ts'
import { laneTouchAfter } from '../loop/lane-touch.ts'
import type { ApplyWhen } from './shadow-apply.ts'

/** 스위치(기본 꺼짐 — Windows 실기기 확인 전 실험) */
export const SAMPLE_SCHED_KEY = 'cw.sampleSched.v1'
export function readSampleSched(): boolean { try { return globalThis.localStorage?.getItem(SAMPLE_SCHED_KEY) === '1' } catch { return false } }
export function writeSampleSched(on: boolean) { try { globalThis.localStorage?.setItem(SAMPLE_SCHED_KEY, on ? '1' : '0') } catch { /* 저장 못 해도 이번 실행에는 켜짐 */ } }

let engine: FmVoice | null = null
/** App이 한 번 — 소리 엔진을 알려 줌 */
export function setSchedEngine(e: FmVoice | null) { engine = e }
export function schedEngine(): FmVoice | null { return engine }

const runtimes = new WeakMap<DocumentStore, ShadowRuntime>()
// WORLD-LANE-TOUCH(사용자 확정 11-23 08:12): 타임라인이 잡은 값이면 적용하는 순간의 재생 막대 자리에 점(같은 칸) — 없으면 레인이 예약한 값을 덮었음
const runtimeOf = (store: DocumentStore) => { let r = runtimes.get(store); if (!r) { r = new ShadowRuntime(store, undefined, undefined, laneTouchAfter); runtimes.set(store, r) } return r }
let seq = 0

export interface AudioSchedule { ticket: Ticket; request: ScheduleRequestSchedule; text: string; cancel(): void }
type Param = 'modRatio' | 'index'

/** 이 변경을 샘플 정확 길로 할 수 있나 — 아니면 이유(지금 길로 감) */
export function audioEligible(tx: Transaction): { ok: true; nodeId: string; param: Param; value: number } | { ok: false; reason: string } {
  const e = engine
  if (!e || !e.getSampleSched()) return { ok: false, reason: '샘플 정확 스위치가 꺼져 있어요' }
  if (e.state !== 'on') return { ok: false, reason: '소리가 꺼져 있어요(샘플 정확 길은 소리가 켜졌을 때만)' }
  if (!e.schedOn()) return { ok: false, reason: `샘플 정확 처리기가 준비되지 않았어요(${e.schedEngine})` }
  if (tx.ops.length !== 1) return { ok: false, reason: '변경이 하나일 때만(값 하나 바꾸기)' }
  const op = tx.ops[0]!
  if (op.type !== 'param.set' || (op.args.paramId !== 'ratio' && op.args.paramId !== 'index')) return { ok: false, reason: 'FM 변조 비(ratio)·변조 지수(index) 바꾸기만' }
  if (!e.getIds().includes(op.args.nodeId)) return { ok: false, reason: '그 소리 노드가 지금 소리를 내지 않아요' }
  return { ok: true, nodeId: op.args.nodeId, param: op.args.paramId === 'ratio' ? 'modRatio' : 'index', value: op.args.base }
}

const STATUS_TEXT: Record<string, string> = {
  cancelled: '예약을 취소했어요(원본 그대로)', 'late-cancelled': '늦게 닿아 취소했어요(원본 그대로)', duplicate: '같은 예약이 이미 있어요(한 번만)',
  'stale-epoch': '소리 장치가 바뀌어 예약이 뜻을 잃었어요(취소 — 원본 그대로)', 'stale-graph': '작품 판이 바뀌어 취소했어요(원본 그대로)', rejected: '처리기가 거절했어요(원본 그대로)',
}

/**
 * 예약. 실패하면 이유(부른 쪽이 지금 길로 가거나 알림). onDone은 한 번만 — 적용·취소·충돌·무효 어느 쪽이든.
 * 알림 글에 목표·실제 샘플을 적는다(지금 길의 "목표 x초 · 실제 y초"에 대응).
 */
export function scheduleOnAudio(store: DocumentStore, tx: Transaction, when: ApplyWhen, timing: Timing, late: LatePolicy,
  onDone: (t: Ticket, text: string, result: ScheduleResult | null) => void): { ok: true; schedule: AudioSchedule } | { ok: false; reason: string } {
  const el = audioEligible(tx)
  if (!el.ok) return el
  const e = engine!, rNow = resultClock.now, aNow = e.schedFrame(), sr = e.sampleRate()
  if (rNow === null) return { ok: false, reason: '결과 화면이 돌고 있을 때만 박자에 맞춰 적용할 수 있어요' }
  if (aNow === null || !sr) return { ok: false, reason: '소리 시계를 읽지 못했어요' }
  if (!timing.on) return { ok: false, reason: '작품의 박자가 꺼져 있어요(장면 막대에서 켜기)' }
  const { every, offset } = beatGrid(timing, when === 'bar' ? 'bar' : 'beat', rNow, store.getCommittedState().document.timeline?.tempo) // 작품 시간축 템포 지도(CW-302 S2)
  const rt = runtimeOf(store), t = rt.prepare(tx, { requested: rNow, ready: rNow })
  if (t.state === 'failed') return { ok: false, reason: t.problem ?? '준비하지 못했어요(작품 그대로)' }
  rt.arm(t.id, { kind: 'review' }, rNow, late) // 적용은 처리기의 결과가 올 때 approve로(결과 바퀴가 적용하지 않음)
  const targetR = nextBoundary(rNow, every, offset)
  const targetFrame = aNow + Math.max(0, Math.round((targetR - rNow) * sr)), boundaryFrames = Math.max(1, Math.round(every * sr))
  const epoch = e.clockEpoch
  const request: ScheduleRequestSchedule = { v: 1, kind: 'schedule', requestId: `aud-${++seq}`, graphVersion: t.baseRevision, clockEpoch: epoch, targetFrame, nodeId: el.nodeId, change: { param: el.param, value: el.value }, late, boundaryFrames }
  const bad = checkRequest(request)
  if (!bad.ok) { rt.cancel(t.id); return { ok: false, reason: `예약 요청이 v1 규칙에 맞지 않아요(${bad.reason})` } }
  t.times.target = { clock: 'result', value: targetR, epoch: 0 }
  // 단계(Codex 6차): waiting(처리기 결과 기다림) → done · cancelling(취소를 보냄 — 처리기가 그 전에 이미 바꿨으면 되돌림) · releasing(되돌리기를 보냄 — 처리기 확인을 기다림)
  let phase: 'waiting' | 'cancelling' | 'releasing' | 'done' = 'waiting', committing = false // committing: 우리 적용이 일으킨 문서 변경을 "그사이 같은 곳이 바뀜"으로 보지 않게(시험이 찾음)
  let why = '', timer: ReturnType<typeof setTimeout> | null = null
  const cancelMsg = { v: 1, kind: 'cancel', requestId: request.requestId, graphVersion: request.graphVersion, clockEpoch: epoch }
  /** 화면에 알리고 끝냄. guard = 처리기 답을 못 받은 채 끝낼 때 — 뒤늦게 "적용"이 오면 작품에 넣지 않고 소리만 되돌림(세대가 바뀌면 그만 들음) */
  const finish = (text: string, result: ScheduleResult | null, guard = false) => {
    if (phase === 'done') return
    phase = 'done'; if (timer) clearTimeout(timer); offEngine(); offStore()
    if (guard) { const offLate = e.onSched((nodeId, m) => { const x = m as { requestId?: unknown; status?: unknown }; if (nodeId !== el.nodeId || x.requestId !== request.requestId) return; if (x.status === 'applied' || x.status === 'deferred-applied') e.schedRelease(el.nodeId, request.requestId); if (x.status) offLate() }); const offEp = e.subscribe(() => { if (e.clockEpoch !== epoch) { offLate(); offEp() } }) }
    offMsg(); onDone(t, text, result)
  }
  const where = (r: ScheduleResult) => `오디오 샘플 ${r.actualFrame}${r.actualFrame === r.targetFrame ? '(= 목표)' : `(목표 ${r.targetFrame} · +${(r.actualFrame! - r.targetFrame)}샘플 = ${(((r.actualFrame! - r.targetFrame)) / sr * 1000).toFixed(1)}ms)`}`
  /** 소리를 작품의 지금 값으로 되돌림 — 처리기가 놓았다고 답해야 완료(주인이 아니면 "다른 예약이 이미 덮어씀") */
  const release = (text: string, r: ScheduleResult | null) => {
    phase = 'releasing'; why = text
    if (!e.schedRelease(el.nodeId, request.requestId)) return finish(`${text} — 처리기가 없어 소리를 확인하지 못했어요`, r)
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => finish(`${why} — 처리기 답이 없어 소리를 되돌렸는지 확인하지 못했어요`, r, true), 3000)
  }
  /** 취소: 처리기에 보내고 답을 기다림 — 그 사이 처리기가 이미 바꿨다는 결과가 오면 작품에 넣지 않고 소리를 되돌림 */
  const startCancel = (text: string, wait = true) => {
    if (phase !== 'waiting') return
    phase = 'cancelling'; why = text; rt.cancel(t.id)
    if (!e.sendSched(el.nodeId, cancelMsg) || !wait) return finish(text, null, true)
    timer = setTimeout(() => finish(`${why} — 처리기 답이 없어 확인하지 못했어요(뒤늦게 적용되면 소리만 되돌림)`, null, true), 3000)
  }
  const offMsg = e.onSched((nodeId, m) => {
    const x = m as { requestId?: unknown; kind?: unknown; released?: unknown }
    if (nodeId !== el.nodeId || x.requestId !== request.requestId) return
    if (x.kind === 'released') { if (phase === 'releasing') finish(x.released ? `${why} — 소리를 작품의 지금 값으로 되돌렸어요(처리기 확인)` : `${why} — 그 값은 다른 예약이 이미 덮어써 이 예약이 되돌릴 것이 없었어요(처리기 확인)`, null); return }
    if (x.kind === 'handoff' || x.kind === 'state') return
    const c = checkResult(m)
    // 받은 결과가 이 요청과 같은 세대·판·목표인지(겉모양 v1 검사 + 뜻 대조)
    const bad = !c.ok ? c.reason : c.value.clockEpoch !== epoch || c.value.graphVersion !== request.graphVersion || c.value.targetFrame !== request.targetFrame ? '세대·판·목표가 요청과 다름' : null
    if (bad || !c.ok) { rt.cancel(t.id); return release(`처리기 결과가 v1 규칙에 맞지 않아 적용하지 않았어요(${bad})`, null) }
    const r = c.value, applied = r.status === 'applied' || r.status === 'deferred-applied'
    if (phase === 'cancelling') {
      if (applied) return release(`소리는 ${where(r)}에 이미 바뀌었지만 ${why} — 작품은 그대로`, r)
      return finish(r.status === 'cancelled' ? `${why}(원본 그대로)` : `${why} — 처리기: ${r.reason ?? r.status}`, r)
    }
    if (phase !== 'waiting') return
    if (applied) {
      committing = true
      const y = rt.approve(t.id, resultClock.now ?? rNow)
      committing = false
      if (y?.state === 'committed') {
        e.schedHandoff(el.nodeId, request.requestId, el.param, el.value)
        return finish(`적용했어요 — ${where(r)}${r.deferred ? ` · ${r.deferred}번 미룬 뒤(늦게 닿음)` : ''}${r.status === 'applied' && r.actualFrame !== r.targetFrame ? ' · 늦게 닿아 가능한 즉시' : ''} · 실행 취소 한 칸`, r)
      }
      return release(`소리는 ${where(r)}에 바뀌었지만 작품에 적용하지 못했어요(${y?.problem ?? y?.state ?? '?'})`, r)
    }
    rt.cancel(t.id)
    finish(`${STATUS_TEXT[r.status] ?? r.status}${r.reason ? ` — ${r.reason}` : ''}`, r)
  })
  // 소리 장치가 바뀌면(세대가 바뀜) 처리기째 사라짐 → 바로 무효 · 스위치를 끄면 목소리째 바뀜 → 바로 취소 · 소리를 끄면 처리기가 멈춰 답을 못 함 → 취소를 보내고 끝냄(뒤늦은 적용은 소리만 되돌림)
  const offEngine = e.subscribe(() => {
    if (phase !== 'waiting' && phase !== 'cancelling') return
    if (e.clockEpoch !== epoch) { rt.cancel(t.id); return finish(`${STATUS_TEXT['stale-epoch']} — stale-epoch: 세대 ${epoch} → ${e.clockEpoch}`, null) }
    if (!e.schedOn()) { rt.cancel(t.id); return finish('샘플 정확 스위치를 꺼서 예약을 취소했어요(원본 그대로)', null) }
    if (e.schedFrame() === null && phase === 'waiting') startCancel('소리를 꺼서 예약을 취소했어요', false)
  })
  // 준비 뒤 사람이 같은 곳을 바꾸면 취소(손 조작을 덮어쓰지 않음 — 적용 시 검사와 같은 규칙을 미리)
  const offStore = store.subscribe(() => {
    if (phase !== 'waiting' || committing) return
    const since = store.getChangesSince(t.baseRevision), touched = new Set([...(t.prepared?.readKeys ?? []), ...(t.prepared?.writeKeys ?? [])])
    if (since === null || since.some((k) => touched.has(k))) startCancel('그사이 같은 곳이 바뀌어 예약을 취소했어요 — 손 조작을 덮어쓰지 않음')
  })
  if (!e.sendSched(el.nodeId, request)) { finish('그 소리 노드의 샘플 정확 처리기가 없어요', null); rt.cancel(t.id); return { ok: false, reason: '그 소리 노드의 샘플 정확 처리기가 없어요' } }
  const ms = ((targetFrame - aNow) / sr) * 1000
  return {
    ok: true,
    schedule: {
      ticket: t, request,
      text: `${when === 'bar' ? '다음 마디' : '다음 박'}에 적용 예약 — 오디오 샘플 ${targetFrame}(지금부터 ${ms.toFixed(0)}ms · 세대 ${epoch}) · 샘플 정확(실험)`,
      cancel() { startCancel('예약을 취소했어요') },
    },
  }
}
