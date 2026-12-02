/**
 * TXN-GROUP-01(2026-11-18, 노션 4절 "가로지르는 변경을 하나의 작업으로" · "하나가 실패하면 앞서 성공한 것까지 자동 복구" ·
 * 7절 "부분 적용된 작업을 자동으로 찾아 전체 복구").
 *
 * 여러 프로그램(TD·Blender·Max·Live·내장 Blender·우리 작품)에 걸친 값 바꾸기 여러 개를 **묶음 하나**로 한다.
 * 새 거래 체계가 아니다: 묶음의 각 걸음은 그 프로그램 쪽의 기존 거래(외부는 `app/external-tx.ts` → `external-transaction.ts`
 * PK-18 CAS·unknown·멱등, 내장 Blender는 사이드카 edit의 expect, 작품은 DocumentStore)로 보내고, 이 층은 걸음들의 차례와
 * "실패하면 앞서 된 것을 거꾸로 되돌리기"(보상 — Saga, Garcia-Molina & Salem 1987)와 앱을 다시 켠 뒤의 복구만 맡는다.
 *
 * 지키는 것(불변 — 시험 `external-group.test.ts`):
 *  - 보내기 전에 걸음 상태를 'sending'으로 먼저 적는다(write-ahead). 그래서 보내는 중에 꺼져도 다시 켜면 그 걸음을 "됐는지 모름"으로 안다.
 *  - 앞으로 보내기 = (그 값이 before일 때만) after로. 되돌리기 = (그 값이 우리가 넣은 after일 때만) before로. CAS는 그 프로그램/
 *    어댑터가 한다(expect). 사람·다른 쪽이 그새 바꾼 값은 앞으로도 뒤로도 덮지 않는다 → 'needs-person'으로 남기고 이유를 적는다.
 *  - 답이 없으면(unknown) 성공으로 치지 않는다. 관찰할 수 있으면 관찰로 정리(after = 됨, before = 안 됨, 그 밖 = 다른 값).
 *  - 하나라도 실패·모름이면 앞으로 더 보내지 않고, 된 것(또는 됐을지 모르는 것)을 거꾸로 되돌린다.
 *  - 다시 켠 뒤(recover): 끝나지 않은 묶음은 끝까지 앞으로 가지 않고 되돌린다(ASSUMPTION TXN-RECOVER-BACK: 사람이 보지 않는 동안
 *    절반만 된 작품을 남기지도, 사람이 보지 않은 채 나머지를 마저 쓰지도 않는다 — 원래 상태가 더 안전한 쪽).
 */

export type StepEngine = 'td' | 'blender' | 'max' | 'live' | 'embedded-blender' | 'internal' | 'cm-blender' | 'cm-ext' // cm-ext = CMO-CAPS Code Mode가 Max·TD에 더해 채택한 것(데스크톱이 runId로 지움) · cm-blender = CM-03 Code Mode가 앱 안 Blender 사본에 쓴 것(사이드카 실행 전 장면 사본 → mcp revert)
/** 값 바꾸기 한 걸음. where = 그 프로그램 안의 자리(경로·이름) — 어댑터가 읽는다. */
export interface GroupStep { id: string; engine: StepEngine; label: string; where: Record<string, unknown>; before: unknown; after: unknown }
export type StepState =
  | 'pending'        // 아직 안 보냄
  | 'sending'        // 보내는 중(적어 두고 보냄)
  | 'applied'        // 그 프로그램이 됐다고 답함·관찰로 확인
  | 'unknown'        // 보냈는데 됐는지 모름
  | 'refused'        // 그 프로그램이 거절(적용 안 됨)
  | 'conflict'       // 쓰기 전에 그새 바뀜(덮지 않음, 적용 안 됨)
  | 'undoing'        // 되돌리기 보내는 중
  | 'undone'         // 되돌림 확인
  | 'not-applied'    // 모름이었는데 관찰해 보니 안 됐음(되돌릴 것 없음)
  | 'undo-conflict'  // 우리가 쓴 뒤 사람·다른 쪽이 바꿈 — 되돌리지 않음(사람 작업 보호)
  | 'undo-refused'   // 되돌리기를 거절당함 — 아직 우리 값 그대로
  | 'undo-unknown'   // 되돌리기 답 없음·관찰 못 함
