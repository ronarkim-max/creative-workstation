/**
 * UNDO-GROUP-01(2026-11-25, 사용자 가이드 P0-03 "여러 프로그램에 걸친 편집을 하나의 Undo/Redo로" · "작업 일부가 실패했을 때 앞서 적용된 변경까지 복구"):
 * 묶음 되돌리기 엔진(TXN-GROUP-01 `loop/external-group.ts`)을 화면의 **기존** 실행 취소(Ctrl+Z·실행 취소 단추)에 잇는다. 새 패널·새 화면 없음.
 *
 *  - 한 사람 행동(또는 AI 한 번)이 작품(앱 안 Blender 편집 포함 — 작품 명령) + 외부 앱 값(TD·Max·Blender·Live) 여러 곳을 바꾸면
 *    `runGrouped`가 묶음 하나로 보낸다. 외부 값 걸음 = 기존 PK-18 거래(`externalPort` — CAS·답 기다림), 작품 걸음 = 명령 한 칸.
 *  - 하나라도 거절·그새 바뀜·답 없음이면 앞서 된 걸음을 거꾸로 되돌린다(엔진의 보상). 그때 실행 취소 기록에는 아무것도 남기지 않는다.
 *  - 모두 되면 실행 취소 기록(externalHistory)에 **한 칸**(kind 'group') — Ctrl+Z 한 번 = 묶음 전체를 거꾸로, 다시 실행 한 번 = 다시 차례대로.
 *  - 외부 앱은 "우리가 넣은 값 그대로일 때만" 이전 값으로 보내고, 그 앱이 적용했다고 답한 것만 '되돌림'으로 센다.
 *    답이 없거나 그새 사람이 그 앱에서 바꿨으면 덮지 않고 그 걸음을 이름과 이유로 알린다(엔진 needs-person).
 *  - once: 되돌릴 수 없는 것(이미 나간 소리·보낸 신호 등)은 되돌렸다고 말하지 않고 "되돌리지 않음"으로 따로 적는다.
 *
 * ASSUMPTION(승인 전 — CURRENT_STATE UNDO-GROUP-01):
 *  GROUP-DOC-LAST: 작품 걸음은 외부 걸음이 모두 됐다고 답한 뒤 마지막에 넣는다(실패 때 작품 실행 취소 기록에 빈 칸·떠도는 다시 실행이 안 생기게).
 *  GROUP-PARTIAL-UNDO: 실행 취소가 일부만 됐어도(사람이 그새 바꾼 걸음) 기록은 '되돌린 것'으로 옮긴다 — 남은 걸음은 이름·이유로 알림,
 *    다시 실행은 그 걸음을 빼고(엔진 `redoAny` left). 다시 실행이 실패하면(원래대로 돌아감) 기록은 그대로 — 또 누를 수 있음.
 */
import type { DocumentStore } from '../model/history.ts'
import type { Transaction } from '../model/commands.ts'
import type { Group, GroupStep, Ports, StepPort, StepState } from '../loop/external-group.ts'
import { externalGroups, externalPort } from './external-group.ts'
import { externalHistory, setGroupStepper } from './external-edits.ts'
import { cmBlenderPort } from './cm-blender-port.ts'
import { cmExtPort } from './cm-ext-port.ts'

type Value = number | boolean
type Source = 'td' | 'blender' | 'max' | 'ableton'
const ENGINE = { td: 'td', blender: 'blender', max: 'max', ableton: 'live' } as const
export const APP_NAME: Record<string, string> = { td: 'TouchDesigner', blender: 'Blender', max: 'Max', live: 'Ableton Live', internal: '작품', 'embedded-blender': '앱 안 Blender', 'cm-blender': '앱 안 Blender(Code Mode)', 'cm-ext': 'Max·TD(Code Mode)' }
const IN = 'in', OUT = 'out'

export interface GroupedSet { source: Source; path: string; par: string; before: Value; after: Value; label: string }
export interface GroupedEdit {
  label: string
  /** 외부 앱 값(차례대로) */
  sets: GroupedSet[]
  /** 작품 명령 한 칸(앱 안 Blender 편집도 작품 명령) — 외부 값이 모두 된 뒤 마지막에 */
  doc?: Transaction
  /** 작품 칸을 무엇이라 부를지(앱 안 Blender 편집이면 'embedded-blender') */
  docEngine?: 'internal' | 'embedded-blender'
  /** 되돌릴 수 없는 것(이미 나간 소리 등) — 되돌렸다고 말하지 않음 */
  once?: string[]
  /** CM-03: 값 바꾸기가 아닌 걸음(Code Mode Blender 사본 등 — 엔진 port가 따로) · 외부 값 뒤, 작품 칸 앞 */
  extra?: GroupStep[]
}
export interface GroupedResult { ok: boolean; group: Group; text: string }

