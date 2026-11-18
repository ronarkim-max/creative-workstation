/**
 * PD-04 — 결과에서 고른 것의 **실제 생성 부분**을 뜯는다: 고르기 경계(무엇을 봤나)와 의존성 자르기(무엇을 조각 안에 담나)를 따로.
 *
 * Issue #40 CUT-01 정밀화(Closure = Fragment + Interface + Bindings + Lineage, Capture·Trace는 밖의 참조) · BIND-01(분리할 때 고를 것 없음 —
 * 기본은 자동, 펼쳐서 고침) · STATE-01("상태 꺼내기" → 그 순간 스냅샷이 재료) · 마스터 플랜 PD-04("움직임 곡선 저장이나 스크린샷만으로 뜯기 완료라고 하지 않는다").
 *
 *  - cutFragment: 고른 것을 만드는 규칙(위쪽 노드) 중 사람이 **바깥으로 자른** 노드는 조각에 넣지 않는다 → 그 자리는 소켓(잘린 입력)이 된다.
 *    만든 곳(producer)은 자를 수 없다(고른 것 자체). 기본 = 아무것도 자르지 않음(지금까지와 같음, 고를 것 없음).
 *  - 상태 스냅샷: 조각 안의 상태 노드(입자·3D 표면·발진기) 중 사람이 고른 것의 **그 순간 실제 상태**를 담는다(숫자 배열, 0.0001 단위로 반올림 —
 *    반올림했다고 적음). 담지 않으면 Closure가 "처음부터 다시 생김"이라고 말한다(지어내지 않음).
 *  - 조각 작업대(runFragment): 조각만으로 된 작은 작품을 만들어 같은 결과 바퀴 함수로 돌린다. 소켓은 사람이 정한 고정 값(식 노드 상수)으로 이어지거나
 *    0(안 이음 — 그렇다고 표시). 값·식·법칙을 고친 판과 원래 판을 나란히 돌려 실제 출력이 어떻게 달라지는지 본다. 상태를 담았으면 그 상태에서 시작.
 */
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction, type Op } from '../model/commands.ts'
import { analyzeExecution } from '../model/execution.ts'
import { parseExpr } from '../model/expr.ts'
import { extractRule } from './object.ts'
import { closureOf, type Closure } from './closure.ts'
import { SimLive } from './sim-live.ts'
import { isSimNode, simSettings } from './particles.ts'
import { isFormNode, formKey, formSettings } from './form3d.ts'
import { isOscNode, oscSettings } from './oscillators.ts'
import { runOutputs, type OutputSeries } from './ai-observe.ts'
import { exprNode } from './templates.ts'
import { buildRulePaste } from './paste.ts'
import { LIVE_RNG_BUDGET, restoreStateRecord } from './port-state.ts'
import { mappingNode, type PortMapping } from './port-map.ts'
import type { StateRecord } from './trajectory.ts'

/** 담은 상태 하나. kind별 data: sim = [x, y, a] · form = [d, v, [angle]] · osc = [phase]. key = 그 노드의 상태 열쇠(바뀌면 못 씀) */
export interface StateSnapshot { nodeId: NodeId; slot: string; kind: 'sim' | 'form' | 'osc'; key: string; t: number; data: number[][]; rounding: 1e-4 }

const round = (xs: ArrayLike<number>) => Array.from(xs, (v) => Math.round(v * 1e4) / 1e4)
export const stateKey = (n: GraphNode): string | null => isSimNode(n) ? (() => { const s = simSettings(n); return `${s.count}|${s.seed}` })() : isFormNode(n) ? formKey(formSettings(n)) : isOscNode(n) ? (() => { const s = oscSettings(n); return `${s.count}|${s.seed}|${s.spread}|${s.center}` })() : null

