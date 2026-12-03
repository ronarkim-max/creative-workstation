import { ExternalHistory, maxBuildVarnames, pickRedo, pickUndo, type ExternalChange, type MaxBuildSpec } from '../loop/external-history.ts'
import type { DocumentStore } from '../model/history.ts'
import type { BuildPicture, ExternalResult } from './connections.ts'
import { EXTERNAL_MOMENT_FIDELITY } from '../loop/fidelity.ts'
import { structureStores } from '../loop/td-structure.ts'
import type { ExternalItem } from '../loop/external-fragment.ts'
import { tdVersionsStore, tdViewStore, versionRoot, type StructureMoment, type StructureSource, type TdOp } from '../loop/td-structure.ts'
import { classifyBuild, classifyMaxBuild, externalTx, type TxResult, type TxRole } from './external-tx.ts'

/** 이 실행 동안의 외부 값 바꾸기 기록(TD-WRITE). 앱의 실행 취소/다시 실행과 시간 순서로 섞인다. */
export const externalHistory = new ExternalHistory()

const notConnected: Promise<ExternalResult> = Promise.resolve({ status: 'not-connected' })
/** forward = 하기/다시 하기, 아니면 되돌리기. 모두 그 프로그램의 답을 기다린다(EXT-ACK-01). */
function sendRaw(c: ExternalChange, forward: boolean, opId?: string): Promise<ExternalResult> {
  const x = window.creativeConnections
  // PK-18 요청 B 승인 뒤: 거래 id를 허브까지(같은 거래를 다시 보내도 다시 짓거나 지우지 않음)
  if (c.kind === 'build') { const op = opId ? { opId } : {}; return (forward ? x?.mcpBuild?.({ build: c.build, ...op }) : x?.mcpUndo?.({ build: c.build, ...op })) ?? notConnected }
  if (c.kind === 'max-build') return (forward ? x?.mcpBuildAI?.({ target: 'max', tag: c.tag, spec: c.spec, ...(opId ? { opId } : {}) }) : x?.mcpUndoAI?.({ target: 'max', tag: c.tag, varnames: c.varnames })) ?? notConnected
  if (c.kind === 'set') {
    // Q-01 전제 조건: 하기·다시 하기는 바꾸기 전 값(before), 되돌리기는 우리가 넣은 값(after)이 지금 그대로일 때만
    const edit = { path: c.path, par: c.par, value: forward ? c.after : c.before, confirm: true as const, expect: forward ? c.before : c.after }
    return (c.source === 'blender' ? x?.blenderSet?.(edit) : c.source === 'ableton' ? x?.abletonSet?.(edit) : c.source === 'max' ? x?.maxSet?.(edit) : x?.tdSet?.(edit)) ?? notConnected
  }
  if (c.kind === 'plug' && c.source === 'blender') return (forward ? x?.blenderPlug?.({ id: c.id, target: c.target ?? '', root: c.root, ops: c.ops }) : x?.blenderUnplug?.({ id: c.id })) ?? notConnected
  if (c.kind === 'plug') return (forward ? x?.tdPlug?.({ id: c.id, root: c.root, ops: c.ops, ...(c.bind && Object.keys(c.bind).length ? { bind: c.bind } : {}) }) : x?.tdUnplug?.({ id: c.id })) ?? notConnected
  if (c.kind === 'remove-copy') {
    if (c.source === 'blender') return (forward ? x?.blenderUnbranch?.({ id: c.id }) : x?.blenderBranch?.({ id: c.id, root: c.root, ops: c.ops })) ?? notConnected
    return (forward ? x?.tdUnbranch?.({ id: c.id }) : x?.tdBranch?.({ id: c.id, root: c.root, ops: c.ops })) ?? notConnected
  }
  if (c.kind === 'group') return Promise.resolve({ status: 'rejected', detail: '묶음은 걸음마다 따로 보내요(undo-group)' })
  if (c.source === 'blender') return (forward ? x?.blenderBranch?.({ id: c.id, root: c.root, ops: c.ops }) : x?.blenderUnbranch?.({ id: c.id })) ?? notConnected
  return (forward ? x?.tdBranch?.({ id: c.id, root: c.root, ops: c.ops }) : x?.tdUnbranch?.({ id: c.id })) ?? notConnected
}
async function send(c: ExternalChange, forward: boolean, opId?: string): Promise<ExternalResult> {
  let r: ExternalResult
  try { r = await sendRaw(c, forward, opId) } catch (e) { r = { status: 'rejected', detail: e instanceof Error ? e.message : String(e) } }
  // 예전 데스크톱(답을 기다리지 않던 것)이 'sent'를 주면 됐는지 모름으로
  if (r.status === 'sent') r = { status: 'unknown', detail: '이 데스크톱은 적용 확인을 받지 않아요' }
  if ((r.status === 'applied' || r.status === 'unknown') && (c.kind === 'branch' || c.kind === 'remove-copy')) {
    const root = versionRoot(c.id, c.root), makes = c.kind === 'branch' ? forward : !forward
    if (makes) tdVersionsStore.add({ id: c.id, momentAt: c.momentAt, root, source: c.source })
    else { tdVersionsStore.remove(c.id); if (tdViewStore.get() === root) tdViewStore.set(null) }
  }
  return r
}
/**
 * PK-18: 보내기 한 번 = 거래 하나(읽기 → CAS 비교 → 보냄 → 답, `external-tx.ts`). 하기·되돌리기·다시 하기 모두.
 * of = 되돌리기/다시 하기가 가리키는 앞 거래(멱등 열쇠·프로젝트 뿌리 비교에 씀).
 */
