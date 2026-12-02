/**
 * D7(사용자 승인 2026-12-02 17:26 · 명세 D7): 공통 기록 + **선택적 되돌리기(Selective Revert)**.
 *  - Ctrl+Z(store.undo)는 그대로 = 마지막 확정 변경 취소.
 *  - 선택적 되돌리기 = 과거 트랜잭션(사람·AI·시스템 아무것이나) 하나 이상의 **안전한 역변경을 새 트랜잭션으로** 넣음 → 그것도 Ctrl+Z 한 칸.
 *
 * 어떻게(새 엔진 없음 — 기존 기록의 뜻 있는 명령 ops를 다시 씀):
 *   1) 대상보다 뒤의 확정 변경들 중 대상이 쓴 열쇠(writeKeys)를 다시 쓰거나(overlap) 읽는(depends) 것이 있으면 멈추고 이유·해결 선택지를 돌려줌(강제 없음).
 *      선택지: 'cancel'(그대로) · 'include-later'(그 뒤 변경도 함께 되돌림 — 무엇이 함께 가는지 목록을 먼저 보임).
 *   2) 대상 직전 문서에서 대상만 빼고 뒤 변경의 ops를 차례로 다시 실행 → 결과 문서. 뒤 변경 하나라도 실패하면(열쇠로 못 잡은 의존) 같은 이유로 멈춤.
 *   3) 안전 확인: 같은 길로 **아무것도 빼지 않고** 다시 실행한 결과가 지금 문서와 정확히 같아야 함(아니면 '판정 불가'로 거절 — 지어내지 않음).
 *  immer 역패치를 그대로 지금 문서에 덧대지 않는다: 배열 길이 패치 등이 뒤 변경을 지울 수 있어서(이 파일 시험 'D7 역패치 위험').
 *
 * 기록하지 않는 것(명세 3절): 미채택 후보·재생 사건은 작품 명령이 아니므로 애초에 이 기록에 없다(D7-T05 시험).
 * 범위 밖: 런타임 사건 역재생·외부 앱 네이티브 Undo 직접 조작. 외부 앱 몫은 기존 묶음 거래(TXN-GROUP-01)가 맡고 상태는 groupTxStatus로 같은 말을 씀.
 */
import { executeTransaction, type CommandState } from './commands.ts'
import type { HistoryEntry } from './history.ts'
import { jsonEqual } from './json-equal.ts'
import type { Project } from './types.ts'

export type RevertChoice = 'cancel' | 'include-later'
export interface RevertConflict {
  transactionId: string
  label: string
  origin: string
  /** overlap = 같은 것을 뒤에서 또 바꿈 · depends = 뒤 변경이 대상이 만든 것을 씀 · replay = 다시 실행이 실패 */
  kind: 'overlap' | 'depends' | 'replay'
  keys: readonly string[]
  why: string
}
export type RevertPlan =
  | { ok: true; document: Project; targets: readonly string[]; writeKeys: readonly string[]; readKeys: readonly string[] }
  | { ok: false; code: 'not-found' | 'already-reverted' | 'conflict' | 'replay-mismatch'; why: string; conflicts: readonly RevertConflict[]; choices: readonly RevertChoice[] }

/** 이 기록 칸이 되돌린 대상(선택적 되돌리기 칸만) */
export const revertsOf = (e: HistoryEntry): readonly string[] => (e as HistoryEntry & { reverts?: readonly string[] }).reverts ?? []

const keyText = (k: string) => { try { const a = JSON.parse(k) as unknown[]; return a.join(' ') } catch { return k } }

/**
 * past[from..]를 다시 실행(skip은 뺌). 선택적 되돌리기 칸을 만나면 그 칸의 대상도 빼고 처음부터 다시(그 칸의 뜻 = '대상 없이 다시 실행').
 * 실패하면 그 칸과 이유.
 */
function replay(past: readonly HistoryEntry[], from: number, to: number, skip: ReadonlySet<string>): { ok: true; doc: Project } | { ok: false; at: HistoryEntry; why: string } {
  let st: CommandState = { document: past[from]!.beforeDocument, revision: 0 }
  for (let i = from; i < to; i++) {
    const e = past[i]!
    if (skip.has(e.transactionId)) continue
    const rv = revertsOf(e)
    if (rv.length) {
      const r = replay(past, from, i, new Set([...skip, ...rv]))
      if (!r.ok) return r
      st = { document: r.doc, revision: st.revision + 1 }
      continue
    }
    const r = executeTransaction(st, { id: e.transactionId, label: e.label, origin: e.origin, ops: structuredClone([...e.ops]) })
    if (!r.ok) return { ok: false, at: e, why: r.error.message }
    st = r.state
  }
  return { ok: true, doc: st.document }
}