/** 지금 돌고 있는 장부에서 그 노드의 상태를 꺼낸다(없으면 null — 결과에 안 이어졌거나 아직 안 돔) */
export function snapshotState(book: SimLive, p: Project, nodeId: NodeId): StateSnapshot | null {
  const n = p.composition.nodes[nodeId]; if (!n) return null
  const t = book.lastT
  if (isSimNode(n)) { const e = book.entries.get(nodeId); return e ? { nodeId, slot: 'particles', kind: 'sim', key: e.key, t, data: [round(e.sim.x), round(e.sim.y), round(e.sim.a)], rounding: 1e-4 } : null }
  if (isFormNode(n)) { const e = book.forms.get(nodeId); return e ? { nodeId, slot: 'surface', kind: 'form', key: e.key, t, data: [round(e.form.d), round(e.form.v), [Math.round(e.form.angle * 1e4) / 1e4]], rounding: 1e-4 } : null }
  if (isOscNode(n)) { const e = book.oscs.get(nodeId); return e ? { nodeId, slot: 'phases', kind: 'osc', key: e.key, t, data: [round(e.osc.phase)], rounding: 1e-4 } : null }
  return null
}

/** PK-10: 반올림 없는 궤적 상태 기록(StateRecord)인가 — 옛 스냅샷은 rounding 1e-4 */
export const isStateRecord = (s: StateSnapshot | StateRecord): s is StateRecord => s.rounding === 0 && typeof (s as StateRecord).scalars === 'object'
/**
 * 스냅샷을 장부의 그 노드 상태에 넣는다(열쇠·크기가 같을 때만 — 다르면 false, 아무것도 안 바꿈).
 * PK-10: 반올림 없는 궤적 기록(StateRecord)이면 그대로(난수 위치까지 — 결과 화면 한 바퀴가 너무 멈추지 않게 LIVE_RNG_BUDGET 안에서) 넣는다.
 * 붙이면 노드 ID가 바뀌므로 넣을 곳은 nodeId(기록의 ID가 아님).
 */
export function applyState(book: SimLive, nodeId: NodeId, s: StateSnapshot | StateRecord): boolean {
  if (isStateRecord(s)) return restoreStateRecord(book, s, { left: LIVE_RNG_BUDGET }, nodeId).result !== 'failed'
  const fit = (dst: { length: number }, src: readonly number[] | undefined) => !!src && src.length === dst.length && src.every(Number.isFinite)
  if (s.kind === 'sim') { const e = book.entries.get(nodeId); if (!e || e.key !== s.key || !fit(e.sim.x, s.data[0]) || !fit(e.sim.y, s.data[1]) || !fit(e.sim.a, s.data[2])) return false; e.sim.x.set(s.data[0]!); e.sim.y.set(s.data[1]!); e.sim.a.set(s.data[2]!); return true }
  if (s.kind === 'form') { const e = book.forms.get(nodeId); if (!e || e.key !== s.key || !fit(e.form.d, s.data[0]) || !fit(e.form.v, s.data[1])) return false; e.form.d.set(s.data[0]!); e.form.v.set(s.data[1]!); e.form.angle = s.data[2]?.[0] ?? e.form.angle; return true }
  const e = book.oscs.get(nodeId); if (!e || e.key !== s.key || !fit(e.osc.phase, s.data[0])) return false; e.osc.phase.set(s.data[0]!); return true
}

export interface CutChoice {
  /** 바깥으로 자를 규칙 노드(조각에 안 담음 → 그 연결은 소켓) */
  cutOut: readonly NodeId[]
  /** 그 순간 상태를 함께 담을 상태 노드 */
  carry: readonly NodeId[]
}
export interface FragmentCut { nodes: NodeId[]; ruleJson: string; closure: Closure; state: StateSnapshot[] }