function sendTx(c: ExternalChange, role: TxRole, of?: string, transport: (txId: string) => Promise<ExternalResult> = (txId) => send(c, role !== 'undo', c.kind === 'build' || c.kind === 'max-build' ? txId : undefined)): Promise<TxResult> {
  return externalTx.run(c, role, transport, { ...(of ? { of } : {}), ...(c.kind === 'build' ? { classify: classifyBuild } : c.kind === 'max-build' ? { classify: classifyMaxBuild } : {}) })
}

const NAME = { td: 'TouchDesigner', blender: 'Blender', ableton: 'Ableton', max: 'Max' } as const
/**
 * EXT-ACK-01 기록 규칙: 적용됨 → 기록(실행 취소 가능). 결과 불명 → "확인 안 됨"으로 기록(다음 구조에서 정리).
 * 거절·연결 안 됨 → 기록하지 않음. 사람에게 보일 결과 한 줄도 같이.
 */
function settle<R extends TxResult>(c: ExternalChange, r: R): R {
  const tx = r.tx?.id ? { tx: r.tx.id } : {}
  if (r.tx?.duplicate) return r // 두 번 누르기: 첫 번째가 이미 기록함
  if (r.status === 'applied') externalHistory.record({ ...c, ...tx })
  else if (r.status === 'unknown') externalHistory.record({ ...c, ...tx, unconfirmed: true })
  return r
}
/**
 * Q-18 안전 목록(사용자 선택 2026-11-06 "값으로 넣고 알리기"): 실행하지 않은 식을 숨기지 않는다.
 * 데스크톱이 보내지 않은 것(frozen) + TD가 안전 목록 밖이라 실행하지 않은 것(답의 detail "N expression(s) …: a.b, c.d").
 */
export function frozenNames(r: ExternalResult): string[] {
  const fromTd = /expression\(s\) not on the safe list[^:]*: (.+)$/.exec(r.detail ?? '')?.[1]?.split(', ').map((x) => x.trim()).filter(Boolean) ?? []
  return [...new Set([...(r.frozen ?? []), ...fromTd])]
}
function frozenNote(r: ExternalResult, kind: 'plug' | 'branch' | undefined): string {
  const names = frozenNames(r)
  if (!names.length) return ''
  return kind === 'branch'
    ? ` · 기록의 식 ${names.length}개(${names.join(', ')})는 실행하지 않았어요 — 안전 목록 밖, 복사본은 원래 OP의 지금 식 그대로`
    : ` · 식 ${names.length}개(${names.join(', ')})는 안전 목록 밖이라 실행하지 않고 그때 값으로 넣었어요 — 원래 식은 라이브러리 조각에 그대로`
}
/** 결과를 사람 말로(앞에 무엇을 했는지 붙여 쓴다) */
export function describeResult(source: StructureSource, r: TxResult, done: string, kind?: 'plug' | 'branch', back = '실행 취소로 되돌리기'): string {
  const name = NAME[source]
  // PK-18: 앱이 받은 구조로 비교해 보내기 전에 멈춘 것(그 프로그램이 거절한 것이 아님)
  if (r.tx?.phase === 'conflict') return r.detail ?? '그새 바뀌어 보내지 않았어요'
  if (r.status === 'applied') return `${done} · ${name}가 적용했다고 답했어요 · ${back}${frozenNote(r, kind)}`
  if (r.status === 'rejected') return `${name}가 거절했어요: ${r.detail ?? ''}`
  if (r.status === 'unknown') return `결과 불명: ${r.detail ?? '답을 받지 못했어요'} · 성공으로 치지 않고 "확인 안 됨"으로 남겼어요(구조를 다시 받으면 정리)`
  return `${name}가 연결돼 있지 않아요`
}

