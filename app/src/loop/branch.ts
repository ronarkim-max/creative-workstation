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
  /** 어느 버전에서 갈라졌나(null = 원래 작품). 잡은 것이 이번 실행에서 어느 버전에서 잡혔는지 모르면 'unknown'. */
  parentId?: string | null | 'unknown'
  /** 만든 시각(나무 순서) */
  createdAt?: number
}

export function versionFromCapture(item: LibraryItem, id: string): Version | { error: string } {
  const parsed = parseProject(item.record.projectJson)
  if (!parsed.ok) return { error: `잡은 순간의 구조를 열 수 없어요: ${parsed.error.message}` }
  const base = Object.freeze({ document: structuredClone(parsed.document), revision: item.record.revision })
  const experiment: Experiment = Object.freeze({ base, store: createDocumentStore(structuredClone(parsed.document)) })
  return { id, name: `다시: ${item.name}`, experiment, startT: item.record.t[0] ?? 0, sourceId: item.id, createdAt: Date.now() }
}

/** 이 버전이 갈라진 뒤 바뀐 것: 값(같은 노드·매개변수의 기본값), 노드 더함·뺌, 연결 수 차이. */
export function versionChanges(v: Version): { params: number; added: number; removed: number; edges: number } {
  const a = v.experiment.base.document.composition, b = v.experiment.store.getCommittedState().document.composition
  let params = 0, added = 0, removed = 0
  for (const [id, node] of Object.entries(b.nodes)) {
    const was = a.nodes[id]
    if (!was) { added++; continue }
    for (const p of node.params) { const q = was.params.find((x) => x.id === p.id); if (!q || !Object.is(q.base, p.base)) params++ }
  }
  for (const id of Object.keys(a.nodes)) if (!b.nodes[id]) removed++
  return { params, added, removed, edges: Object.keys(b.edges).length - Object.keys(a.edges).length }
}

export interface VersionTreeNode { version: Version; children: VersionTreeNode[] }
/**
 * 버전 나무(BRANCH-01 버전 나무·목록): 원래 작품을 뿌리로, 갈라진 버전을 가지로. 부모가 없어졌거나 모르면 따로 모은다.
 * 같은 부모 아래는 만든 순서.
 */
export function versionTree(versions: readonly Version[]): { roots: VersionTreeNode[]; unknown: VersionTreeNode[] } {
  const byId = new Map(versions.map((v) => [v.id, { version: v, children: [] as VersionTreeNode[] }]))
  const roots: VersionTreeNode[] = [], unknown: VersionTreeNode[] = []
  for (const v of versions) {
    const node = byId.get(v.id)!, p = v.parentId ?? null
    if (p === null) roots.push(node)
    else if (p !== 'unknown' && p !== v.id && byId.has(p)) byId.get(p)!.children.push(node)
    else unknown.push(node)
  }
  // 순환 방지: 뿌리·모름에서 닿지 않는 것은 모름으로
  const reach = new Set<string>(), walk = (n: VersionTreeNode) => { if (reach.has(n.version.id)) return; reach.add(n.version.id); n.children.forEach(walk) }
  roots.forEach(walk); unknown.forEach(walk)
  for (const n of byId.values()) if (!reach.has(n.version.id)) { unknown.push(n); walk(n) }
  return { roots, unknown }
}

export interface PickedChange { nodeId: string; paramId: string; label: string; before: number; after: number }
/**
 * 결과에서 고른 것만 가져오기: 고른 물체를 만드는 규칙 노드(와 함께 넣은 것) 안에서 이 버전이 갈라진 뒤 바꾼 값.
 * 노드 더함·뺌·연결 바꿈은 아직 가져오지 않는다(값만).
 */
export function objectChanges(v: Version, nodeIds: readonly string[]): PickedChange[] {
  const a = v.experiment.base.document.composition.nodes, b = v.experiment.store.getCommittedState().document.composition.nodes
  const out: PickedChange[] = []
  for (const id of new Set(nodeIds)) {
    const now = b[id], was = a[id]
    if (!now || !was) continue
    for (const p of now.params) {
      const q = was.params.find((x) => x.id === p.id)
      if (q && !Object.is(q.base, p.base)) out.push({ nodeId: id, paramId: p.id, label: `${now.label} · ${p.label}`, before: q.base, after: p.base })
    }
  }
  return out
}
