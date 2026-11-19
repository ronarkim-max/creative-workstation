/**
 * AI-INTENT-01(사용자 2026-11-18 22:57 "내가 명령한 대로 만든 작품을 띄우는 게 아니라 그냥 MOCK를 띄우잖아 … 빨리 수정해"):
 * 시작 화면 첫 짓기에서 (1) 시연용 MOCK 노드로 때우지 못하게 하고, (2) 요청 글의 각 부분이 실제로 어떤 노드가 맡아 결과에서
 * 그렇게 움직이는지 돌려 봐서 확인한다. 안 맞으면 기존 고치기 반복(planWithRepair)이 같은 상한 안에서 다시 묻는다.
 *
 * 원인(11-18 PC 실측 · 코드): AI에게 주는 노드 목록(describeGraph.kinds)에 시연용 MOCK 노드(Sensor/Noise 가짜 센서,
 * Particle Motion (Mock), 이름이 "Audio FM (Mock)")가 표시 없이 섞여 있었고, 돌려 봄 관찰은 "결과에 닿는가·숫자가 깨지는가·바뀌는가"만 봐서
 * 요청과 상관없는 기본 모양(움직이지 않는 3D 구)이 나와도 통과했다.
 *
 * 판정은 기술 사실만(취향·점수 없음): 변하는가 · 주기적으로 오르내리는가 · 다른 값과 함께 오르내리는가(상관).
 */
import type { NodeId, Project } from '../model/types.ts'
import { executeTransaction, type CommandState } from '../model/commands.ts'
import type { Failure, Observe, PlanOutcome } from './ai-plan.ts'
import { runOutputs } from './ai-observe.ts'
import { controlAt } from './control-graph.ts'
import { EXPR_PICTURE_PORT, pictureRaster } from './expr-picture.ts'

/**
 * 첫 짓기에서 쓰지 않는 시연용 노드 종류(요청이 직접 부르지 않으면).
 * 'audio'(FM)는 실제 Web Audio로 소리가 나므로(PK-04) 시연용이 아니다 — 합칠 때(11-18 23:30) 목록에서 뺌: AI-XBUILD-01의 'sound' 신호(→ TD·Max)가
 * FM 노드에서 나오고, AI가 더한 FM 노드는 AI가 붙인 이름으로 보임(시드 작품의 "Audio FM (Mock)" 이름표는 시드에만). 'mapper'도 실제 계산이라 허용.
 */
export const MOCK_DEMO_KINDS = ['source', 'visual'] as const
const MOCK_WORDS = /mock|모의|가짜|시연|센서|sensor|노이즈|noise|\bfm\b|파티클 모션|particle motion/i
export const requestAllowsMock = (request: string) => MOCK_WORDS.test(request)

export type Behaves = 'changes' | 'periodic' | 'follows'
export interface IntentPart { part: string; by: string[]; behaves: Behaves; with?: string }
export interface IntentRow { part: string; nodes: NodeId[]; labels: string[]; behaves: Behaves; with?: NodeId; ok: boolean; why: string }
export type IntentOutcome = Extract<PlanOutcome, { ok: true }> & { intent?: { parts: IntentPart[]; alias: Record<string, NodeId> } }

/** 첫 짓기 요청 글 끝에 붙이는 설명(AI가 대응표를 함께 답하게) */
export function intentInstruction(allowMock: boolean): string {
  return [
    '꼭 지킬 것(첫 짓기):',
    allowMock ? '' : `- 시연용 노드 종류(${MOCK_DEMO_KINDS.join(', ')})는 쓰지 마세요 — 실제 입력·계산이 아니라 시연용이에요. 시간 변화는 expr(t 사용), 소리는 expr-voice, 그림은 expr-picture·form3d·sim으로 지으세요.`,
    '- 답 JSON에 "intent" 배열을 함께 넣으세요: 요청 글을 부분으로 나눠 각 부분을 어떤 노드가 맡는지와 어떻게 움직이는지.',
    '  모양: "intent": [{"part": "<요청의 한 부분 그대로>", "by": ["$별명" 또는 노드 id], "behaves": "changes"|"periodic"|"follows", "with"?: "$다른 별명"}]',
    '  changes = 시간에 따라 변함 · periodic = 주기적으로 오르내림(숨 쉬기·맥박) · follows = with의 값이 오를 때 같이 오름.',
    '- 앱이 실제로 돌려 보고 그 노드가 정말 그렇게 움직이는지 확인해요. 결과(Result의 audio·image)에 닿아야 해요.',
  ].filter(Boolean).join('\n')
}

