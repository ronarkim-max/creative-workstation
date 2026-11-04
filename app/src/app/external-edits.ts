import { ExternalHistory, pickRedo, pickUndo, type ExternalChange } from '../loop/external-history.ts'
import type { DocumentStore } from '../model/history.ts'
import './connections.ts'
import type { ExternalItem } from '../loop/external-fragment.ts'
import { tdVersionsStore, tdViewStore, versionRoot, type StructureMoment } from '../loop/td-structure.ts'

/** 이 실행 동안의 외부 값 바꾸기 기록(TD-WRITE). 앱의 실행 취소/다시 실행과 시간 순서로 섞인다. */
export const externalHistory = new ExternalHistory()

const notConnected = Promise.resolve({ status: 'not-connected' as const })
/** forward = 하기/다시 하기, 아니면 되돌리기 */
function sendRaw(c: ExternalChange, forward: boolean): Promise<{ status: 'sent' | 'not-connected' }> {
  const x = window.creativeConnections
  if (c.kind === 'set') {
    const edit = { path: c.path, par: c.par, value: forward ? c.after : c.before }
    return (c.source === 'blender' ? x?.blenderSet?.(edit) : x?.tdSet?.(edit)) ?? notConnected
  }
  if (c.kind === 'plug' && c.source === 'blender') return (forward ? x?.blenderPlug?.({ id: c.id, target: c.target ?? '', root: c.root, ops: c.ops }) : x?.blenderUnplug?.({ id: c.id })) ?? notConnected
  if (c.kind === 'plug') return (forward ? x?.tdPlug?.({ id: c.id, root: c.root, ops: c.ops }) : x?.tdUnplug?.({ id: c.id })) ?? notConnected
  if (c.source === 'blender') return (forward ? x?.blenderBranch?.({ id: c.id, root: c.root, ops: c.ops }) : x?.blenderUnbranch?.({ id: c.id })) ?? notConnected
  return (forward ? x?.tdBranch?.({ id: c.id, root: c.root, ops: c.ops }) : x?.tdUnbranch?.({ id: c.id })) ?? notConnected
}
async function send(c: ExternalChange, forward: boolean): Promise<{ status: 'sent' | 'not-connected' }> {
  const r = await sendRaw(c, forward)
  if (r.status === 'sent' && c.kind === 'branch') {
    const root = versionRoot(c.id, c.root)
    if (forward) tdVersionsStore.add({ id: c.id, momentAt: c.momentAt, root, source: c.source })
    else { tdVersionsStore.remove(c.id); if (tdViewStore.get() === root) tdViewStore.set(null) }
  }
  return r
}

type SetChange = Extract<ExternalChange, { kind: 'set' }>
/** 외부 프로그램(TD·Blender) 값 하나를 바꾸고(바꾸기 전 값을 기록) 결과를 돌려준다. */
export async function editExternalValue(source: 'td' | 'blender', change: Omit<SetChange, 'at' | 'source' | 'kind'>): Promise<'sent' | 'not-connected'> {
  const c: ExternalChange = { ...change, kind: 'set', source, at: Date.now() }
  const r = await send(c, true)
  if (r.status === 'sent') externalHistory.record(c)
  return r.status
}

const PLUG_FAMILIES = new Set(['TOP', 'CHOP', 'SOP'])
let plugCount = 0
/**
 * 라이브러리의 외부 조각을 TD에 꽂는다(A4, TD-WRITE 승인 안전장치): TD가 우리 /cw_plugged 안에만 다시 만들고
 * 바깥 입력은 Select로 읽으며(원래 OP 불변) 우리 out_picture만 그쪽으로 바꾼다. 앱 실행 취소 = 빼기.
 * 돌려주는 것: 사람에게 보일 한 줄.
 */
export async function plugExternal(item: ExternalItem, target?: string): Promise<string> {
  if (item.source === 'blender') return plugBlender(item, target)
  const root = item.ops.find((o) => o.path === item.rootPath)
  if (!root || root.family !== 'TOP') return '지금은 그림(TOP)으로 끝나는 조각만 결과 화면에 꽂을 수 있어요.'
  const bad = item.ops.find((o) => !PLUG_FAMILIES.has(o.family))
  if (bad) return `${bad.name}(${bad.family})는 아직 꽂을 수 없어요. TOP·CHOP·SOP 단계만 다시 만들어요.`
  if (new Set(item.ops.map((o) => o.name)).size !== item.ops.length) return '조각 안에 이름이 같은 단계가 있어 꽂을 수 없어요.'
  const id = `${item.id.replace(/[^\w-]/g, '_').slice(0, 48)}-${(++plugCount).toString(36)}${Date.now().toString(36).slice(-4)}`
  const c: ExternalChange = { kind: 'plug', id, root: item.rootPath, ops: item.ops, source: 'td', label: `${item.name} 꽂기`, at: Date.now() }
  try {
    const r = await send(c, true)
    if (r.status !== 'sent') return 'TouchDesigner가 연결돼 있지 않아요'
  } catch (e) { return `꽂지 못했어요: ${e instanceof Error ? e.message : String(e)}` }
  externalHistory.record(c)
  return `${item.name}을(를) TouchDesigner 결과 앞에 끼웠어요(우리 /cw_plugged 안에만) · 실행 취소로 빼기`
}