/** 대상들(transactionId)을 빼고 뒤 변경을 지킨 문서를 계산 — 넣지는 않음(store.revert가 넣음) */
export function planRevert(past: readonly HistoryEntry[], current: Project, targetIds: readonly string[], opts: { includeLater?: boolean } = {}): RevertPlan {
  const no = (code: Exclude<RevertPlan, { ok: true }>['code'], why: string, conflicts: RevertConflict[] = [], choices: RevertChoice[] = ['cancel']): RevertPlan => ({ ok: false, code, why, conflicts, choices })
  if (!targetIds.length) return no('not-found', '되돌릴 변경을 고르지 않았어요')
  const pos = new Map(past.map((e, i) => [e.transactionId, i]))
  const missing = targetIds.filter((id) => !pos.has(id))
  if (missing.length) return no('not-found', `기록에 없는 변경이에요(이미 실행 취소했거나 보존 한도 밖): ${missing.join(', ')}`)
  for (const e of past) { const hit = revertsOf(e).filter((id) => targetIds.includes(id)); if (hit.length) return no('already-reverted', `이미 되돌린 변경이에요(${e.label}) — 그 되돌림을 실행 취소하면 다시 돌아와요`) }
  if (targetIds.some((id) => revertsOf(past[pos.get(id)!]!).length)) return no('not-found', '되돌림 칸 자체는 실행 취소(Ctrl+Z)로 되돌려요')
  // 선택적 되돌리기 칸이 대상보다 앞을 되돌렸으면 다시 실행의 시작은 그 앞까지
  let first = Math.min(...targetIds.map((id) => pos.get(id)!))
  for (let i = first; i < past.length; i++) for (const id of revertsOf(past[i]!)) { const p = pos.get(id); if (p === undefined) return no('replay-mismatch', '뒤의 되돌림이 보존 한도 밖 변경을 가리켜 안전하게 계산할 수 없어요'); first = Math.min(first, p) }

  const targets = new Set(targetIds), touched = new Set<string>(), conflicts: RevertConflict[] = []
  for (let i = first; i < past.length; i++) {
    const e = past[i]!
    if (targets.has(e.transactionId)) { e.writeKeys.forEach((k) => touched.add(k)); continue }
    if (revertsOf(e).length) continue
    const over = e.writeKeys.filter((k) => touched.has(k)), dep = e.readKeys.filter((k) => touched.has(k) && !over.includes(k))
    if (!over.length && !dep.length) continue
    if (opts.includeLater) { targets.add(e.transactionId); e.writeKeys.forEach((k) => touched.add(k)); continue }
    conflicts.push({ transactionId: e.transactionId, label: e.label, origin: e.origin, kind: over.length ? 'overlap' : 'depends', keys: [...over, ...dep],
      why: over.length ? `뒤의 '${e.label}'(${e.origin === 'user' ? '사람' : e.origin === 'ai' ? 'AI' : '시스템'})이 같은 것을 또 바꿨어요: ${over.map(keyText).join(', ')}`
        : `뒤의 '${e.label}'이 되돌릴 변경이 만든 것을 써요: ${dep.map(keyText).join(', ')}` })
  }
  if (conflicts.length) return no('conflict', `되돌리면 뒤 변경 ${conflicts.length}개와 부딪혀요 — 그대로 두거나, 그 변경들도 함께 되돌릴 수 있어요`, conflicts, ['cancel', 'include-later'])

  const whole = replay(past, first, past.length, new Set())
  if (!whole.ok || !jsonEqual(whole.doc, current)) return no('replay-mismatch', `기록을 다시 실행해도 지금 작품과 같지 않아 안전한 역변경을 계산할 수 없어요${whole.ok ? '' : `(${whole.at.label}: ${whole.why})`} — 실행 취소(Ctrl+Z)를 쓰세요`)
  const r = replay(past, first, past.length, targets)
  if (!r.ok) {
    const c: RevertConflict = { transactionId: r.at.transactionId, label: r.at.label, origin: r.at.origin, kind: 'replay', keys: [], why: `뒤의 '${r.at.label}'을 대상 없이 다시 하면 안 돼요: ${r.why}` }
    if (opts.includeLater) return planRevert(past, current, [...targets, r.at.transactionId], opts) // 함께 되돌리기를 골랐으면 그 변경도 넣고 다시(유한 — 대상이 늘기만)
    return no('conflict', `되돌리면 뒤 변경과 부딪혀요 — ${c.why}`, [c], ['cancel', 'include-later'])
  }
  const ws = new Set<string>(), rs = new Set<string>()
  for (const id of targets) { const e = past[pos.get(id)!]!; e.writeKeys.forEach((k) => ws.add(k)); e.readKeys.forEach((k) => rs.add(k)) }
  return { ok: true, document: r.doc, targets: [...targets].sort((a, b) => pos.get(a)! - pos.get(b)!), writeKeys: [...ws].sort(), readKeys: [...rs].sort() }
}

/** immer 초안을 목표 모양으로 맞춤(바뀐 곳만 패치가 생기게 — 루트 통째 바꾸기 대신) */
export function reconcile(draft: Record<string, unknown> | unknown[], target: Record<string, unknown> | unknown[]): void {
  if (Array.isArray(draft) && Array.isArray(target)) {
    for (let i = 0; i < target.length; i++) setAt(draft as unknown as Record<string, unknown>, String(i), target[i])
    if (draft.length > target.length) draft.length = target.length
    return
  }
  const d = draft as Record<string, unknown>, t = target as Record<string, unknown>
  for (const k of Object.keys(d)) if (!Object.hasOwn(t, k)) delete d[k]
  for (const k of Object.keys(t)) setAt(d, k, t[k])
}
function setAt(d: Record<string, unknown>, k: string, v: unknown) {
  const cur = d[k]
  if (jsonEqual(cur, v) && (cur === undefined) === (v === undefined)) return
  if (cur && v && typeof cur === 'object' && typeof v === 'object' && Array.isArray(cur) === Array.isArray(v)) { reconcile(cur as Record<string, unknown>, v as Record<string, unknown>); return }
  d[k] = structuredClone(v)
}
