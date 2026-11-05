/**
 * PROJECT-RECOVERY-01 (품질 감사 Q-03, P0): 저장하지 않은 작업을 잃지 않게.
 *
 * - 자동 저장: 작품이 바뀌면 잠시 뒤 이 컴퓨터(localStorage)에 작품 전체를 쓴다. 실패(용량·차단)는 숨기지 않는다.
 * - 직전 작업: 다른 작품으로 바꾸기 직전의 작업을 따로 하나 남긴다(바꾼 뒤에도 되찾을 수 있게).
 * - 복구: 다시 켰을 때 저장하지 않은 작업이 남아 있으면 이어서 할지 묻는다.
 * 읽을 때는 작품 파일 열기와 같은 엄격한 검사(parseProject)를 거친다. 깨진 기록은 지우지 않고 알린다.
 * ASSUMPTION: 한 컴퓨터·한 창 기준. 버전(이번 실행의 갈래)은 자동 저장에 넣지 않는다(기존 그대로 실행 동안만).
 */
import { parseProject, serializeProject } from '../model/session.ts'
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

export function writeAutosave(storage: Storage, project: Project, dirty: boolean, at: number, key = AUTOSAVE_KEY): string | null {
  try {
    const record: AutosaveRecord = { v: 1, at, dirty, project: serializeProject(project) }
    storage.setItem(key, JSON.stringify(record))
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