/**
 * 앱 실행 취소/다시 실행 하나로: 작품 기록과 외부 기록 중 시간 순서로 고른다.
 * docUndone = 작품을 되돌린 시각들(다시 실행 순서용, 새 작품 변경이 생기면 비운다).
 */
export function makeUnifiedUndo(onError: (m: string) => void) {
  const docUndone: number[] = []
  const sync = (store: DocumentStore) => { const n = store.getHistory().future.length; if (docUndone.length > n) docUndone.splice(0, docUndone.length - n) }
  return {
    undo(store: DocumentStore) {
      sync(store)
      const which = pickUndo(store.getHistory().past.at(-1)?.timestamp, externalHistory.lastPastAt())
      if (which === 'doc') { const r = store.undo(); if (!r.ok) onError(r.error.message); else docUndone.push(Date.now()) }
      if (which === 'ext') { const c = externalHistory.undo(Date.now())!; void send(c, false).catch((e: unknown) => onError(String(e))) }
    },
    redo(store: DocumentStore) {
      sync(store)
      const which = pickRedo(store.getSnapshot().canRedo ? docUndone.at(-1) ?? 0 : undefined, externalHistory.lastUndoneAt())
      if (which === 'doc') { const r = store.redo(); if (!r.ok) onError(r.error.message); else docUndone.pop() }
      if (which === 'ext') { const c = externalHistory.redo()!; void send(c, true).catch((e: unknown) => onError(String(e))) }
    },
    /** 다음 실행 취소가 무엇인지(단추 설명용) */
    undoLabel(store: DocumentStore): string | undefined {
      const which = pickUndo(store.getHistory().past.at(-1)?.timestamp, externalHistory.lastPastAt())
      return which === 'ext' ? `${externalHistory.peekUndo()!.source === 'blender' ? 'Blender' : 'TouchDesigner'} ${externalHistory.peekUndo()!.label}` : which === 'doc' ? store.getSnapshot().undoLabels[0] : undefined
    },
  }
}

let branchCount = 0
/**
 * 여기서부터 다시(A5, TD-WRITE 승인 안전장치): 기록된 한 순간의 값을 TD 복사본(/cw_versions/v_<id>)에만 넣는다.
 * 원래 작품은 그대로, 장치·네트워크 OP는 복사하지 않고 읽기만. 앱 실행 취소 = 복사본 지우기.
 */
export async function branchFrom(moment: StructureMoment, source: 'td' | 'blender' = 'td'): Promise<string> {
  const id = `v${(++branchCount).toString(36)}${Date.now().toString(36)}`
  const c: ExternalChange = { kind: 'branch', id, root: moment.structure.root, ops: moment.structure.ops, momentAt: moment.at, source, label: `${new Date(moment.at).toLocaleTimeString()}부터 다시`, at: Date.now() }
  try {
    const r = await send(c, true)
    if (r.status !== 'sent') return `${source === 'blender' ? 'Blender' : 'TouchDesigner'}가 연결돼 있지 않아요`
  } catch (e) { return `만들지 못했어요: ${e instanceof Error ? e.message : String(e)}` }
  externalHistory.record(c)
  return source === 'blender'
    ? `${new Date(moment.at).toLocaleTimeString()}의 값으로 물체 복사본을 원래 옆에 만들었어요(Blender CW_Versions 컬렉션에만, 원래 물체는 그대로) · 실행 취소로 지우기`
    : `${new Date(moment.at).toLocaleTimeString()}의 값으로 복사본을 만들었어요(우리 /cw_versions 안에만, 원래 작품은 그대로) · 실행 취소로 지우기`
}

/**
 * Blender 꽂기(A4 Blender, TD-WRITE 승인 안전장치): 우리 CW_Plugged 컬렉션에 target과 모양(데이터)을 같이 쓰는 새 물체를
 * 만들고 조각의 모디파이어 줄을 순서대로 그 새 물체에만 다시 만든다. 원래 물체·모양은 그대로. 앱 실행 취소 = 새 물체 지우기.
 */
async function plugBlender(item: ExternalItem, target?: string): Promise<string> {
  if (!target) return '꽂을 물체를 골라 주세요.'
  if (!item.ops.some((o) => o.family === 'MOD')) return '모디파이어가 있는 Blender 조각만 꽂을 수 있어요(물체만 뜯은 조각은 모양 데이터가 없어요).'
  if (item.ops.some((o) => o.family !== 'OBJ' && o.family !== 'MOD')) return '이 조각에는 물체·모디파이어가 아닌 단계가 있어 꽂을 수 없어요.'
  const id = `${item.id.replace(/[^\w-]/g, '_').slice(0, 48)}-${(++plugCount).toString(36)}${Date.now().toString(36).slice(-4)}`
  const c: ExternalChange = { kind: 'plug', id, root: item.rootPath, ops: item.ops, target, source: 'blender', label: `${item.name} → ${target} 꽂기`, at: Date.now() }
  try {
    const r = await send(c, true)
    if (r.status !== 'sent') return 'Blender가 연결돼 있지 않아요'
  } catch (e) { return `꽂지 못했어요: ${e instanceof Error ? e.message : String(e)}` }
  externalHistory.record(c)
  return `${item.name}을(를) ${target}의 모양에 새 물체로 꽂았어요(Blender CW_Plugged 컬렉션에만, 원래 물체는 그대로) · 실행 취소로 빼기`
}
