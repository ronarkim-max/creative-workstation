/**
 * FX-03(SURVEY_B_G D1 · 사용자 2026-11-26 13:3x "모두 코드로"): AI의 작품 읽기(MCP app_read_work · Code Mode app.graph.read/app.work.read)가
 * 150,000자에서 `JSON.stringify(...).slice(0, 150000)`로 **표시 없이 잘린 JSON**을 주던 것을 정직하게.
 *  - 상한 안이면 전처럼 전부(표시 없음).
 *  - 넘으면 첫 짓기와 같은 규칙(ai-graph-fit fitGraph): 고른 것(없으면 결과 노드) 둘레 n단계 전문 + 나머지 이름·종류 + `omitted.note`.
 *  - 범위 읽기: focus(노드 id·시퀀서 트랙 id) + hops → 작아도 그 둘레만(전문) — AI가 큰 작품을 조각조각 정확히 읽는 길.
 *  - 시퀀서가 커서 자리를 다 먹으면 트랙마다 클립 수·처음/끝만 남기고(focus에 든 트랙은 전부) 무엇을 뺐는지 적는다.
 *  - 그래도 넘으면 줄인 그림 대신 **온전한 작은 JSON**(노드 수·종류별 개수·읽는 법)을 준다. 어떤 경우에도 깨진 JSON을 주지 않는다.
 * keep = 줄이지 않고 늘 싣는 칸(Code Mode의 revision·staged 등).
 */
import { fitGraph } from './ai-graph-fit.ts'

export const READ_MAX_CHARS = 150_000
/** 시퀀서가 이보다 크고 전체가 넘으면 트랙 요약으로 */
const SEQ_SHARE = 40_000
export const READ_HOPS_MAX = 6

export interface ReadRange { focus?: readonly string[]; hops?: number }
const size = (x: unknown) => JSON.stringify(x).length

interface Graph { nodes: readonly { id: string; label: string; kind: string }[]; edges: readonly { from: string; to: string }[] }
interface Track { id: string; clips?: unknown }
type Seq = { tracks: Track[] } | null

/** 범위 입력 정리(도구 인자 — 모양이 틀리면 없는 것으로) */
export function readRange(a: unknown): ReadRange {
  if (!a || typeof a !== 'object') return {}
  const o = a as { focus?: unknown; hops?: unknown }
  const focus = Array.isArray(o.focus) ? o.focus.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 160).slice(0, 64) : []
  const hops = Number.isInteger(o.hops) && (o.hops as number) >= 0 ? Math.min(o.hops as number, READ_HOPS_MAX) : undefined
  return { ...(focus.length ? { focus } : {}), ...(hops !== undefined ? { hops } : {}) }
}

function shortSeq(seq: NonNullable<Seq>, keep: ReadonlySet<string>) {
  let cut = 0
  const tracks = seq.tracks.map((t) => {
    if (keep.has(t.id) || !Array.isArray(t.clips)) return t
    const c = t.clips as { id: string; start: number; end: number }[]
    cut += c.length
    return { ...t, clips: { count: c.length, ...(c.length ? { first: { id: c[0]!.id, start: c[0]!.start }, last: { id: c[c.length - 1]!.id, end: c[c.length - 1]!.end } } : {}) } }
  })
  return { ...seq, tracks, omitted: { note: `시퀀서가 커서 트랙마다 클립 수·처음/끝만 실었어요(클립 ${cut}개 생략) — 클립 하나하나는 focus에 트랙 id를 넣어 다시 읽어 주세요. 생략한 클립의 내용은 지어내지 마세요`, clips: cut } }
}

/** 작품 읽기 글(늘 온전한 JSON · 상한 안) */
export function readWorkText(graph: Graph & Record<string, unknown>, sequencer: Seq, keep: Record<string, unknown> = {}, range: ReadRange = {}, max = READ_MAX_CHARS): string {
  const focus = range.focus ?? []
  const nodeFocus = focus.filter((id) => graph.nodes.some((n) => n.id === id))
  const trackFocus = new Set(focus.filter((id) => !!sequencer?.tracks.some((t) => t.id === id)))
  const ranged = focus.length > 0 || range.hops !== undefined
  const whole = { ...graph, sequencer, ...keep }
  if (!ranged && size(whole) <= max) return JSON.stringify(whole)
  // 시퀀서: 작으면 그대로, 크면(또는 트랙만 골랐으면) 요약
  let seq: unknown = sequencer
  if (sequencer && (size(sequencer) > SEQ_SHARE || (trackFocus.size > 0 && size(whole) > max))) seq = shortSeq(sequencer, trackFocus)
  const how = 'app_read_work {"focus":["<node or track id>"],"hops":0..6} 로 고른 것 둘레를 전문으로 다시 읽을 수 있어요'
  const extra = size({ sequencer: seq, ...keep, partial: { note: '', how } }) + 64
  // 노드를 고르지 않고 트랙만 골랐으면 그래프는 상한 규칙대로(범위 강제 아님)
  const rangeNodes = ranged && (nodeFocus.length > 0 || trackFocus.size === 0)
  const hops = range.hops !== undefined ? Array.from({ length: range.hops + 1 }, (_, i) => range.hops! - i) : undefined
  const f = fitGraph(graph, nodeFocus, max, { range: rangeNodes, extra, ...(hops ? { hops } : {}) })
  const cutSeq = seq !== sequencer
  if (f.fit.fit !== 'too-large') {
    const g = f.graph as Graph & { omitted?: { note: string } }
    const cut = f.fit.fit === 'around' || cutSeq
    const out = { ...g, sequencer: seq, ...keep, ...(cut ? { partial: { note: [g.omitted ? '그래프 일부만(omitted 참고)' : '', cutSeq ? '시퀀서 일부만(sequencer.omitted 참고)' : ''].filter(Boolean).join(' · '), how } } : {}) }
    if (size(out) <= max) return JSON.stringify(out)
  }
  // 마지막: 그림 없이 온전한 작은 JSON(지어내지 않게 — 무엇이 얼마나 있는지만)
  const byKind: Record<string, number> = {}
  for (const n of graph.nodes) byKind[n.kind] = (byKind[n.kind] ?? 0) + 1
  const tiny = {
    partial: { note: `작품이 너무 커서(${size(whole).toLocaleString('en')}자 > ${max.toLocaleString('en')}자) 둘레만으로도 다 못 실었어요 — 노드·연결·값은 싣지 않았으니 지어내지 마세요`, how },
    nodes: [], edges: [], omitted: { note: '노드 내용 없음 — 종류별 개수만', nodes: graph.nodes.length, edges: graph.edges.length, byKind },
    sequencer: sequencer ? { tracks: sequencer.tracks.length, omitted: { note: '시퀀서 내용 없음 — 트랙 수만' } } : null,
    ...keep,
  }
  const t = JSON.stringify(tiny)
  return t.length <= max ? t : JSON.stringify({ partial: tiny.partial, omitted: tiny.omitted, keepOmitted: Object.keys(keep) })
}
