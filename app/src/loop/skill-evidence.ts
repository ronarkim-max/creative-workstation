/**
 * PK-17 다시 쓸 수 있는 도구(Skill)가 **무엇을 받고 · 무엇을 만들고 · 어디까지 확인됐는지**를 함께 담는다(BUILD_SPEC PK-17 · §15.2 · §21).
 *
 * 새 저장소·새 엔진을 만들지 않는다(OPEN-CREATIVE "이름 붙인 기능마다 독립 엔진·패널 금지", §15.2 "데이터베이스를 새로 4개 만들지 않는다"):
 *  - 저장은 기존 라이브러리의 Skill 항목 안 선택 칸(`evidence`·`generalize` — library.ts cleanSkills가 그대로 남김, 여기서 다시 확인).
 *  - 관찰·재현은 기존 결과 바퀴(port-run.ts runProject = SimLive.step + controlAt). 범위 맞추기는 PK-10 Mapping 식 노드 그대로(보통 식 노드).
 *
 * 시연 → 규칙(가설) → 다른 작품에서 확인(스펙 PK-17 "demonstration에서 stable invariant를 가설로 만들고 다른 사례/다른 작품에서 시험"):
 *  - 기록한 값 하나(param.set)는 네 가지 뜻일 수 있다: 그대로 값(absolute) · 범위 안 같은 자리(relative) · 원래 값의 배율(scale) · 원래 값에 더하기(offset).
 *    시연이 1번이면 넷 다 맞으므로 **무엇인지 모른다(가설)** — 기본은 기록한 값 그대로(전과 같음), 대상 범위가 다르면 숨기지 않고 넷의 결과를 보여 준다.
 *    시연이 2번 이상(다른 작품에서 사람이 다시 함)이면 모든 시연에서 맞는 규칙만 남는다. 하나도 안 맞으면 "규칙 없음"(값을 그때 정함).
 *  - PK-10이 끼운 범위 바꾸기(태그 port-mapping · MAP-02)는 "관찰 범위 → 받던 범위"라는 **사용자 결정 규칙**으로 만들어진 것이므로, 다른 작품에서는
 *    그 작품 쪽 범위를 다시 재서 같은 비율로 다시 맞춘다(refit). 사람이 직접 정한 숫자(basis person)·단위 바꾸기(TYPE-01)는 그대로.
 *    재지 못하면(관찰 없음·한 값뿐) 지어내지 않고 그대로 + 확인 필요.
 *
 * 증거(정직): 관찰 = 우리 앱이 그 작품을 고정 간격으로 돌려 잰 것(RUNTIME_OBSERVED, 바깥 입력 0 — 실제 장치·외부 프로그램 아님).
 * 재현 = 시연한 작품에서 **일반화한 절차**가 시연과 같은 계산을 내는지(EXACT/DIVERGED — PK-09 같은 입력·같은 바퀴 비교). 원리 근거 등급은
 * 원리 기록(PK-16 KnowledgeRecord)에 있는 그대로 옮길 뿐 여기서 올리지 않는다.
 */
import type { NodeId, Project } from '../model/types.ts'
import type { Op } from '../model/commands.ts'
import { parseExpr } from '../model/expr.ts'
import type { EvidenceGrade } from './executor-contract.ts'
import { flat, observedRange, PORT_MAPPING_TAG, type RangeObs } from './port-map.ts'
import { plainGrid, runProject, type PortProbe, type RunGrid } from './port-run.ts'
import { LINEAGE_TAG, TRAJECTORY_INPUT_TAG } from './cut.ts'
import type { KnowledgeRecord } from './blend-toe-knowledge.ts'
import type { Bindings, Skill } from './skill.ts'

