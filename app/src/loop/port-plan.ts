/**
 * PK-10 — 작품 A에서 뜯은 조각을 **다른 작품 B**에 이식하는 계획(BUILD_SPEC §20 PK-10 · §12.3 · §7).
 *
 * 무엇을 하나(새 엔진·새 패널 없음 — Closure·cut·라이브러리·조각 작업대·PK-09 궤적을 그대로 씀):
 *  - 잘린 입력(소켓)마다 B에서 이을 수 있는 출력 후보: 분야(domain)·물리 단위·값 형태는 **강제**(TYPE-01), 그다음 역할(원래 받던 노드 종류·포트)·이름·의미 태그로 순서만 매김.
 *    B의 노드 ID가 A와 달라도 역할·형태·의미로 찾는다(§12.3 "B의 노드 ID가 달라도 role/type/port/semantic binding으로 재결합"). **사람이 고른 것만 잇는다**(자동 채택 없음).
 *  - 조각의 출력마다 B에서 받을 입력 후보(같은 규칙) — 바깥 프로그램으로 쓰는 노드(외부 잇기·external-write)는 빼고 이유(PK-18 전 새 쓰기 금지 · 한 작성자).
 *  - 관찰 범위: 소켓은 A에서 **실제로 받은 값**(PK-09 궤적 — 받은 그대로/다시 계산 구분), B의 출력은 B를 같은 결과 바퀴로 돌려 잰 값(B 결과 화면 기록이 있으면 그 바퀴·바깥 입력 그대로),
 *    조각 출력은 A 기록 입력으로 다시 돌린 값(상태 노드 출력은 기록 그대로). 기본 Mapping은 port-map.ts(MAP-02·TYPE-01, 관찰 부족이면 정하지 않고 표시).
 *  - 상태: 노드마다 "처음부터 / 뜯은 순간 상태에서"(port-state.ts — 기본 한 곳, STATE-DEFAULT-Q).
 *  - ConflictPlan: 꼭 있어야 하는 입력(숫자로 못 채움)·안 이으면 0인 입력·역할이 같은 후보(별칭)·B에 후보가 없음(이유)·막힘(0-지연 고리).
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { unitRelation } from '../model/units.ts'
import { zeroDelayCycleEdges, isStatefulExpr, isExternalInput } from './control-graph.ts'
import type { Closure, Socket } from './closure.ts'
import { closureOf } from './closure.ts'
import { assemblyTargets, fragmentOutlets, socketKey, stateKey, type AssemblyChoice, type FragmentEdits, type StateSnapshot } from './cut.ts'
import { isSimNode } from './particles.ts'
import { isOscNode } from './oscillators.ts'
import { isFormNode } from './form3d.ts'
import { replayTrajectory, type FragmentTrajectory } from './trajectory.ts'
import { defaultMapping, observedRange, type PortMapping, type RangeObs } from './port-map.ts'
import { plainGrid, runProject, type PortEnvironment, type PortProbe, type RunGrid } from './port-run.ts'
import { defaultCarry, PORT_STATE_DEFAULT, type PortStateOption } from './port-state.ts'

/** 이식할 조각(라이브러리 ObjectPart의 필요한 부분) */
export interface PortPart { ruleJson: string; closure?: Closure; trajectory?: FragmentTrajectory; state?: StateSnapshot[] }