/** 고른 것의 규칙에서 자를 것을 빼고 조각을 만든다. 만든 곳(producers)은 자를 수 없다. */
export function cutFragment(p: Project, producers: readonly NodeId[], ruleNodes: readonly NodeId[], included: readonly NodeId[], choice: CutChoice, revision: number, book?: SimLive): FragmentCut {
  const out = new Set(choice.cutOut.filter((id) => !producers.includes(id)))
  const nodes = [...ruleNodes, ...included].filter((id, i, a) => a.indexOf(id) === i && !out.has(id) && p.composition.nodes[id])
  const ruleJson = extractRule(p, nodes)
  const state = book ? choice.carry.filter((id) => nodes.includes(id)).map((id) => snapshotState(book, p, id)).filter((s): s is StateSnapshot => !!s) : []
  const closure = closureOf(p, nodes, ruleJson, revision, new Set(state.map((s) => `${s.nodeId}/${s.slot}`)))
  return { nodes, ruleJson, closure, state }
}

/** 조각 작업대에서 사람이 고친 것: 값 · 식 · 소켓의 고정 값(없으면 0 = 안 이음) */
export interface FragmentEdits { params?: Record<NodeId, Record<string, number>>; code?: Record<NodeId, string>; /** JS-BOX-REPLAY-02: 자유 코드 노드의 고친 글(격리 상자·읽고 승인 규칙은 그대로 — 여기서는 글만 바꿈) */ js?: Record<NodeId, string>; sockets?: Record<string, number>; useState?: boolean }
export const socketKey = (nodeId: NodeId, portId: string) => `${nodeId}.${portId}`

/**
 * 조각만으로 된 작은 작품: 조각 노드 + 결과(Result). 조각에서 그림·소리를 내는 노드를 결과에 잇고(그림 = 이어진 형태가 있으면 형태, 없으면 첫 그림 노드),
 * 소켓은 edits.sockets에 값이 있으면 상수 식 노드로 잇는다. 잘못된 값·식은 명령이 거절 → 문제로 돌려줌(작품은 원래 것 그대로).
 */
/**
 * PK-09 "원래 입력 기록" 노드: 조각 단독 실행에서 잘린 입력(소켓)을 **기록된 그대로** 구동한다. 바깥 입력과 같은 길(external-read · SimLive.externalInput)로
 * 값을 받으므로 값이 바뀌지 않고 그대로 들어간다(정규화·보간 없음). 값이 없는 바퀴는 0(그렇다고 궤적 비교가 경고).
 */
export const TRAJECTORY_INPUT_TAG = 'trajectory-input'
export function trajectoryInputNode(id: string, label: string): GraphNode {
  return { id, kind: 'source', label: `원래 입력 기록 → ${label}`.slice(0, 120), mock: false, effects: ['external-read'], tags: [TRAJECTORY_INPUT_TAG], ports: [{ id: 'value', label: '기록된 값', direction: 'out', domain: 'control' }], params: [], feedthrough: [] }
}

