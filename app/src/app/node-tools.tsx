import { useState, useSyncExternalStore } from 'react'
import type { Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import type { DocumentStore } from '../model/history.ts'
import { createSeedProject } from '../model/seed.ts'
import { simNode } from '../loop/particles.ts'
import { transaction } from './editing.ts'

const catalog = [
  ['source', '입력 · Sensor/Noise'], ['mapper', '변환 · Mapper'],
  ['audio', '오디오 · FM'], ['visual', '영상 · Particle Motion'], ['sim', '영상 · 입자 시뮬레이션(실제)'], ['output', '결과 · Result'],
] as const
export type CatalogKind = typeof catalog[number][0]
type Add = Extract<Op, { type: 'node.add' }>
function checkId(project: Project, id: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id) || ['__proto__', 'constructor', 'prototype'].includes(id) || Object.hasOwn(project.composition.nodes, id)) {
    throw Error('새 노드 ID가 유효하지 않거나 이미 사용 중입니다.')
  }
}
export function buildNodeAdd(project: Project, kind: CatalogKind, newId: string): Add {
  checkId(project, newId)
  if (!catalog.some(([value]) => value === kind)) throw Error('지원하지 않는 노드 종류입니다.')
  const seed = createSeedProject()
  const template = kind === 'sim' ? simNode() : Object.values(seed.composition.nodes).find(node => node.kind === kind)!
  const node = structuredClone(template); node.id = newId
  // NODE-ADD-OVERLAP(real-app 2026-11-07): 새 노드가 늘 왼쪽 위 근처에 놓여 Mapper 같은 기존 노드를 덮었다.
  // 이제 지금 노드들 아래 빈 줄(가장 아래 노드 + 160)의 왼쪽 끝에 놓는다. 노드가 없으면 예전 자리.
  const placed = project.composition.nodeOrder.map((id) => project.layout.nodes[id]).filter((p): p is { x: number; y: number } => !!p && Number.isFinite(p.x) && Number.isFinite(p.y))
  if (!placed.length) return { type: 'node.add', args: { node, position: { x: 80, y: 80 } } }
  const clamp = (v: number) => Math.max(-100000, Math.min(100000, v))
  return { type: 'node.add', args: { node, position: { x: clamp(Math.min(...placed.map((p) => p.x))), y: clamp(Math.max(...placed.map((p) => p.y)) + 160) } } }
}
export function buildNodeClone(project: Project, sourceId: string, newId: string): Add {
  checkId(project, newId)
  if (!Object.hasOwn(project.composition.nodes, sourceId)) throw Error('복제할 노드가 없습니다.')
  const node = structuredClone(project.composition.nodes[sourceId]!)
  node.id = newId; node.label = node.label.slice(0, 125) + ' 복사'
  const original = project.layout.nodes[sourceId]
  if (!original || !Number.isFinite(original.x) || !Number.isFinite(original.y)) return { type: 'node.add', args: { node, position: { x: 80, y: 80 } } }
  // NODE-ADD-OVERLAP: 복제본은 원래 노드 바로 아래, 다른 노드와 겹치면 빈 자리가 나올 때까지 더 아래로(원래 노드를 덮지 않게)
  const others = project.composition.nodeOrder.map((id) => project.layout.nodes[id]).filter((p): p is { x: number; y: number } => !!p)
  const hit = (x: number, y: number) => others.some((p) => Math.abs(p.x - x) < 220 && Math.abs(p.y - y) < 130)
  let y = original.y + 140
  for (let i = 0; i < 50 && hit(original.x, y); i++) y += 140
  const clamp = (v: number) => Math.max(-100000, Math.min(100000, v))
  return { type: 'node.add', args: { node, position: { x: clamp(original.x), y: clamp(y) } } }
}
export function NodeTools({ store, selectedId, onSelect, onError }: {
  store: DocumentStore; selectedId: string | null; onSelect: (id: string | null) => void; onError: (message: string) => void
}) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [kind, setKind] = useState<CatalogKind>('source')
  const selected = selectedId !== null && Object.hasOwn(snapshot.document.composition.nodes, selectedId)
  const run = (action: 'add' | 'clone' | 'remove') => {
    try {
      if (store.getSnapshot().gesture) throw Error('조절을 마친 뒤 구조를 변경하세요.')
      const project = store.getSnapshot().document
      const id = action === 'remove' ? null : crypto.randomUUID()
      const op: Op = action === 'add' ? buildNodeAdd(project, kind, id!) : action === 'clone'
        ? buildNodeClone(project, selectedId ?? '', id!) : { type: 'node.remove', args: { nodeId: selectedId ?? '' } }
      const result = store.dispatch(transaction([op], action === 'add' ? '노드 추가' : action === 'clone' ? '노드 복제' : '노드 삭제'))
      if (!result.ok) throw Error(result.error.message)
      onSelect(id)
    } catch (error) { onError(error instanceof Error ? error.message : '구조를 변경할 수 없습니다.') }
  }
  return <section className="node-tools" aria-label="구조 만들기">
    <select aria-label="추가할 노드 종류" value={kind} disabled={!!snapshot.gesture} onChange={event => setKind(event.target.value as CatalogKind)}>
      {catalog.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    <button disabled={!!snapshot.gesture} onClick={() => run('add')}>노드 추가</button>
    <button disabled={!!snapshot.gesture || !selected} onClick={() => run('clone')}>선택 노드 복제</button>
    <button disabled={!!snapshot.gesture || !selected} onClick={() => run('remove')}>선택 노드 삭제</button>
    <small className="muted">복제는 값과 포트를 포함하며 연결은 복사하지 않습니다. 추가한 노드는 구조 편집용입니다. 미리보기는 기존 예제만 지원합니다.</small>
  </section>
}