export interface Candidate {
  nodeId: NodeId; portId: string; label: string
  unit: 'same' | 'unknown' | 'convert'; factor?: number; srcUnit?: string
  /** 왜 앞에 놓였나(역할·이름·의미 태그) — 순서만, 자동으로 고르지 않음 */
  match: string[]
  /** 바깥 입력(장치)에서 오는 값 — 미리 보기에서는 기록이 없으면 0 */
  external: boolean
  /** B에서 관찰한 값 범위 */
  observed: RangeObs | null
}
export interface Target { nodeId: NodeId; portId: string; label: string; replaces: string | null; unit: 'same' | 'unknown' | 'convert'; factor?: number; dstUnit?: string; match: string[]; observed: RangeObs | null }
export interface SocketPlan { key: string; socket: Socket; need: 'required' | 'optional'; needWhy: string; a: RangeObs | null; aWhy: string; candidates: Candidate[]; excluded: { label: string; why: string }[] }
export interface OutletPlan { key: string; nodeId: NodeId; portId: string; label: string; unit?: string; originalTo: string | null; a: RangeObs | null; aWhy: string; targets: Target[]; excluded: { label: string; why: string }[] }
export interface PortPlan {
  sockets: SocketPlan[]; outlets: OutletPlan[]; state: PortStateOption[]
  /** B 관찰에 쓴 바퀴(어디서 왔나) · A 기록 바퀴(없으면 null) */
  gridB: RunGrid; gridA: RunGrid | null
  /** 이 조각이 온 곳(추적 링크 태그) */
  lineage: { projectId: string; fingerprint: string }
  warnings: string[]
}

const isWriter = (n: GraphNode) => n.kind === 'mapping' || n.kind === 'external' || !!n.effects?.includes('external-write')
/** 조각 출력 포트의 결과 바퀴 live 열쇠(기록된 원래 출력과 맞출 때) */
export function liveKeyOf(n: GraphNode | undefined, portId: string): string | null {
  if (!n) return null
  if (isSimNode(n)) return portId === 'coherence' ? n.id : null
  if (isStatefulExpr(n)) return portId === 'out' ? n.id : null
  return `${n.id}:${portId}`
}

function ruleOf(ruleJson: string): { nodes: GraphNode[]; edges: { source: { nodeId: string; portId: string }; target: { nodeId: string; portId: string } }[] } | null {
  try { const r = JSON.parse(ruleJson) as { nodes?: unknown; edges?: unknown }; return Array.isArray(r.nodes) && Array.isArray(r.edges) ? (r as never) : null } catch { return null }
}

/** 옛 조각(Closure 없음)이면 규칙만으로 다시 계산 — 잘린 입력은 알 수 없음(원래 작품이 없음) → 경고 */
function closureFor(part: PortPart, warnings: string[]): Closure {
  if (part.closure) return part.closure
  warnings.push('옛 조각: 무엇이 잘렸는지(Closure) 기록이 없어 잘린 입력을 알 수 없어요 — 조각 출력만 이을 수 있어요')
  const rule = ruleOf(part.ruleJson)
  const p: Project = { id: 'old', name: '', version: 3, composition: { nodes: Object.fromEntries((rule?.nodes ?? []).map((n) => [n.id, n])), nodeOrder: (rule?.nodes ?? []).map((n) => n.id), edges: {}, edgeOrder: [] }, layout: { nodes: {} } } as unknown as Project
  return closureOf(p, p.composition.nodeOrder, part.ruleJson, 0)
}

export interface PlanOptions { env?: PortEnvironment | null; edits?: FragmentEdits; stateDefault?: 'fresh' | 'captured' }