type SetChange = Extract<ExternalChange, { kind: 'set' }>
/** 외부 프로그램(TD·Blender) 값 하나를 바꾸고(바꾸기 전 값을 기록) 그 프로그램의 답을 돌려준다. */
export async function editExternalValue(source: StructureSource, change: Omit<SetChange, 'at' | 'source' | 'kind'>): Promise<ExternalResult> {
  const c: ExternalChange = { ...change, kind: 'set', source, at: Date.now() }
  return settle(c, await sendTx(c, 'do'))
}

/**
 * 확인 안 된 값 바꾸기를 새 구조로 정리: 그 값이 바꾼 값이면 확인됨, 바꾸기 전 값 그대로면 지움(안 됨), 그 밖이면 그대로 둠.
 * 꽂기·복사본은 구조만으로 판단하지 않는다(확인 안 됨으로 남김).
 */
export function reconcile(source: StructureSource, ops: readonly { path: string; pars: readonly { name: string; value: unknown }[] }[]): void {
  // PK-18: 판단은 거래 하나에서(같은 비교를 두 번 하지 않음) — 쓴 값이 보이면 committed, 쓰기 전 값이면 failed.
  // 되돌리기 거래는 쓰기를 뒤집은 것이라 committed = 실제로 되돌려짐, failed = 안 됐음.
  const done = externalTx.observe(source, ops)
  const legacy = (c: Extract<ExternalChange, { kind: 'set' }>, forward: boolean): 'committed' | 'failed' | undefined => {
    const v = ops.find((o) => o.path === c.path)?.pars.find((p) => p.name === c.par)?.value
    return v === undefined ? undefined : v === (forward ? c.after : c.before) ? 'committed' : v === (forward ? c.before : c.after) ? 'failed' : undefined
  }
  for (const c of externalHistory.unconfirmed()) {
    if (c.source !== source || c.kind !== 'set') continue
    const phase = c.tx ? done.get(c.tx) : legacy(c, true)
    if (phase === 'committed') externalHistory.confirm(c)
    else if (phase === 'failed') externalHistory.discard(c)
  }
  // CW-206: 답이 없던 실행 취소도 정리 — 값이 바꾸기 전이면 되돌려졌음, 바꾼 값 그대로면 안 됐음(다시 실행 취소할 수 있게)
  for (const c of externalHistory.undoUnconfirmed()) {
    if (c.source !== source || c.kind !== 'set') continue
    const undoTx = externalHistory.undoTxOf(c)
    const phase = undoTx ? done.get(undoTx) : legacy(c, false)
    if (phase === 'committed') externalHistory.confirmUndo(c)
    else if (phase === 'failed') externalHistory.revertUndo(c)
  }
}
for (const src of ['td', 'blender', 'ableton', 'max'] as const) structureStores[src].subscribe(() => { const snap = structureStores[src].get(); if (snap) reconcile(src, snap.structure.ops) })

const PLUG_FAMILIES = new Set(['TOP', 'CHOP', 'SOP'])
let plugCount = 0
/**
 * 라이브러리의 외부 조각을 TD에 꽂는다(A4, TD-WRITE 승인 안전장치): TD가 우리 /cw_plugged 안에만 다시 만들고
 * 바깥 입력은 Select로 읽으며(원래 OP 불변) 우리 out_picture만 그쪽으로 바꾼다. 앱 실행 취소 = 빼기.
 * 돌려주는 것: 사람에게 보일 한 줄.
 */