// ------------------------------------------------------------------ 값 규칙(시연 → 가설)
export type ValueRuleKind = 'absolute' | 'relative' | 'scale' | 'offset'
export const VALUE_RULES: readonly ValueRuleKind[] = ['absolute', 'relative', 'scale', 'offset']
export const RULE_TEXT: Record<ValueRuleKind, string> = { absolute: '그대로 값', relative: '범위 안 같은 자리', scale: '원래 값의 배율', offset: '원래 값에 더하기' }
/** 시연 하나에서 그 값: 원래(before)·바꾼 값(after)·그 노드 값의 선언 범위 */
export interface ValueDemo { before: number; after: number; min: number; max: number; work: string; at: number }
/** 기록에 있는 param.set 하나(역할 노드의 값)와 그 시연들 — 첫 시연은 기록할 때 작품(fixture)에서 늘 다시 계산(저장 안 함) */
export interface ValueRule { index: number; role: string; paramId: string; demos: ValueDemo[]; rule?: ValueRuleKind }
export interface SkillGeneralize {
  /** op 번호 → 기록 작품 밖의 시연(다른 작품에서 사람이 다시 한 것) · 사람이 고정한 규칙 */
  values?: Record<string, { demos: ValueDemo[]; rule?: ValueRuleKind }>
  /** op 번호(범위 바꾸기 식 노드) → 다시 맞출지 그대로 둘지(사람이 고정). 없으면 basis로 기본 */
  maps?: Record<string, 'refit' | 'literal'>
}

const tolOf = (d: Pick<ValueDemo, 'min' | 'max'>) => 1e-6 * Math.max(1, Math.abs(d.max - d.min))
const posOf = (d: ValueDemo) => (d.max > d.min ? (d.after - d.min) / (d.max - d.min) : NaN)
/** 그 규칙이 시연 하나를 설명하는 숫자(규칙끼리 비교용) */
function keyOf(kind: ValueRuleKind, d: ValueDemo): number {
  if (kind === 'absolute') return d.after
  if (kind === 'relative') return posOf(d)
  if (kind === 'scale') return d.before !== 0 ? d.after / d.before : NaN
  return d.after - d.before
}
/** 모든 시연에서 맞는가(같은 숫자로 설명되는가) */
export function holds(kind: ValueRuleKind, demos: readonly ValueDemo[]): boolean {
  if (!demos.length) return false
  const k0 = keyOf(kind, demos[0]!)
  if (!Number.isFinite(k0)) return false
  return demos.every((d) => { const k = keyOf(kind, d); const tol = kind === 'relative' ? 1e-6 : kind === 'scale' ? 1e-6 * Math.max(1, Math.abs(k0)) : tolOf(d); return Number.isFinite(k) && Math.abs(k - k0) <= tol })
}
/** 대상(그 작품의 그 노드 값)에 규칙을 쓰면 나오는 값 — 첫 시연 기준 */
export function valueBy(kind: ValueRuleKind, d: ValueDemo, target: { before: number; min: number; max: number }): number | null {
  const v = kind === 'absolute' ? d.after : kind === 'relative' ? (target.max > target.min && Number.isFinite(posOf(d)) ? target.min + posOf(d) * (target.max - target.min) : NaN)
    : kind === 'scale' ? (d.before !== 0 ? target.before * (d.after / d.before) : NaN) : target.before + (d.after - d.before)
  return Number.isFinite(v) ? v : null
}
export type RuleStatus = 'hypothesis' | 'supported' | 'person' | 'none'
/** 규칙 판단: 시연 1번 = 가설(넷 다 맞음) · 2번+ = 맞는 것만 · 하나도 없음 = none · 사람이 고정 = person */
export function judgeRule(r: Pick<ValueRule, 'demos' | 'rule'>): { status: RuleStatus; holding: ValueRuleKind[]; pick: ValueRuleKind } {
  const holding = VALUE_RULES.filter((k) => holds(k, r.demos))
  if (r.rule) return { status: 'person', holding, pick: r.rule }
  if (r.demos.length <= 1) return { status: 'hypothesis', holding, pick: 'absolute' }
  if (!holding.length) return { status: 'none', holding, pick: 'absolute' }
  return { status: 'supported', holding, pick: holding[0]! }
}

/** 값 규칙들: 기록의 param.set(역할 노드) + 첫 시연(기록 작품) + 저장된 다른 시연 */
export function valueRules(s: Skill): ValueRule[] {
  const g = generalizeOf(s)
  const out: ValueRule[] = []
  s.ops.forEach((o, index) => {
    if (o.type !== 'param.set') return
    const role = s.roles.find((r) => r.role === o.args.nodeId)
    const node = role ? s.fixture.composition.nodes[role.from] : s.mode === 'macro' ? s.fixture.composition.nodes[o.args.nodeId] : undefined
    const par = node?.params.find((p) => p.id === o.args.paramId)
    if (!par) return
    const first: ValueDemo = { before: par.base, after: o.args.base, min: par.min, max: par.max, work: s.fixture.id, at: s.test?.at ?? 0 }
    const more = g.values?.[String(index)]
    out.push({ index, role: o.args.nodeId, paramId: o.args.paramId, demos: [first, ...(more?.demos ?? [])], ...(more?.rule ? { rule: more.rule } : {}) })
  })
  return out
}