export type GroupPhase = 'running' | 'committed' | 'rolling-back' | 'rolled-back' | 'needs-person' | 'undoing' | 'undone'
export interface Group {
  id: string
  label: string
  run: string
  steps: GroupStep[]
  state: StepState[]
  phase: GroupPhase
  /** 앞으로 가다 멈춘 걸음(실패·모름) */
  stopAt?: number
  /** UNDO-GROUP-01: 실행 취소 때 사람·다른 쪽이 그새 바꿔 우리가 덮지 않은 걸음 — 다시 실행해도 이 걸음은 보내지 않는다(사람 몫) */
  left?: number[]
  log: { at: number; text: string }[]
}
export type Answer = 'applied' | 'refused' | 'conflict' | 'unknown'
/** 한 프로그램 쪽의 보내기·관찰. observe가 undefined를 주면 "볼 수 없음"(관찰로 정리하지 않음). */
/** now: 그 프로그램이 CAS로 거절하며 알려 준 지금 값(네 다리 모두 "since the app saw it (now …)") — 관찰이 없을 때 이것으로 뜻을 정한다 */
export interface SendAnswer { status: Answer; detail?: string; now?: unknown }
export interface StepPort {
  send(step: GroupStep, forward: boolean): Promise<SendAnswer>
  observe?(step: GroupStep): Promise<unknown>
}
export type Ports = Partial<Record<StepEngine, StepPort>>

const same = (a: unknown, b: unknown) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)) : JSON.stringify(a) === JSON.stringify(b))
const FINAL: ReadonlySet<GroupPhase> = new Set(['committed', 'rolled-back', 'needs-person', 'undone'])
/** 되돌린 뒤 이 걸음이 원래 값(또는 손대지 않음)인 상태 */
const CLEAN: ReadonlySet<StepState> = new Set(['pending', 'refused', 'conflict', 'undone', 'not-applied'])
/** 되돌려야 하는(된 것·됐을지 모르는) 상태 */
const DIRTY: ReadonlySet<StepState> = new Set(['applied', 'unknown', 'sending', 'undoing', 'undo-refused', 'undo-unknown'])

export function makeGroup(id: string, label: string, steps: GroupStep[], run: string, at = Date.now()): Group {
  const ids = new Set(steps.map((s) => s.id))
  if (ids.size !== steps.length) throw new Error('걸음 id가 겹쳐요')
  return { id, label, run, steps, state: steps.map(() => 'pending'), phase: 'running', log: [{ at, text: `${steps.length}걸음 묶음 시작(${[...new Set(steps.map((s) => s.engine))].join('·')})` }] }
}
export const isFinal = (g: Group) => FINAL.has(g.phase)

/** 저장 콜백: 상태가 바뀔 때마다(보내기 전 포함) 묶음 전체를 넘긴다 */
export type Save = (g: Group) => void
const put = (g: Group, i: number, s: StepState, text: string, save: Save) => { g.state[i] = s; g.log.push({ at: Date.now(), text: `${g.steps[i]!.label}: ${text}` }); save(g) }

const classify = (v: unknown, step: GroupStep): 'after' | 'before' | 'other' => (same(v, step.after) ? 'after' : same(v, step.before) ? 'before' : 'other')
async function observeAs(port: StepPort | undefined, step: GroupStep, told?: SendAnswer): Promise<'after' | 'before' | 'other' | 'blind'> {
  if (told?.now !== undefined) return classify(told.now, step)
  if (!port?.observe) return 'blind'
  let v: unknown
  try { v = await port.observe(step) } catch { return 'blind' }
  if (v === undefined) return 'blind'
  return classify(v, step)
}