/** MCP-UNDO-01: MCP로 뒤에서 짓고, 됐으면 앱의 실행 취소에 한 칸으로 남긴다(작품 Undo와 시간 순서로 섞임). */
/**
 * PK-18: 짓기 하나 = 거래 하나(시작·끝·되돌리기 파일이 기록에). 보낸 뒤 끊기거나 시간 안에 답이 없으면 성공도 실패도 아닌
 * "어디까지 지었는지 모름"(확인 안 됨)으로 남기고, 실행 취소 = 그 짓기가 만든 것만 지우기(되돌리기 파일·이름 붙은 물체)로 정리할 수 있다.
 * 사용자 작품 파일에 짓는 짓기는 없다(데스크톱이 into:'own'만 받음 — MCP-COPY-01 사본 길이 생기기 전).
 */
export async function buildExternal(build: string, source: 'td' | 'blender' | 'max', label: string): Promise<TxResult & { ms?: number; picture?: BuildPicture }> {
  const x = window.creativeConnections
  if (!x?.mcpBuild) return { status: 'not-connected' }
  const c: ExternalChange = { kind: 'build', build, source, label: `뒤에서 짓기: ${label}`, at: Date.now() }
  const r = await sendTx(c, 'do', undefined, (txId) => x.mcpBuild!({ build, opId: txId }))
  if (r.status === 'unknown') r.detail = `어디까지 지었는지 몰라요 — 보낸 뒤 답이 없었어요(${(r.detail ?? '').slice(0, 300)}) · 성공으로 치지 않고 "확인 안 됨"으로 남겼어요 · 실행 취소 = 그 짓기가 만든 것만 지우기`
  return settle(c, r)
}

/**
 * D9-1: 사람이 Renat에서 Max에 물체를 짓기(앱 범위 ai_<tag>_ 이름만 — ASSUMPTION D9-SCOPE). 앱 신호 하나를 받아(udpreceive·route) 첫 물체로 넣고 고른 차례대로 잇는다.
 * 답이 없으면 성공으로 치지 않고 "확인 안 됨"으로 기록(다시 보내지 않음 — 같은 거래 id는 허브가 다시 짓지 않음). 실행 취소 한 번 = 그 이름 물체만 지우기.
 */
export async function buildMaxBoxes(tag: string, spec: MaxBuildSpec, label: string): Promise<TxResult> {
  const x = window.creativeConnections
  if (!x?.mcpBuildAI || !x.mcpUndoAI) return { status: 'not-connected' }
  const c: ExternalChange = { kind: 'max-build', tag, spec, varnames: maxBuildVarnames(tag, spec), source: 'max', label: `Max에 지음: ${label}`, at: Date.now() }
  const r = await sendTx(c, 'do')
  if (r.status === 'unknown') r.detail = `어디까지 지었는지 몰라요 — 보낸 뒤 답이 없었어요(${(r.detail ?? '').slice(0, 300)}) · 성공으로 치지 않고 "확인 안 됨"으로 남겼어요 · 실행 취소 = 이 짓기의 ai_ 물체만 지우기`
  return settle(c, r)
}

export async function plugExternal(item: ExternalItem, target?: string, bind?: Record<string, string>): Promise<string> {
  if (item.source !== 'td' && item.source !== 'blender') return `${item.source === 'max' ? 'Max' : 'Ableton Live'} 조각은 아직 꽂지 못해요 — 다시 만드는 다리가 없어 보관·비교만 돼요.`
  if (item.source === 'blender') return plugBlender(item, target)
  const root = item.ops.find((o) => o.path === item.rootPath)
  if (!root || root.family !== 'TOP') return '지금은 그림(TOP)으로 끝나는 조각만 결과 화면에 꽂을 수 있어요.'
  const bad = item.ops.find((o) => !PLUG_FAMILIES.has(o.family))
  if (bad) return `${bad.name}(${bad.family})는 아직 꽂을 수 없어요. TOP·CHOP·SOP 단계만 다시 만들어요.`
  if (new Set(item.ops.map((o) => o.name)).size !== item.ops.length) return '조각 안에 이름이 같은 단계가 있어 꽂을 수 없어요.'
  const id = `${item.id.replace(/[^\w-]/g, '_').slice(0, 48)}-${(++plugCount).toString(36)}${Date.now().toString(36).slice(-4)}`
  const chosen = bind && Object.keys(bind).length ? { bind: { ...bind } } : {}
  const c: ExternalChange = { kind: 'plug', id, root: item.rootPath, ops: item.ops, source: 'td', label: `${item.name} 꽂기`, at: Date.now(), ...chosen }
  return describeResult('td', settle(c, await sendTx(c, 'do')), `${item.name}을(를) TouchDesigner 결과 앞에 끼웠어요(우리 /cw_plugged 안에만)`, 'plug')
}

