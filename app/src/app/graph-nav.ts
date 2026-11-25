/**
 * GRAPH-NAV-01(P1-09 "대규모 그래프의 탐색·검색·선택·정리" · "결과·구조·음악·타임라인 간 자연스러운 이동" · "반복 조작 최소화"):
 * 새 패널 없이 기존 명령 검색(⌘K·F3, command-palette.tsx)에 세 가지를 붙인다.
 *  1) 노드 찾기: 우리 작품 노드(이름·종류·값 이름·값) + 바깥 프로그램 구조(TD·Max·Blender·Live 연산자 이름·종류·경로·값) → 고르면 그 노드로 이동·선택.
 *     우리 노드 = 작품 선택(구조 보기가 그 노드로 화면을 옮김 — structure.tsx setCenter) · 바깥 연산자 = 그 프로그램 구조 탭을 열고 그 경로를 고름(structureTabRequest).
 *  2) 고른 노드에서 바로 가기: 결과 보기 · 그 노드 값 레인(월드 타임라인, laneFocus) · 구조.
 *  3) 구조 자동 정리: 작품 노드를 연결 깊이 열로 겹침 없이 놓는다 — node.move 묶음 한 거래 = 실행 취소 한 칸(자리만 바꿈, 연결·값은 그대로).
 * 순수 함수(시험 가능). 화면 연결은 graph-nav-commands.tsx.
 * ASSUMPTION(Claude GRAPH-NAV-01): 음악 보기로 가는 길은 아직 없음 — 작품 노드와 음악 트랙을 잇는 자료가 모델에 없어서(지어내지 않음).
 */
import type { Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import type { StructureSource, TdStructure } from '../loop/td-structure.ts'

export interface FoundNode {
  /** 'app' = 작품 노드 · 그 밖 = 바깥 프로그램 */
  source: 'app' | StructureSource
  /** 작품 노드 id 또는 바깥 연산자 경로 */
  id: string
  label: string
  type: string
  /** cmdk가 거르는 낱말(종류·경로·값 이름·값) */
  keywords: string[]
}

const fmt = (v: unknown) => typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : String(v)
// 한 프로그램에서 이만큼까지(명령 검색 목록이 수만 줄이 되지 않게 — 넘으면 앞에서부터)
const MAX_EXT_PER_SOURCE = 5000

/** 찾을 수 있는 모든 노드(작품 차례 → 바깥 프로그램 차례). 수천 개도 한 번 훑기(O(N)). */
export function searchableNodes(p: Project, ext: Partial<Record<StructureSource, TdStructure | null | undefined>> = {}): FoundNode[] {
  const out: FoundNode[] = []
  for (const id of p.composition.nodeOrder) {
    const n = p.composition.nodes[id]; if (!n) continue
    out.push({ source: 'app', id, label: n.label, type: n.kind, keywords: [n.kind, id, ...n.params.flatMap((q) => [q.label, q.id, fmt(q.base)])] })
  }
  for (const src of ['td', 'max', 'blender', 'ableton'] as const) {
    for (const o of (ext[src]?.ops ?? []).slice(0, MAX_EXT_PER_SOURCE)) out.push({ source: src, id: o.path, label: o.name, type: o.type, keywords: [o.type, o.family, o.path, ...o.pars.flatMap((q) => [q.name, q.label, fmt(q.value)])] })
  }
  return out
}

/** 시험·밖에서 쓰는 단순 찾기(명령 검색 안에서는 cmdk가 같은 낱말로 거름): 이름·종류·경로·값 이름·값 어디든 들어 있으면 */
export function findNodes(all: readonly FoundNode[], query: string): FoundNode[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return all.filter((f) => { const hay = [f.label, f.type, f.id, ...f.keywords].join(' ').toLowerCase(); return words.every((w) => hay.includes(w)) })
}

export const NODE_W = 210, GAP_X = 90, GAP_Y = 40, BASE_H = 120

/**
 * 자동 정리: 연결 깊이(가장 긴 입력 길) = 열, 열 안은 지금 y 차례(사람이 놓은 위아래 순서를 지킴) — 겹치지 않게 높이만큼 띄운다.
 * 고리는 방문 표시로 끊는다. 높이(h)는 보기에서 잰 높이가 있으면 그것(없으면 단자 수로 짐작). 이미 그 자리인 노드는 명령을 만들지 않음.
 */
export function tidyOps(p: Project, measured: (id: string) => number | undefined = () => undefined, origin?: { x: number; y: number }): Op[] {
  const ids = p.composition.nodeOrder.filter((id) => p.composition.nodes[id])
  const set = new Set(ids), ins = new Map<string, string[]>()
  for (const eid of p.composition.edgeOrder) {
    const e = p.composition.edges[eid]; if (!e || !set.has(e.source.nodeId) || !set.has(e.target.nodeId) || e.source.nodeId === e.target.nodeId) continue
    const l = ins.get(e.target.nodeId) ?? []; l.push(e.source.nodeId); ins.set(e.target.nodeId, l)
  }
  const depth = new Map<string, number>(), busy = new Set<string>()
  const d = (id: string): number => {
    const k = depth.get(id); if (k !== undefined) return k
    if (busy.has(id)) return 0
    busy.add(id); let m = 0
    for (const s of ins.get(id) ?? []) m = Math.max(m, d(s) + 1)
    busy.delete(id); depth.set(id, m); return m
  }
  const at = (id: string) => p.layout.nodes[id] ?? { x: 0, y: 0 }
  const o = origin ?? { x: Math.min(0, ...ids.map((id) => at(id).x)), y: Math.min(0, ...ids.map((id) => at(id).y)) }
  const height = (id: string) => measured(id) ?? Math.max(BASE_H, 64 + 22 * Math.max(1, (p.composition.nodes[id]?.ports.length ?? 0) / 2 + (p.composition.nodes[id]?.params.length ?? 0)))
  const cols = new Map<number, string[]>()
  for (const id of ids) { const c = d(id); const l = cols.get(c) ?? []; l.push(id); cols.set(c, l) }
  const ops: Op[] = []
  for (const [c, col] of cols) {
    col.sort((a, b) => at(a).y - at(b).y || at(a).x - at(b).x)
    let y = o.y
    for (const id of col) {
      const x = o.x + c * (NODE_W + GAP_X), now = at(id)
      if (now.x !== x || now.y !== y || !p.layout.nodes[id]) ops.push({ type: 'node.move', args: { nodeId: id, x, y } })
      y += height(id) + GAP_Y
    }
  }
  return ops
}

/** 정리한 자리끼리 겹치는 쌍 수(시험·확인용) */
export function overlaps(pos: readonly { x: number; y: number; w: number; h: number }[]): number {
  let n = 0
  for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) { const a = pos[i]!, b = pos[j]!; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) n++ }
  return n
}

/** 고른 작품 노드의 값 중 타임라인 레인이 있는 것(그 레인으로 바로 가기) */
export function lanesOf(p: Project, node: string): { param: string; label: string }[] {
  const n = p.composition.nodes[node]
  return (p.timeline?.lanes ?? []).filter((l) => l.node === node).map((l) => ({ param: l.param, label: n?.params.find((q) => q.id === l.param)?.label ?? l.param }))
}
