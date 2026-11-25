/**
 * PK-17 도구를 다른 작품에 쓰기 전 **미리 보기** → 사람이 누르면 **한 트랜잭션**(실행 취소 한 칸). 결과는 보통 노드·식·값이라 사람이 직접 고친다.
 *
 * 미리 보기가 하는 일(작품은 바뀌지 않음 — dry-run 사본):
 *  1. 작품이 고정한 판(V-C): 이 작품에 이 도구의 옛 판으로 만든 노드가 있으면 그 판으로(라이브러리에 남아 있을 때). 새 판은 사람이 고를 때만.
 *  2. 역할 확인(종류·포트·값) · 끊을 연결을 끝점으로 찾기(다른 작품은 연결 ID가 다름).
 *  3. 값 규칙(시연 → 가설, skill-evidence.ts): 기본 규칙의 값 + 다른 규칙이면 나올 값을 함께. 대상 범위 밖이면 **막음**(몰래 자르지 않음) — 사람이 다른 규칙·값을 고름.
 *  4. 범위 바꾸기 식 노드(PK-10 Mapping): MAP-02로 만든 것은 이 작품 쪽 범위를 다시 재서 같은 비율로(못 재면 그대로 + 확인 필요).
 *  5. 외부 프로그램이 필요한 부분(TD·Blender·Max·Live·MIDI 노드·잇기): 붙어 있지 않으면 **막음**(조용히 0이 되지 않게) — 사람이 "없이 더하기"를 고르면 표시와 함께.
 *  6. 새로 만든 노드에 `skill:<도구>@<판>` 태그(작품에 판 고정 — 저장 형식 그대로, 기존 tags 칸).
 *  7. 전·후를 같은 결과 바퀴로 돌려 역할 포트 값의 범위·최대 차(점수 아님 — 원시 수치).
 *
 * AI는 미리 보기를 만들 수 있지만 쓰기(트랜잭션)는 사람만(skillTransaction by 'user') — 도구·화면을 AI가 몰래 바꾸지 않는다(DL-058·PD-10).
 */
import { executeTransaction, type CommandState, type Op, type Transaction } from '../model/commands.ts'
import type { ExternalBinding, GraphNode, Project } from '../model/types.ts'
import { observedRange, type RangeObs } from './port-map.ts'
import { diffSeries, elapsedOf, runProject, type PortProbe, type RunGrid } from './port-run.ts'
import { checkBindings, exampleBindings, instantiate, resolveEdges, skillAt, skillFromOps, type Bindings, type Skill } from './skill.ts'
import { LINEAGE_TAG, stateKey, type StateSnapshot } from './cut.ts'
import { defaultCarry, PORT_STATE_DEFAULT } from './port-state.ts'
import type { StateRecord } from './trajectory.ts'
import type { LibraryItem } from './library.ts'
import { proposalFromPicks, type PickedItem, type Version } from './branch.ts'
import type { CausalReport } from './causal-intervention.ts'
import { evidenceOf, exprOk, findObs, judgeRule, lineageOf, mapDefault, mapRules, OBSERVE_GRID, observeRoles, principleLinks, refit, RULE_TEXT, valueBy, valueRules, VALUE_RULES, type PortObs, type Reproduction, type SkillEvidence, type Trial, type ValueRuleKind } from './skill-evidence.ts'
import type { KnowledgeRecord } from './blend-toe-knowledge.ts'

export const SKILL_TAG = 'skill:'
export const skillTag = (s: Pick<Skill, 'id' | 'revision'>) => `${SKILL_TAG}${s.id}@${s.revision}`.slice(0, 200)