/**
 * EXT-STATE-01: 작품 파일에 담긴, 앱이 전에 꽂은 조각을 **같은 id로** 다시 꽂는다(TD가 이미 있으면 거절 — 덮지 않음).
 * 보통 꽂기와 같은 거래·기록(실행 취소 = 빼기).
 */
export async function replugExternal(p: { id: string; root: string; ops: readonly TdOp[]; label: string; bind?: Record<string, string> }): Promise<string> {
  const c: ExternalChange = { kind: 'plug', id: p.id, root: p.root, ops: [...p.ops], source: 'td', label: p.label, at: Date.now(), ...(p.bind && Object.keys(p.bind).length ? { bind: { ...p.bind } } : {}) }
  return describeResult('td', settle(c, await sendTx(c, 'do')), `${p.label} — 작품 파일의 조각을 TouchDesigner에 다시 꽂았어요(우리 /cw_plugged 안에만)`, 'plug')
}

/**
 * 앱 실행 취소/다시 실행 하나로: 작품 기록과 외부 기록 중 시간 순서로 고른다.
 * docUndone = 작품을 되돌린 시각들(다시 실행 순서용, 새 작품 변경이 생기면 비운다).
 *
 * EXT-UNDO-01(Q-02): 외부 되돌리기/다시 하기는 그 프로그램이 적용했다고 답한 뒤에만 기록을 옮긴다.
 * 답을 기다리는 동안은 다른 실행 취소·다시 실행을 받지 않는다(앞지르지 않음). 거절·연결 안 됨 → 기록 그대로 + 알림.
 * 결과 불명 → 기록을 옮기되 "확인 안 됨"으로(다음 구조에서 정리 — 다시 하기·되돌리기 모두, CW-206), 알림.
 */
/** UNDO-GROUP-01: 묶음 칸(kind 'group')의 실행 취소·다시 실행 — `undo-group.ts`가 등록한다(순환 import 없이). move = 기록을 옮김 */
export type GroupStepper = (c: Extract<ExternalChange, { kind: 'group' }>, forward: boolean, store: DocumentStore) => Promise<{ move: boolean; ok: boolean; text: string }>
let groupStepper: GroupStepper | undefined
export function setGroupStepper(f: GroupStepper): void { groupStepper = f }