/** 첫 짓기에서 AI에게 보이는 노드 목록: 시연용은 빼고(요청이 부르면 MOCK라고 적어 둠) */
export function firstBuildGraph<G extends { kinds: { kind: string; label: string }[] }>(graph: G, request: string): G {
  const allow = requestAllowsMock(request)
  const kinds = graph.kinds.flatMap((k) => (MOCK_DEMO_KINDS as readonly string[]).includes(k.kind) ? (allow ? [{ ...k, mock: 'MOCK — 시연용(실제 입력·계산 아님)' }] : []) : [k])
  return { ...graph, kinds }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 답 글에서 intent와 별명 → 새 노드 id(더한 차례대로) */
export function readIntent(raw: string, outcome: Extract<PlanOutcome, { ok: true }>): { parts: IntentPart[]; alias: Record<string, NodeId> } | null {
  let a: unknown
  try { a = JSON.parse(raw) } catch { return null }
  if (!isObj(a)) return null
  const adds = Array.isArray(a.steps) ? a.steps.filter((s): s is Record<string, unknown> => isObj(s) && 'add' in s && typeof s.as === 'string') : []
  const added = outcome.ops.filter((o) => o.type === 'node.add').map((o) => (o as { args: { node: { id: string } } }).args.node.id)
  const alias: Record<string, NodeId> = {}
  adds.forEach((s, i) => { if (added[i]) alias[`$${s.as as string}`] = added[i]! })
  const parts: IntentPart[] = []
  if (Array.isArray(a.intent)) for (const p of a.intent.slice(0, 12)) {
    if (!isObj(p) || typeof p.part !== 'string' || !p.part.trim()) continue
    const by = (Array.isArray(p.by) ? p.by : [p.by]).filter((x): x is string => typeof x === 'string').slice(0, 6)
    const behaves: Behaves = p.behaves === 'periodic' || p.behaves === 'follows' ? p.behaves : 'changes'
    parts.push({ part: p.part.trim().slice(0, 120), by, behaves, ...(typeof p.with === 'string' ? { with: p.with } : {}) })
  }
  return { parts, alias }
}

/** 첫 짓기용 parse: 원래 parse 결과에 intent를 붙이고, 시연용 노드를 쓰면 거절(고치기 재료) */
export function intentParse(parse: (raw: string, base: CommandState, makeId?: () => string) => PlanOutcome, request: string) {
  const allow = requestAllowsMock(request)
  return (raw: string, base: CommandState, makeId?: () => string): PlanOutcome => {
    const o = parse(raw, base, makeId)
    if (!o.ok) return o
    if (!allow) {
      // 식 소리(expr-voice)도 종류가 'audio'라 종류만으로 보지 않음 — 시연용 표시(mock)가 붙은 시연 노드만
      const bad = o.ops.filter((op) => { if (op.type !== 'node.add') return false; const n = (op as { args: { node: { kind: string; mock?: boolean } } }).args.node; return !!n.mock && (MOCK_DEMO_KINDS as readonly string[]).includes(n.kind) })
      if (bad.length) {
        const failures: Failure[] = bad.map((op) => { const n = (op as { args: { node: { kind: string; label: string } } }).args.node; return { code: 'mock-node' as const, text: `시연용 노드 ${n.label}(${n.kind})를 썼어요 — 요청에 없으면 쓰지 않아요`, fix: '시간 변화는 expr(t), 소리는 expr-voice, 그림은 expr-picture·form3d·sim' } })
        return { ok: false, problems: failures.map((f) => f.text), failures }
      }
    }
    const intent = readIntent(raw, o)
    return intent ? { ...o, intent } as IntentOutcome : o
  }
}

/** 값들이 변하는가(범위가 평균 크기에 비해 의미 있게) */
export function varies(v: readonly number[]): boolean {
  if (v.length < 4) return false
  const lo = Math.min(...v), hi = Math.max(...v), scale = Math.max(1e-6, Math.abs(hi), Math.abs(lo))
  return hi - lo > 1e-3 && (hi - lo) / scale > 0.02
}
/** 주기적으로 오르내리는가: 평균을 빼고 위아래로 건너간 횟수 ≥ 3, 오르내림 간격이 들쭉날쭉하지 않음 */
export function periodic(v: readonly number[]): boolean {
  if (!varies(v)) return false
  const m = v.reduce((s, x) => s + x, 0) / v.length, cross: number[] = []
  for (let i = 1; i < v.length; i++) if ((v[i - 1]! - m) * (v[i]! - m) < 0) cross.push(i)
  if (cross.length < 3) return false
  const gaps = cross.slice(1).map((c, i) => c - cross[i]!), mean = gaps.reduce((s, g) => s + g, 0) / gaps.length
  const spread = Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length)
  return spread <= mean * 0.6 + 1
}
/** 두 값의 상관(피어슨) — 길이가 다르면 짧은 쪽에 맞춤 */
export function correlation(a: readonly number[], b: readonly number[]): number {
  const n = Math.min(a.length, b.length); if (n < 4) return 0
  const x = a.slice(0, n), y = b.slice(0, n), mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < n; i++) { const dx = x[i]! - mx, dy = y[i]! - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0
}
export const FOLLOWS_MIN = 0.5