// ------------------------------------------------------------------ 범위 바꾸기 식 노드(PK-10 Mapping) 다시 맞추기
/** `(x - a) * k + b`(port-map mappingSource 모양) → 숫자. 그 모양이 아니면 null(사람이 고친 식 — 그대로 둠) */
export function parseLinear(src: string): { a: number; k: number; b: number } | null {
  const N = String.raw`(\(0 - [0-9.eE+-]+\)|[0-9.eE+-]+)`
  const m = new RegExp(String.raw`^\(x - ${N}\) \* ${N} \+ ${N}$`).exec(src.trim())
  if (!m) return null
  const num = (t: string) => (t.startsWith('(0 - ') ? -Number(t.slice(5, -1)) : Number(t))
  const [a, k, b] = [num(m[1]!), num(m[2]!), num(m[3]!)]
  return [a, k, b].every(Number.isFinite) ? { a, k, b } : null
}
const lit = (v: number) => (v < 0 ? `(0 - ${String(-v)})` : String(v))
export const linearSource = (l: { a: number; k: number; b: number }) => `(x - ${lit(l.a)}) * ${lit(l.k)} + ${lit(l.b)}`

/** 범위 바꾸기 노드 하나: 어느 역할 쪽(작품마다 다른 쪽)에 닿는가 */
export interface MapSide { role: string; portId: string; direction: 'out' | 'in' }
export interface MapRule { index: number; nodeId: string; label: string; basis: string; side: MapSide | null; source: string; linear: { a: number; k: number; b: number } | null }
const ROLE = /^\$\d+$/
export function mapRules(s: Skill): MapRule[] {
  const out: MapRule[] = []
  s.ops.forEach((o, index) => {
    if (o.type !== 'node.add' || !o.args.node.tags?.includes(PORT_MAPPING_TAG) || !o.args.node.code) return
    const id = o.args.node.id
    let side: MapSide | null = null
    for (const e of s.ops) {
      if (e.type !== 'edge.connect') continue
      const { source, target } = e.args.edge
      if (target.nodeId === id && ROLE.test(source.nodeId)) side = { role: source.nodeId, portId: source.portId, direction: 'out' }
      if (source.nodeId === id && ROLE.test(target.nodeId)) side = { role: target.nodeId, portId: target.portId, direction: 'in' }
    }
    const basis = o.args.node.tags.find((t) => t === 'MAP-02' || t === 'TYPE-01' || t === 'person' || t === 'none') ?? 'unknown'
    out.push({ index, nodeId: id, label: o.args.node.label, basis, side, source: o.args.node.code.source, linear: parseLinear(o.args.node.code.source) })
  })
  return out
}
/** 기본: MAP-02로 만든 것은 다시 맞춤(그 규칙을 일반화), 사람·단위로 정한 것은 그대로. 사람이 고정했으면 그것 */
export const mapDefault = (s: Skill, m: MapRule): 'refit' | 'literal' => generalizeOf(s).maps?.[String(m.index)] ?? (m.basis === 'MAP-02' ? 'refit' : 'literal')
/**
 * 다시 맞추기: 시연 작품에서 잰 역할 쪽 범위 demo → 이 작품에서 잰 범위 target. 역할 쪽이 들어오는 쪽(out)이면 g = f∘M(M: target → demo),
 * 나가는 쪽(in: 받던 범위)이면 g = L∘f(L: demo → target). 시연 작품에서는 M·L = 그대로라 같은 식. 못 재면 null + 이유.
 */