/** 앞으로: 차례대로 보냄. 하나라도 안 되면 멈추고 되돌린다. 돌려줌 = 끝난 묶음(같은 객체). */
export async function runGroup(g: Group, ports: Ports, save: Save = () => undefined): Promise<Group> {
  if (g.phase !== 'running') return g
  for (let i = 0; i < g.steps.length; i++) {
    if (g.state[i] !== 'pending') continue
    const step = g.steps[i]!, port = ports[step.engine]
    if (!port) { g.stopAt = i; g.log.push({ at: Date.now(), text: `${step.label}: ${step.engine} 연결 없음 — 보내지 않음` }); return rollback(g, ports, save) }
    put(g, i, 'sending', '보냄', save)
    let r: SendAnswer
    try { r = await port.send(step, true) } catch (e) { r = { status: 'unknown', detail: e instanceof Error ? e.message : String(e) } }
    if (r.status === 'applied') { put(g, i, 'applied', r.detail ?? '됨', save); continue }
    if (r.status === 'unknown') {
      const o = await observeAs(port, step)
      if (o === 'after') { put(g, i, 'applied', '답은 없었지만 관찰해 보니 됨', save); continue }
      put(g, i, o === 'before' ? 'not-applied' : 'unknown', o === 'before' ? '답이 없었고 관찰해 보니 안 됨' : o === 'other' ? '답이 없었고 지금 값이 다름(사람·다른 쪽)' : '답이 없음 — 됐는지 모름', save)
    } else put(g, i, r.status, r.detail ?? (r.status === 'conflict' ? '그새 바뀌어 덮지 않음' : '거절'), save)
    g.stopAt = i
    return rollback(g, ports, save)
  }
  g.phase = 'committed'; g.log.push({ at: Date.now(), text: '모든 걸음 됨' }); save(g)
  return g
}

/**
 * 거꾸로 되돌리기(실패 뒤 자동 복구, 또는 사람의 묶음 실행 취소 = 'undoing'). 된 것·됐을지 모르는 것만, 마지막 것부터.
 * 끝: 모두 원래 값 → rolled-back / undone, 하나라도 사람 몫이 남으면 needs-person(이유가 log에).
 */
export async function rollback(g: Group, ports: Ports, save: Save = () => undefined, mode: 'failure' | 'undo' = g.phase === 'undoing' || g.phase === 'committed' ? 'undo' : 'failure'): Promise<Group> {
  g.phase = mode === 'undo' ? 'undoing' : 'rolling-back'; save(g)
  for (let i = g.steps.length - 1; i >= 0; i--) {
    const s = g.state[i]!
    if (!DIRTY.has(s)) continue
    const step = g.steps[i]!, port = ports[step.engine]
    if (!port) { g.log.push({ at: Date.now(), text: `${step.label}: ${step.engine} 연결 없음 — 되돌리지 못함` }); continue }
    // 됐는지 모르는 것은 먼저 본다(안 됐으면 보낼 것이 없다)
    if (s === 'unknown' || s === 'sending' || s === 'undo-unknown' || s === 'undoing') {
      const o = await observeAs(port, step)
      if (o === 'before') { put(g, i, s === 'undo-unknown' || s === 'undoing' ? 'undone' : 'not-applied', '관찰: 원래 값 그대로', save); continue }
      if (o === 'other') { put(g, i, 'undo-conflict', '관찰: 다른 값(사람·다른 쪽이 바꿈) — 덮지 않음', save); continue }
    }
    put(g, i, 'undoing', '되돌리기 보냄', save)
    let r: SendAnswer
    try { r = await port.send(step, false) } catch (e) { r = { status: 'unknown', detail: e instanceof Error ? e.message : String(e) } }
    if (r.status === 'applied') { put(g, i, 'undone', '되돌림', save); continue }
    // 되돌리기가 안 됐다고 하면 지금 값을 보고 뜻을 정한다(그 프로그램이 거절하며 알려 준 값이 있으면 그것)
    let o = await observeAs(port, step, r)
    if (o === 'blind' && r.status === 'unknown') {
      // 볼 수 없고 답도 없음 → 같은 되돌리기를 한 번 더(CAS라 안전: 아직 우리 값일 때만 쓰고, 이미 되돌려졌으면 그 프로그램이 지금 값을 알려 줌)
      try { r = await port.send(step, false) } catch (e) { r = { status: 'unknown', detail: e instanceof Error ? e.message : String(e) } }
      if (r.status === 'applied') { put(g, i, 'undone', '답이 없어 한 번 더 보냄 — 되돌림', save); continue }
      o = await observeAs(port, step, r)
    }
    if (o === 'before') put(g, i, s === 'applied' || s === 'undo-refused' ? 'undone' : 'not-applied', '관찰: 원래 값', save)
    else if (o === 'after') put(g, i, 'undo-refused', `되돌리지 못함(${r.detail ?? r.status}) — 아직 우리 값`, save)
    else if (o === 'other' || r.status === 'conflict') put(g, i, 'undo-conflict', `우리가 쓴 뒤 바뀜 — 덮지 않음${r.detail ? `(${r.detail})` : ''}`, save)
    else put(g, i, r.status === 'refused' ? 'undo-refused' : 'undo-unknown', r.detail ?? '되돌리기 답 없음', save)
  }
  const clean = g.state.every((s) => CLEAN.has(s))
  g.phase = clean ? (mode === 'undo' ? 'undone' : 'rolled-back') : 'needs-person'
  g.log.push({ at: Date.now(), text: clean ? (mode === 'undo' ? '묶음 실행 취소 — 모두 원래 값' : '실패 뒤 모두 원래 값으로') : `사람이 볼 것 ${g.state.filter((s) => !CLEAN.has(s)).length}걸음: ${g.steps.filter((_, i) => !CLEAN.has(g.state[i]!)).map((s) => `${s.label}(${g.state[g.steps.indexOf(s)]})`).slice(0, 6).join(', ')}` })
  save(g)
  return g
}