/** players: 소켓 열쇠 → 그 소켓을 기록으로 구동할 입력 노드 id(PK-09 trajectory.ts). 고정 값(edits.sockets)이 있으면 그것이 먼저(사람이 정한 값) */
export function fragmentProject(ruleJson: string, closure: Pick<Closure, 'sockets'>, edits: FragmentEdits = {}, players?: ReadonlyMap<string, NodeId>): { project: Project; problems: string[] } {
  const seed = createSeedProject()
  const result = seed.composition.nodes['node-result']!
  const base: Project = { ...seed, id: 'fragment', name: '조각 작업대', composition: { nodes: { [result.id]: result }, nodeOrder: [result.id], edges: {}, edgeOrder: [] }, layout: { ...seed.layout, nodes: { [result.id]: { x: 900, y: 120 } } } }
  let rule: { nodes: GraphNode[]; edges: { id: string; source: { nodeId: string; portId: string }; target: { nodeId: string; portId: string } }[] }
  try { rule = JSON.parse(ruleJson) } catch { return { project: base, problems: ['조각을 읽을 수 없어요'] } }
  const ops: Op[] = [], problems: string[] = []
  rule.nodes.forEach((n, i) => ops.push({ type: 'node.add', args: { node: structuredClone(n), position: { x: 80 + (i % 4) * 220, y: 80 + Math.floor(i / 4) * 180 } } }))
  for (const e of rule.edges) ops.push({ type: 'edge.connect', args: { edge: structuredClone(e) } })
  // 결과에 잇기: 형태(그림) > 다른 그림 노드 · 소리 노드
  const has = (pred: (n: GraphNode) => boolean) => rule.nodes.find(pred)
  const pic = has((n) => isFormNode(n)) ?? has((n) => n.kind === 'visual' && n.ports.some((q) => q.id === 'out' && q.domain === 'image'))
  if (pic) ops.push({ type: 'edge.connect', args: { edge: { id: 'frag-to-image', source: { nodeId: pic.id, portId: 'out' }, target: { nodeId: result.id, portId: 'image' } } } })
  const snd = has((n) => n.kind === 'audio' && n.ports.some((q) => q.id === 'out' && q.domain === 'audio'))
  if (snd) ops.push({ type: 'edge.connect', args: { edge: { id: 'frag-to-audio', source: { nodeId: snd.id, portId: 'out' }, target: { nodeId: result.id, portId: 'audio' } } } })
  // 소켓 → 상수
  closure.sockets.forEach((s, i) => {
    const v = edits.sockets?.[socketKey(s.nodeId, s.portId)]
    const player = players?.get(socketKey(s.nodeId, s.portId))
    if (v === undefined && player && s.domain === 'control') {
      ops.push({ type: 'node.add', args: { node: trajectoryInputNode(player, s.label), position: { x: -160, y: 80 + i * 120 } } })
      ops.push({ type: 'edge.connect', args: { edge: { id: `${player}-edge`, source: { nodeId: player, portId: 'value' }, target: { nodeId: s.nodeId, portId: s.portId } } } })
      return
    }
    if (v === undefined) return
    if (!Number.isFinite(v)) { problems.push(`${s.label}: 숫자가 아니에요`); return }
    if (s.domain !== 'control') { problems.push(`${s.label}: ${s.domain} 입력에는 고정 숫자를 넣을 수 없어요(조절 입력만) — 이 자리는 다른 ${s.domain === 'image' ? '그림(입자 등)' : s.domain} 노드를 이어야 해요`); return }
    const id = `frag-const-${i}`, n = exprNode(id, String(Math.round(v * 1e6) / 1e6)); n.label = `고정 값 → ${s.label}`
    ops.push({ type: 'node.add', args: { node: n, position: { x: -160, y: 80 + i * 120 } } })
    ops.push({ type: 'edge.connect', args: { edge: { id: `${id}-edge`, source: { nodeId: id, portId: 'out' }, target: { nodeId: s.nodeId, portId: s.portId } } } })
  })
  for (const [nodeId, ps] of Object.entries(edits.params ?? {})) for (const [paramId, v] of Object.entries(ps)) ops.push({ type: 'param.set', args: { nodeId, paramId, base: v } })
  for (const [nodeId, src] of Object.entries(edits.code ?? {})) { const r = parseExpr(src, { picture: base.composition.nodes[nodeId]?.kind === 'visual' }); if (!r.ok) { problems.push(`식 ${r.at}번째 글자: ${r.error}`); continue } ops.push({ type: 'node.code.set', args: { nodeId, source: src } }) }
  for (const [nodeId, src] of Object.entries(edits.js ?? {})) if (rule.nodes.some((n) => n.id === nodeId && n.js)) ops.push({ type: 'node.js.set', args: { nodeId, source: src } })
  const r = executeTransaction({ document: base, revision: 0 }, { id: 'fragment', label: '조각 작업대', origin: 'user', ops })
  if (!r.ok) return { project: base, problems: [...problems, r.error.message] }
  return { project: r.state.document, problems }
}