// ------------------------------------------------------------------ 작품에 고정된 판
/** 작품 안 skill 태그 → 도구마다 쓰인 판과 노드 */
export function pinsIn(p: Project): Map<string, { revisions: string[]; nodes: string[] }> {
  const out = new Map<string, { revisions: string[]; nodes: string[] }>()
  for (const id of p.composition.nodeOrder) for (const t of p.composition.nodes[id]?.tags ?? []) {
    if (!t.startsWith(SKILL_TAG)) continue
    const at = t.lastIndexOf('@'); if (at < 0) continue
    const sid = t.slice(SKILL_TAG.length, at), rev = t.slice(at + 1)
    const e = out.get(sid) ?? { revisions: [], nodes: [] }
    if (!e.revisions.includes(rev)) e.revisions.push(rev)
    e.nodes.push(id); out.set(sid, e)
  }
  return out
}
export interface PinStatus { pinned: string[]; current: string; changed: boolean; available: string[]; text: string | null }
/** 이 작품이 이 도구의 어느 판으로 만들어졌나 · 지금 판과 다른가 · 옛 판이 라이브러리에 남아 있나 */
export function pinStatus(p: Project, s: Skill): PinStatus {
  const pinned = pinsIn(p).get(s.id)?.revisions ?? []
  const available = pinned.filter((r) => !!skillAt(s, r))
  const changed = pinned.length > 0 && !pinned.includes(s.revision)
  const text = !pinned.length ? null : changed
    ? `이 작품은 이 도구의 판 ${pinned.join('·')}로 만들었어요 — 지금 도구는 판 ${s.revision}(바뀜). 작품은 그대로예요${available.length ? '' : ' · 옛 판이 라이브러리에 없어 다시 쓰면 지금 판으로'}`
    : `이 작품은 지금 판 ${s.revision}로 만들었어요`
  return { pinned, current: s.revision, changed, available, text }
}

// ------------------------------------------------------------------ 외부 프로그램
export type Program = ExternalBinding['program']
export type ExternalStatus = 'connected' | 'not-connected' | 'unknown'
const PROGRAM_TEXT: Record<Program, string> = { td: 'TouchDesigner', 'td-par': 'TouchDesigner', blender: 'Blender', ableton: 'Ableton Live', max: 'Max', midi: 'MIDI 장치', mic: '마이크', pd: 'Pure Data(앱 안)' }
/** 이 명령들이 필요로 하는 외부 프로그램(노드·잇기) · 쓰는 것인지 */
export function externalNeeds(ops: readonly Op[]): { program: Program; why: string; writes: boolean }[] {
  const out: { program: Program; why: string; writes: boolean }[] = []
  const add = (program: Program, why: string, writes: boolean) => { if (!out.some((x) => x.program === program && x.why === why)) out.push({ program, why, writes }) }
  for (const o of ops) {
    if (o.type === 'node.add') {
      const n: GraphNode = o.args.node
      const writes = !!n.effects?.includes('external-write')
      if (n.external && n.external.program !== 'pd') add(n.external.program, `노드 ${n.label}`, writes) // PD-OUT-01: 앱 안 Pd는 바깥 프로그램이 아님
      if (n.kind === 'mapping') { add('td', `잇기 ${n.label}`, false); add('blender', `잇기 ${n.label}`, true) }
    }
    if (o.type === 'link.route.add' && o.args.route.from.program === 'pd') add('blender', 'Pd → Blender 잇기', true)
    else if (o.type === 'link.route.add' || o.type === 'link.blenderToTd.set') { add('td', 'TD → Blender 잇기', false); add('blender', 'TD → Blender 잇기', true) }
  }
  return out
}

// ------------------------------------------------------------------ 미리 보기
export interface ApplyChoices {
  /** op 번호 → 값 규칙 또는 사람이 정한 값 */
  values?: Record<number, ValueRuleKind | { value: number }>
  /** op 번호(범위 바꾸기 식 노드) → 다시 맞춤/그대로 */
  maps?: Record<number, 'refit' | 'literal'>
  /** 외부 프로그램 없이도 더하기(그 부분은 붙기 전까지 계산 안 됨 — 표시) */
  allowMissingExternal?: boolean
  /** 작품이 고정한 옛 판 대신 지금 판으로 */
  useLatest?: boolean
  /** STATE-DEFAULT-01: 붙인 조각 상태 노드마다 담은 상태에서/처음부터(없으면 기본 — 뜯을 때 고른 것, 아니면 PORT_STATE_DEFAULT) */
  state?: Record<string, 'captured' | 'fresh'>
}
export interface PreviewOptions { choices?: ApplyChoices; external?: Partial<Record<Program, ExternalStatus>>; grid?: RunGrid; salt?: string; measure?: boolean; demoObserved?: readonly PortObs[]
  /** 라이브러리 항목(붙인 조각의 출처 — lineage로 찾아 그 조각의 뜯은 순간 상태를 씀). 없으면 상태는 처음부터(그렇다고 말함) */
  library?: readonly LibraryItem[] }