/** 사람의 묶음 실행 취소: 끝까지 된 묶음만. 거꾸로, 같은 CAS. */
export function undoGroup(g: Group, ports: Ports, save: Save = () => undefined): Promise<Group> {
  if (g.phase !== 'committed') return Promise.resolve(g)
  return rollback(g, ports, save, 'undo')
}
/** 다시 실행: 되돌린 묶음을 처음부터 다시(같은 CAS — 그새 바뀌었으면 멈추고 되돌림) */
export function redoGroup(g: Group, ports: Ports, save: Save = () => undefined): Promise<Group> {
  if (g.phase !== 'undone') return Promise.resolve(g)
  g.state = g.steps.map(() => 'pending'); g.phase = 'running'; delete g.stopAt; g.log.push({ at: Date.now(), text: '다시 실행' }); save(g)
  return runGroup(g, ports, save)
}

/**
 * UNDO-GROUP-01: 다시 실행(화면의 Ctrl+Shift+Z·다시 실행 단추)을 끝까지 되돌린 묶음(undone)뿐 아니라 일부만 되돌린 묶음(needs-person —
 * 실행 취소 때 사람이 그새 바꾼 걸음이 있었음)과 다시 실행이 실패해 원래대로 돌아간 묶음(rolled-back)에서도 한다.
 *  - 원래 값으로 돌아간 걸음(undone·not-applied·refused·conflict·pending)만 다시 보낸다(같은 CAS — 그새 바뀌었으면 멈추고 거꾸로).
 *  - 우리 값이 그대로 남은 걸음(undo-refused)은 됨으로, 되돌리기 답이 없던 걸음(undo-unknown)은 모름으로(다음 실행 취소 때 먼저 봄).
 *  - 사람이 그새 바꿔 덮지 않은 걸음(undo-conflict)은 left에 적고 다시 실행에서도 보내지 않는다(사람 작업 보호 — 이유는 log).
 */
export function redoAny(g: Group, ports: Ports, save: Save = () => undefined): Promise<Group> {
  if (g.phase !== 'undone' && g.phase !== 'needs-person' && g.phase !== 'rolled-back') return Promise.resolve(g)
  const left = new Set(g.left ?? [])
  g.state.forEach((s, i) => { if (s === 'undo-conflict') left.add(i) })
  g.state = g.state.map((s, i): StepState => (left.has(i) ? 'conflict' : s === 'undo-refused' || s === 'applied' ? 'applied' : s === 'undo-unknown' || s === 'unknown' ? 'unknown' : 'pending'))
  if (left.size) g.left = [...left].sort((a, b) => a - b)
  g.phase = 'running'; delete g.stopAt
  g.log.push({ at: Date.now(), text: left.size ? `다시 실행 — 사람이 바꾼 ${left.size}걸음은 빼고(${[...left].map((i) => g.steps[i]!.label).join(', ')})` : '다시 실행' }); save(g)
  return runGroup(g, ports, save)
}