export function refit(m: MapRule, demo: RangeObs | null, target: RangeObs | null): { source: string; why: string } | { source: null; why: string } {
  if (!m.linear || !m.side) return { source: null, why: m.linear ? '역할 쪽이 없어 다시 맞출 범위가 없음' : '범위 바꾸기 모양의 식이 아님(사람이 고친 식) — 그대로' }
  if (!demo || !target) return { source: null, why: `${!demo ? '시연 작품' : '이 작품'}에서 ${m.side.role}.${m.side.portId} 값을 재지 못함 — 그대로(확인 필요)` }
  if (flat(demo) || flat(target)) return { source: null, why: `${flat(demo) ? '시연 작품' : '이 작품'}에서 ${m.side.role}.${m.side.portId}가 한 값뿐 — 범위를 정할 수 없어 그대로(확인 필요)` }
  if (demo.min === target.min && demo.max === target.max) return { source: m.source, why: '범위가 시연 때와 같음 — 그대로' }
  const { a, k, b } = m.linear
  if (m.side.direction === 'out') {
    const s = (demo.max - demo.min) / (target.max - target.min)
    return { source: linearSource({ a: target.min, k: k * s, b: (demo.min - a) * k + b }), why: `들어오는 쪽 범위가 시연 ${fmt(demo.min)}~${fmt(demo.max)} → 이 작품 ${fmt(target.min)}~${fmt(target.max)}: 같은 비율로 다시 맞춤(MAP-02)` }
  }
  const u = (target.max - target.min) / (demo.max - demo.min)
  return { source: linearSource({ a, k: k * u, b: target.min + (b - demo.min) * u }), why: `받던 범위가 시연 ${fmt(demo.min)}~${fmt(demo.max)} → 이 작품 ${fmt(target.min)}~${fmt(target.max)}: 같은 비율로 다시 맞춤(MAP-02)` }
}
const fmt = (v: number) => (Math.abs(v) >= 1e4 || (v !== 0 && Math.abs(v) < 1e-3) ? v.toExponential(2) : String(Math.round(v * 1e4) / 1e4))

// ------------------------------------------------------------------ 관찰(그 작품을 우리 결과 바퀴로 돌려 역할 포트 값을 잼)
export const OBSERVE_GRID = (): RunGrid => plainGrid(2, 1 / 30)
export interface PortObs { role: string; portId: string; direction: 'out' | 'in'; range: RangeObs | null }
/** 역할마다 그 포트(도구가 잇거나 끊는 곳)가 이 작품에서 내는/받던 값의 범위. 작품은 바뀌지 않음(사본에 잼 노드) */
export function observeRoles(s: Skill, p: Project, b: Bindings, grid: RunGrid = OBSERVE_GRID(), where = '이 작품'): PortObs[] {
  const want: PortObs[] = [], probes: PortProbe[] = []
  for (const r of s.roles) {
    const node = p.composition.nodes[b[r.role] ?? '']
    if (!node) continue
    for (const portId of r.ports) {
      const port = node.ports.find((x) => x.id === portId)
      if (!port || port.domain !== 'control') { want.push({ role: r.role, portId, direction: port?.direction ?? 'out', range: null }); continue }
      want.push({ role: r.role, portId, direction: port.direction, range: null })
      probes.push({ key: `${r.role}.${portId}`, nodeId: node.id, portId, direction: port.direction })
    }
  }
  if (!probes.length) return want
  const run = runProject(p, grid, { probes })
  probes.forEach((q, i) => { const w = want.find((x) => `${x.role}.${x.portId}` === q.key)!; w.range = observedRange(run.probes[i]!, `${where} · ${grid.from} · 바깥 입력 0`, 'RUNTIME_OBSERVED') })
  return want
}
export const findObs = (obs: readonly PortObs[] | undefined, side: MapSide) => obs?.find((o) => o.role === side.role && o.portId === side.portId)?.range ?? null

