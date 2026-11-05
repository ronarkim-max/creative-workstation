/**
 * 라이브러리: 잡은 덩어리와 조각을 같은 곳에 보관한다(크기만 다른 같은 것).
 * 작품과 별개로 사용자 컴퓨터에 남아 다른 작품에서도 꺼내 쓴다.
 *
 * 저장은 실패할 수 있다(용량 초과, 저장 차단). 실패를 숨기지 않고 결과로 돌려준다.
 */
import { measureTraits, recordFrames, type CaptureRecord, type MotionTraits } from './capture.ts'
import { cleanExternal, type ExternalItem } from './external-fragment.ts'

export const LIBRARY_KEY = 'cw.library.v1'
export const MAX_ITEMS = 200
export const MAX_NAME = 120
export const MAX_TAG = 40
export const MAX_TAGS = 16

export interface LibraryItem {
  id: string
  /** 'capture' = 잡은 덩어리(그때 구조 포함). 이후 조각 종류가 늘어난다(FRAG-01). */
  kind: 'capture'
  name: string
  /** 이름을 사람이 고쳤는지(자동 이름과 구분) */
  nameEdited: boolean
  folder: string
  tags: string[]
  createdAt: number
  seconds: number
  media: string[]
  traits: MotionTraits
  /** 미리보기 곡선(속도, 0~1 정규화 전 값) */
  preview: number[]
  record: CaptureRecord
  /** 화면에서 고른 물체를 뜯은 경우(사용자 정정 2026-11-03). 없으면 시간 구간으로 잡은 것. */
  object?: ObjectPart
}

/** 물체 뜯기: 무엇을 골랐는지 + 만드는 규칙(실제 그래프 부분) + 사람이 함께 넣기로 고른 연결된 것. */
export interface ObjectPart {
  particles: number[]
  shapes: string[]
  /** 고른 물체의 실제 궤적(첫 물체, x,y 번갈아, 0~1) */
  path: number[]
  /** 움직임을 만드는 규칙 노드 ID(직접 추적) */
  ruleNodeIds: string[]
  /** 사람이 함께 넣기로 고른 연결된 출력 노드 ID */
  includedIds: string[]
  /** 규칙 + 함께 넣은 것만 담은 그래프 부분({nodes, edges} JSON) */
  ruleJson: string
}

const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
function cleanObject(v: unknown): ObjectPart | undefined {
  if (typeof v !== 'object' || v === null) return undefined
  const o = v as Record<string, unknown>
  const ints = (a: unknown) => Array.isArray(a) && a.every((x) => Number.isInteger(x) && (x as number) >= 0)
  if (!ints(o.particles) || !isStrArr(o.shapes) || !isNumArr(o.path) || !isStrArr(o.ruleNodeIds) || !isStrArr(o.includedIds) || typeof o.ruleJson !== 'string') return undefined
  return { particles: o.particles as number[], shapes: o.shapes, path: o.path, ruleNodeIds: o.ruleNodeIds, includedIds: o.includedIds, ruleJson: o.ruleJson }
}

export interface LibraryState {
  version: 1
  items: LibraryItem[]
  /** 외부 프로그램 조각(LIB-EXT, 2026-11-04). 옛 저장본에는 없다 → 빈 목록. 같은 서랍에 함께 보인다. */
  externals: ExternalItem[]
}

export type LibraryResult = { ok: true; state: LibraryState } | { ok: false; message: string; state: LibraryState }

export const emptyLibrary = (): LibraryState => ({ version: 1, items: [], externals: [] })

const isStr = (v: unknown): v is string => typeof v === 'string'
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isNumArr = (v: unknown): v is number[] => Array.isArray(v) && v.every(isNum)