export function planPort(part: PortPart, B: Project, o: PlanOptions = {}): PortPlan {
  const warnings: string[] = []
  const closure = closureFor(part, warnings)
  const rule = ruleOf(part.ruleJson)
  if (!rule) warnings.push('조각을 읽을 수 없어요')
  const fragNodes = new Map((rule?.nodes ?? []).map((n) => [n.id, n]))
  const traj = part.trajectory
  const gridA: RunGrid | null = traj ? { t: traj.ticks.t, dt: traj.ticks.dt, from: `A 기록 ${(traj.window.to - traj.window.from).toFixed(1)}초(뜯을 때 실제 바퀴)` } : null
  const gridB: RunGrid = o.env ?? (gridA ? { ...gridA, from: `${gridA.from}와 같은 시각·간격으로 B를 앱 안에서 돌림` } : plainGrid())
  if (!traj) warnings.push('이 조각에는 뜯을 때의 원래 입력·출력 기록(궤적)이 없어 A 쪽 관찰 범위·기준선이 없어요(미검증)')

  // ── B 후보(출력·입력) ──
  const { nodes, nodeOrder } = B.composition
  const srcPorts: { nodeId: NodeId; portId: string; domain: string; unit?: string; shape?: string; tags?: string[] }[] = []
  const srcExcluded: { nodeId: NodeId; label: string; why: string }[] = []
  for (const id of nodeOrder) {
    const n = nodes[id]!
    for (const p of n.ports) if (p.direction === 'out') {
      if (isWriter(n)) { srcExcluded.push({ nodeId: id, label: `${n.label} · ${p.label}`, why: '바깥 잇기 노드(앱 안에서 값을 계산하지 않음)' }); continue }
      srcPorts.push({ nodeId: id, portId: p.id, domain: p.domain, ...(p.unit ? { unit: p.unit } : {}), ...(p.shape ? { shape: p.shape } : {}), ...(p.tags ? { tags: p.tags } : {}) })
    }
  }
  const targets = assemblyTargets(B)
  // B를 한 번 돌려 후보 출력(조절)·입력의 지금 값 범위를 잰다
  const probes: PortProbe[] = [
    ...srcPorts.filter((p) => p.domain === 'control').map((p) => ({ key: `out:${p.nodeId}.${p.portId}`, nodeId: p.nodeId, portId: p.portId, direction: 'out' as const })),
    ...targets.map((t) => ({ key: `in:${t.nodeId}.${t.portId}`, nodeId: t.nodeId, portId: t.portId, direction: 'in' as const })),
  ]
  const env = o.env
  const run = runProject(B, gridB, { probes, ...(env ? { input: (id: NodeId, k: number) => env.ext.get(id)?.[k] ?? undefined } : {}) })
  const bExternals = nodeOrder.filter((id) => isExternalInput(nodes[id]))
  if (bExternals.length && !env) warnings.push(`B의 바깥 입력(${bExternals.map((id) => nodes[id]!.label).join(', ')})은 기록이 없어 미리 보기에서 0 — 실제로는 장치 값`)
  const bWhere = env ? 'B 결과 화면 기록' : 'B를 앱 안에서 미리 돌림'
  const bRange = (key: string) => { const i = probes.findIndex((p) => p.key === key); return i < 0 ? null : observedRange(run.probes[i]!, bWhere, env ? 'RUNTIME_OBSERVED' : 'RECONSTRUCTED') }

  // ── 소켓 ──
  const sockets: SocketPlan[] = closure.sockets.map((s) => {
    const key = socketKey(s.nodeId, s.portId)
    const tr = traj?.sockets.find((x) => x.nodeId === s.nodeId && x.portId === s.portId)
    const a = tr && tr.status !== 'not-available' ? observedRange(tr.values, `A에서 이 입력이 실제로 받은 값(${tr.status === 'recorded' ? '받은 그대로' : '기록에서 다시 계산'})`, tr.status === 'recorded' ? 'RUNTIME_OBSERVED' : 'RECONSTRUCTED') : null
    const aWhy = a ? a.where : tr ? tr.why : traj ? '이 입력의 기록이 없음' : '궤적 없음 — A 쪽 범위를 모름'
    const candidates: Candidate[] = [], excluded: SocketPlan['excluded'] = []
    for (const p of srcPorts) {
      if (p.domain !== s.domain) continue
      const n = nodes[p.nodeId]!, label = `${n.label} · ${n.ports.find((q) => q.id === p.portId)?.label ?? p.portId}`
      const rel = unitRelation(p.unit, s.unit)
      if (rel.kind === 'mismatch') { excluded.push({ label, why: `단위 차원이 달라요(${p.unit} ↔ ${s.unit}) — Mapping 없이 잇지 않음(TYPE-01)` }); continue }
      if (p.shape && s.shape && p.shape !== s.shape) { excluded.push({ label, why: `값 형태가 달라요(${p.shape} ↔ ${s.shape})` }); continue }
      const match: string[] = []
      if (s.fromKind && s.fromPort && n.kind === s.fromKind && p.portId === s.fromPort) match.push(`역할이 같음(원래처럼 ${n.kind}의 ${p.portId})`)
      if (n.label === s.from) match.push('원래 받던 노드와 이름이 같음')
      const shared = (p.tags ?? []).filter((t) => s.tags?.includes(t))
      if (shared.length) match.push(`의미 태그가 같음(${shared.join(', ')})`)
      candidates.push({ nodeId: p.nodeId, portId: p.portId, label, unit: rel.kind === 'same' ? 'same' : rel.kind === 'convert' ? 'convert' : 'unknown', ...(rel.kind === 'convert' ? { factor: rel.factor } : {}), ...(p.unit ? { srcUnit: p.unit } : {}), match, external: isExternalInput(n), observed: p.domain === 'control' ? bRange(`out:${p.nodeId}.${p.portId}`) : null })
    }
    for (const x of srcExcluded) if (nodes[x.nodeId]?.ports.some((q) => q.direction === 'out' && q.domain === s.domain)) excluded.push({ label: x.label, why: x.why })
    const rank = (c: Candidate) => -c.match.length * 10 + (c.unit === 'same' ? 0 : c.unit === 'unknown' ? 1 : 2)
    candidates.sort((x, y) => rank(x) - rank(y))
    const need = s.domain === 'control' ? 'optional' as const : 'required' as const
    return { key, socket: s, need, needWhy: need === 'optional' ? '안 이으면 0(그렇다고 표시)' : `${s.domain} 입력 — 숫자로 못 채움. 이으지 않으면 이 조각에서 비어 있음`, a, aWhy, candidates, excluded }
  })

  // ── 조각 출력 ──
  const outs = rule ? fragmentOutlets(part.ruleJson) : []
  let aOut: Map<string, RangeObs | null> = new Map()
  if (traj && outs.length) {
    const rp = replayTrajectory(traj, part.ruleJson, closure, { ...(part.state ? { legacyState: part.state } : {}), probes: outs.map((x) => ({ key: `${x.nodeId}.${x.portId}`, nodeId: x.nodeId, portId: x.portId })) })
    aOut = new Map(outs.map((x, i) => {
      const lk = liveKeyOf(fragNodes.get(x.nodeId), x.portId), rec = lk ? traj.outputs.find((q) => q.key === lk) : undefined
      if (rec) return [`${x.nodeId}.${x.portId}`, observedRange(rec.values, 'A에서 실제로 낸 값(기록 그대로)', 'RUNTIME_OBSERVED')]
      const v = rp.probes?.[i]?.values
      return [`${x.nodeId}.${x.portId}`, v ? observedRange(v, `A 기록 입력으로 다시 계산${rp.mode === 'check' ? '' : '(원래와 다를 수 있음)'}`, 'RECONSTRUCTED') : null]
    }))
  }
  const outlets: OutletPlan[] = outs.map((x) => {
    const key = `${x.nodeId}.${x.portId}`, fn = fragNodes.get(x.nodeId), port = fn?.ports.find((q) => q.id === x.portId)
    const orig = closure.outlets.find((q) => q.nodeId === x.nodeId && q.portId === x.portId)
    const ts: Target[] = [], excluded: OutletPlan['excluded'] = []
    for (const t of targets) {
      const n = nodes[t.nodeId]!, tp = n.ports.find((q) => q.id === t.portId)
      if (isWriter(n)) { excluded.push({ label: t.label, why: '바깥 프로그램으로 쓰는 노드 — 이식으로 새 바깥 쓰기를 켜지 않음(PK-18 전 · 한 작성자 원칙)' }); continue }
      const rel = unitRelation(port?.unit, tp?.unit)
      if (rel.kind === 'mismatch') { excluded.push({ label: t.label, why: `단위 차원이 달라요(${port?.unit} ↔ ${tp?.unit})` }); continue }
      if (port?.shape && tp?.shape && port.shape !== tp.shape) { excluded.push({ label: t.label, why: `값 형태가 달라요(${port.shape} ↔ ${tp.shape})` }); continue }
      const match: string[] = []
      if (orig?.toKind && orig.toPort && n.kind === orig.toKind && t.portId === orig.toPort) match.push(`역할이 같음(원래처럼 ${n.kind}의 ${t.portId})`)
      if (orig && n.label === orig.to) match.push('원래 보내던 노드와 이름이 같음')
      const shared = (port?.tags ?? []).filter((g) => tp?.tags?.includes(g))
      if (shared.length) match.push(`의미 태그가 같음(${shared.join(', ')})`)
      ts.push({ ...t, unit: rel.kind === 'same' ? 'same' : rel.kind === 'convert' ? 'convert' : 'unknown', ...(rel.kind === 'convert' ? { factor: rel.factor } : {}), ...(tp?.unit ? { dstUnit: tp.unit } : {}), match, observed: bRange(`in:${t.nodeId}.${t.portId}`) })
    }
    ts.sort((p, q) => q.match.length - p.match.length)
    const a = aOut.get(key) ?? null
    return { key, nodeId: x.nodeId, portId: x.portId, label: x.label, ...(port?.unit ? { unit: port.unit } : {}), originalTo: orig?.to ?? null, a, aWhy: a ? a.where : traj ? '이 출력의 값을 재지 못함' : '궤적 없음 — A 쪽 범위를 모름', targets: ts, excluded }
  })

  // ── 상태(요소별) ──
  const end = traj?.end?.state ?? []
  const state: PortStateOption[] = []
  for (const n of rule?.nodes ?? []) {
    const k = stateKey(n), expr = isStatefulExpr(n)
    if (!k && !expr) continue
    const kind = isSimNode(n) ? 'sim' : expr ? 'expr' : isOscNode(n) ? 'osc' : isFormNode(n) ? 'form' : 'expr'
    if (expr) { state.push({ nodeId: n.id, label: n.label, kind, available: 'none', carry: false, why: '식의 이어지는 값(prev·이름 붙인 상태)은 붙일 때 이어받지 않음 — 처음부터' }); continue }
    const rec = end.find((r) => r.nodeId === n.id && r.data.length && r.key === k)
    const snap = part.state?.find((s) => s.nodeId === n.id && s.key === k)
    const available: PortStateOption['available'] = rec ? 'exact' : snap ? 'rounded' : 'none'
    const chosen = !!part.state?.some((s) => s.nodeId === n.id)
    const carry = defaultCarry(available, chosen, o.stateDefault ?? PORT_STATE_DEFAULT)
    const why = available === 'exact' ? `뜯은 순간 상태(반올림 없음 · ${(rec!.hidden.length ? `담지 못한 것: ${rec!.hidden.join(', ')}` : '난수 위치 포함')})` : available === 'rounded' ? '뜯을 때 담은 상태(0.0001 단위 반올림 — 같은 모습에 가깝지만 정확하지 않음)' : (traj?.end ? '뜯은 순간 상태를 담지 못함(크기 상한·열쇠 다름)' : '뜯은 순간 상태 기록이 없음(옛 조각) — 처음부터')
    state.push({ nodeId: n.id, label: n.label, kind, available, carry, why: `${why}${chosen ? ' · 뜯을 때 담기로 고름' : ''}` })
  }
  return { sockets, outlets, state, gridB, gridA, lineage: { projectId: closure.lineage.projectId, fingerprint: closure.lineage.fingerprint }, warnings }
}

