/**
 * PROJECT-RECOVERY-01 (품질 감사 Q-03, P0): 저장하지 않은 작업을 잃지 않게.
 *
 * - 자동 저장: 작품이 바뀌면 잠시 뒤 이 컴퓨터(localStorage)에 작품 전체를 쓴다. 실패(용량·차단)는 숨기지 않는다.
 * - 직전 작업: 다른 작품으로 바꾸기 직전의 작업을 따로 하나 남긴다(바꾼 뒤에도 되찾을 수 있게).
 * - 복구: 다시 켰을 때 저장하지 않은 작업이 남아 있으면 이어서 할지 묻는다.
 * 읽을 때는 작품 파일 열기와 같은 엄격한 검사(parseProject)를 거친다. 깨진 기록은 지우지 않고 알린다.
 * 데스크톱은 같은 기록을 앱 데이터 폴더 파일로도 남긴다(AUTOSAVE-DISK-01 · desktop/autosave-disk.cjs) — 다시 켤 때 둘 중 더 새 것을 묻는다(recovery-ui).
 * ASSUMPTION: 한 컴퓨터·한 창 기준. 버전(실험 갈래)도 자동 저장한다(Q-03 확장 · FX-02: 같은 2초 상한 + 디스크 칸 'versions' — version-autosave.ts).
 */
import { parseProject, serializeProject } from '../model/session.ts'
import { serializeProject as serializePlain } from '../model/format.ts'
import type { Project } from '../model/types.ts'

export const AUTOSAVE_KEY = 'cw.autosave.v1'
export const PREVIOUS_KEY = 'cw.autosave.previous.v1'

export interface AutosaveRecord {
  v: 1
  /** 쓴 시각(ms) */
  at: number
  /** 파일로 저장한 뒤 바뀐 것이 있는지(복구를 물을지) */
  dirty: boolean
  project: string
}

export type AutosaveRead = { ok: true; at: number; dirty: boolean; document: Project } | { ok: false; reason: string } | null

/** 자동 저장 기록 한 줄(이 컴퓨터 저장소와 디스크 파일에 같은 글을 씀 — AUTOSAVE-DISK-01) */
export function autosaveText(project: Project, dirty: boolean, at: number): string {
  const record: AutosaveRecord = { v: 1, at, dirty, project: serializeProject(project) }
  return JSON.stringify(record)
}

export function writeAutosave(storage: Storage, project: Project, dirty: boolean, at: number, key = AUTOSAVE_KEY, text?: string): string | null {
  try {
    storage.setItem(key, text ?? autosaveText(project, dirty, at))
    return null
  } catch (e) {
    return `자동 저장을 하지 못했어요(${e instanceof Error ? e.name : '알 수 없음'}) · 파일로 저장해 두세요`
  }
}

/** 남아 있는 자동 저장. 없으면 null. 깨졌으면 이유(지우지 않음). */
export function readAutosave(storage: Storage, key = AUTOSAVE_KEY): AutosaveRead {
  let text: string | null
  try { text = storage.getItem(key) } catch { return { ok: false, reason: '이 컴퓨터 저장소를 읽을 수 없어요' } }
  if (text === null) return null
  return parseAutosave(text)
}

/** 기록 글 → 작품(작품 파일 열기와 같은 엄격한 검사). 디스크 파일에서 읽은 글도 같은 길로 */
export function parseAutosave(text: string): Exclude<AutosaveRead, null> {
  let rec: Partial<AutosaveRecord>
  try { rec = JSON.parse(text) as Partial<AutosaveRecord> } catch { return { ok: false, reason: '자동 저장 기록이 깨졌어요' } }
  if (rec?.v !== 1 || typeof rec.at !== 'number' || !Number.isFinite(rec.at) || typeof rec.dirty !== 'boolean' || typeof rec.project !== 'string') return { ok: false, reason: '자동 저장 기록의 모양이 달라요' }
  const parsed = parseProject(rec.project)
  if (!parsed.ok) return { ok: false, reason: `자동 저장된 작품을 열 수 없어요: ${parsed.error.message}` }
  return { ok: true, at: rec.at, dirty: rec.dirty, document: parsed.document }
}

/** 다른 작품으로 바꾸기 직전: 지금 작업을 "직전 작업"으로 따로 남긴다. */
export function keepPrevious(storage: Storage, project: Project, at: number): string | null {
  return writeAutosave(storage, project, true, at, PREVIOUS_KEY)
}