function cleanItem(v: unknown): LibraryItem | null {
  if (typeof v !== 'object' || v === null) return null
  const o = v as Record<string, unknown>
  const r = o.record as Record<string, unknown> | undefined
  if (!isStr(o.id) || o.kind !== 'capture' || !isStr(o.name) || !isNum(o.createdAt) || !isNum(o.seconds)) return null
  if (!r || !isNumArr(r.t) || !isNumArr(r.wind) || !isNumArr(r.speed) || !isStr(r.projectJson) || !isNum(r.revision)) return null
  if (r.t.length !== r.wind.length || r.t.length !== r.speed.length) return null
  const gaps = Array.isArray(r.gaps) ? r.gaps.filter((g): g is [number, number] => Array.isArray(g) && g.length === 2 && isNum(g[0]) && isNum(g[1])) : []
  const record: CaptureRecord = { t: r.t, wind: r.wind, speed: r.speed, gaps, truncated: r.truncated === true, projectJson: r.projectJson, revision: r.revision, ...(Number.isInteger(r.firstRevision) && (r.firstRevision as number) >= 0 ? { firstRevision: r.firstRevision as number } : {}) }
  return {
    id: o.id,
    kind: 'capture',
    name: o.name.slice(0, MAX_NAME),
    nameEdited: o.nameEdited === true,
    folder: isStr(o.folder) ? o.folder.slice(0, MAX_TAG) : '',
    tags: Array.isArray(o.tags) ? o.tags.filter(isStr).map((t) => t.slice(0, MAX_TAG)).slice(0, MAX_TAGS) : [],
    createdAt: o.createdAt,
    seconds: o.seconds,
    media: Array.isArray(o.media) ? o.media.filter(isStr) : [],
    traits: measureTraits(recordFrames(record)),
    preview: isNumArr(o.preview) ? o.preview : [],
    record,
    ...(o.object !== undefined && cleanObject(o.object) ? { object: cleanObject(o.object) } : {}),
  }
}

/** 손상되거나 읽을 수 없으면 빈 라이브러리(작업은 막지 않는다). 읽을 수 있는 항목만 살린다. */
export function readLibrary(storage: Pick<Storage, 'getItem'> | null): LibraryState {
  try {
    const raw = storage?.getItem(LIBRARY_KEY)
    if (!raw) return emptyLibrary()
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null || (parsed as { version?: unknown }).version !== 1) return emptyLibrary()
    const items = (parsed as { items?: unknown }).items
    const externals = (parsed as { externals?: unknown }).externals
    return {
      version: 1,
      items: Array.isArray(items) ? items.map(cleanItem).filter((x): x is LibraryItem => x !== null).slice(0, MAX_ITEMS) : [],
      externals: Array.isArray(externals) ? externals.map(cleanExternal).filter((x): x is ExternalItem => x !== null).slice(0, MAX_ITEMS) : [],
    }
  } catch {
    return emptyLibrary()
  }
}

/**
 * Q-05 (품질 감사): 읽다가 깨졌거나 버린 항목이 있으면, 다음 저장이 원래 기록을 덮어 영영 잃지 않도록 알린다.
 * dropped = 모양이 맞지 않아 읽지 못한 항목 수(캡처+외부), broken = 기록 자체를 읽을 수 없음. raw = 원래 기록 그대로.
 */
export function readLibraryChecked(storage: Pick<Storage, 'getItem'> | null): { state: LibraryState; problem: { raw: string; dropped: number; broken: boolean } | null } {
  let raw: string | null | undefined
  try { raw = storage?.getItem(LIBRARY_KEY) } catch { return { state: emptyLibrary(), problem: null } }
  if (!raw) return { state: emptyLibrary(), problem: null }
  const state = readLibrary(storage)
  let total = 0, broken = false
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; items?: unknown; externals?: unknown }
    if (typeof parsed !== 'object' || parsed === null || parsed.version !== 1) broken = true
    else total = (Array.isArray(parsed.items) ? parsed.items.length : 0) + (Array.isArray(parsed.externals) ? parsed.externals.length : 0)
  } catch { broken = true }
  const dropped = broken ? 0 : Math.max(0, total - state.items.length - state.externals.length)
  return { state, problem: broken || dropped > 0 ? { raw, dropped, broken } : null }
}
export const LIBRARY_BACKUP_KEY = 'cw.library.v1.unreadable'

