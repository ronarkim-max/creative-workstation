/**
 * ONE-GRAPH-UI(사용자 2026-11-22 19:46 "구조 … 하나로 합칠 수 없나?"): 하나로 보기의 자리 잡기.
 * 프로그램마다 한 칸(틀)을 왼쪽→오른쪽으로 놓는다(우리 앱 · TouchDesigner · Max · Blender · Pd · Live).
 * 칸 안: 그 프로그램이 준 자리(우리 작품의 노드 자리 · TD/Max/Blender 연산자 자리)가 있으면 그대로 줄여 쓰고, 없으면 층 배치(입력 깊이 = 열).
 * ASSUMPTION(Claude B2): 자리는 보기 전용(작품·외부 파일의 자리를 바꾸지 않음). 수백 노드도 O(N+E).
 */
import type { OneGraph, OneNode, Program } from './one-graph-model.ts'

export const PROGRAM_ORDER: readonly Program[] = ['app', 'td', 'max', 'blender', 'pd', 'live']
/** 틀 이름(화면용 짧은 이름 — 모델의 PROGRAM_NAME은 긴 이름) */
export const PROGRAM_NAME: Record<Program, string> = { app: '우리 앱', td: 'TouchDesigner', max: 'Max', blender: 'Blender', pd: 'Pd', live: 'Live' }
export const NODE_W = 180
/** 노드 상자 높이(화면도 이 높이로 그려 자리 계산과 같게): 머리 40 + 단자 줄 20씩 + 아래 6 */
export const nodeH = (n: OneNode) => 46 + 20 * Math.max(n.ports.filter((p) => p.dir === 'in').length, n.ports.filter((p) => p.dir === 'out').length, 1)
const PAD = 28, HEAD = 30, GAP_X = 70, GAP_Y = 18, FRAME_GAP = 80, COL = NODE_W + GAP_X

export interface FrameBox { program: Program; x: number; y: number; w: number; h: number; count: number; missing?: string }
export interface OneLayout { pos: Map<string, { x: number; y: number }>; frames: FrameBox[] }
export type KnownPos = (n: OneNode) => { x: number; y: number } | undefined

/** 층 배치: 같은 프로그램 안 연결로 깊이(가장 긴 입력 길)를 재고, 깊이마다 한 열. 고리는 방문 표시로 끊는다. */
export function layered(nodes: readonly OneNode[], edges: OneGraph['edges']): Map<string, { x: number; y: number }> {
  const ids = new Set(nodes.map((n) => n.id)), ins = new Map<string, string[]>()
  for (const e of edges) if (ids.has(e.from.node) && ids.has(e.to.node) && e.from.node !== e.to.node) { let l = ins.get(e.to.node); if (!l) ins.set(e.to.node, (l = [])); l.push(e.from.node) }
  const depth = new Map<string, number>(), busy = new Set<string>()
  const d = (id: string): number => {
    const k = depth.get(id); if (k !== undefined) return k
    if (busy.has(id)) return 0
    busy.add(id)
    let m = 0; for (const s of ins.get(id) ?? []) m = Math.max(m, d(s) + 1)
    busy.delete(id); depth.set(id, m); return m
  }
  const rows = new Map<number, number>(), out = new Map<string, { x: number; y: number }>()
  for (const n of nodes) { const c = d(n.id), y = rows.get(c) ?? 0; out.set(n.id, { x: c * COL, y }); rows.set(c, y + nodeH(n) + GAP_Y) }
  return out
}

/**
 * 프로그램 칸 안 자리: 알려진 자리가 모든 노드에 있으면 그 순서를 지킨다 — x가 상자 폭 안으로 가까운 것끼리 한 열로 묶고(왼쪽→오른쪽 차례 그대로),
 * 열 안에서는 y 차례대로 겹치지 않게 쌓는다(빈틈은 줄임). 자리가 없는 노드가 있으면 층 배치.
 */
function inner(nodes: readonly OneNode[], g: OneGraph, known: KnownPos): Map<string, { x: number; y: number }> {
  const at = new Map(nodes.map((n) => [n.id, known(n)]))
  if (!nodes.length || [...at.values()].some((p) => !p)) return layered(nodes, g.edges)
  const byX = [...nodes].sort((a, b) => at.get(a.id)!.x - at.get(b.id)!.x)
  const cols: OneNode[][] = []
  let start = -Infinity
  for (const n of byX) { const x = at.get(n.id)!.x; if (x - start >= NODE_W * 0.8 || !cols.length) { cols.push([]); start = x } cols.at(-1)!.push(n) }
  const out = new Map<string, { x: number; y: number }>()
  const y0 = Math.min(...nodes.map((n) => at.get(n.id)!.y))
  cols.forEach((col, ci) => {
    col.sort((a, b) => at.get(a.id)!.y - at.get(b.id)!.y)
    let bottom = 0
    for (const n of col) { const y = Math.max(bottom, Math.min(at.get(n.id)!.y - y0, bottom + 120)); out.set(n.id, { x: ci * COL, y }); bottom = y + nodeH(n) + GAP_Y }
  })
  return out
}

export function layoutOneGraph(g: OneGraph, known: KnownPos = () => undefined): OneLayout {
  const pos = new Map<string, { x: number; y: number }>(), frames: FrameBox[] = []
  let left = 0
  // 여섯 프로그램 틀을 늘 그린다(없는 것은 '연결 안 됨' 자리 — 어디에 무엇이 올지 보이게)
  const progs = PROGRAM_ORDER
  for (const p of progs) {
    const nodes = g.nodes.filter((n) => n.program === p)
    if (!nodes.length) {
      frames.push({ program: p, x: left, y: 0, w: NODE_W + PAD * 2, h: 120, count: 0, missing: g.missing.find((m) => m.program === p)?.why ?? `이 작품에 아직 ${p === 'pd' ? 'Pd 패치가' : '이 프로그램 노드가'} 없어요` })
      left += NODE_W + PAD * 2 + FRAME_GAP; continue
    }
    const local = inner(nodes, g, known)
    let w = 0, h = 0
    for (const n of nodes) { const q = local.get(n.id)!; w = Math.max(w, q.x + NODE_W); h = Math.max(h, q.y + nodeH(n)) }
    for (const n of nodes) { const q = local.get(n.id)!; pos.set(n.id, { x: left + PAD + q.x, y: HEAD + PAD + q.y }) }
    frames.push({ program: p, x: left, y: 0, w: w + PAD * 2, h: h + HEAD + PAD * 2, count: nodes.length })
    left += w + PAD * 2 + FRAME_GAP
  }
  return { pos, frames }
}