/** 노드마다 0.25초 간격 값: 결과 쪽 출력(소리 변조·식 소리 세기·3D 출렁임 …)이 있으면 그것, 없으면 노드가 내보낸 값 */
export function nodeSeries(p: Project, seconds = 12, alt?: Map<NodeId, number[][]>): Map<NodeId, number[]> {
  const out = new Map<NodeId, number[]>()
  const dt = 1 / 30, every = Math.round(0.25 / dt)
  const c = p.composition, edges = c.edgeOrder.map((id) => c.edges[id]).filter((e): e is NonNullable<typeof e> => !!e)
  const taps = new Map<NodeId, { node: NodeId; port: string; off: Set<NodeId> }>(), first = new Map<NodeId, Uint8ClampedArray>()
  for (const e of edges) {
    const src = c.nodes[e.source.nodeId], port = src?.ports.find((x) => x.id === e.source.portId)
    if (!src || port?.domain !== 'control' || taps.has(src.id)) continue
    const tgt = c.nodes[e.target.nodeId]?.ports.find((x) => x.id === e.target.portId)
    if (tgt?.domain !== 'control') continue
    taps.set(src.id, { node: e.target.nodeId, port: e.target.portId, off: new Set(edges.filter((o) => o.target.nodeId === e.target.nodeId && o.target.portId === e.target.portId && o.source.nodeId !== src.id).map((o) => o.source.nodeId)) })
  }
  let k = 0
  const sample = (t: number, live: Map<NodeId, number>) => {
    if (++k % every) return
    for (const id of c.nodeOrder) {
      let v = live.get(id)
      // 상태 없는 식·변환 노드는 바퀴가 값을 따로 두지 않는다 — 그 노드가 이어진 첫 조절 입력에서 **그 노드 몫만**(같은 입력의 다른 줄은 끔) 잰다(같은 함수 controlAt)
      if (v === undefined) { const e = taps.get(id); if (e) v = controlAt(p, e.node, e.port, t, e.off, live) }
      // 식 그림: 작은 판(12×12)을 CPU로 그려 첫 판과 얼마나 다른지(0~1) — 그림이 움직이는가·오르내리는가를 같은 식으로
      const pn = c.nodes[id]
      if (v === undefined && pn?.kind === 'visual' && !pn.mock && pn.code?.lang === 'expr') {
        const r = pictureRaster(pn.code.source, controlAt(p, id, EXPR_PICTURE_PORT, t, undefined, live), t, dt, 12, 12)
        if (typeof r !== 'string') { const f0 = first.get(id) ?? (first.set(id, r), r); let d = 0; for (let q = 0; q < r.length; q += 4) d += Math.abs(r[q]! - f0[q]!) + Math.abs(r[q + 1]! - f0[q + 1]!) + Math.abs(r[q + 2]! - f0[q + 2]!); v = d / (r.length / 4) / (3 * 255) }
      }
      if (v === undefined) continue
      let a = out.get(id); if (!a) out.set(id, a = []); a.push(Number.isFinite(v) ? v : 0)
    }
  }
  // 결과 계산 엔진은 하나(CW-006 책임 지도: SimLive를 만드는 곳은 정해져 있음) — ai-observe.runOutputs의 같은 바퀴에서 걸음마다 값을 엿본다(새 엔진 없음)
  const { outputs } = runOutputs(p, seconds, dt, (book) => { const step = book.step.bind(book); book.step = (pp, t, d, off) => { const live = step(pp, t, d, off); sample(t, live); return live } })
  // 소리·그림 쪽 실제 출력이 있는 노드는 그 값으로. 식 소리는 세기(RMS)
  const prefer = new Map<NodeId, number[]>()
  for (const s of outputs) if (s.what !== '식 소리 높이(Hz)' && (!prefer.has(s.id) || s.what === '식 소리 세기(RMS)')) prefer.set(s.id, s.values)
  for (const [id, v] of prefer) out.set(id, v)
  // 같은 노드의 다른 관찰(식 소리 높이) — '변함'·'따라 움직임'은 세기나 높이 어느 쪽으로든 보이면 됨
  if (alt) for (const s of outputs) if (s.what === '식 소리 높이(Hz)') { const a = alt.get(s.id) ?? []; a.push(s.values); alt.set(s.id, a) }
  return out
}