/**
 * 작품 명령 한 칸 걸음(where = { entry: 명령 id }). 처음 = 명령 넣기, 되돌리기 = 그 칸이 작품 실행 취소 맨 위일 때만 실행 취소,
 * 다시 = 그 칸이 다시 실행 맨 위일 때만. 다른 작품 변경이 위에 있으면 건드리지 않고 conflict(덮지 않음).
 */
export function docEntryPort(store: () => DocumentStore | null, commands: Map<string, Transaction>): StepPort {
  const where = (h: ReturnType<DocumentStore['getHistory']>, id: string) => (h.past.some((e) => e.transactionId === id) ? IN : h.future.some((e) => e.transactionId === id) ? OUT : undefined)
  return {
    async send(step, forward) {
      const st = store(); if (!st) return { status: 'refused', detail: '작품이 열려 있지 않아요' }
      const id = String(step.where.entry), h = st.getHistory(), at = where(h, id)
      if (forward) {
        if (at === IN) return { status: 'applied', detail: '이미 작품에 있음' }
        if (at === OUT) {
          if (h.future.at(-1)?.transactionId !== id) return { status: 'conflict', detail: '그 뒤 되돌린 작품 변경이 위에 있어 작품 쪽은 다시 하지 않았어요', now: OUT }
          const r = st.redo(); return r.ok ? { status: 'applied', detail: '작품 다시 실행' } : { status: 'refused', detail: r.error.message }
        }
        const cmd = commands.get(id); if (!cmd) return { status: 'refused', detail: '작품 칸을 이 실행 기록에서 찾지 못했어요' }
        const r = st.dispatch(cmd)
        if (r.ok) commands.delete(id)
        return r.ok ? { status: 'applied', detail: '작품에 넣음' } : { status: 'refused', detail: r.error.message }
      }
      if (at !== IN) return at === OUT ? { status: 'applied', detail: '작품 쪽은 이미 되돌려짐' } : { status: 'conflict', detail: '작품 실행 취소 기록에서 그 칸을 찾지 못해 작품 쪽은 손대지 않았어요' }
      if (h.past.at(-1)?.transactionId !== id) return { status: 'conflict', detail: '그 뒤 작품 변경이 위에 있어 작품 쪽은 되돌리지 않았어요', now: IN }
      const r = st.undo(); return r.ok ? { status: 'applied', detail: '작품 실행 취소 한 칸' } : { status: 'refused', detail: r.error.message }
    },
    async observe(step) { const st = store(); return st ? where(st.getHistory(), String(step.where.entry)) : undefined },
  }
}

// 다리 길(거래 id·보낸 시각)을 묶음의 하기·되돌리기·다시 하기가 함께 쓰게 앱에 한 벌 · 작품 칸은 그때의 작품으로
const bridge = () => (globalThis as unknown as { creativeConnections?: Record<string, never> }).creativeConnections
const outside: Ports = {
  td: externalPort('td', () => bridge()?.tdSet), blender: externalPort('blender', () => bridge()?.blenderSet),
  max: externalPort('max', () => bridge()?.maxSet), live: externalPort('live', () => bridge()?.abletonSet),
}
const commands = new Map<string, Transaction>()
export function groupPorts(store: DocumentStore | null): Ports {
  const doc = docEntryPort(() => store, commands)
  return { ...outside, internal: doc, 'embedded-blender': doc, 'cm-blender': cmBlenderPort(() => bridge() as never), 'cm-ext': cmExtPort(() => bridge() as never) }
}

export const appsOf = (g: Group) => [...new Set(g.steps.map((s) => APP_NAME[s.engine] ?? s.engine))]
/** 그 걸음의 마지막 사정(엔진 log의 '<이름>: …' 줄) */
const why = (g: Group, i: number) => { const p = `${g.steps[i]!.label}: `; return g.log.findLast((l) => l.text.startsWith(p))?.text.slice(p.length) ?? '' }
const PERSON: Partial<Record<StepState, string>> = {
  'undo-conflict': '그새 사람·다른 쪽이 바꿔 덮지 않았어요', 'undo-refused': '되돌리기를 거절당해 아직 바뀐 값이에요',
  'undo-unknown': '되돌리기 답이 없어 됐는지 몰라요', unknown: '답이 없어 됐는지 몰라요', sending: '보내는 중에 멈춰 됐는지 몰라요', undoing: '되돌리는 중에 멈춰 됐는지 몰라요',
}
/** 사람이 볼 걸음들(이름 · 사정) */
export function problems(g: Group): string {
  return g.state.map((s, i) => (PERSON[s] ? `${g.steps[i]!.label}(${APP_NAME[g.steps[i]!.engine]}): ${PERSON[s]}${why(g, i) ? ` — ${why(g, i).slice(0, 120)}` : ''}` : '')).filter(Boolean).join(' / ')
}
const onceNote = (once?: string[]) => (once?.length ? ` · 되돌리지 않음(되돌릴 수 없음): ${once.join(', ')}` : '')