/** 고른 연결의 기본 Mapping(MAP-02·TYPE-01). 소켓: B 출력 → A에서 받던 범위 · 출력: A에서 낸 범위 → B 입력이 지금 받는 범위 */
export function mappingFor(plan: PortPlan, key: string, pick: { nodeId: NodeId; portId: string }): PortMapping | null {
  const s = plan.sockets.find((x) => x.key === key)
  if (s) {
    const c = s.candidates.find((x) => x.nodeId === pick.nodeId && x.portId === pick.portId)
    if (!c || s.socket.domain !== 'control') return null
    return defaultMapping({ srcUnit: c.srcUnit, dstUnit: s.socket.unit, src: c.observed, dst: s.a, srcName: c.label, dstName: s.socket.label })
  }
  const o = plan.outlets.find((x) => x.key === key)
  const t = o?.targets.find((x) => x.nodeId === pick.nodeId && x.portId === pick.portId)
  if (!o || !t) return null
  return defaultMapping({ srcUnit: o.unit, dstUnit: t.dstUnit, src: o.a, dst: t.observed, srcName: o.label, dstName: t.label })
}

/** 사람이 누를 때만: 역할·이름이 같은 후보가 **하나뿐**인 곳을 채운다(겹치면 비워 둠 — 지어서 잇지 않음) */
export function fillByRole(plan: PortPlan): Pick<AssemblyChoice, 'sockets' | 'outlets'> & { filled: string[] } {
  const sockets: Record<string, { nodeId: NodeId; portId: string }> = {}, outlets: Record<string, { nodeId: NodeId; portId: string }> = {}, filled: string[] = []
  const strong = (m: string[]) => m.some((x) => x.startsWith('역할이 같음') || x.startsWith('원래'))
  for (const s of plan.sockets) { const c = s.candidates.filter((x) => strong(x.match)); if (c.length === 1) { sockets[s.key] = { nodeId: c[0]!.nodeId, portId: c[0]!.portId }; filled.push(`${s.socket.label} ← ${c[0]!.label}`) } }
  for (const o of plan.outlets) { const c = o.targets.filter((x) => strong(x.match)); if (c.length === 1) { outlets[o.key] = { nodeId: c[0]!.nodeId, portId: c[0]!.portId }; filled.push(`${o.label} → ${c[0]!.label}`) } }
  return { sockets, outlets, filled }
}