export interface Issue { kind: 'binding' | 'edge' | 'range' | 'external' | 'command' | 'pin' | 'map' | 'rule'; text: string; blocking: boolean }
export interface ValueView { index: number; role: string; paramId: string; target: string; rule: ValueRuleKind | 'person'; value: number | null; status: ReturnType<typeof judgeRule>['status']; alternatives: { rule: ValueRuleKind; value: number | null; inRange: boolean; holds: boolean }[]; range: [number, number]; before: number }
export interface MapView { index: number; label: string; mode: 'refit' | 'literal'; source: string; demo: RangeObs | null; target: RangeObs | null; why: string }
export interface ChangeView { key: string; before: RangeObs | null; after: RangeObs | null; maxAbs: number | null; divergedAt: number | null }
export interface SkillPreview {
  ok: boolean
  skill: Skill
  revision: string
  ops: Op[]
  after: Project | null
  issues: Issue[]
  values: ValueView[]
  maps: MapView[]
  external: { program: Program; name: string; status: ExternalStatus; why: string; writes: boolean }[]
  pin: PinStatus
  changes: ChangeView[]
  grid: string
  /** STATE-DEFAULT-01: 붙인 조각 상태 노드마다 어디서 시작하나 */
  states: StateView[]
  /** 쓸 때 결과 바퀴에 넣을 상태(새 노드 ID → 기록) — 화면은 App의 pendingState로(조각 붙이기와 같은 길) */
  stateFor: Map<string, StateRecord | StateSnapshot>
}
export interface StateView { nodeId: string; key: string; label: string; from: 'captured' | 'snapshot' | 'fresh'; chosen: 'captured' | 'fresh'; why: string; person?: true }

const inRange = (v: number | null, min: number, max: number) => v !== null && v >= min && v <= max