/** 대응표 확인: intent의 각 부분을 맡은 노드가 실제로 그렇게 움직이는가 */
export function checkIntent(p: Project, intent: { parts: IntentPart[]; alias: Record<string, NodeId> }, seconds = 12): IntentRow[] {
  const alt = new Map<NodeId, number[][]>(), series = nodeSeries(p, seconds, alt), nodes = p.composition.nodes
  const views = (id: NodeId): number[][] => [series.get(id)!, ...(alt.get(id) ?? [])]
  const ref = (r: string): NodeId | null => (r.startsWith('$') ? intent.alias[r] ?? null : Object.hasOwn(nodes, r) ? r : intent.alias[`$${r}`] ?? null)
  return intent.parts.map((part) => {
    const ids = part.by.map(ref).filter((x): x is NodeId => !!x && Object.hasOwn(nodes, x))
    const labels = ids.map((id) => nodes[id]!.label)
    const row = (ok: boolean, why: string, w?: NodeId): IntentRow => ({ part: part.part, nodes: ids, labels, behaves: part.behaves, ...(w ? { with: w } : {}), ok, why })
    if (!ids.length) return row(false, `맡은 노드가 없어요(${part.by.join(', ') || '비어 있음'})`)
    const have = ids.filter((id) => series.get(id)?.length)
    if (!have.length) return row(false, '돌려 봤지만 이 노드에서 나온 값이 없어요(결과에 안 닿거나 값을 안 냄)')
    // 맡았다고 적은 노드가 **모두** 그렇게 움직여야(하나만 저절로 흔들려도 통과시키지 않음 — 3D 표면은 입력이 멈춰도 스스로 출렁일 수 있음)
    const name = (id: NodeId) => nodes[id]!.label
    if (part.behaves === 'changes') { const bad = have.filter((id) => !views(id).some(varies)); return !bad.length ? row(true, `${have.map(name).join(', ')}이(가) 시간에 따라 변해요`) : row(false, `돌려 봤지만 ${bad.map(name).join(', ')} 값이 거의 안 변해요`) }
    if (part.behaves === 'periodic') { const bad = have.filter((id) => !periodic(series.get(id)!)); return !bad.length ? row(true, `${have.map(name).join(', ')}이(가) 주기적으로 오르내려요`) : row(false, `돌려 봤지만 ${bad.map(name).join(', ')}이(가) 주기적으로 오르내리지 않아요`) }
    const w = part.with ? ref(part.with) : null
    if (!w || !series.get(w)?.length) return row(false, `함께 오를 값(with: ${part.with ?? '없음'})을 못 찾았어요`)
    const best = Math.min(...have.map((id) => { const c = views(id).map((v) => correlation(v, series.get(w)!)); const top = Math.max(...c); return top >= FOLLOWS_MIN ? top : Math.min(...c) <= -FOLLOWS_MIN ? Math.min(...c) : top }))
    return best >= FOLLOWS_MIN ? row(true, `${nodes[w]!.label}이(가) 오를 때 같이 올라요(상관 ${best.toFixed(2)})`, w) : row(false, `${nodes[w]!.label}과(와) 같이 오르내리지 않아요(상관 ${best.toFixed(2)} < ${FOLLOWS_MIN})${best <= -FOLLOWS_MIN ? ' — 반대 방향으로 따라가요(부호·범위를 뒤집으면 같이 올라요)' : ''}`, w)
  })
}

