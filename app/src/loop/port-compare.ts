/**
 * PK-10 이식 미리 보기(붙이기 **전**, 작품 B는 그대로): "A의 원래 입력으로 구동한 기준선"과 "B에 이었을 때"를 같은 지난 시간끼리 나란히 잰다.
 *
 *  - 기준선: PK-09 궤적으로 조각만 A 기록 입력(받은 그대로)·같은 시각·같은 간격으로 돌림(replayTrajectory). 고친 값·식이 있으면 같이(= drive).
 *    궤적이 없으면 잘린 입력 0으로 돌린 조각(기준선 미검증이라고 표시).
 *  - B에서: 이식한 뒤의 B(사본 — buildAssembly의 dry-run 결과)를 B 바퀴(B 결과 화면 기록이 있으면 그것)로 돌림. 조각 안의 바깥 입력(MIDI 등)은 **A 기록을 그대로** 넣어
 *    차이가 "다시 이은 것" 때문에만 생기게 한다(그렇다고 적음). 이은 입력은 B 값(+ Mapping), 안 이은 입력은 0(붙이면 실제로도 0).
 *  - 출발 상태: 양쪽이 같다 — 상태를 담기로 한 노드는 둘 다 **A 기록 시작 시점 상태**(같은 바퀴에서 비교하려고), 아닌 노드는 둘 다 처음부터.
 *    실제로 붙일 때 담는 것은 **뜯은 순간** 상태(궤적 end)라 이 미리 보기와 출발 시각이 다르다 — 화면에 그렇게 적는다.
 *  - 점수·순위 없음. 출력마다 원시 수치(범위·최대 차·RMS·처음 달라진 시각)와 두 곡선만. B의 입력이 실제로 받는 값의 바뀜도 같은 방식.
 */
import type { NodeId, Project } from '../model/types.ts'
import { reachesResult, type SimLive } from './sim-live.ts'
import { applyState, buildAssembly, fragmentProject, type AssemblyChoice, type FragmentEdits } from './cut.ts'
import { replayTrajectory, RNG_BUDGET } from './trajectory.ts'
import { observedRange, type RangeObs } from './port-map.ts'
import { diffSeries, elapsedOf, plainGrid, runProject, valueAtElapsed, type PortEnvironment, type PortProbe, type SeriesDiff } from './port-run.ts'
import { restoreStateRecord } from './port-state.ts'
import { conflictsOf, liveKeyOf, type ConflictPlan, type PortPart, type PortPlan } from './port-plan.ts'
import { isStatefulExpr } from './control-graph.ts'
import { stateKey } from './cut.ts'
import type { GraphNode } from '../model/types.ts'

export interface ComparedSeries { key: string; label: string; elapsed: number[]; a: (number | null)[]; b: (number | null)[]; aRange: RangeObs | null; bRange: RangeObs | null; diff: SeriesDiff; ran: boolean; note?: string }
export interface PortComparison {
  problems: string[]; warnings: string[]
  baseline: { kind: 'trajectory' | 'zero-inputs'; mode: 'check' | 'drive' | null; reproducesA: boolean | null; grid: string }
  bGrid: string
  /** 조각의 출력(상태 노드 출력 + B로 내보내는 출력): 기준선(A 입력) vs B */
  outputs: ComparedSeries[]
  /** B의 입력이 받는 값: 이식 전 vs 후(a = 전, b = 후) */
  targets: ComparedSeries[]
  conflicts: ConflictPlan
  after: Project | null
  idOf: Map<NodeId, NodeId>
  /** 이 미리 보기에서 쓴 출발 상태(노드 → 무엇) */
  start: { nodeId: NodeId; from: 'record-start' | 'rounded' | 'fresh'; why: string }[]
}

const renameKey = (key: string, idOf: ReadonlyMap<NodeId, NodeId>) => { const i = key.indexOf(':'), id = i < 0 ? key : key.slice(0, i); const to = idOf.get(id); return to ? (i < 0 ? to : `${to}${key.slice(i)}`) : key }