/** 한 행동을 묶음 하나로 보낸다. 모두 되면 실행 취소 한 칸, 아니면 앞서 된 것까지 원래대로(기록 없음). */
export async function runGrouped(store: DocumentStore | null, e: GroupedEdit): Promise<GroupedResult> {
  const ports = groupPorts(store)
  const steps: GroupStep[] = e.sets.map((s, i) => ({ id: `s${i}`, engine: ENGINE[s.source], label: s.label, where: { path: s.path, par: s.par }, before: s.before, after: s.after }))
  if (e.extra?.length) steps.push(...e.extra)
  if (e.doc) { commands.set(e.doc.id, e.doc); steps.push({ id: 'doc', engine: e.docEngine ?? 'internal', label: e.doc.label, where: { entry: e.doc.id }, before: OUT, after: IN }) }
  for (const s of e.sets) externalHistory.touch(s.source, Date.now())
  const g = await externalGroups.run(e.label, steps, ports)
  if (e.doc) commands.delete(e.doc.id)
  const apps = appsOf(g)
  if (g.phase === 'committed') {
    const docAt = e.doc && store ? store.getHistory().past.find((h) => h.transactionId === e.doc!.id)?.timestamp ?? 0 : 0
    const source = e.sets[0]?.source ?? (e.extra?.length ? 'blender' : 'td')
    // 작품 칸보다 나중 시각 → 실행 취소가 이 묶음을 먼저 고르고, 묶음이 작품 칸까지 함께 되돌린다
    externalHistory.record({ kind: 'group', group: g.id, steps: steps.length, apps, ...(e.once?.length ? { once: e.once } : {}), source, label: e.label, at: Math.max(Date.now(), docAt + 1) })
    return { ok: true, group: g, text: `${e.label} · ${steps.length}곳(${apps.join('·')}) 바뀜 — 앱마다 적용했다고 답했어요 · 실행 취소 한 번으로 모두 되돌려요${onceNote(e.once)}` }
  }
  const stop = g.stopAt !== undefined ? `${g.steps[g.stopAt]!.label}(${APP_NAME[g.steps[g.stopAt]!.engine]}): ${why(g, g.stopAt).slice(0, 160)}` : ''
  const done = g.state.filter((s) => s === 'undone').length
  if (g.phase === 'rolled-back') return { ok: false, group: g, text: `${e.label} 못 했어요 — ${stop} · 앞서 바꾼 ${done}곳은 원래 값으로 되돌렸어요(앱이 답함) · 실행 취소 기록에는 남기지 않았어요` }
  return { ok: false, group: g, text: `${e.label} 못 했어요 — ${stop} · 원래대로 되돌리지 못한 곳이 있어요: ${problems(g)}` }
}

/** 화면의 실행 취소·다시 실행이 묶음 칸을 만났을 때(external-edits makeUnifiedUndo가 부름) */
setGroupStepper(async (c, forward, store) => {
  const g0 = externalGroups.get(c.group)
  if (!g0) return { move: false, ok: false, text: `${c.label}: 묶음 기록을 못 찾았어요 · 기록은 그대로예요` }
  const ports = groupPorts(store)
  const n = g0.steps.length
  if (!forward) {
    if (g0.phase !== 'committed') return { move: false, ok: false, text: `${c.label}: 묶음이 끝난 상태(${g0.phase})가 아니라 되돌리지 않았어요` }
    const g = (await externalGroups.undo(c.group, ports))!
    if (g.phase === 'undone') return { move: true, ok: true, text: `실행 취소: ${c.label} · ${n}곳(${c.apps.join('·')}) 모두 원래 값 — 앱마다 적용했다고 답했어요 · 다시 실행으로 되돌리기${onceNote(c.once)}` }
    const back = g.state.filter((s) => s === 'undone' || s === 'not-applied').length
    return { move: true, ok: false, text: `실행 취소: ${c.label} · ${back}/${n}곳만 원래 값 · ${problems(g)}${onceNote(c.once)}` }
  }
  const g = (await externalGroups.resume(c.group, ports))!
  const left = g.left?.length ? ` · 사람이 바꾼 ${g.left.length}곳은 빼고(${g.left.map((i) => g.steps[i]!.label).join(', ')})` : ''
  if (g.phase === 'committed') return { move: true, ok: !problems(g), text: `다시 실행: ${c.label} · 다시 바꿈${left}${problems(g) ? ` · ${problems(g)}` : ''} · 실행 취소로 되돌리기` }
  const stop = g.stopAt !== undefined ? `${g.steps[g.stopAt]!.label}: ${why(g, g.stopAt).slice(0, 160)}` : ''
  return { move: false, ok: false, text: `다시 실행 못 했어요: ${c.label} — ${stop}${g.phase === 'rolled-back' ? ' · 다시 보낸 곳도 원래대로 되돌렸어요 · 기록은 그대로예요' : ` · ${problems(g)}`}` }
})