export function previewSkill(skill: Skill, state: CommandState, b: Bindings, o: PreviewOptions = {}): SkillPreview {
  const p = state.document, ch = o.choices ?? {}, issues: Issue[] = []
  // 1. 작품이 고정한 판
  const pin = pinStatus(p, skill)
  let s = skill
  if (pin.changed && !ch.useLatest) {
    const old = pin.available.map((r) => skillAt(skill, r)).find((x): x is Skill => !!x)
    if (old) { s = old; issues.push({ kind: 'pin', text: `이 작품이 고정한 판 ${old.revision}로 써요(지금 판 ${skill.revision}은 "새 판으로"를 고를 때만)`, blocking: false }) }
    else issues.push({ kind: 'pin', text: `이 작품이 고정한 판 ${pin.pinned.join('·')}이(가) 라이브러리에 없어 지금 판 ${skill.revision}로 써요`, blocking: false })
  }
  const grid = o.grid ?? OBSERVE_GRID()
  let states: StateView[] = [], stateFor = new Map<string, StateRecord | StateSnapshot>()
  const done = (ops: Op[], after: Project | null, values: ValueView[] = [], maps: MapView[] = [], external: SkillPreview['external'] = [], changes: ChangeView[] = []): SkillPreview =>
    ({ ok: !issues.some((i) => i.blocking) && !!after, skill: s, revision: s.revision, ops, after, issues, values, maps, external, pin, changes, grid: grid.from, states, stateFor })
  // 2. 역할 · 끊을 연결
  for (const why of checkBindings(s, p, b)) issues.push({ kind: 'binding', text: why, blocking: true })
  const edges = resolveEdges(s, p, b)
  for (const why of edges.missing) issues.push({ kind: 'edge', text: why, blocking: true })
  if (issues.some((i) => i.blocking)) return done([], null)
  const ops = instantiate(s, b, o.salt, edges.ids)
  // 3. 값 규칙
  const values: ValueView[] = []
  for (const r of valueRules(s)) {
    const nodeId = b[r.role] ?? r.role, node = p.composition.nodes[nodeId], par = node?.params.find((x) => x.id === r.paramId)
    if (!node || !par) continue
    const j = judgeRule(r), choice = ch.values?.[r.index], d0 = r.demos[0]!
    const target = { before: par.base, min: par.min, max: par.max }
    const alternatives = VALUE_RULES.map((k) => { const v = valueBy(k, d0, target); return { rule: k, value: v, inRange: inRange(v, par.min, par.max), holds: j.holding.includes(k) } })
    const rule: ValueRuleKind | 'person' = typeof choice === 'object' ? 'person' : choice ?? j.pick
    const value = typeof choice === 'object' ? choice.value : valueBy(rule as ValueRuleKind, d0, target)
    const view: ValueView = { index: r.index, role: r.role, paramId: r.paramId, target: `${node.label}.${par.label}`, rule, value, status: j.status, alternatives, range: [par.min, par.max], before: par.base }
    values.push(view)
    if (value === null) { issues.push({ kind: 'rule', text: `${view.target}: ${rule === 'person' ? '값' : RULE_TEXT[rule]}로는 값을 정할 수 없어요(원래 값 0 등) — 다른 규칙이나 값을 고르세요`, blocking: true }); continue }
    if (!inRange(value, par.min, par.max)) {
      const ok = alternatives.filter((a) => a.inRange).map((a) => `${RULE_TEXT[a.rule]} ${round(a.value!)}`)
      issues.push({ kind: 'range', text: `범위 충돌: ${view.target}에 ${round(value)}(${rule === 'person' ? '사람이 정한 값' : RULE_TEXT[rule]}) — 이 노드는 ${par.min}~${par.max}. 몰래 자르지 않아요${ok.length ? ` · 범위 안: ${ok.join(' / ')}` : ''}`, blocking: true })
      continue
    }
    if (j.status === 'hypothesis' && (d0.min !== par.min || d0.max !== par.max) && typeof choice !== 'object' && !choice) {
      issues.push({ kind: 'rule', text: `${view.target}: 시연 1번이라 규칙을 몰라요 — 시연 노드 범위 ${d0.min}~${d0.max}, 이 노드 ${par.min}~${par.max}. 기본(${RULE_TEXT[j.pick]}) ${round(value)} · 다른 뜻이면: ${alternatives.filter((a) => a.rule !== j.pick && a.value !== null).map((a) => `${RULE_TEXT[a.rule]} ${round(a.value!)}`).join(' / ')}`, blocking: false })
    }
    if (j.status === 'none' && typeof choice !== 'object' && !choice) issues.push({ kind: 'rule', text: `${view.target}: 시연마다 값이 달라 규칙이 없어요 — 값을 정해 주세요(지금은 첫 시연 값 그대로)`, blocking: false })
    const op = ops[r.index]
    if (op?.type === 'param.set') op.args.base = value
  }
  // 4. 범위 바꾸기 다시 맞추기
  const maps: MapView[] = []
  const rules = mapRules(s)
  if (rules.length) {
    const demoObs = o.demoObserved ?? evidenceOf(s)?.observed ?? observeRoles(s, s.fixture, exampleBindings(s), grid, '시연 작품')
    const hereObs = observeRoles(s, p, b, grid)
    for (const m of rules) {
      const mode = ch.maps?.[m.index] ?? mapDefault(s, m)
      const demo = m.side ? findObs(demoObs, m.side) : null, target = m.side ? findObs(hereObs, m.side) : null
      let source = m.source, why = '숫자 그대로(사람이 정한 범위·단위이거나 그대로를 고름)'
      if (mode === 'refit') {
        const r = refit(m, demo, target)
        if (r.source && exprOk(r.source)) source = r.source
        why = r.why
        if (!r.source) issues.push({ kind: 'map', text: `${m.label}: ${r.why}`, blocking: false })
      }
      const op = ops[m.index]
      if (op?.type === 'node.add' && op.args.node.code) op.args.node = { ...op.args.node, code: { ...op.args.node.code, source } }
      maps.push({ index: m.index, label: m.label, mode, source, demo, target, why })
    }
  }
  // 5. 외부 프로그램
  const external = externalNeeds(ops).map((x) => ({ ...x, name: PROGRAM_TEXT[x.program], status: o.external?.[x.program] ?? 'unknown' as ExternalStatus }))
  for (const x of external) {
    if (x.status === 'connected') continue
    const text = `${x.name}이(가) ${x.status === 'not-connected' ? '붙어 있지 않아요' : '붙어 있는지 몰라요'}(${x.why}) — 그 부분은 붙기 전까지 계산되지 않아요(0으로 지어내지 않음)${x.writes ? ' · 외부 쓰기는 기존 안전장치 그대로(이 도구가 켜지 않음)' : ''}`
    issues.push({ kind: 'external', text: ch.allowMissingExternal ? `${text} — "없이 더하기"를 골랐어요` : text, blocking: !ch.allowMissingExternal })
  }
  // 6. 판 고정 태그
  const tag = skillTag(s)
  const made = new Set<string>()
  for (const op of ops) if (op.type === 'node.add') { made.add(op.args.node.id); op.args.node = { ...op.args.node, tags: [...(op.args.node.tags ?? []).filter((t) => !t.startsWith(SKILL_TAG)), tag] } }
  // 시험 실행(작품은 그대로)
  const r = executeTransaction(state, { id: `preview-${s.id}`, label: s.name, origin: 'user', ops })
  if (!r.ok) { issues.push({ kind: 'command', text: r.error.message, blocking: true }); return done(ops, null, values, maps, external) }
  // 붙인 조각의 출발 상태(STATE-DEFAULT-01) — 결과 바퀴 장부에 넣는 것이라 명령(실행 취소)과 따로, 조각 붙이기와 같은 길
  ;({ states, stateFor } = skillStates(ops, r.state.document, o.library ?? [], ch.state ?? {}))
  for (const v of states) if (v.from === 'fresh' && !v.person) issues.push({ kind: 'command', text: `${v.label}: ${v.why}`, blocking: false })
  // 7. 전·후(역할 포트)
  const changes: ChangeView[] = []
  if (o.measure !== false) {
    const probes: PortProbe[] = []
    for (const role of s.roles) {
      const node = p.composition.nodes[b[role.role] ?? '']
      for (const portId of watchPorts(role, node)) { const port = node?.ports.find((x) => x.id === portId); if (node && port?.domain === 'control') probes.push({ key: `${node.label}.${port.label}`, nodeId: node.id, portId, direction: port.direction }) }
    }
    if (probes.length) {
      const before = runProject(p, grid, { probes }), after = runProject(r.state.document, grid, { probes }), e = elapsedOf(grid)
      probes.forEach((q, i) => { const d = diffSeries(e, before.probes[i]!, after.probes[i]!); changes.push({ key: q.key, before: observedRange(before.probes[i]!, '전'), after: observedRange(after.probes[i]!, '후'), maxAbs: d.maxAbs, divergedAt: d.divergedAt }) })
    }
  }
  return done(ops, r.state.document, values, maps, external, changes)
}
const round = (v: number) => Math.round(v * 1e4) / 1e4
/** 잴 포트: 도구가 잇거나 끊는 포트 + 값을 바꾸는 역할이면 그 노드의 조절 출력(값이 무엇을 바꾸는지 보이게) */
export function watchPorts(r: Skill['roles'][number], node: GraphNode | undefined): string[] {
  const out = [...r.ports]
  if (r.params.length && node) for (const p of node.ports) if (p.direction === 'out' && p.domain === 'control' && !out.includes(p.id)) out.push(p.id)
  return out
}