/** 조각을 돌린 결과: 실제 출력 시계열(같은 결과 바퀴 함수, 근사) + 상태를 담아 시작했는지 */
export interface FragmentRun { outputs: OutputSeries[]; problems: string[]; startedFromState: NodeId[]; grade: 'replayed-approx' }
export function runFragment(ruleJson: string, closure: Pick<Closure, 'sockets'>, state: readonly StateSnapshot[], edits: FragmentEdits = {}, seconds = 4): FragmentRun {
  const { project, problems } = fragmentProject(ruleJson, closure, edits)
  if (problems.length && Object.keys(project.composition.nodes).length <= 1) return { outputs: [], problems, startedFromState: [], grade: 'replayed-approx' }
  const started: NodeId[] = []
  const prime = edits.useState === false || !state.length ? undefined : (book: SimLive) => {
    book.step(project, 1e-6, 1e-6) // 상태 장부 만들기(시간 거의 0)
    for (const s of state) if (applyState(book, s.nodeId, s)) started.push(s.nodeId)
  }
  const { outputs } = runOutputs(project, seconds, 1 / 30, prime)
  for (const s of state) if (edits.useState !== false && !started.includes(s.nodeId)) problems.push(`${s.nodeId} 상태를 넣지 못했어요(입자 수·seed·메시가 바뀜) — 처음부터 시작`)
  return { outputs, problems, startedFromState: started, grade: 'replayed-approx' }
}

/**
 * PD-05 첫 조각: 작업대에서 고친 조각을 지금 작품에 붙이기(실행 취소 한 번). 붙인 노드 ID는 새로(원래 ID-붙임표시), 고친 값·식을 그 새 노드에 적용.
 * 담은 상태는 붙인 노드의 장부가 생기면 넣도록 돌려준다(stateFor: 새 ID → 스냅샷). 결과·다른 노드에 잇는 것은 사람이(지어서 잇지 않음).
 */