export function makeUnifiedUndo(onError: (m: string) => void, onNote: (m: string) => void = () => undefined) {
  const docUndone: number[] = []
  let busy = false
  const listeners = new Set<() => void>()
  const setBusy = (b: boolean) => { busy = b; listeners.forEach((f) => f()) }
  const sync = (store: DocumentStore) => { const n = store.getHistory().future.length; if (docUndone.length > n) docUndone.splice(0, docUndone.length - n) }
  // PK-18: 지난 실행에서 정리되지 않은 외부 쓰기를 앱을 켠 뒤 한 번 알린다(기존 알림 자리 — 새 패널 없음)
  setTimeout(() => { const n = externalTx.previousRunNotice(); if (n) onError(n) }, 0)
  const external = async (c: ExternalChange, forward: boolean, store: DocumentStore) => {
    setBusy(true)
    externalHistory.touch(c.source, Date.now()) // TIMELINE-HAND: 보내는 때를 남긴다(기록은 답을 받은 뒤 옮겨지므로)
    try {
      if (c.kind === 'group') {
        // UNDO-GROUP-01: 한 행동이 바꾼 여러 프로그램을 한 번에 — 앱이 적용했다고 답한 것만 '되돌림'(undo-group.ts)
        const r = groupStepper ? await groupStepper(c, forward, store) : { move: false, ok: false, text: '이 묶음을 되돌릴 길이 없어요 · 기록은 그대로예요' }
        if (r.move) { if (forward) externalHistory.redo(); else externalHistory.undo(Date.now()) }
        ;(r.ok ? onNote : onError)(r.text)
        return
      }
      // PK-18: 되돌리기·다시 하기도 거래 하나(CAS: 되돌리기는 우리가 넣은 값 그대로일 때만)
      const r = await sendTx(c, forward ? 'redo' : 'undo', forward ? externalHistory.undoTxOf(c) : c.tx)
      const what = `${forward ? '다시 실행' : '실행 취소'}: ${c.label}`
      if (r.tx?.duplicate) return
      if (r.status === 'applied' || r.status === 'unknown') {
        const moved = forward ? externalHistory.redo(r.tx?.id) : externalHistory.undo(Date.now(), r.tx?.id)
        if (moved && r.status === 'unknown' && forward) externalHistory.markUnconfirmed(moved)
        if (moved && r.status === 'unknown' && !forward) externalHistory.markUndoUnconfirmed(moved) // CW-206
        if (r.status === 'unknown') onError(`${what} · ${describeResult(c.source, r, '')}`)
        // 실행 취소한 뒤의 안내는 "다시 실행으로 되돌리기"(real-app 2026-11-07: 되돌린 뒤에도 "실행 취소로 되돌리기"라고 나왔다)
        else onNote(describeResult(c.source, r, what, undefined, forward ? '실행 취소로 되돌리기' : '다시 실행으로 되돌리기'))
      } else onError(`${what} 못 했어요 · ${describeResult(c.source, r, '')} · 기록은 그대로예요`)
    } finally { setBusy(false) }
  }
  return {
    /** 외부 답을 기다리는 중인지(단추 잠금용) */
    busy: () => busy,
    subscribe: (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } },
    undo(store: DocumentStore) {
      if (busy) return
      sync(store)
      const which = pickUndo(store.getHistory().past.at(-1)?.timestamp, externalHistory.lastPastAt())
      if (which === 'doc') { const r = store.undo(); if (!r.ok) onError(r.error.message); else docUndone.push(Date.now()) }
      if (which === 'ext') void external(externalHistory.peekUndo()!, false, store)
    },
    redo(store: DocumentStore) {
      if (busy) return
      sync(store)
      const which = pickRedo(store.getSnapshot().canRedo ? docUndone.at(-1) ?? 0 : undefined, externalHistory.lastUndoneAt())
      if (which === 'doc') { const r = store.redo(); if (!r.ok) onError(r.error.message); else docUndone.pop() }
      if (which === 'ext') void external(externalHistory.peekRedo()!, true, store)
    },
    /** 다음 실행 취소가 무엇인지(단추 설명용) */
    undoLabel(store: DocumentStore): string | undefined {
      const which = pickUndo(store.getHistory().past.at(-1)?.timestamp, externalHistory.lastPastAt())
      const c = externalHistory.peekUndo()
      if (which === 'ext' && c!.kind === 'group') return `${c!.label} (한 번에 ${c!.steps}곳: ${c!.apps.join('·')})`
      return which === 'ext' ? `${NAME[c!.source]} ${c!.label}${c!.unconfirmed ? (c!.kind === 'build' || c!.kind === 'max-build' ? ' (확인 안 됨 — 어디까지 지었는지 몰라요 · 실행 취소 = 그 짓기가 만든 것만 지우기)' : ' (적용 확인 안 됨)') : ''}` : which === 'doc' ? store.getSnapshot().undoLabels[0] : undefined
    },
  }
}

let branchCount = 0
/**
 * 여기서부터 다시(A5, TD-WRITE 승인 안전장치): 기록된 한 순간의 값을 TD 복사본(/cw_versions/v_<id>)에만 넣는다.
 * 원래 작품은 그대로, 장치·네트워크 OP는 복사하지 않고 읽기만. 앱 실행 취소 = 복사본 지우기.
 */
export async function branchFrom(moment: StructureMoment, source: 'td' | 'blender' = 'td', opts: {
  /** TIMELINE-EDIT-01: 실행 취소 단추·시간 막대에 보일 이름(없으면 "…부터 다시") */
  label?: string
  /** 복사본이 실제로 생겼을 때(적용됨·확인 안 됨) 그 id — 버전 메모를 붙이는 데 씀 */
  onMade?: (id: string) => void
} = {}): Promise<string> {
  const id = `v${(++branchCount).toString(36)}${Date.now().toString(36)}`
  const c: ExternalChange = { kind: 'branch', id, root: moment.structure.root, ops: moment.structure.ops, momentAt: moment.at, source, label: opts.label ?? `${new Date(moment.at).toLocaleTimeString()}부터 다시`, at: Date.now() }
  const r = settle(c, await sendTx(c, 'do'))
  if (opts.onMade && tdVersionsStore.get().some((v) => v.id === id)) opts.onMade(id)
  return describeResult(source, r, source === 'blender'
    ? `${new Date(moment.at).toLocaleTimeString()}의 값으로 물체 복사본을 원래 옆에 만들었어요(Blender CW_Versions 컬렉션에만, 원래 물체는 그대로) · ${EXTERNAL_MOMENT_FIDELITY}`
    : `${new Date(moment.at).toLocaleTimeString()}의 값으로 복사본을 만들었어요(우리 /cw_versions 안에만, 원래 작품은 그대로) · ${EXTERNAL_MOMENT_FIDELITY}`, 'branch')
}