/** 미리 본 그대로 한 트랜잭션(실행 취소 한 칸). 사람만 — AI는 미리 보기까지 */
export function skillTransaction(pv: SkillPreview, by: 'user' | 'ai'): Transaction | { error: string } {
  if (by !== 'user') return { error: 'AI는 도구를 작품에 직접 쓰지 않아요 — 미리 보기를 보여 주고 사람이 눌러요' }
  if (!pv.ok) return { error: pv.issues.filter((i) => i.blocking).map((i) => i.text).join(' · ') || '미리 보기가 실패했어요' }
  if (pv.skill.state !== 'registered') return { error: '등록한 도구만 작품에 쓸 수 있어요(시험 → 등록)' }
  return { id: `skill-${pv.skill.id}-${Date.now().toString(36)}`, label: `도구 · ${pv.skill.name} (판 ${pv.revision})`.slice(0, 120), origin: 'user', ops: pv.ops.map((x) => structuredClone(x)) }
}
/** 다른 작품에서 쓴 기록(라이브러리에 남김 — 판 그대로) */
export function trialOf(pv: SkillPreview, p: Project, now = Date.now()): Trial {
  return { work: p.id, workName: p.name, at: now, revision: pv.revision, flags: pv.issues.filter((i) => !i.blocking).map((i) => i.text).slice(0, 8), changed: pv.changes.slice(0, 8).map((c) => ({ key: c.key, before: c.before, after: c.after, maxAbs: c.maxAbs })) }
}