/** §20 ConflictPlan: 꼭 필요(숫자로 못 채움)·안 이으면 0·역할이 같은 후보(별칭)·B에 후보 없음·막힘(0-지연 고리) */
export interface ConflictPlan {
  required: { key: string; label: string; why: string }[]
  optional: { key: string; label: string; why: string }[]
  aliases: { key: string; label: string; to: string; why: string }[]
  missing: { key: string; label: string; why: string }[]
  blocked: string[]
}
export function conflictsOf(plan: PortPlan, choice: AssemblyChoice, before?: Project, after?: Project): ConflictPlan {
  const out: ConflictPlan = { required: [], optional: [], aliases: [], missing: [], blocked: [] }
  for (const s of plan.sockets) {
    const picked = choice.sockets?.[s.key]
    if (!s.candidates.length) out.missing.push({ key: s.key, label: s.socket.label, why: s.excluded.length ? `B에 이을 곳 없음 — ${s.excluded.map((x) => `${x.label}: ${x.why}`).join(' · ')}` : `B에 ${s.socket.domain} 출력이 없음` })
    if (!picked) (s.need === 'required' ? out.required : out.optional).push({ key: s.key, label: s.socket.label, why: s.needWhy })
    const c = s.candidates.find((x) => x.match.length)
    if (c) out.aliases.push({ key: s.key, label: s.socket.label, to: c.label, why: c.match.join(' · ') })
  }
  for (const o of plan.outlets) if (!o.targets.length && o.excluded.length) out.missing.push({ key: o.key, label: o.label, why: o.excluded.map((x) => `${x.label}: ${x.why}`).join(' · ') })
  if (before && after) {
    const was = zeroDelayCycleEdges(before.composition), now = zeroDelayCycleEdges(after.composition)
    const fresh = [...now].filter((e) => !was.has(e))
    if (fresh.length) out.blocked.push(`이 연결은 Delay 없이 자기에게 돌아오는 고리를 만들어요(${fresh.length}개 연결) — 계산에서 0으로 막힘. 고리 안에 Delay를 넣거나 다른 곳에 이어 주세요(LOOP-01 — 몰래 지연을 넣지 않음)`)
  }
  return out
}