/** 첫 짓기 관찰: 기존 관찰 + 대응표(없으면 고쳐 묻기, 안 맞는 줄도 고쳐 묻기). 마지막 대응표는 onRows로 화면에 */
export function intentObserver(base: CommandState, inner: Observe, onRows: (rows: IntentRow[]) => void): Observe {
  return (o) => {
    const seen = inner(o), facts = [...seen.facts], problems = [...seen.problems], failures: Failure[] = [...(seen.failures ?? seen.problems.map((text) => ({ code: 'observation' as const, text })))]
    const intent = (o as IntentOutcome).intent
    if (!intent || !intent.parts.length) {
      onRows([])
      const f: Failure = { code: 'intent-missing', text: '요청의 각 부분을 어떤 노드가 맡는지("intent")가 없어요', fix: '"intent": [{"part": "...", "by": ["$별명"], "behaves": "periodic"}] 를 함께 답해 주세요' }
      return { facts, problems: [...problems, f.text], failures: [...failures, f] }
    }
    const r = executeTransaction(base, o.proposal.transaction)
    if (!r.ok) { onRows([]); return seen }
    const rows = checkIntent(r.state.document, intent)
    onRows(rows)
    for (const row of rows) {
      facts.push(`요청 "${row.part}" → ${row.labels.join(', ') || '없음'}: ${row.ok ? '확인됨' : '안 됨'} — ${row.why}`)
      if (!row.ok) { const f: Failure = { code: 'intent-unmet', text: `요청 "${row.part}"이(가) 결과에서 안 보여요: ${row.why}`, fix: row.behaves === 'periodic' ? '맡은 노드 값이 t로 천천히 오르내리게(예: 0.5+0.5*sin(t*1.2)) 하고 결과에 닿게' : row.behaves === 'follows' ? '두 값이 같은 원인(같은 식 노드)에서 나오게 이어 주세요' : '맡은 노드가 t나 입력으로 변하게' }; problems.push(f.text); failures.push(f) }
    }
    return { facts, problems, failures }
  }
}