// ------------------------------------------------------------------ 시연 재현 + 기록(저장할 때)
/**
 * 시연한 작품(fixture)에서 원래 기록한 명령(txs) 그대로의 결과 vs **일반화한 절차**(역할·새 ID·값 규칙·범위 맞추기)의 결과를 같은 바퀴로 돌려 비교.
 * 잴 곳 = 역할 포트 + 새로 만든 노드의 조절 출력. 같으면 EXACT, 다르면 DIVERGED(최대 차·처음 달라진 시각). 잴 조절 값이 없으면 UNVERIFIED.
 */
export function reproduce(s: Skill, txs: readonly Transaction[], grid: RunGrid = OBSERVE_GRID(), observed?: readonly PortObs[]): Reproduction {
  const where = `시연 작품 ${s.fixture.name} · ${grid.from} · 바깥 입력 0`
  let demo: CommandState = { document: s.fixture, revision: 0 }
  for (const t of txs) { const r = executeTransaction(demo, t); if (!r.ok) return { grade: 'UNVERIFIED', maxAbs: null, divergedAt: null, compared: 0, probes: 0, where, why: `시연 명령을 다시 실행하지 못함: ${r.error.message}` }; demo = r.state }
  const salt = 'repro'
  const pv = previewSkill({ ...s, state: 'registered' }, { document: s.fixture, revision: 0 }, exampleBindings(s), { salt, measure: false, choices: { allowMissingExternal: true }, grid, ...(observed ? { demoObserved: observed } : {}) })
  if (!pv.after) return { grade: 'DIVERGED', maxAbs: null, divergedAt: null, compared: 0, probes: 0, where, why: `일반화한 절차가 시연 작품에서 실행되지 않음: ${pv.issues.map((i) => i.text).join(' · ')}` }
  const pa: PortProbe[] = [], pb: PortProbe[] = []
  for (const r of s.roles) for (const portId of watchPorts(r, s.fixture.composition.nodes[r.from])) {
    const port = s.fixture.composition.nodes[r.from]?.ports.find((x) => x.id === portId)
    if (port?.domain === 'control') { const q = { key: `${r.role}.${portId}`, nodeId: r.from, portId, direction: port.direction }; pa.push(q); pb.push(q) }
  }
  for (const id of s.fresh) {
    const n = demo.document.composition.nodes[id]; if (!n) continue
    for (const port of n.ports) if (port.direction === 'out' && port.domain === 'control') { pa.push({ key: `${id}.${port.id}`, nodeId: id, portId: port.id }); pb.push({ key: `${id}.${port.id}`, nodeId: `${id}-${salt}`, portId: port.id }) }
  }
  if (!pa.length) return { grade: 'UNVERIFIED', maxAbs: null, divergedAt: null, compared: 0, probes: 0, where, why: '잴 조절 값이 없음(그림·소리·상태만) — 명령 시험만 됨' }
  const ra = runProject(demo.document, grid, { probes: pa }), rb = runProject(pv.after, grid, { probes: pb }), e = elapsedOf(grid)
  let maxAbs = 0, compared = 0
  const div: number[] = []
  pa.forEach((_, i) => { const d = diffSeries(e, ra.probes[i]!, rb.probes[i]!, 1e-9); compared += d.compared; if (d.maxAbs !== null) maxAbs = Math.max(maxAbs, d.maxAbs); if (d.divergedAt !== null) div.push(d.divergedAt) })
  const divergedAt = div.length ? Math.min(...div) : null
  if (!compared) return { grade: 'UNVERIFIED', maxAbs: null, divergedAt: null, compared: 0, probes: pa.length, where, why: '잰 값이 모두 비어 있음' }
  const exact = maxAbs <= 1e-9
  return { grade: exact ? 'EXACT' : 'DIVERGED', maxAbs, divergedAt, compared, probes: pa.length, where, why: exact ? `일반화한 절차 = 시연(포트 ${pa.length}곳 · 값 ${compared}개, 최대 차 ${maxAbs})` : `일반화한 절차가 시연과 달라요(최대 차 ${round(maxAbs)}, ${divergedAt?.toFixed(2)}초부터)` }
}