export interface PasteState {
  /** CW-506: 작업대에서 잘린 조절 입력에 넣은 고정 값(edits.sockets)을 붙일 때도 같은 "고정 값" 식 노드로 넣으려면 그 조각의 잘린 입력 목록. 없으면 넣지 않음(옛 호출) */
  closure?: Pick<Closure, 'sockets'>
  /** CW-506: 이 소켓은 다른 곳에 이을 것이라 고정 값을 넣지 않음(buildAssembly — 고른 연결이 이김) */
  linked?: ReadonlySet<string>
  /** PK-10 상태 노드마다 담아 시작할지(요소별 — TEAR-SEPARATE-01). 없으면 옛 동작(edits.useState, 담은 스냅샷 전부) */
  carry?: Record<NodeId, boolean>
  /** PK-10 담을 때 쓸 반올림 없는 기록(뜯은 순간 — 궤적 end). 없거나 맞지 않으면 옛 스냅샷(반올림) */
  records?: readonly StateRecord[]
  /** PK-10 붙인 노드에 출처 태그(원래 작품·노드·조각 지문) — 저장해도 남는 추적 링크(BIND-01 "추적 링크(옵션, 배지)"). 전파는 없음 */
  lineage?: { projectId: string; fingerprint: string }
}
export const LINEAGE_TAG = 'lineage:'
export const lineageTag = (projectId: string, nodeId: NodeId, fingerprint: string) => `${LINEAGE_TAG}${projectId}:${nodeId}:${fingerprint}`.slice(0, 200)
export function buildFragmentPaste(project: Project, ruleJson: string, edits: FragmentEdits, suffix: string, state: readonly StateSnapshot[], how: PasteState = {}): { ops: Op[]; ids: string[]; idOf: Map<NodeId, NodeId>; stateFor: Map<NodeId, StateSnapshot | StateRecord>; fixed: string[] } {
  const plan = buildRulePaste(project, ruleJson, suffix)
  if (how.lineage) for (const op of plan.ops) if (op.type === 'node.add') { const n = op.args.node as GraphNode, orig = n.id.slice(0, n.id.length - suffix.length - 1); n.tags = [...(n.tags ?? []).filter((t) => !t.startsWith(LINEAGE_TAG)), lineageTag(how.lineage.projectId, orig, how.lineage.fingerprint)] }
  let rule: { nodes: GraphNode[] }
  try { rule = JSON.parse(ruleJson) } catch { throw new Error('조각을 읽을 수 없어요') }
  const idOf = new Map(rule.nodes.map((n, i) => [n.id, plan.ids[i]!] as const))
  const ops = [...plan.ops]
  for (const [nodeId, ps] of Object.entries(edits.params ?? {})) { const id = idOf.get(nodeId); if (id) for (const [paramId, v] of Object.entries(ps)) ops.push({ type: 'param.set', args: { nodeId: id, paramId, base: v } }) }
  for (const [nodeId, src] of Object.entries(edits.code ?? {})) { const id = idOf.get(nodeId); if (id) ops.push({ type: 'node.code.set', args: { nodeId: id, source: src } }) }
  for (const [nodeId, src] of Object.entries(edits.js ?? {})) { const id = idOf.get(nodeId); if (id) ops.push({ type: 'node.js.set', args: { nodeId: id, source: src } }) }
  // CW-506 대체 값: 작업대에서 돌려 본 고정 값을 붙인 것에도 그대로(미리 본 것과 붙인 것이 같게). 조절 입력만 — 다른 분야는 거절(작업대와 같은 말)
  const xs = Object.values(project.layout.nodes).map((p) => p.x), ys = Object.values(project.layout.nodes).map((p) => p.y)
  const fixed: string[] = []
  ;(how.closure?.sockets ?? []).forEach((sk, i) => {
    const key = socketKey(sk.nodeId, sk.portId), v = edits.sockets?.[key], to = idOf.get(sk.nodeId)
    if (v === undefined || !to || how.linked?.has(key)) return
    if (!Number.isFinite(v)) throw new Error(`${sk.label}: 숫자가 아니에요`)
    if (sk.domain !== 'control') throw new Error(`${sk.label}: ${sk.domain} 입력에는 고정 숫자를 넣을 수 없어요(조절 입력만)`)
    const id = `frag-const-${suffix}-${i}`, n = exprNode(id, String(Math.round(v * 1e6) / 1e6)); n.label = `고정 값 → ${sk.label}`
    ops.push({ type: 'node.add', args: { node: n, position: { x: (xs.length ? Math.min(...xs) : 0) - 200, y: (ys.length ? Math.max(...ys) : 0) + 160 + i * 120 } } })
    ops.push({ type: 'edge.connect', args: { edge: { id: `${id}-edge`, source: { nodeId: id, portId: 'out' }, target: { nodeId: to, portId: sk.portId } }, replace: true } })
    fixed.push(sk.label)
  })
  const dry = executeTransaction({ document: project, revision: 0 }, { id: 'frag-paste', label: 'check', origin: 'user', ops })
  if (!dry.ok) throw new Error(`붙일 수 없어요: ${dry.error.message}`)
  const stateFor = new Map<NodeId, StateSnapshot | StateRecord>()
  const fits = (id: NodeId | undefined, key: string) => { const n = id ? dry.state.document.composition.nodes[id] : undefined; return !!n && stateKey(n) === key }
  if (how.carry) {
    for (const [orig, on] of Object.entries(how.carry)) {
      if (!on) continue
      const id = idOf.get(orig)
      const rec = how.records?.find((r) => r.nodeId === orig && r.kind !== 'expr' && r.data.length)
      if (rec && fits(id, rec.key)) { stateFor.set(id!, rec); continue }
      const snap = state.find((x) => x.nodeId === orig)
      if (snap && fits(id, snap.key)) stateFor.set(id!, snap)
    }
  } else if (edits.useState !== false) for (const s of state) { const id = idOf.get(s.nodeId); if (fits(id, s.key)) stateFor.set(id!, s) }
  return { ops, ids: plan.ids, idOf, stateFor, fixed }
}

