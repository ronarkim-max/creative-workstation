/**
 * 요청표 61(사용자 11-18 21:21 "권장대로" → 코드로): 데스크톱 상한(60,000자)을 넘는 큰 작품도 AI 구조 제안을 보낼 수 있게,
 * **기존 길 안에서** 그래프를 줄여 싣는다.
 *  - 고른 것(선택 노드·조절 대상) 둘레 = 이웃 n단계(연결로 닿는 노드)는 **전문**(포트·값·식).
 *  - 나머지는 id·이름·종류 목록(요약)과 개수만 — 포트·값·식·연결은 싣지 않았다고 `omitted.note`에 적는다(지어내지 않음).
 *  - 3단계 → 2 → 1 → 0(고른 것만)으로 줄여도 넘으면 목록을 종류별 개수로 바꾸고, 그래도 넘으면 줄이지 않고 그대로 돌려준다(데스크톱이 지금처럼 거절).
 * 고른 것이 없으면 결과(Result) 노드를 고른 것으로 본다.
 */

/** desktop/connections.cjs askLocalAIPlan의 graph 상한과 같은 수(넘으면 다리가 거절) */
export const GRAPH_MAX_CHARS = 60000
/** 둘레를 몇 단계까지 해 보나(큰 것부터) */
export const FIT_HOPS = [3, 2, 1, 0] as const

interface GNode { id: string; label: string; kind: string }
interface GEdge { from: string; to: string }
export interface Omitted {
  note: string
  nodes: number
  edges: number
  /** 요약으로만 실은 노드(포트·값·식 없음) — 목록이 너무 길면 없음(byKind만) */
  list?: { id: string; label: string; kind: string }[]
  byKind?: Record<string, number>
}
export type Fit = { fit: 'whole' } | { fit: 'around'; hops: number; focus: string[]; full: number; omitted: number; listed: boolean } | { fit: 'too-large'; chars: number }

const nodeOf = (end: string) => end.slice(0, end.lastIndexOf('.'))
const size = (x: unknown) => JSON.stringify(x).length

/** 고른 것에서 연결을 따라 hops 단계 안의 노드 id(방향 무시) */
export function around(edges: readonly GEdge[], focus: readonly string[], hops: number): Set<string> {
  const keep = new Set(focus)
  let edge = [...focus]
  for (let h = 0; h < hops && edge.length; h++) {
    const next: string[] = []
    for (const e of edges) {
      const a = nodeOf(e.from), b = nodeOf(e.to)
      if (keep.has(a) && !keep.has(b) && edge.includes(a)) { keep.add(b); next.push(b) }
      else if (keep.has(b) && !keep.has(a) && edge.includes(b)) { keep.add(a); next.push(a) }
    }
    edge = next
  }
  return keep
}

/** 그래프(작품 그래프 + 바깥 세계·증거 등 다른 칸 그대로)를 상한 안에 맞춘다. 다른 칸은 손대지 않음 */
/**
 * opts(FX-03 app_read_work 범위 읽기 — 같은 규칙 재사용): range = 작아도 고른 것 둘레만(사람·AI가 범위를 골랐을 때) · hops = 해 볼 단계(큰 것부터) ·
 * extra = 줄일 수 없는 다른 칸(시퀀서 등)이 이미 차지한 글자 수(상한에서 뺌).
 */
export function fitGraph<G extends { nodes: readonly GNode[]; edges: readonly GEdge[] }>(graph: G, focusIn: readonly string[], max = GRAPH_MAX_CHARS, opts: { range?: boolean; hops?: readonly number[]; extra?: number } = {}): { graph: G & { omitted?: Omitted }; fit: Fit } {
  const room = max - (opts.extra ?? 0)
  if (!opts.range && size(graph) <= room) return { graph, fit: { fit: 'whole' } }
  const ids = new Set(graph.nodes.map((n) => n.id))
  let focus = focusIn.filter((id) => ids.has(id))
  if (!focus.length) focus = graph.nodes.filter((n) => n.kind === 'output').map((n) => n.id)
  const total = size(graph)
  for (const hops of opts.hops ?? FIT_HOPS) {
    const keep = around(graph.edges, focus, hops)
    const full = graph.nodes.filter((n) => keep.has(n.id)), rest = graph.nodes.filter((n) => !keep.has(n.id))
    const edges = graph.edges.filter((e) => keep.has(nodeOf(e.from)) && keep.has(nodeOf(e.to)))
    const cutEdges = graph.edges.length - edges.length
    const why = opts.range && total <= room ? `범위 읽기로(전체 ${graph.nodes.length}노드)` : `작품이 커서(전체 ${graph.nodes.length}노드 · ${total.toLocaleString('en')}자 > ${room.toLocaleString('en')}자)${opts.range ? ' 범위 읽기 안에서도' : ''}`
    const note = `${why} 고른 것 둘레 ${hops}단계(${full.length}노드)만 전문으로 실었어요. 나머지 ${rest.length}노드는 이름·종류만(포트·값·식 없음), 연결 ${cutEdges}개는 싣지 않았어요 — 요약 노드의 포트·값은 모르니 지어내지 말고, 필요하면 {"unable": …}로 말해 주세요`
    const base = { ...graph, nodes: full, edges }
    const listed = { ...base, omitted: { note, nodes: rest.length, edges: cutEdges, list: rest.map((n) => ({ id: n.id, label: n.label, kind: n.kind })) } satisfies Omitted }
    if (size(listed) <= room) return { graph: listed, fit: { fit: 'around', hops, focus, full: full.length, omitted: rest.length, listed: true } }
    const byKind: Record<string, number> = {}
    for (const n of rest) byKind[n.kind] = (byKind[n.kind] ?? 0) + 1
    const counted = { ...base, omitted: { note: `${note} (목록이 길어 종류별 개수만)`, nodes: rest.length, edges: cutEdges, byKind } satisfies Omitted }
    if (size(counted) <= room) return { graph: counted, fit: { fit: 'around', hops, focus, full: full.length, omitted: rest.length, listed: false } }
  }
  return { graph, fit: { fit: 'too-large', chars: total } }
}

/** 사람에게 보일 한 줄(요청이 줄었으면) */
export function fitLine(f: Fit): string | null {
  if (f.fit === 'whole') return null
  if (f.fit === 'too-large') return `작품이 커서 고른 것만 실어도 ${GRAPH_MAX_CHARS.toLocaleString('en')}자를 넘어요(${f.chars.toLocaleString('en')}자) — AI에게 보내지 못할 수 있어요`
  return `작품이 커서 AI에게는 고른 것 둘레 ${f.hops}단계 ${f.full}노드만 전문으로, 나머지 ${f.omitted}노드는 ${f.listed ? '이름·종류만' : '종류별 개수만'} 보냈어요`
}