/**
 * 저장할 때: 관찰(역할 포트 범위) + 시연 재현 + 원리·출처 연결을 도구에 담는다. 재현이 DIVERGED면 등록할 수 없게 초안으로(이유와 함께).
 * records = PK-16 원리 기록(있으면 근거 등급을 그대로 옮김).
 */
export function withEvidence(s: Skill, txs: readonly Transaction[], o: { records?: readonly KnowledgeRecord[]; now?: number; grid?: RunGrid } = {}): Skill {
  const grid = o.grid ?? OBSERVE_GRID(), now = o.now ?? Date.now()
  const observed = observeRoles(s, s.fixture, exampleBindings(s), grid, '시연 작품')
  const reproduction = reproduce(s, txs, grid, observed)
  const prior = evidenceOf(s)
  const evidence: SkillEvidence = { observed, reproduction, principles: principleLinks(s, o.records ?? []), lineage: lineageOf(s), trials: prior?.trials ?? [], at: now }
  const out: Skill = { ...s, evidence }
  if (reproduction.grade === 'DIVERGED' && out.state !== 'draft') return { ...out, state: 'draft', test: { ok: false, at: now, message: `시연 재현 실패 — ${reproduction.why}` } }
  return out
}

// ------------------------------------------------------------------ STATE-DEFAULT-01: 붙인 조각의 출발 상태
/**
 * 도구가 새로 붙이는 조각 노드(lineage 태그 = 원래 작품·노드·조각 지문)마다, 그 조각이 담긴 라이브러리 항목의 **뜯은 순간 상태**(궤적 end, 반올림 없음)
 * 또는 옛 담은 스냅샷(0.0001 반올림)을 찾는다. 기본 = 뜯을 때 사람이 고른 것, 아니면 PORT_STATE_DEFAULT('captured' — 사용자 결정 2026-11-09 13:59).
 * 도구는 상태 데이터를 복사해 갖지 않는다(같은 기록은 라이브러리 한 곳 — 크기·출처 하나). 항목이 없거나 모양(열쇠)이 맞지 않으면 처음부터 + 이유.
 */
