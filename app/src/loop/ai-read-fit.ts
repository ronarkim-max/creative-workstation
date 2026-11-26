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
/** 검토2 ②: 이보다 작은 상한은 받지 않음(고정 안내 글·revision이 늘 들어갈 자리) */
export const READ_MIN_CHARS = 2000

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

function shortSeq(seq: NonNullable<Seq>, keep: ReadonlySet<string>, why: 'range' | 'size') {
  let cut = 0
  const tracks = seq.tracks.map((t) => {
    if (keep.has(t.id) || !Array.isArray(t.clips)) return t
    const c = t.clips as { id: string; start: number; end: number }[]
    cut += c.length
    return { ...t, clips: { count: c.length, ...(c.length ? { first: { id: c[0]!.id, start: c[0]!.start }, last: { id: c[c.length - 1]!.id, end: c[c.length - 1]!.end } } : {}) } }
  })
  const head = why === 'range' ? `범위 읽기라 고른 트랙(${keep.size}개)만 클립 전부, 나머지 트랙은 클립 수·처음/끝만 실었어요` : '시퀀서가 커서 트랙마다 클립 수·처음/끝만 실었어요'
  return { ...seq, tracks, omitted: { note: `${head}(클립 ${cut}개 생략) — 클립 하나하나는 focus에 트랙 id를 넣어 다시 읽어 주세요. 생략한 클립의 내용은 지어내지 마세요`, clips: cut } }
}

/**
 * 검토(Codex 11-26 FX-03①): keep(Code Mode revision·staged 등)은 **늘** 싣거나 줄였다고 표시한다(빼면 keepOmitted에 이름·수) — 글자·숫자 같은 단순 값은 그대로,
 * 배열·묶음이 budget을 넘으면 앞에서 들어가는 만큼 + omitted(전체 수·이유)로 정직하게 줄임(버리지 않음).
 */
function fitKeep(keep: Record<string, unknown>, budget: number): { keep: Record<string, unknown>; cut: string[] } {
  if (size(keep) <= budget) return { keep, cut: [] }
  const out: Record<string, unknown> = {}, cut: string[] = []
  const big = Object.entries(keep).filter(([, v]) => !small(v))
  const each = Math.max(64, Math.floor(budget / Math.max(1, big.length)) - 256)
  for (const [k, v] of Object.entries(keep)) {
    if (small(v) || size(v) <= each) { out[k] = v; continue }
    cut.push(k)
    const note = `${k === 'staged' ? '이 run의 후보 단계(staged)' : k}가 커서 일부만 실었어요 — 나머지 내용은 지어내지 마세요(Code Mode면 cm_inspect로 run 기록을 보세요)`
    if (Array.isArray(v)) {
      const items: unknown[] = []; let used = 2
      for (const x of v) { const n = size(x) + 1; if (used + n > each) break; items.push(x); used += n }
      out[k] = { items, omitted: { count: v.length, shown: items.length, note } }
    } else out[k] = { omitted: { chars: size(v), note } }
  }
  return { keep: out, cut }
}
/** 늘 그대로 싣는 짧은 값(revision 같은 것) — 긴 글은 묶음처럼 줄임(검토2 ①) */
const small = (v: unknown) => v === null || typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 200)
/** 마지막 최소 반환용: 짧은 값은 그대로(revision 먼저) · 큰 칸은 '생략' 표시 · 자리가 없어 못 실은 칸은 keepOmitted{count, keys}로 — room 안 */
export function minimalKeep(keep: Record<string, unknown>, room: number): Record<string, unknown> {
  const out: Record<string, unknown> = {}, skipped: string[] = []
  const keys = Object.keys(keep).sort((a, b) => (a === 'revision' ? -1 : b === 'revision' ? 1 : 0))
  const omittedOf = (names: string[]) => ({ count: skipped.length, keys: names, note: '자리가 없어 못 실은 칸 — 지어내지 마세요' })
  const RESERVE = size({ keepOmitted: { count: 999999, keys: [], note: '자리가 없어 못 실은 칸 — 지어내지 마세요' } }) + 1 // 검토4 P2: 표시 자리(이름 없이)
  for (const k of keys) {
    const v = keep[k], put = small(v) ? v : { omitted: { note: '생략(너무 큼)' } }
    if (size({ ...out, [k]: put }) + RESERVE > room) { skipped.push(k); continue }
    out[k] = put
  }
  if (skipped.length) {
    // 이름은 **직렬화 길이**로 재며 room 안에서만(이스케이프로 늘어나는 이름 포함)
    const names: string[] = []
    for (const k of skipped) { if (size({ ...out, keepOmitted: omittedOf([...names, k]) }) > room) continue; names.push(k) }
    out.keepOmitted = omittedOf(names)
    if (size(out) > room) { delete out.keepOmitted; for (const k of Object.keys(out)) if (k !== 'revision' && size(out) > room - RESERVE) delete out[k]; out.keepOmitted = omittedOf([]) }
  }
  return out
}

