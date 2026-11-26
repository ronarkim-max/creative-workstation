/** 버전 ↔ 자동 저장 모양 (Q-03 확장). 버전 안의 실행 취소 기록은 저장하지 않는다 — 다시 켜면 그 버전의 지금 상태에서 시작. */
import { createDocumentStore } from '../model/history.ts'
import type { Version } from '../loop/branch.ts'
import type { SavedVersion } from './recovery.ts'

export function toSaved(v: Version): SavedVersion {
  return {
    id: v.id, name: v.name, startT: v.startT, sourceId: v.sourceId, parentId: v.parentId ?? null, createdAt: v.createdAt ?? 0,
    baseRevision: v.experiment.base.revision, base: v.experiment.base.document, current: v.experiment.store.getCommittedState().document,
    ...(v.fidelity ? { fidelity: v.fidelity } : {}), ...(v.candidate ? { candidate: true } : {}), ...(v.starred ? { starred: true } : {}),
  }
}

/** KEEP-STARRED-01: 이 컴퓨터에 남길 버전 — 후보는 별표 한 것만 */
export function keptVersions<V extends { candidate?: boolean; starred?: boolean }>(list: readonly V[]): V[] {
  return list.filter((v) => !v.candidate || v.starred)
}

export function fromSaved(s: SavedVersion): Version {
  const base = Object.freeze({ document: structuredClone(s.base), revision: s.baseRevision })
  const experiment = Object.freeze({ base, store: createDocumentStore(structuredClone(s.current)) })
  return { id: s.id, name: s.name, experiment, startT: s.startT, sourceId: s.sourceId, parentId: s.parentId, createdAt: s.createdAt, ...(s.fidelity ? { fidelity: s.fidelity } : {}), ...(s.candidate ? { candidate: true } : {}), ...(s.starred ? { starred: true } : {}) }
}

/** 4차 ②: 되살린 버전 → 앱 상태. 더 새 빈 목록이면 비운다(옛 버전을 남기지 않음) */
export function restoredState(r: { versions: readonly SavedVersion[]; dropped?: number; at?: number }): { versions: Version[]; versionId: string | null; experiment: Version['experiment'] | null } {
  const versions = r.versions.map(fromSaved), last = versions.at(-1)
  return { versions, versionId: last?.id ?? null, experiment: last?.experiment ?? null }
}