export function skillStates(ops: readonly Op[], after: Project, library: readonly LibraryItem[], choice: Record<string, 'captured' | 'fresh'> = {}): { states: StateView[]; stateFor: Map<string, StateRecord | StateSnapshot> } {
  const states: StateView[] = [], stateFor = new Map<string, StateRecord | StateSnapshot>()
  for (const op of ops) {
    if (op.type !== 'node.add') continue
    const id = op.args.node.id, node = after.composition.nodes[id], key = node ? stateKey(node) : null
    if (!node || key === null) continue // 상태 노드가 아님
    const tag = (node.tags ?? []).find((t) => t.startsWith(LINEAGE_TAG))
    if (!tag) continue
    const [projectId, orig, fp] = tag.slice(LINEAGE_TAG.length).split(':')
    const item = library.find((it) => it.object?.closure?.lineage.projectId === projectId && it.object?.closure?.lineage.fingerprint === fp)
    const rec = item?.object?.trajectory?.end?.state.find((x) => x.nodeId === orig && x.kind !== 'expr' && x.data.length && x.key === key)
    const snap = item?.object?.state?.find((x) => x.nodeId === orig && x.key === key)
    const def = defaultCarry(rec ? 'exact' : snap ? 'rounded' : 'none', !!item?.object?.state?.some((x) => x.nodeId === orig), PORT_STATE_DEFAULT) ? 'captured' : 'fresh'
    const generic = id.replace(/-[^-]+$/, '') // 실행마다 붙는 꼬리를 뗀 도구 안 ID(미리 보기·쓰기에서 같음)
    const person = choice[generic], chosen = person ?? def
    const from: StateView['from'] = chosen === 'captured' ? (rec ? 'captured' : snap ? 'snapshot' : 'fresh') : 'fresh'
    const why = from === 'captured' ? '뜯은 순간 상태에서(반올림 없음)' : from === 'snapshot' ? '뜯을 때 담은 상태에서(0.0001 반올림)'
      : person === 'fresh' ? '처음부터(사람이 고름)' : !item ? '조각이 담긴 라이브러리 항목을 못 찾아 처음부터 — 담은 상태 없음' : '이 노드의 담은 상태가 없거나 모양이 달라 처음부터'
    if (from === 'captured') stateFor.set(id, rec!); else if (from === 'snapshot') stateFor.set(id, snap!)
    states.push({ nodeId: id, key: generic, label: node.label, from, chosen, why, ...(person ? { person: true } : {}) })
  }
  return { states, stateFor }
}

// ------------------------------------------------------------------ PK-11 부분 채택 묶음 → 도구
/** 버전에서 고른 항목(값·식·이름·노드·연결·궤적 구간)을 원래(on)에 넣는 명령 = 그대로 도구 기록(기존 proposalFromPicks — 새 묶음 형식 없음) */
export function skillFromPicks(name: string, v: Version, picks: readonly PickedItem[], on?: CommandState): Skill | { error: string } {
  const r = proposalFromPicks(v, picks, name, on)
  if (!r.ok) return { error: r.error.message }
  const fixture = on?.document ?? v.experiment.base.document
  return skillFromOps(name, [{ ...r.proposal.transaction, origin: 'user' }], fixture, 'tool')
}

// ------------------------------------------------------------------ PK-14 개입 실험 → 도구의 "어디까지 확인됐나"
/**
 * 개입 실험(PK-14 causalExperiment)의 결과 중 이 도구가 만드는(붙이는) 조각 노드·값을 바꾸는 역할 노드에 닿는 후보를 옮긴다 — 등급은 실험이 낸 그대로
 * (EXPERIMENT_SUPPORTED는 실험이 실제로 개입해 다시 돌린 것, 상관만은 올리지 않음). 실행을 바꾸지 않으므로 판 그대로.
 */
export function withExperiments(s: Skill, report: CausalReport, now = Date.now()): Skill {
  const orig = new Set<string>()
  for (const o of s.ops) if (o.type === 'node.add') for (const t of o.args.node.tags ?? []) if (t.startsWith(LINEAGE_TAG)) orig.add(t.slice(LINEAGE_TAG.length).split(':')[1]!)
  for (const r of s.roles) orig.add(r.from)
  // 도구가 닿는 노드의 후보만(그 노드 자신의 법칙 포함) — 다른 노드의 법칙·상관없는 후보는 옮기지 않음(근거를 넓혀 말하지 않음)
  const hits = report.candidates.filter((c) => !!c.nodeId && orig.has(c.nodeId))
  const e = evidenceOf(s) ?? { observed: [], reproduction: null, principles: [], lineage: [], trials: [], at: now }
  const experiments = hits.map((c) => ({ target: report.target.label, cause: c.label, grade: c.evidence, verdict: c.verdict, slopes: c.controls.filter((k) => k.slope !== null).map((k) => `${k.label} ${k.slope!.toPrecision(3)}/단위`), why: c.why, baseline: report.baseline.reproduced && report.baseline.deterministic }))
  return { ...s, evidence: { ...e, experiments } }
}