// ------------------------------------------------------------------ 기록(라이브러리 Skill 항목의 선택 칸)
export interface Reproduction { grade: 'EXACT' | 'DIVERGED' | 'UNVERIFIED'; maxAbs: number | null; divergedAt: number | null; compared: number; probes: number; where: string; why: string }
export interface Trial { work: string; workName: string; at: number; revision: string; flags: string[]; changed: { key: string; before: RangeObs | null; after: RangeObs | null; maxAbs: number | null }[] }
export interface PrincipleLink { id: string; claim: string | null; grades: EvidenceGrade[]; source: string | null }
export interface SkillEvidence {
  /** 기록 작품에서 잰 역할 포트 범위(시연 범위 — 다시 맞추기의 기준) */
  observed: PortObs[]
  reproduction: Reproduction | null
  principles: PrincipleLink[]
  /** 붙인 조각 노드의 출처(lineage 태그) */
  lineage: string[]
  /** 다른 작품에서 사람이 쓴 기록(시험) */
  trials: Trial[]
  /** PK-14 개입 실험(앱 안 그래프 — 복제본에서 빼 보기·바꿔 보기) 결과 중 이 도구가 닿는 것. 등급은 실험 그대로 */
  experiments?: ExperimentLink[]
  at: number
}
export interface ExperimentLink { target: string; cause: string; grade: EvidenceGrade; verdict: string; slopes: string[]; why: string; baseline: boolean }
export const MAX_TRIALS = 16

const isRange = (r: unknown): r is RangeObs => typeof r === 'object' && r !== null && ['min', 'max', 'mean', 'n', 'missing'].every((k) => typeof (r as Record<string, unknown>)[k] === 'number' && Number.isFinite((r as Record<string, number>)[k])) && typeof (r as RangeObs).where === 'string'
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
/** 저장된 칸 다시 확인(믿지 않는 입력 — 라이브러리 파일을 손으로 고칠 수 있음). 모양이 틀린 줄은 버림 */
export function evidenceOf(s: Skill): SkillEvidence | null {
  const e = s.evidence as unknown
  if (typeof e !== 'object' || e === null) return null
  const r = e as Record<string, unknown>
  const arr = (x: unknown) => (Array.isArray(x) ? x.slice(0, 64) : [])
  const observed = arr(r.observed).filter((o): o is PortObs => typeof o === 'object' && o !== null && typeof (o as PortObs).role === 'string' && typeof (o as PortObs).portId === 'string' && ((o as PortObs).direction === 'in' || (o as PortObs).direction === 'out') && ((o as PortObs).range === null || isRange((o as PortObs).range)))
  const rp = r.reproduction as Reproduction | null
  const reproduction = rp && typeof rp === 'object' && ['EXACT', 'DIVERGED', 'UNVERIFIED'].includes(rp.grade) && typeof rp.why === 'string' ? rp : null
  const grades = new Set<EvidenceGrade>(['SOURCE_VERIFIED', 'RUNTIME_OBSERVED', 'EXPERIMENT_SUPPORTED', 'RECONSTRUCTED', 'HYPOTHESIS', 'UNAVAILABLE'])
  const principles = arr(r.principles).filter((p): p is PrincipleLink => typeof p === 'object' && p !== null && typeof (p as PrincipleLink).id === 'string' && Array.isArray((p as PrincipleLink).grades) && (p as PrincipleLink).grades.every((g) => grades.has(g)))
  const lineage = arr(r.lineage).filter((t): t is string => typeof t === 'string' && t.startsWith(LINEAGE_TAG))
  const trials = arr(r.trials).filter((t): t is Trial => typeof t === 'object' && t !== null && typeof (t as Trial).work === 'string' && isNum((t as Trial).at) && typeof (t as Trial).revision === 'string' && Array.isArray((t as Trial).flags) && Array.isArray((t as Trial).changed)).slice(0, MAX_TRIALS)
  const experiments = arr(r.experiments).filter((x): x is ExperimentLink => typeof x === 'object' && x !== null && typeof (x as ExperimentLink).cause === 'string' && grades.has((x as ExperimentLink).grade) && typeof (x as ExperimentLink).why === 'string' && Array.isArray((x as ExperimentLink).slopes))
  return { observed, reproduction, principles, lineage, trials, ...(experiments.length ? { experiments } : {}), at: isNum(r.at) ? r.at : 0 }
}
/** 일반화 칸 다시 확인 — 틀린 줄은 버림(판 지문은 library가 이미 확인: 고쳤으면 초안으로 내려감) */
export function generalizeOf(s: Skill): SkillGeneralize {
  const g = s.generalize as unknown
  if (typeof g !== 'object' || g === null) return {}
  const out: SkillGeneralize = {}
  const v = (g as SkillGeneralize).values
  if (v && typeof v === 'object') {
    const values: NonNullable<SkillGeneralize['values']> = {}
    for (const [k, x] of Object.entries(v).slice(0, 64)) {
      if (!/^\d+$/.test(k) || typeof x !== 'object' || x === null || !Array.isArray(x.demos)) continue
      const demos = x.demos.filter((d) => [d?.before, d?.after, d?.min, d?.max].every(isNum) && typeof d.work === 'string').slice(0, 16)
      values[k] = { demos, ...(x.rule && VALUE_RULES.includes(x.rule) ? { rule: x.rule } : {}) }
    }
    out.values = values
  }
  const m = (g as SkillGeneralize).maps
  if (m && typeof m === 'object') out.maps = Object.fromEntries(Object.entries(m).filter(([k, x]) => /^\d+$/.test(k) && (x === 'refit' || x === 'literal')))
  return out
}

