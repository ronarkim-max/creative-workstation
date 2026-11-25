/**
 * GRAPH-NAV-01: 명령 검색(command-palette.tsx)에 붙는 "노드 찾기 · 고른 노드에서 바로 가기 · 구조 자동 정리" 명령. 순수 계산은 graph-nav.ts.
 * 새 패널·새 모양 없음 — 기존 명령 검색 목록의 묶음 셋. 모든 동작은 이미 있는 길을 부른다:
 * 작품 선택(workspace) · 보기 바꾸기 · 바깥 구조 탭 열기(structureTabRequest) · 레인으로 가기(laneFocus) · 작품 거래(store.dispatch → 실행 취소 한 칸).
 */
import { useSyncExternalStore, type ReactNode } from 'react'
import type { DocumentStore } from '../model/history.ts'
import type { Project } from '../model/types.ts'
import { structureStores, structureTabRequest, type StructureSource } from '../loop/td-structure.ts'
import { transaction } from './editing.ts'
import type { PaletteCommand } from './command-palette.tsx'
import { lanesOf, searchableNodes, tidyOps } from './graph-nav.ts'
import { laneFocus } from './world-lane-touch.ts'

const SOURCE_NAME: Record<'app' | StructureSource, string> = { app: '우리 작품', td: 'TouchDesigner', max: 'Max', blender: 'Blender', ableton: 'Live' }
type View = 'result' | 'structure' | 'split'

export interface GraphNavArgs {
  project: Project
  store: DocumentStore
  selected: string | null
  /** 작품 노드 고르기(구조 보기가 그 노드로 화면을 옮김) */
  select: (id: string) => void
  setView: (v: View) => void
  notify: (m: string) => void
  setError: (m: string) => void
  icon?: ReactNode
  disabledWhy?: string
}

export function useGraphNavCommands(a: GraphNavArgs): PaletteCommand[] {
  const td = useSyncExternalStore(structureStores.td.subscribe, structureStores.td.get)
  const max = useSyncExternalStore(structureStores.max.subscribe, structureStores.max.get)
  const blender = useSyncExternalStore(structureStores.blender.subscribe, structureStores.blender.get)
  const ableton = useSyncExternalStore(structureStores.ableton.subscribe, structureStores.ableton.get)
  return graphNavCommands(a, { td: td?.structure ?? null, max: max?.structure ?? null, blender: blender?.structure ?? null, ableton: ableton?.structure ?? null })
}

export function graphNavCommands(a: GraphNavArgs, ext: Parameters<typeof searchableNodes>[1]): PaletteCommand[] {
  const { project: p, icon, disabledWhy } = a
  const found = searchableNodes(p, ext).map((f): PaletteCommand => ({
    id: `find-${f.source}-${f.id}`, group: '노드 찾기', label: `${f.label} · ${f.type}${f.source === 'app' ? '' : ` · ${SOURCE_NAME[f.source]}`}`, icon, keywords: ['찾기', 'find', SOURCE_NAME[f.source], ...f.keywords], ...(disabledWhy ? { disabledWhy } : {}),
    run: () => {
      if (f.source === 'app') { a.select(f.id); a.setView('structure'); return }
      structureTabRequest.open(f.source, f.id); a.setView('structure')
    },
  }))
  const node = a.selected ? p.composition.nodes[a.selected] : undefined
  const jumps: PaletteCommand[] = node ? [
    { id: 'jump-split', group: '고른 노드에서', label: `${node.label} · 결과와 나란히 보기`, icon, keywords: ['결과', '이동', 'jump'], run: () => { a.select(node.id); a.setView('split') } },
    { id: 'jump-structure', group: '고른 노드에서', label: `${node.label} · 구조에서 보기`, icon, keywords: ['구조', '이동', 'jump'], run: () => { a.select(node.id); a.setView('structure') } },
    ...lanesOf(p, node.id).map((l) => ({ id: `jump-lane-${l.param}`, group: '고른 노드에서', label: `${node.label} · ${l.label} 타임라인 레인으로`, icon, keywords: ['타임라인', '레인', 'timeline', 'lane'], run: () => laneFocus.go(node.id, l.param) })),
  ] : []
  const tidy: PaletteCommand = {
    id: 'tidy-structure', group: '편집', label: '구조 자동 정리 — 연결 차례대로 겹침 없이 놓기(실행 취소 한 칸)', icon, keywords: ['정리', '배치', 'layout', 'arrange', 'tidy'],
    ...(disabledWhy ? { disabledWhy } : p.composition.nodeOrder.length < 2 ? { disabledWhy: '노드가 둘 이상일 때' } : {}),
    run: () => {
      const ops = tidyOps(a.store.getCommittedState().document, (id) => document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(id)}"]`)?.offsetHeight || undefined)
      if (!ops.length) { a.notify('이미 정리된 자리예요'); return }
      const r = a.store.dispatch(transaction(ops, `구조 자동 정리 · 노드 ${ops.length}개 옮김`))
      if (r.ok) { a.notify(`구조 자동 정리 · 노드 ${ops.length}개 옮김 — 실행 취소(Ctrl+Z) 한 번으로 되돌려요`); a.setView('structure') } else a.setError(r.error.message)
    },
  }
  return [...jumps, tidy, ...found]
}