export function clearAutosave(storage: Storage): void {
  try { storage.removeItem(AUTOSAVE_KEY) } catch { /* 저장소가 막혀 있으면 지울 것도 없다 */ }
}

// ---- 버전(실험 갈래)도 자동 저장 (Q-03 확장: 전에는 앱을 다시 켜면 버전 나무가 모두 사라졌음) ----
export const VERSIONS_KEY = 'cw.autosave.versions.v1'
export const PREVIOUS_VERSIONS_KEY = 'cw.autosave.previous.versions.v1'
export const MAX_SAVED_VERSIONS = 32

/** 저장하는 한 버전: 갈라질 때 작품(base)과 지금 작품. 버전 안의 실행 취소 기록은 저장하지 않는다(ASSUMPTION). */
export interface SavedVersion {
  id: string
  name: string
  startT: number
  sourceId: string | null
  parentId: string | null | 'unknown'
  createdAt: number
  fidelity?: { level: 'deterministic-mock' | 'approximate'; short: string; lines: string[] }
  candidate?: boolean
  starred?: boolean
  baseRevision: number
  base: Project
  current: Project
}

/** 버전 기록 한 줄(이 컴퓨터 저장소와 디스크 파일 칸 'versions'에 같은 글 — FX-02). workId = 이 버전들이 갈라져 나온 작품의 id(다른 작품에 잘못 붙지 않게) */
export function versionsText(workId: string, versions: readonly SavedVersion[], at: number): string {
  const list = versions.slice(-MAX_SAVED_VERSIONS).map((v) => ({ ...v, base: serializePlain(v.base), current: serializePlain(v.current) /* EXT-STATE-01: 버전에는 지금 바깥 앱 사본을 덧붙이지 않음 */ }))
  return JSON.stringify({ v: 1, at, workId, versions: list })
}
export function writeVersions(storage: Storage, workId: string, versions: readonly SavedVersion[], at: number, key = VERSIONS_KEY, text?: string): string | null {
  try {
    storage.setItem(key, text ?? versionsText(workId, versions, at))
    return versions.length > MAX_SAVED_VERSIONS ? `버전이 많아 최근 ${MAX_SAVED_VERSIONS}개만 이 컴퓨터에 자동 저장했어요` : null
  } catch (e) {
    return `버전을 자동 저장하지 못했어요(${e instanceof Error ? e.name : '알 수 없음'})`
  }
}

/** 남아 있는 버전들. 읽을 수 없는 버전은 버리고 그 수를 센다(기록 자체는 지우지 않음). */
export function readVersions(storage: Storage, workId: string, key = VERSIONS_KEY): VersionsRead {
  let text: string | null
  try { text = storage.getItem(key) } catch { return { versions: [], dropped: 0 } }
  if (text === null) return { versions: [], dropped: 0 }
  return parseVersions(text, workId)
}
/** at = 기록을 쓴 시각(디스크 기록과 어느 것이 새로운지 — FX-02) · 없으면 읽지 못함 */
export type VersionsRead = { versions: SavedVersion[]; dropped: number; at?: number }
/** 기록 글 → 버전들(디스크 파일에서 읽은 글도 같은 길로) */
export function parseVersions(text: string, workId: string): VersionsRead {
  let rec: { v?: unknown; at?: unknown; workId?: unknown; versions?: unknown }
  try { rec = JSON.parse(text) as typeof rec } catch { return { versions: [], dropped: 1 } }
  if (rec?.v !== 1 || !Array.isArray(rec.versions)) return { versions: [], dropped: 1 }
  if (rec.workId !== workId) return { versions: [], dropped: 0 } // 다른 작품의 버전
  const out: SavedVersion[] = []
  let dropped = 0
  for (const raw of rec.versions as Record<string, unknown>[]) {
    const str = (x: unknown, max: number) => typeof x === 'string' && x.length >= 1 && x.length <= max
    const fin = (x: unknown) => typeof x === 'number' && Number.isFinite(x)
    const parent = raw?.parentId
    if (!raw || !str(raw.id, 128) || !str(raw.name, 120) || !fin(raw.startT) || !fin(raw.createdAt) || !fin(raw.baseRevision) || !(raw.sourceId === null || str(raw.sourceId, 128)) || !(parent === null || parent === 'unknown' || str(parent, 128)) || typeof raw.base !== 'string' || typeof raw.current !== 'string') { dropped++; continue }
    const base = parseProject(raw.base), current = parseProject(raw.current)
    if (!base.ok || !current.ok) { dropped++; continue }
    const f = raw.fidelity as SavedVersion['fidelity'] | undefined
    const fidelity = f && (f.level === 'deterministic-mock' || f.level === 'approximate') && typeof f.short === 'string' && Array.isArray(f.lines) && f.lines.every((l) => typeof l === 'string') ? { level: f.level, short: f.short, lines: [...f.lines] } : undefined
    out.push({ id: raw.id as string, name: raw.name as string, startT: raw.startT as number, sourceId: raw.sourceId as string | null, parentId: parent as SavedVersion['parentId'], createdAt: raw.createdAt as number, baseRevision: raw.baseRevision as number, base: base.document, current: current.document, ...(fidelity ? { fidelity } : {}), ...(raw.candidate === true ? { candidate: true } : {}), ...(raw.starred === true ? { starred: true } : {}) })
  }
  return { versions: out, dropped, ...(typeof rec.at === 'number' && Number.isFinite(rec.at) ? { at: rec.at } : {}) }
}