/**
 * Blender 꽂기(A4 Blender, TD-WRITE 승인 안전장치): 우리 CW_Plugged 컬렉션에 target과 모양(데이터)을 같이 쓰는 새 물체를
 * 만들고 조각의 모디파이어 줄을 순서대로 그 새 물체에만 다시 만든다. 원래 물체·모양은 그대로. 앱 실행 취소 = 새 물체 지우기.
 */
async function plugBlender(item: ExternalItem, target?: string): Promise<string> {
  if (!target) return '꽂을 물체를 골라 주세요.'
  const motion = item.ops.some((o) => o.family === 'ANIM' && o.pars.some((p) => p.keys))
  const light = item.ops.some((o) => o.family === 'LIGHT'), mods = item.ops.some((o) => o.family === 'MOD')
  if (!mods && !motion && !light) return '모디파이어나 움직임이나 빛이 있는 Blender 조각만 꽂을 수 있어요(물체만 뜯은 조각은 모양 데이터가 없어요).'
  if (item.ops.some((o) => o.family !== 'OBJ' && o.family !== 'MOD' && o.family !== 'ANIM' && o.family !== 'LIGHT')) return '이 조각에는 물체·모디파이어·움직임·빛이 아닌 단계가 있어 꽂을 수 없어요.'
  if (mods && light) return '빛과 모디파이어는 한 새 물체에 함께 만들 수 없어요 — 따로 뜯어서 꽂아 주세요.'
  const id = `${item.id.replace(/[^\w-]/g, '_').slice(0, 48)}-${(++plugCount).toString(36)}${Date.now().toString(36).slice(-4)}`
  const c: ExternalChange = { kind: 'plug', id, root: item.rootPath, ops: item.ops, target, source: 'blender', label: `${item.name} → ${target} 꽂기`, at: Date.now() }
  return describeResult('blender', settle(c, await sendTx(c, 'do')), `${item.name}을(를) ${light ? `${target}의 자리에 새 빛으로` : `${target}의 모양에 새 물체로`} 꽂았어요(Blender CW_Plugged 컬렉션에만, 원래 물체는 그대로)${light ? ' · 빛은 종류·세기·색과 몇 가지 모양 값만' : ''}${motion ? ' · 움직임은 표본마다 키로 — 위치·회전·크기 곡선만, 표본 사이는 Blender 기본 보간' : ''}`)
}

/**
 * COPY-DELETE(사용자 2026-11-06 20:38): 복사본(TD 우리 /cw_versions · Blender 우리 CW_Versions)을 앱에서 지운다.
 * 되살릴 수 있게 그 복사본을 만든 기록(같은 순간의 구조)이 이번 실행에 있을 때만 — 없으면 지우지 않고 이유를 말한다.
 * 앱 실행 취소 = 같은 id·같은 값으로 다시 만들기(원래 작품은 그대로).
 */
export function canRemoveCopy(id: string): boolean {
  return externalHistory.entries().some((e) => e.kind === 'branch' && e.id === id)
}
export async function removeCopy(id: string): Promise<string> {
  const made = externalHistory.entries().find((e): e is Extract<ExternalChange, { kind: 'branch' }> => e.kind === 'branch' && e.id === id)
  if (!made) return '이 복사본은 이번 실행에서 만든 것이 아니라(되살릴 기록이 없어) 앱에서 지우지 않아요 · TD·Blender에서 직접 지울 수 있어요'
  const c: ExternalChange = { kind: 'remove-copy', id, root: made.root, ops: made.ops, momentAt: made.momentAt, source: made.source, label: `${new Date(made.momentAt).toLocaleTimeString()} 복사본 지우기`, at: Date.now() }
  return describeResult(made.source, settle(c, await sendTx(c, 'do')), `${new Date(made.momentAt).toLocaleTimeString()} 복사본을 지웠어요(우리 ${made.source === 'td' ? '/cw_versions' : 'CW_Versions'} 안만)`)
}
