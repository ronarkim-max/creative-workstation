/**
 * PD-12 CW-402 Shadow 준비→arm→commit을 **앱에서 실제로** 쓰는 곳(GAP-008 SHADOW-LATE-01: 늦으면 기본 'defer'(다음 경계로) · 취소·가능한 즉시는 직접 고름).
 * 검토 중인 변경(AI 제안 등)을 "다음 박/다음 마디"에 적용하도록 예약한다. 시계 = 결과 화면 바퀴의 결과 시계(result-clock).
 * 적용은 그 문서의 진짜 기록(store.dispatch, 실행 취소 한 칸) — 그사이 사람이 같은 곳을 바꿨으면 적용하지 않고 'conflict'(덮어쓰지 않음).
 * SHADOW-TICK-01(2026-11-14): 준비가 제때 끝났으면 바퀴가 경계를 조금 지나 닿아도 그 바퀴에서 한 번 적용하고 지연량을 알림에 적는다(다음 마디로 밀지 않음).
 * 정직: 적용 단위는 결과 바퀴(약 16ms, 느린 화면에서는 더 큼), 샘플 정확 아님 · 박자는 작품의 앱 안 템포(Ableton Link·MIDI clock 아님).
 */
import type { DocumentStore } from '../model/history.ts'
import type { Transaction } from '../model/commands.ts'
import type { Timing } from '../model/types.ts'
import { ShadowRuntime, type LatePolicy, type Ticket } from '../loop/shadow.ts'
import { resultClock } from './result-clock.ts'

export type ApplyWhen = 'beat' | 'bar'
/** EXP-SAMPLE-SCHED-01(실험 브랜치): 시험이 심어 둔 관찰 함수가 있으면 예약·적용 순간을 알림(결과 시계 값) — 없으면 아무 일 없음 */
const probe = (e: { kind: 'armed' | 'committed' | 'other'; id: string; resultNow: number; target?: number }) => { try { (globalThis as unknown as { __cwExpProbe?: (x: typeof e) => void }).__cwExpProbe?.(e) } catch { /* 관찰은 앱을 막지 않음 */ } }
const runtimes = new WeakMap<DocumentStore, ShadowRuntime>()
const runtimeOf = (store: DocumentStore) => { let r = runtimes.get(store); if (!r) { r = new ShadowRuntime(store); runtimes.set(store, r) } return r }

export const LATE_LABEL: Record<LatePolicy, string> = { defer: '늦으면 다음 경계로(기본)', cancel: '늦으면 취소(원본 유지)', asap: '늦으면 가능한 즉시' }

/** 예약. 결과 시계가 아직 없으면(결과 화면이 안 돎) 거절 — 지어낸 시각에 적용하지 않음 */
export function scheduleAt(store: DocumentStore, tx: Transaction, when: ApplyWhen, timing: Timing, late: LatePolicy,
  onDone: (t: Ticket, text: string) => void): { ok: true; ticket: Ticket; text: string } | { ok: false; reason: string } {
  const now = resultClock.now
  if (now === null) return { ok: false, reason: '결과 화면이 돌고 있을 때만 박자에 맞춰 적용할 수 있어요' }
  if (!timing.on) return { ok: false, reason: '작품의 박자가 꺼져 있어요(장면 막대에서 켜기)' }
  const beat = 60 / timing.bpm, every = when === 'bar' ? beat * timing.beatsPerBar : beat
  const rt = runtimeOf(store)
  const t = rt.prepare(tx, { requested: now, ready: now })
  if (t.state === 'failed') return { ok: false, reason: t.problem ?? '준비하지 못했어요(작품 그대로)' }
  const armed = rt.arm(t.id, { kind: 'boundary', every }, now, late)
  if (!armed) return { ok: false, reason: '예약하지 못했어요' }
  probe({ kind: 'armed', id: t.id, resultNow: now, ...(armed.target !== undefined ? { target: armed.target } : {}) })
  const off = resultClock.on((tt) => {
    for (const x of rt.tick(tt)) {
      if (x.id !== t.id) continue
      off()
      probe({ kind: x.state === 'committed' ? 'committed' : 'other', id: x.id, resultNow: tt })
      const at = (s?: { value: number }) => (s ? `${s.value.toFixed(2)}초` : '?')
      const late = x.times.lateBy ?? 0, moved = x.times.deferred ? ` · ${x.times.deferred}번 미룬 뒤` : ''
      onDone(x, x.state === 'committed' ? `적용했어요 — 목표 ${at(x.times.target)} · 실제 ${at(x.times.committed)}${late >= 0.005 ? `(+${late.toFixed(2)}초 — 화면 바퀴가 그때 닿음)` : ''}${moved} · 실행 취소 한 칸`
        : x.state === 'conflict' ? `적용하지 않았어요 — 그사이 같은 곳이 바뀌었어요(${(x.conflictKeys ?? []).length}곳), 손 조작을 덮어쓰지 않음`
        : x.state === 'late-cancelled' ? '늦어서 취소했어요(원본 그대로)' : `적용하지 않았어요(${x.state})`)
    }
  })
  return { ok: true, ticket: armed, text: `${when === 'bar' ? '다음 마디' : '다음 박'}(${(armed.target ?? now).toFixed(2)}초)에 적용 예약 · ${LATE_LABEL[late]}` }
}