export function writeLibrary(storage: Pick<Storage, 'setItem'> | null, state: LibraryState): LibraryResult {
  if (!storage) return { ok: false, message: '라이브러리를 이 환경에 저장할 수 없습니다. 이번 실행 동안만 유지됩니다.', state }
  try {
    storage.setItem(LIBRARY_KEY, JSON.stringify(state))
    return { ok: true, state }
  } catch {
    return { ok: false, message: '라이브러리 저장 공간이 부족해 저장하지 못했습니다. 오래된 항목을 지우면 다시 저장됩니다.', state }
  }
}

export function addItem(state: LibraryState, item: LibraryItem): LibraryState | { error: string } {
  if (state.items.length >= MAX_ITEMS) return { error: `라이브러리는 최대 ${MAX_ITEMS}개까지 보관합니다. 지우고 다시 잡아 주세요.` }
  return { ...state, items: [item, ...state.items] }
}

export function renameItem(state: LibraryState, id: string, name: string): LibraryState {
  const clean = name.trim().slice(0, MAX_NAME)
  if (!clean) return state
  return { ...state, items: state.items.map((i) => (i.id === id ? { ...i, name: clean, nameEdited: true } : i)), externals: state.externals.map((i) => (i.id === id ? { ...i, name: clean, nameEdited: true } : i)) }
}

export function setTags(state: LibraryState, id: string, tags: readonly string[]): LibraryState {
  const clean = [...new Set(tags.map((t) => t.trim().slice(0, MAX_TAG)).filter(Boolean))].slice(0, MAX_TAGS)
  return { ...state, items: state.items.map((i) => (i.id === id ? { ...i, tags: clean } : i)), externals: state.externals.map((i) => (i.id === id ? { ...i, tags: clean } : i)) }
}

export function setFolder(state: LibraryState, id: string, folder: string): LibraryState {
  return { ...state, items: state.items.map((i) => (i.id === id ? { ...i, folder: folder.trim().slice(0, MAX_TAG) } : i)), externals: state.externals.map((i) => (i.id === id ? { ...i, folder: folder.trim().slice(0, MAX_TAG) } : i)) }
}

export function removeItem(state: LibraryState, id: string): LibraryState {
  return { ...state, items: state.items.filter((i) => i.id !== id), externals: state.externals.filter((i) => i.id !== id) }
}

/** 이름·태그·폴더 검색(대소문자 무시), 최근 순. */
export function searchItems(state: LibraryState, query: string, folder: string | null = null): LibraryItem[] {
  const q = query.trim().toLowerCase()
  return state.items
    .filter((i) => folder === null || i.folder === folder)
    .filter((i) => !q || i.name.toLowerCase().includes(q) || i.tags.some((t) => t.toLowerCase().includes(q)) || i.folder.toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function folders(state: LibraryState): string[] {
  return [...new Set([...state.items, ...state.externals].map((i) => i.folder).filter(Boolean))].sort()
}

export function addExternal(state: LibraryState, item: ExternalItem): LibraryState | { error: string } {
  if (state.externals.length >= MAX_ITEMS) return { error: `외부 조각은 최대 ${MAX_ITEMS}개까지 보관합니다. 지우고 다시 뜯어 주세요.` }
  return { ...state, externals: [item, ...state.externals] }
}

/** 외부 조각 검색(이름·태그·폴더), 최근 순. */
export function searchExternals(state: LibraryState, query: string, folder: string | null = null): ExternalItem[] {
  const q = query.trim().toLowerCase()
  return state.externals
    .filter((i) => folder === null || i.folder === folder)
    .filter((i) => !q || i.name.toLowerCase().includes(q) || i.tags.some((t) => t.toLowerCase().includes(q)) || i.folder.toLowerCase().includes(q))
    .sort((a, b) => b.createdAt - a.createdAt)
}