/** 작품 읽기 글(늘 온전한 JSON · 상한 안 · keep은 늘 — 너무 크면 줄인 표시와 함께) */
export function readWorkText(graph: Graph & Record<string, unknown>, sequencer: Seq, keep0: Record<string, unknown> = {}, range: ReadRange = {}, max = READ_MAX_CHARS): string {
  if (!(max >= READ_MIN_CHARS)) throw new RangeError(`읽기 상한 ${max}자는 READ_MIN_CHARS(${READ_MIN_CHARS}자)보다 작아요 — 받지 않음`)
  const focus = range.focus ?? []
  const nodeFocus = focus.filter((id) => graph.nodes.some((n) => n.id === id))
  const trackFocus = new Set(focus.filter((id) => !!sequencer?.tracks.some((t) => t.id === id)))
  const unknownFocus = focus.filter((id) => !nodeFocus.includes(id) && !trackFocus.has(id))
  const ranged = focus.length > 0 || range.hops !== undefined
  const whole = { ...graph, sequencer, ...keep0 }
  if (!ranged && size(whole) <= max) return JSON.stringify(whole)
  const { keep, cut: cutKeep } = fitKeep(keep0, Math.floor(max / 4))
  // 시퀀서: 범위 읽기면(작아도) 고른 트랙만 전부 · 아니면 클 때만 요약 — 검토 FX-03③
  const seq: unknown = sequencer && (ranged || size(sequencer) > SEQ_SHARE) ? shortSeq(sequencer, trackFocus, ranged ? 'range' : 'size') : sequencer
  const cutSeq = seq !== sequencer
  const how = 'app_read_work {"focus":["<node or track id>"],"hops":0..6} 로 고른 것 둘레를 전문으로 다시 읽을 수 있어요'
  const partial = (graphCut: boolean, extraNote = '') => ({ note: [graphCut ? '그래프 일부만(omitted 참고)' : '', cutSeq ? '시퀀서 일부만(sequencer.omitted 참고)' : '', ...cutKeep.map((k) => `${k} 일부만(${k}.omitted 참고)`), extraNote].filter(Boolean).join(' · '), how, ...(unknownFocus.length ? { unknownFocus } : {}) })
  const fits = (o: unknown) => { const t = JSON.stringify(o); return t.length <= max ? t : null }
  let g: (Graph & { omitted?: unknown }) | null = null
  if (ranged && !nodeFocus.length && trackFocus.size) {
    // 트랙만 골랐으면 그래프는 범위 밖 — 이름·종류만(작아도)
    g = { ...graph, nodes: [], edges: [], omitted: { note: `범위 읽기(트랙만 고름) — 그래프 ${graph.nodes.length}노드는 이름·종류만(포트·값·식 없음), 연결 ${graph.edges.length}개는 싣지 않았어요 — 지어내지 마세요`, nodes: graph.nodes.length, edges: graph.edges.length, list: graph.nodes.map((n) => ({ id: n.id, label: n.label, kind: n.kind })) } }
    if (!fits({ ...g, sequencer: seq, ...keep, partial: partial(true) })) g = null
  } else {
    const extra = size({ sequencer: seq, ...keep, partial: partial(true) }) + 64
    const hops = range.hops !== undefined ? Array.from({ length: range.hops + 1 }, (_, i) => range.hops! - i) : undefined
    const f = fitGraph(graph, nodeFocus, max, { range: ranged, extra, ...(hops ? { hops } : {}) })
    if (f.fit.fit !== 'too-large') g = f.graph
  }
  if (g) {
    const cut = !!g.omitted || cutSeq || cutKeep.length > 0 || unknownFocus.length > 0
    const t = fits({ ...g, sequencer: seq, ...keep, ...(cut ? { partial: partial(!!g.omitted) } : {}) })
    if (t) return t
  }
  // 마지막: 그림 없이 온전한 작은 JSON — 단계마다 길이를 다시 잼(검토 FX-03②)
  const byKind: Record<string, number> = {}
  for (const n of graph.nodes) byKind[n.kind] = (byKind[n.kind] ?? 0) + 1
  const note = `작품이 너무 커서(${size(whole).toLocaleString('en')}자 > ${max.toLocaleString('en')}자) 둘레만으로도 다 못 실었어요 — 노드·연결·값은 싣지 않았으니 지어내지 마세요`
  const base = { nodes: [], edges: [] }
  const seqCount = sequencer ? { tracks: sequencer.tracks.length, omitted: { note: '시퀀서 내용 없음 — 트랙 수만' } } : null
  const kinds = Object.keys(byKind).length
  for (const o of [
    { partial: partial(true, note), ...base, omitted: { note: '노드 내용 없음 — 종류별 개수만', nodes: graph.nodes.length, edges: graph.edges.length, byKind }, sequencer: seqCount, ...keep },
    { partial: partial(true, note), ...base, omitted: { note: `노드 내용 없음 — 종류(${kinds}가지)가 많아 개수만`, nodes: graph.nodes.length, edges: graph.edges.length, kinds }, sequencer: seqCount, ...keep },
    { partial: { note: `${note} · 후보·기록 같은 큰 칸도 뺐어요(짧은 값만)`, how }, ...base, omitted: { nodes: graph.nodes.length, edges: graph.edges.length, kinds }, sequencer: seqCount, ...minimalKeep(keep0, Math.floor(max / 2)) },
  ]) { const t = fits(o); if (t) return t }
  // 맨 끝(READ_MIN_CHARS 안에 늘 들어감): 고정 안내 + 짧은 값(revision 먼저)
  const last = { partial: { note: '작품이 너무 커서 내용을 싣지 못했어요 — 지어내지 마세요. focus·hops로 범위를 좁혀 다시 읽어 주세요' } }
  const t = JSON.stringify({ ...last, ...minimalKeep(keep0, max - size(last) - 8) })
  // 검토4 P2: 마지막 반환도 길이를 다시 잼 — 넘으면 짧은 revision만(그래도 넘으면 안내만 · READ_MIN_CHARS 안에 늘 들어감)
  if (t.length <= max) return t
  const rv = typeof keep0.revision === 'string' && keep0.revision.length <= 200 ? { revision: keep0.revision } : {}
  return fits({ ...last, ...rv, keepOmitted: { note: '자리가 없어 keep 칸을 싣지 못했어요' } }) ?? JSON.stringify(last)
}