// ---------- PD-05: 붙인 조각을 지금 작품의 다른 대상·매체에 다시 잇기 ----------

/** 조각에서 바깥으로 낼 수 있는 조절 출력(조각 노드의 control 출력 포트 전부 — 원래 어디로 갔는지와 상관없이) */
export function fragmentOutlets(ruleJson: string): { nodeId: NodeId; portId: string; label: string }[] {
  let rule: { nodes: GraphNode[] }
  try { rule = JSON.parse(ruleJson) } catch { return [] }
  return rule.nodes.flatMap((n) => n.ports.filter((p) => p.direction === 'out' && p.domain === 'control').map((p) => ({ nodeId: n.id, portId: p.id, label: `${n.label} · ${p.label}` })))
}
/** 지금 작품에서 조절 값을 받을 수 있는 입력(같은 분야). 이미 찬 single 입력은 replace로 바꿈(원래 연결은 빠짐 — 그렇다고 표시) */
export function assemblyTargets(project: Project, exclude: ReadonlySet<NodeId> = new Set()): { nodeId: NodeId; portId: string; label: string; replaces: string | null }[] {
  const { nodes, nodeOrder, edges, edgeOrder } = project.composition
  const out: { nodeId: NodeId; portId: string; label: string; replaces: string | null }[] = []
  for (const id of nodeOrder) {
    if (exclude.has(id)) continue
    const n = nodes[id]!
    for (const p of n.ports) {
      if (p.direction !== 'in' || p.domain !== 'control') continue
      const cur = edgeOrder.map((e) => edges[e]).find((e) => e && e.target.nodeId === id && e.target.portId === p.id)
      out.push({ nodeId: id, portId: p.id, label: `${n.label} · ${p.label}`, replaces: p.accepts === 'single' && cur ? (nodes[cur.source.nodeId]?.label ?? cur.source.nodeId) : null })
    }
  }
  return out
}
export interface AssemblyChoice {
  /** 소켓(조각의 잘린 입력) → 지금 작품의 출력. 없으면 안 이음(0) */
  sockets?: Record<string, { nodeId: NodeId; portId: string }>
  /** 조각의 출력 → 지금 작품의 입력 */
  outlets?: Record<string, { nodeId: NodeId; portId: string }>
  /** PK-10 연결 위에 끼울 범위·단위 바꾸기(MAP-01/02 · TYPE-01). 열쇠 = 소켓 열쇠(노드.포트) 또는 출력 열쇠. mode 'none'이면 끼우지 않음 */
  maps?: Record<string, PortMapping>
  /** PK-10 상태 노드마다 담아 시작할지 · 반올림 없는 기록 · 출처 태그(PasteState) */
  carry?: Record<NodeId, boolean>
  records?: readonly StateRecord[]
  lineage?: { projectId: string; fingerprint: string }
}
/** 붙이기 + 잇기를 한 트랜잭션 ops로(실행 취소 한 번). 원래 작품의 노드는 지우지 않음 — single 입력에 이을 때만 그 입력의 원래 연결을 바꿈 */
/**
 * PK-10: Mapping(범위 바꾸기)이 있으면 원천 → 식 노드 → 받는 곳으로(연결 위에 보이는 노드 — MAP-01). 한 트랜잭션이라 실행 취소 한 번에 노드·연결·Mapping이 함께 사라진다.
 * 원래 작품 B의 노드는 지우지 않음(single 입력에 이을 때 그 입력의 원래 연결만 바뀜 — 미리 보기가 말함). mappings = 끼운 식 노드 ID(열쇠별).
 */