export function comparePort(B: Project, part: PortPart, plan: PortPlan, edits: FragmentEdits, choice: AssemblyChoice, o: { env?: PortEnvironment | null; tolerance?: number } = {}): PortComparison {
  const tol = o.tolerance ?? 1e-6, problems: string[] = [], warnings: string[] = []
  const closure = part.closure ?? { sockets: [], outlets: [] } as never
  const traj = part.trajectory
  let a: ReturnType<typeof buildAssembly>
  const empty = (msg: string): PortComparison => ({ problems: [msg], warnings, baseline: { kind: traj ? 'trajectory' : 'zero-inputs', mode: null, reproducesA: null, grid: '' }, bGrid: '', outputs: [], targets: [], conflicts: conflictsOf(plan, choice), after: null, idOf: new Map(), start: [] })
  try { a = buildAssembly(B, part.ruleJson, edits, closure, { ...choice, lineage: plan.lineage }, 'preview', part.state ?? []) } catch (e) { return empty(e instanceof Error ? e.message : String(e)) }
  const conflicts = conflictsOf(plan, choice, B, a.after)
  const carried = new Set(Object.entries(choice.carry ?? {}).filter(([, v]) => v).map(([k]) => k))
  const chosenOutlets = Object.keys(choice.outlets ?? {})
  const outletProbes: PortProbe[] = chosenOutlets.map((k) => { const i = k.lastIndexOf('.'); return { key: k, nodeId: k.slice(0, i), portId: k.slice(i + 1), direction: 'out' as const } })
  let rule: { nodes: GraphNode[] }
  try { rule = JSON.parse(part.ruleJson) } catch { return empty('조각을 읽을 수 없어요') }

  // ── 기준선(A) ──
  const start: PortComparison['start'] = []
  let base: { elapsed: number[]; series: Map<string, (number | null)[]>; probes: (number | null)[][]; grid: string; mode: 'check' | 'drive' | null; reproducesA: boolean | null }
  let keys: { key: string; label: string; nodeId: NodeId }[]
  if (traj) {
    const r = replayTrajectory(traj, part.ruleJson, closure, { edits, ...(part.state ? { legacyState: part.state } : {}), stateNodes: carried, probes: outletProbes })
    problems.push(...r.problems)
    keys = traj.outputs.map((x) => ({ key: x.key, label: x.label, nodeId: x.nodeId }))
    const exact = r.mode === 'check' && r.outputs.length > 0 && r.outputs.every((x) => x.worst === 'EXACT')
    base = { elapsed: elapsedOf(traj.ticks), series: new Map(r.series.map((s) => [s.key, s.replay])), probes: (r.probes ?? []).map((p) => p.values), grid: `A 기록 ${traj.ticks.t.length}바퀴(뜯을 때 실제 시각·간격·입력)`, mode: r.mode, reproducesA: r.mode === 'check' ? exact : null }
    for (const s of r.state) start.push({ nodeId: s.nodeId, from: s.result === 'rounded' ? 'rounded' : 'record-start', why: s.why })
    const touched = Object.values(edits.params ?? {}).some((x) => Object.keys(x).length) || Object.keys(edits.code ?? {}).length > 0 || Object.keys(edits.sockets ?? {}).length > 0
    if (r.mode === 'drive') warnings.push(touched ? '기준선 = 고친 조각을 A의 원래 입력으로 돌린 것 — A에서 실제로 났던 출력과는 다름(고친 차이)' : '기준선 = 같은 조각을 A의 원래 입력으로, 담지 않기로 한 상태는 처음부터(붙일 때와 같게) — 그래서 A에서 실제로 났던 출력과는 다를 수 있음')
  } else {
    const g = plainGrid()
    const { project, problems: pp } = fragmentProject(part.ruleJson, closure, edits)
    problems.push(...pp)
    keys = []
    for (const n of rule.nodes) if (stateKey(n) || isStatefulExpr(n)) for (const q of [{ id: '', label: '', direction: 'out', domain: 'control' }, ...n.ports]) if (q.direction === 'out' && q.domain === 'control') { const k = q.id ? liveKeyOf(n, q.id) : n.id; if (k && !keys.some((x) => x.key === k)) keys.push({ key: k, label: q.id ? `${n.label} · ${q.label}` : n.label, nodeId: n.id }) }
    const prime = (book: SimLive) => { for (const s of part.state ?? []) if (carried.has(s.nodeId)) { const ok = applyState(book, s.nodeId, s); start.push({ nodeId: s.nodeId, from: ok ? 'rounded' : 'fresh', why: ok ? '뜯을 때 담은 상태(0.0001 반올림)' : '담은 상태를 넣지 못함(열쇠 다름)' }) } }
    const run = runProject(project, g, { prime, keys: keys.map((x) => x.key), probes: outletProbes })
    base = { elapsed: elapsedOf(g), series: run.live, probes: run.probes, grid: `${g.from} — 원래 입력 기록이 없어 잘린 입력은 0(기준선 미검증)`, mode: null, reproducesA: null }
    warnings.push('이 조각에는 원래 입력 기록이 없어 기준선이 "A의 실제 환경"이 아니에요(잘린 입력 0으로 돌림) — 미검증')
  }
  for (const id of rule.nodes.map((n) => n.id)) if (!start.some((s) => s.nodeId === id) && (plan.state.some((s) => s.nodeId === id))) start.push({ nodeId: id, from: 'fresh', why: '처음부터' })

  // ── B(이식 전·후) ──
  const env = o.env
  const gridB = plan.gridB
  const eB = elapsedOf(gridB)
  const fragExt = new Map<NodeId, (number | null)[]>()
  for (const x of traj?.externals ?? []) { const to = a.idOf.get(x.nodeId); if (to) { const eA = elapsedOf(traj!.ticks); fragExt.set(to, eB.map((e) => valueAtElapsed(eA, x.values, e))) } }
  if (fragExt.size) warnings.push('조각 안의 바깥 입력(MIDI·센서 등)은 미리 보기에서 A 기록 값 그대로 — 차이가 다시 이은 것 때문에만 생기게(붙이면 실제로는 그때 장치 값)')
  const input = (id: NodeId, k: number) => { const f = fragExt.get(id); if (f) return f[k] ?? undefined; return env?.ext.get(id)?.[k] ?? undefined }
  const targetProbes: PortProbe[] = Object.entries(choice.outlets ?? {}).map(([k, d]) => ({ key: `in:${k}`, nodeId: d.nodeId, portId: d.portId, direction: 'in' as const }))
  const before = runProject(B, gridB, { input, probes: targetProbes })
  const renamedKeys = keys.map((x) => renameKey(x.key, a.idOf))
  const prime = (book: SimLive) => {
    const budget = { left: RNG_BUDGET }
    for (const id of carried) {
      const to = a.idOf.get(id); if (!to) continue
      const rec = traj?.state.find((s) => s.nodeId === id)
      if (rec) { const r = restoreStateRecord(book, rec, budget, to); if (r.result === 'failed') warnings.push(`B에서 ${id} 상태를 넣지 못함: ${r.why}`) ; continue }
      const snap = part.state?.find((s) => s.nodeId === id)
      if (snap && !applyState(book, to, snap)) warnings.push(`B에서 ${id} 담은 상태를 넣지 못함(열쇠 다름)`)
    }
  }
  const after = runProject(a.after, gridB, { input, prime, keys: renamedKeys, probes: [...targetProbes, ...outletProbes.map((p) => ({ ...p, nodeId: a.idOf.get(p.nodeId) ?? p.nodeId }))] })
  const unbound = (part.closure?.sockets ?? []).filter((s) => !choice.sockets?.[`${s.nodeId}.${s.portId}`])
  if (unbound.length) warnings.push(`B에서 안 이은 입력: ${unbound.map((s) => s.label).join(', ')} — B에서는 0(기준선에서는 A 기록 값)`)

  // ── 나란히 ──
  const eA = base.elapsed, horizon = Math.min(eA[eA.length - 1] ?? 0, eB[eB.length - 1] ?? 0)
  const upTo = eA.filter((e) => e <= horizon + 1e-9).length
  const side = (key: string, label: string, aVals: readonly (number | null)[], bVals: readonly (number | null)[], ran: boolean, note?: string): ComparedSeries => {
    const elapsed = eA.slice(0, upTo), av = aVals.slice(0, upTo), bv = elapsed.map((e) => valueAtElapsed(eB, bVals, e))
    return { key, label, elapsed, a: av, b: bv, aRange: observedRange(av, '기준선(A 입력)'), bRange: observedRange(bv, 'B에서'), diff: diffSeries(elapsed, av, bv, tol), ran, ...(note ? { note } : {}) }
  }
  const outputs: ComparedSeries[] = keys.map((x, i) => {
    const to = a.idOf.get(x.nodeId) ?? x.nodeId, ran = reachesResult(a.after, to)
    return side(x.key, x.label, base.series.get(x.key) ?? [], after.live.get(renamedKeys[i]!) ?? [], ran, ran ? undefined : 'B에서 결과에 닿지 않아 이 조각은 돌지 않음 — 결과에 닿는 곳에 이어야 움직여요')
  })
  outletProbes.forEach((p, i) => outputs.push(side(`out:${p.key}`, `${p.key.slice(p.key.lastIndexOf('.') + 1)} 출력(B로 내는 값)`, base.probes[i] ?? [], after.probes[targetProbes.length + i] ?? [], reachesResult(a.after, a.idOf.get(p.nodeId) ?? p.nodeId))))
  const targets: ComparedSeries[] = targetProbes.map((p, i) => {
    const bv = before.probes[i] ?? [], av = after.probes[i] ?? [], n = B.composition.nodes[p.nodeId]
    return { key: p.key, label: `${n?.label ?? p.nodeId} · ${p.portId}(B가 받는 값)`, elapsed: eB, a: bv, b: av, aRange: observedRange(bv, '이식 전'), bRange: observedRange(av, '이식 후'), diff: diffSeries(eB, bv, av, tol), ran: true }
  })
  return { problems, warnings: [...new Set(warnings)], baseline: { kind: traj ? 'trajectory' : 'zero-inputs', mode: base.mode, reproducesA: base.reproducesA, grid: base.grid }, bGrid: gridB.from, outputs, targets, conflicts, after: a.after, idOf: a.idOf, start }
}
