/**
 * LIB-STORE-Q(사용자 승인 2026-11-07): 라이브러리 저장 장소를 하나의 인터페이스 뒤에 둔다.
 *  - file      : 데스크톱 앱 — 문서/Creative-Workstation/Library(사람이 직접 백업 가능, 같은 작품 JSON은 한 번만, 원자적 쓰기) — desktop/library-store.cjs
 *  - indexeddb : 브라우저 화면 — 이 브라우저의 큰 저장소(localStorage 약 520만 글자 한도를 벗어남)
 *  - local     : 둘 다 안 될 때 — 예전 그대로 localStorage
 * 옮기기: 새 저장소가 비어 있으면 예전 localStorage 기록(cw.library.v1)을 **복사**한다. 예전 키는 지우지 않고 더 쓰지도 않는다(되돌릴 수 있게).
 * 이미 내용이 있으면 새 저장소 것이 기준, 읽기 전에 이번 실행에서 더한 항목은 합친다(같은 ID는 새 저장소 것).
 */
import type { LibraryState } from '../loop/library.ts'
import { readLibraryChecked } from '../loop/library.ts'

export type BackendKind = 'file' | 'indexeddb' | 'local'
export interface ReadResult { json: string | null; where?: string; error?: string; missing?: string[] }
export interface LibraryBackend { kind: BackendKind; read(): Promise<ReadResult>; write(json: string): Promise<{ ok: boolean; message?: string }> }

interface Bridge { libraryRead?: () => Promise<ReadResult>; libraryWrite?: (json: string) => Promise<{ ok: boolean; message?: string }> }

const DB = 'cw-library', STORE = 'kv', KEY = 'library.v1'
function idb(): LibraryBackend {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE) }
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error)
  })
  const run = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => {
    const db = await open()
    try { return await new Promise<T>((resolve, reject) => { const t = db.transaction(STORE, mode), q = f(t.objectStore(STORE)); t.oncomplete = () => resolve(q.result); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error) }) } finally { db.close() }
  }
  return {
    kind: 'indexeddb',
    async read() { try { const v = await run('readonly', (s) => s.get(KEY)); return { json: typeof v === 'string' ? v : null, where: '이 브라우저 저장소(IndexedDB)' } } catch (e) { return { json: null, error: String(e) } } },
    async write(json) { try { await run('readwrite', (s) => s.put(json, KEY)); return { ok: true } } catch (e) { return { ok: false, message: `브라우저 저장소에 쓰지 못했어요: ${String(e)}` } } },
  }
}

export function pickBackend(w: (Window & { creativeConnections?: Bridge }) | undefined = typeof window === 'undefined' ? undefined : window): LibraryBackend | null {
  const b = w?.creativeConnections
  if (b?.libraryRead && b.libraryWrite) return { kind: 'file', read: () => b.libraryRead!(), write: (j) => b.libraryWrite!(j) }
  try { if (w && 'indexedDB' in w && w.indexedDB) return idb() } catch { /* 막힌 환경 */ }
  return null // local(예전 그대로)
}

/** 새 저장소 것 + 이번 실행에서 그 전에 더한 것(ID가 없는 것만) */
export function mergeLibraries(stored: LibraryState, current: LibraryState): LibraryState {
  const ids = new Set(stored.items.map((i) => i.id)), ext = new Set(stored.externals.map((i) => i.id))
  // 2026-11-09 PK-17 요청 (0): 도구(skills)·끌기 조작기(controls)도 같은 규칙으로 합침 — 전에는 여기서 버려져 다시 켜면 저장한 도구가 사라졌다
  const byId = <T extends { id: string }>(s: readonly T[] | undefined, c: readonly T[] | undefined): T[] => { const have = new Set((s ?? []).map((x) => x.id)); return [...(c ?? []).filter((x) => !have.has(x.id)), ...(s ?? [])] }
  const skills = byId(stored.skills, current.skills), controls = byId(stored.controls, current.controls)
  // 원리 기록(요청 PK-17 (3))도 같은 규칙 — principleId로
  // ARCHIVE-RESTORE-01: 저장소 쪽에서 보관 칸으로 옮긴 기록은, 예전 localStorage 사본(current)에 아직 지금 기록으로 남아 있어도 되살아나지 않게(보관 칸이 이김)
  const storedArchived = new Set((stored.principleArchive ?? []).map((k) => k.principleId))
  const principles = byId(stored.principles?.map((k) => ({ ...k, id: k.principleId })), current.principles?.filter((k) => !storedArchived.has(k.principleId) || stored.principles?.some((x) => x.principleId === k.principleId)).map((k) => ({ ...k, id: k.principleId }))).map(({ id: _id, ...k }) => k)
  // 보관 칸도 같은 규칙 — 지금 기록에 있는 id는 보관에서 뺌(한 기록이 두 곳에 있지 않게)
  const live = new Set(principles.map((k) => k.principleId))
  const principleArchive = byId(stored.principleArchive?.map((k) => ({ ...k, id: k.principleId })), current.principleArchive?.map((k) => ({ ...k, id: k.principleId }))).map(({ id: _id, ...k }) => k).filter((k) => !live.has(k.principleId))
  return { version: 1, items: [...current.items.filter((i) => !ids.has(i.id)), ...stored.items], externals: [...current.externals.filter((i) => !ext.has(i.id)), ...stored.externals], ...(skills.length ? { skills } : {}), ...(controls.length ? { controls } : {}), ...(principles.length ? { principles } : {}), ...(principleArchive.length ? { principleArchive } : {}) }
}

export type LoadOutcome =
  | { kind: 'migrated'; state: LibraryState; where?: string }
  | { kind: 'loaded'; state: LibraryState; where?: string; note: string; blockWrites: boolean }
  | { kind: 'error'; message: string; where?: string }

/** 처음 켤 때: 새 저장소를 읽어 지금 것(예전 localStorage에서 읽은 것 + 그 사이 더한 것)과 맞춘다. 망가졌으면 쓰지 않음(덮어서 잃지 않게) */
export async function loadFromBackend(backend: LibraryBackend, current: LibraryState): Promise<LoadOutcome> {
  const r = await backend.read()
  if (r.error) return { kind: 'error', message: `라이브러리 파일을 읽지 못했어요(그대로 두고 덮어쓰지 않아요): ${r.error}`, ...(r.where ? { where: r.where } : {}) }
  if (r.json === null) {
    const w = await backend.write(JSON.stringify(current))
    return w.ok ? { kind: 'migrated', state: current, ...(r.where ? { where: r.where } : {}) } : { kind: 'error', message: w.message ?? '새 저장소에 쓰지 못했어요', ...(r.where ? { where: r.where } : {}) }
  }
  const checked = readLibraryChecked({ getItem: () => r.json })
  if (checked.problem?.broken) return { kind: 'error', message: '라이브러리 파일의 형식을 읽을 수 없어요(그대로 두고 덮어쓰지 않아요)', ...(r.where ? { where: r.where } : {}) }
  const note = [checked.problem ? `항목 ${checked.problem.dropped}개는 모양이 달라 읽지 못했어요(파일에는 그대로)` : '', r.missing?.length ? `작품 기록 ${r.missing.length}개 파일이 없어요(그 항목의 "여기서부터 다시"는 안 돼요)` : ''].filter(Boolean).join(' · ')
  return { kind: 'loaded', state: mergeLibraries(checked.state, current), note: checked.problem ? `${note} — 읽지 못한 항목을 덮어 잃지 않게 이번 실행에선 파일에 쓰지 않아요` : note, blockWrites: !!checked.problem, ...(r.where ? { where: r.where } : {}) }
}
