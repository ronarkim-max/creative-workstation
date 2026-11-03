/**
 * 여기서부터 다시 (지나간 순간 편집 = 그 순간에서 분기, #40).
 *
 * 잡은 덩어리에 들어 있는 "그때 작품 구조"를 시작점으로 새 버전을 만든다.
 * 원래 작품은 그대로 흐르고, 새 버전에서 고친 값만 나중에 골라 가져온다(BRANCH-01 / 기존 실험 채택 경로).
 * MOCK 결과는 같은 seed·시각이면 같게 움직이므로, 두 버전을 잡은 순간의 시각부터 나란히 돌리면
 * 차이는 사람이 고친 부분에서만 생긴다(기록된 입력으로 재생).
 */
import { createDocumentStore } from '../model/history.ts'
import { parseProject, type Experiment } from '../model/session.ts'
import type { LibraryItem } from './library.ts'

export interface Version {
  id: string
  name: string
  experiment: Experiment
  /** 이 버전을 돌리기 시작할 결과 시계(초) — 잡은 구간의 시작 */
  startT: number
  /** 출처 라이브러리 항목(없으면 일반 실험) */
  sourceId: string | null
}

export function versionFromCapture(item: LibraryItem, id: string): Version | { error: string } {
  const parsed = parseProject(item.record.projectJson)
  if (!parsed.ok) return { error: `잡은 순간의 구조를 열 수 없어요: ${parsed.error.message}` }
  const base = Object.freeze({ document: structuredClone(parsed.document), revision: item.record.revision })
  const experiment: Experiment = Object.freeze({ base, store: createDocumentStore(structuredClone(parsed.document)) })
  return { id, name: `다시: ${item.name}`, experiment, startT: item.record.t[0] ?? 0, sourceId: item.id }
}