export function buildAssembly(project: Project, ruleJson: string, edits: FragmentEdits, closure: Pick<Closure, 'sockets'>, choice: AssemblyChoice, suffix: string, state: readonly StateSnapshot[]) {
  const paste = buildFragmentPaste(project, ruleJson, edits, suffix, state, { closure, linked: new Set(Object.keys(choice.sockets ?? {})), ...(choice.carry ? { carry: choice.carry } : {}), ...(choice.records ? { records: choice.records } : {}), ...(choice.lineage ? { lineage: choice.lineage } : {}) })
  const ops = [...paste.ops]
  const mappings = new Map<string, NodeId>()
  let k = 0
  const xs = Object.values(project.layout.nodes).map((p) => p.x), ys = Object.values(project.layout.nodes).map((p) => p.y)
  const mx = (xs.length ? Math.min(...xs) : 0) - 240, my = (ys.length ? Math.max(...ys) : 0) + 420
  /** source → (mapping) → target. 돌려준 값 = 마지막 연결의 원천(검사용) */
  const link = (key: string, source: { nodeId: NodeId; portId: string }, target: { nodeId: NodeId; portId: string }, tag: string, replace: boolean, label: string) => {
    const m = choice.maps?.[key], id = `asm-${suffix}-m${k}`, node = m ? mappingNode(id, m, label) : null
    if (node) {
      ops.push({ type: 'node.add', args: { node, position: { x: mx + mappings.size * 220, y: my } } })
      ops.push({ type: 'edge.connect', args: { edge: { id: `asm-${suffix}-${tag}${k}-in`, source, target: { nodeId: id, portId: 'in' } } } })
      ops.push({ type: 'edge.connect', args: { edge: { id: `asm-${suffix}-${tag}${k++}`, source: { nodeId: id, portId: 'out' }, target }, ...(replace ? { replace: true } : {}) } })
      mappings.set(key, id)
    } else ops.push({ type: 'edge.connect', args: { edge: { id: `asm-${suffix}-${tag}${k++}`, source, target }, ...(replace ? { replace: true } : {}) } })
  }
  for (const s of closure.sockets) {
    const key = socketKey(s.nodeId, s.portId), src = choice.sockets?.[key], to = paste.idOf.get(s.nodeId)
    if (!src || !to) continue
    link(key, src, { nodeId: to, portId: s.portId }, 's', true, `${project.composition.nodes[src.nodeId]?.label ?? src.nodeId} → ${s.label}`)
  }
  for (const [key, dst] of Object.entries(choice.outlets ?? {})) {
    const i = key.lastIndexOf('.'), from = paste.idOf.get(key.slice(0, i)); if (!from) continue
    const port = project.composition.nodes[dst.nodeId]?.ports.find((p) => p.id === dst.portId)
    link(key, { nodeId: from, portId: key.slice(i + 1) }, dst, 'o', port?.direction === 'in' && port.accepts === 'single', `${key.slice(i + 1)} → ${project.composition.nodes[dst.nodeId]?.label ?? dst.nodeId}`)
  }
  const dry = executeTransaction({ document: project, revision: 0 }, { id: 'asm-check', label: 'check', origin: 'user', ops })
  if (!dry.ok) throw new Error(`이을 수 없어요: ${dry.error.message}`)
  const joined = new Set(ops.filter(op => op.type === 'edge.connect').map(op => op.args.edge.id))
  const execution = analyzeExecution(dry.state.document.composition)
  if (execution.ok) for (const edge of execution.edges) {
    if (!joined.has(edge.edgeId)) continue
    const why = edge.reasons.find(r => r === 'unit-mismatch' || r === 'shape-mismatch' || r === 'domain-mismatch')
    if (why) throw new Error(`이을 수 없어요: ${edge.edgeId} · ${why === 'unit-mismatch' ? '물리 단위' : why === 'shape-mismatch' ? '값 형태' : '입출력 종류'}가 달라요`)
  }
  return { ops, ids: paste.ids, idOf: paste.idOf, stateFor: paste.stateFor, after: dry.state.document, mappings }
}