/** 이 도구가 만드는(새로 더하는) 노드 중 원리·조각 출처 */
export function principleIdsOf(s: Skill): string[] {
  const ids = new Set<string>()
  for (const o of s.ops) if (o.type === 'node.add') for (const t of o.args.node.tags ?? []) if (t.startsWith('principle:')) ids.add(t.slice('principle:'.length))
  return [...ids]
}
export function lineageOf(s: Skill): string[] {
  const out = new Set<string>()
  for (const o of s.ops) if (o.type === 'node.add') for (const t of o.args.node.tags ?? []) if (t.startsWith(LINEAGE_TAG)) out.add(t)
  return [...out]
}
/** 원리 기록(PK-16)의 근거 등급을 그대로 옮김(올리지 않음). 기록이 없으면 등급 없음 + 그렇다고 */
export function principleLinks(s: Skill, records: readonly KnowledgeRecord[] = []): PrincipleLink[] {
  return principleIdsOf(s).map((id) => {
    const r = records.find((x) => x.principleId === id)
    return r ? { id, claim: r.claim, grades: [...new Set(r.evidence.map((e) => e.grade))], source: `${r.origin.app} ${r.origin.file}` } : { id, claim: null, grades: [], source: null }
  })
}
/** 원리 기록 쪽에 "이 도구 판이 이 원리를 씀"을 잇기(§15.2 linkedSkillRevisions — 같은 지식의 출처는 하나, 링크만) */
export function linkPrinciples(records: readonly KnowledgeRecord[], s: Skill): KnowledgeRecord[] {
  const ids = new Set(principleIdsOf(s)), tag = `${s.id}@${s.revision}`
  return records.map((r) => (ids.has(r.principleId) && !r.linkedSkillRevisions.includes(tag) ? { ...r, linkedSkillRevisions: [...r.linkedSkillRevisions, tag].slice(-32) } : r))
}

/** 다른 작품에서 쓴 기록 하나 더하기(실행을 바꾸지 않음 — 판 그대로) */
export function recordTrial(s: Skill, t: Trial): Skill {
  const e = evidenceOf(s) ?? { observed: [], reproduction: null, principles: [], lineage: [], trials: [], at: t.at }
  return { ...s, evidence: { ...e, trials: [t, ...e.trials].slice(0, MAX_TRIALS) } }
}

// ------------------------------------------------------------------ 시연 더하기(다른 작품에서 사람이 같은 절차를 다시 함)
/** 모양 비교용: 값·위치·새 ID·범위 바꾸기 식 숫자를 지운 명령 */
function shapeOf(s: Skill): string {
  const fresh = new Map(s.fresh.map((id, i) => [id, `#${i}`]))
  const re = (x: string) => fresh.get(x) ?? x
  return JSON.stringify(s.ops.map((o) => {
    const c = structuredClone(o) as { type: string; args: Record<string, unknown> }
    const a = c.args
    if (c.type === 'param.set') a.base = 0
    if (c.type === 'node.add') { a.position = 0; const n = a.node as { id: string; tags?: string[]; code?: { source: string } }; n.id = re(n.id); if (n.tags?.includes(PORT_MAPPING_TAG) && n.code) n.code.source = '' }
    if (c.type === 'edge.connect') { const e = a.edge as { id: string; source: { nodeId: string }; target: { nodeId: string } }; e.id = re(e.id); e.source.nodeId = re(e.source.nodeId); e.target.nodeId = re(e.target.nodeId) }
    if (typeof a.nodeId === 'string') a.nodeId = re(a.nodeId)
    if (typeof a.edgeId === 'string') a.edgeId = re(a.edgeId)
    return c
  }))
}
/**
 * 같은 절차를 다른 작품에서 다시 한 기록(again = skillFromOps 초안)을 이 도구의 시연으로 더함 → 값 규칙이 맞는 것만 남음.
 * 실행이 바뀔 수 있으므로 새 판(다시 시험·등록 — 사람이). 모양이 다르면 이유.
 */