/**
 * 앱을 다시 켠 뒤: 끝나지 않은 묶음(running·rolling-back·undoing)을 찾아 되돌린다. 보내는 중이던 걸음은 "됐는지 모름"이다.
 * 그 프로그램 연결이 아직 없으면 그 묶음은 그대로 두고 다음 recover에서 다시(돌려줌의 waiting).
 */
export async function recover(groups: Group[], ports: Ports, run: string, save: Save = () => undefined): Promise<{ recovered: Group[]; waiting: Group[] }> {
  const recovered: Group[] = [], waiting: Group[] = []
  for (const g of groups) {
    if (isFinal(g) || g.run === run) continue
    const need = new Set(g.steps.filter((_, i) => DIRTY.has(g.state[i]!)).map((s) => s.engine))
    const missing = [...need].filter((e) => !ports[e])
    if (missing.length) { g.log.push({ at: Date.now(), text: `다시 켠 뒤: ${missing.join('·')} 연결을 기다림 — 아직 되돌리지 않음` }); save(g); waiting.push(g); continue }
    for (let i = 0; i < g.state.length; i++) if (g.state[i] === 'sending') g.state[i] = 'unknown'
    g.log.push({ at: Date.now(), text: `다시 켠 뒤: 끝나지 않은 묶음(${g.phase}) — 거꾸로 되돌림` })
    g.run = run
    recovered.push(await rollback(g, ports, save, g.phase === 'undoing' ? 'undo' : 'failure'))
  }
  return { recovered, waiting }
}

/** 묶음 기록(작품 파일이 아니라 이 컴퓨터의 작업 기록 — external-tx와 같은 자리 성격). 다시 켜도 남게 JSON으로. */
export class GroupJournal {
  private byId = new Map<string, Group>()
  add(g: Group): void { this.byId.set(g.id, g) }
  get(id: string): Group | undefined { return this.byId.get(id) }
  open(): Group[] { return [...this.byId.values()].filter((g) => !isFinal(g)) }
  needsPerson(): Group[] { return [...this.byId.values()].filter((g) => g.phase === 'needs-person') }
  toJSON(): Group[] { return [...this.byId.values()].map((g) => JSON.parse(JSON.stringify(g)) as Group) }
  static from(list: unknown): GroupJournal {
    const j = new GroupJournal()
    if (Array.isArray(list)) for (const g of list) if (g && typeof g.id === 'string' && Array.isArray(g.steps) && Array.isArray(g.state) && g.steps.length === g.state.length) j.byId.set(g.id, g as Group)
    return j
  }
}

/**
 * D7 상태 말(명세 D7 3절 prepared/committed/rolled-back/unknown/partial)을 이 묶음 상태에 맞춤 — 새 상태 기계가 아니라 이름 맞추기.
 * 작품 기록 칸(DocumentStore)은 늘 committed(넣기 전 검사로 원자적). 외부 묶음은 걸음 상태로:
 *  - 답을 모르는 걸음(sending·unknown·undoing·undo-unknown)이 있으면 unknown(성공으로 치지 않음)
 *  - 끝났지만 사람 몫으로 남긴 걸음(needs-person · 다시 실행에서 뺀 left)이 있으면 partial
 */
export type TxStatus = 'prepared' | 'committed' | 'rolled-back' | 'unknown' | 'partial'
const UNSURE: ReadonlySet<StepState> = new Set(['sending', 'unknown', 'undoing', 'undo-unknown'])
export function groupTxStatus(g: Group): TxStatus {
  if (g.state.some((s) => UNSURE.has(s))) return 'unknown'
  if (g.phase === 'committed') return g.left?.length ? 'partial' : 'committed'
  if (g.phase === 'rolled-back' || g.phase === 'undone') return 'rolled-back'
  if (g.phase === 'needs-person') return 'partial'
  return 'prepared' // running·rolling-back·undoing 중 답을 기다리는 걸음 없음
}