/** 자동 저장된 버전을 "직전 작업" 쪽으로 옮긴다(다른 작품으로 바꾸기 직전). */
export function keepPreviousVersions(storage: Storage): void {
  try { const t = storage.getItem(VERSIONS_KEY); if (t !== null) storage.setItem(PREVIOUS_VERSIONS_KEY, t) } catch { /* 저장소가 막혀 있으면 할 수 없음 */ }
}

// ---- CRASH-REC-01: 계속 바뀌는 동안에도 자동 저장 · 화면이 죽어 다시 띄웠을 때 알림 ----
export const AUTOSAVE_DELAY_MS = 800
/** 계속 바뀌어도(외부 값 잇기·AI 짓기가 1초에 여러 번 고침) 이만큼 안에는 한 번 쓴다 — 전에는 바뀔 때마다 기다림을 새로 시작해 바뀜이 멈출 때까지 한 번도 안 썼음 */
export const AUTOSAVE_MAX_WAIT_MS = 2000

/** 처음 안 쓴 바뀜이 생긴 시각(pendingSince)부터 따져 다음 쓰기까지 기다릴 ms */
export function autosaveDelay(pendingSince: number, at: number, delay = AUTOSAVE_DELAY_MS, maxWait = AUTOSAVE_MAX_WAIT_MS): number {
  return Math.max(0, Math.min(delay, pendingSince + maxWait - at))
}

const CRASH_REASON: Record<string, string> = { crashed: '오류로 멈춤', oom: '메모리 부족', killed: '강제로 꺼짐', 'abnormal-exit': '비정상 종료', 'launch-failed': '켜지 못함', 'integrity-failure': '무결성 오류', 'memory-eviction': '메모리 회수' }
/** main이 화면을 다시 띄웠을 때 알릴 한 줄. 무엇을 잃었을 수 있는지까지 정직하게 */
export function crashLine(note: { reason: string; times: number }, unsaved: boolean): string {
  const why = CRASH_REASON[note.reason] ?? note.reason
  const head = `앱 화면이 갑자기 꺼져(${why}${note.times > 1 ? ` · 1분 안에 ${note.times}번째` : ''}) 다시 띄웠어요`
  const tail = '꺼지기 직전 1~2초의 편집은 빠졌을 수 있어요'
  return unsaved
    ? `${head} · 저장하지 않은 작업은 이 컴퓨터에 자동 저장돼 있어요("이어서 하기"로 되찾기) — ${tail}`
    : `${head} · 이 컴퓨터에 남은 저장하지 않은 작업은 없어요 — ${tail}`
}

// ---- AUTOSAVE-DISK-01(요청표 97): 디스크 파일 기록과 이 컴퓨터 저장소 기록 중 무엇을 복구 후보로 ----
/** disk가 local보다 새로우면 disk. 이 컴퓨터 저장소 기록이 깨졌으면 그대로 둔다(사람이 보기 전에는 덮지 않음 — 깨진 기록을 먼저 보임) */
export function newerRecord(local: AutosaveRead, disk: AutosaveRead): AutosaveRead {
  if (!disk || !disk.ok) return local
  if (local && !local.ok) return local
  return !local || disk.at > local.at ? disk : local
}