export function demoFrom(s: Skill, again: Skill): { values: Record<string, ValueDemo> } | { error: string } {
  if (s.mode !== again.mode || shapeOf(s) !== shapeOf(again)) return { error: '같은 절차가 아니에요(명령 모양이 다름) — 새 도구로 저장하세요' }
  const values: Record<string, ValueDemo> = {}
  for (const r of valueRules(again)) values[String(r.index)] = { ...r.demos[0]!, at: again.test?.at ?? Date.now() }
  return { values }
}
export function mergeDemos(g: SkillGeneralize, add: Record<string, ValueDemo>): SkillGeneralize {
  const values = { ...(g.values ?? {}) }
  for (const [k, d] of Object.entries(add)) { const cur = values[k] ?? { demos: [] }; values[k] = { ...cur, demos: [...cur.demos, d].slice(-15) } }
  return { ...g, values }
}

// ------------------------------------------------------------------ 보여 줄 카드(받는 것 · 만드는 것 · 확인된 정도 · 한계)
export interface SkillCard {
  inputs: { role: string; kind: string; example: string; ports: { id: string; direction: 'in' | 'out'; domain: string; unit?: string; observed: RangeObs | null }[]; params: { id: string; min: number; max: number }[] }[]
  cutInputs: string[]
  makes: { nodes: { id: string; label: string; kind: string; expr?: string; what: 'principle' | 'fragment' | 'mapping' | 'node' }[]; edges: number; disconnects: number; values: { role: string; paramId: string; value: number }[]; code: { role: string; source: string }[] }
  verified: { what: string; grade: string; detail: string }[]
  rules: { index: number; text: string; status: RuleStatus }[]
  limits: string[]
}
export function skillCard(s: Skill): SkillCard {
  const ev = evidenceOf(s)
  const inputs = s.roles.map((r) => {
    const n = s.fixture.composition.nodes[r.from]
    return {
      role: r.role, kind: r.kind, example: r.example,
      ports: r.ports.map((id) => { const p = n?.ports.find((x) => x.id === id); return { id, direction: p?.direction ?? 'out', domain: p?.domain ?? '?', ...(p?.unit ? { unit: p.unit } : {}), observed: ev?.observed.find((o) => o.role === r.role && o.portId === id)?.range ?? null } }),
      params: r.params.map((id) => { const p = n?.params.find((x) => x.id === id); return { id, min: p?.min ?? NaN, max: p?.max ?? NaN } }),
    }
  })
  const fresh = new Set(s.fresh)
  const nodes: SkillCard['makes']['nodes'] = [], cutInputs: string[] = []
  let edges = 0, disconnects = 0
  const values: SkillCard['makes']['values'] = [], code: SkillCard['makes']['code'] = []
  for (const o of s.ops) {
    if (o.type === 'node.add') {
      const n = o.args.node, t = n.tags ?? []
      if (t.includes(TRAJECTORY_INPUT_TAG)) { cutInputs.push(n.label); continue }
      nodes.push({ id: n.id, label: n.label, kind: n.kind, ...(n.code ? { expr: n.code.source } : {}), what: t.includes(PORT_MAPPING_TAG) ? 'mapping' : t.includes('principle') ? 'principle' : t.some((x) => x.startsWith(LINEAGE_TAG)) ? 'fragment' : 'node' })
    }
    if (o.type === 'edge.connect') edges++
    if (o.type === 'edge.disconnect' && !fresh.has(o.args.edgeId)) disconnects++
    if (o.type === 'param.set') values.push({ role: o.args.nodeId, paramId: o.args.paramId, value: o.args.base })
    if (o.type === 'node.code.set' && !fresh.has(o.args.nodeId)) code.push({ role: o.args.nodeId, source: o.args.source })
  }
  const verified: SkillCard['verified'] = []
  verified.push({ what: '기록한 작품에서 명령 시험', grade: s.test?.ok ? 'PASS' : s.test ? 'FAIL' : 'NOT RUN', detail: s.test?.message ?? '시험 안 됨' })
  if (ev?.reproduction) verified.push({ what: '시연 재현(일반화한 절차 = 시연과 같은 계산?)', grade: ev.reproduction.grade, detail: ev.reproduction.why })
  else verified.push({ what: '시연 재현', grade: 'UNVERIFIED', detail: '재지 않음' })
  for (const p of ev?.principles ?? []) verified.push({ what: `원리 ${p.claim ?? p.id}`, grade: p.grades.length ? p.grades.join('+') : '등급 모름', detail: p.source ? `원리 기록(${p.source})의 등급 그대로 — 여기서 올리지 않음` : '원리 기록이 연결되지 않음(근거 등급을 모름)' })
  for (const x of ev?.experiments ?? []) verified.push({ what: `개입 실험: ${x.cause} → ${x.target}`, grade: x.grade, detail: `${x.verdict}${x.slopes.length ? ` · 기울기 ${x.slopes.join(', ')}` : ''}${x.baseline ? '' : ' · 기준 재생이 원래와 같지 않음(등급 그대로 낮음)'} — ${x.why}`.slice(0, 300) })
  for (const l of ev?.lineage ?? []) verified.push({ what: '조각 출처', grade: 'LINEAGE', detail: l.slice(LINEAGE_TAG.length) })
  const trials = ev?.trials ?? []
  verified.push({ what: '다른 작품에서 쓰기', grade: trials.length ? `${trials.length}번` : '0번', detail: trials.length ? trials.slice(0, 3).map((t) => `${t.workName}${t.flags.length ? ` (확인할 것 ${t.flags.length})` : ''}`).join(' · ') : '아직 기록한 작품에서만 확인' })
  const rules = valueRules(s).map((r) => {
    const j = judgeRule(r)
    const text = j.status === 'hypothesis' ? `${r.role}.${r.paramId}: 시연 1번 — ${VALUE_RULES.map((k) => RULE_TEXT[k]).join('·')} 중 무엇인지 몰라요(기본 ${RULE_TEXT[j.pick]})`
      : j.status === 'supported' ? `${r.role}.${r.paramId}: 시연 ${r.demos.length}번 모두 맞는 규칙 — ${j.holding.map((k) => RULE_TEXT[k]).join('·')}`
      : j.status === 'person' ? `${r.role}.${r.paramId}: 사람이 정한 규칙 — ${RULE_TEXT[j.pick]}${j.holding.includes(j.pick) ? '' : '(시연과 안 맞음)'}`
      : `${r.role}.${r.paramId}: 시연 ${r.demos.length}번이 서로 달라 규칙을 못 찾음 — 쓸 때 값을 정하세요`
    return { index: r.index, text, status: j.status }
  })
  for (const m of mapRules(s)) rules.push({ index: m.index, text: `${m.label}: ${mapDefault(s, m) === 'refit' ? '다른 작품에서는 그 작품 쪽 범위를 다시 재서 같은 비율로(MAP-02)' : '숫자 그대로(사람이 정한 범위·단위)'}`, status: generalizeOf(s).maps?.[String(m.index)] ? 'person' : 'hypothesis' })
  const limits = ['관찰·재현은 우리 앱이 그 작품을 고정 간격으로 돌려 잰 값(바깥 입력 0) — 실제 장치·외부 프로그램·사람 귀/눈 확인 아님']
  if (nodes.some((n) => n.what === 'fragment')) limits.push('붙인 조각의 출발 상태는 도구에 복사하지 않고 라이브러리의 그 조각 항목에서 찾음(기본 = 뜯은 순간 상태, STATE-DEFAULT-01) — 항목이 없으면 처음부터')
  if (s.mode === 'macro') limits.push('매크로: 같은 작품의 같은 노드에만')
  return { inputs, cutInputs, makes: { nodes, edges, disconnects, values, code }, verified, rules, limits }
}

/** 확인: 식 노드 글이 우리 식 언어에 맞는가(다시 맞춘 식도) */
export const exprOk = (src: string) => parseExpr(src).ok
export type { NodeId, Op }
