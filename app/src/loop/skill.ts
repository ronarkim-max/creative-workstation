/**
 * CW-605·606 시연한 작업 → 재사용 도구(재사용 절차형 스킬) 첫 조각. DL-058(사용자 직접 저장 + AI 제안은 검증·승인 뒤 등록) ·
 * DL-060(Studio: 초안 → 입력·권한 확인 → 격리 시험 → 사용자 등록 → 판 갱신·복원) · DL-061(단계적 활성화 + 작품별 판 고정 V-C).
 *
 * 매크로와 도구를 구별한다:
 *  - macro : 기록한 명령을 **같은 ID 그대로** 다시 실행. 같은 작품의 같은 노드에만 맞음(다른 곳에서는 거절 — 몰래 다른 노드에 하지 않음).
 *  - tool  : 기록에 나온 기존 노드 ID를 **역할 변수**($1, $2 …)로 바꾸고, 기록 안에서 새로 만든 노드·연결 ID는 실행마다 새로 만든다.
 *            실행할 때 사람이(또는 선택이) 역할마다 노드를 정한다. 역할의 "모양"(종류·필요한 포트·값)이 맞지 않으면 거절하고 이유.
 * 생명주기(DL-061): draft → tested(기록할 때의 작품에서 격리 시험 통과) → registered(사람이 등록). AI가 만든 초안은 origin 'ai' — 등록은 사람만.
 * 판(revision) = 내용 지문(FNV-1a). 작품은 판을 고정해 쓰고(pin), 새 판은 자동으로 바뀌지 않는다.
 * 실행 = 한 트랜잭션(실행 취소 한 칸). 시험·실행 모두 원래 문서를 바꾸지 않는 dry-run을 먼저 한다.
 *
 * 범위 밖(정직): 저장소·화면(Skill Studio) 없음, AI 지침형·실행 코드형 스킬 없음(P7 코드 노드 뒤), 값 범위를 일반화하지 않음(기록한 값 그대로).
 */
import { executeTransaction, type CommandState, type Op, type Transaction } from '../model/commands.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { fnv1a } from './closure.ts'

export interface RoleSpec { role: string; kind: GraphNode['kind']; ports: string[]; params: string[]; example: string; /** 기록할 때 그 역할이었던 노드 ID(격리 시험에 씀) */ from: string }
export interface Skill {
  id: string
  name: string
  mode: 'macro' | 'tool'
  origin: 'user' | 'ai'
  ops: Op[]
  roles: RoleSpec[]
  /** 기록에서 새로 만든 ID(실행마다 새로) */
  fresh: string[]
  state: 'draft' | 'tested' | 'registered'
  revision: string
  /** 기록할 때의 작품(격리 시험용, 직렬화 문서) — 실제 장치·외부 프로그램 상태는 아님 */
  fixture: Project
  test?: { ok: boolean; at: number; message: string }
  /** PD-10 휴지통: 버린 시각(지우지 않고 남김 — 되살리기·완전히 지우기는 사람이) */
  trashed?: number
}

const ROLE = /^\$\d+$/
const revisionOf = (s: Pick<Skill, 'mode' | 'ops' | 'roles' | 'fresh'>) => fnv1a(JSON.stringify([s.mode, s.ops, s.roles, s.fresh]))

/** 명령 안의 노드·연결 ID를 바꿔 씀(바꿀 표에 있는 것만). 다른 글자는 건드리지 않음 */
function mapIds(op: Op, f: (id: string) => string): Op {
  const o = structuredClone(op) as { type: string; args: Record<string, unknown> }
  const a = o.args
  const ep = (e: { nodeId: string }) => { e.nodeId = f(e.nodeId) }
  if (typeof a.nodeId === 'string') a.nodeId = f(a.nodeId)
  if (typeof a.edgeId === 'string') a.edgeId = f(a.edgeId)
  if (a.node && typeof (a.node as GraphNode).id === 'string') (a.node as GraphNode).id = f((a.node as GraphNode).id)
  if (a.edge && typeof a.edge === 'object') { const e = a.edge as { id: string; source: { nodeId: string }; target: { nodeId: string } }; e.id = f(e.id); ep(e.source); ep(e.target) }
  return o as Op
}

/** 기록한 트랜잭션들 → 초안. mode 'tool'이면 기존 노드를 역할로. fixture = 기록 시작 때 문서 */
export function skillFromOps(name: string, txs: readonly Transaction[], fixture: Project, mode: Skill['mode'], origin: Skill['origin'] = 'user'): Skill {
  const ops = txs.flatMap((t) => t.ops.map((o) => structuredClone(o)))
  const created = new Set<string>()
  for (const o of ops) { if (o.type === 'node.add') created.add(o.args.node.id); if (o.type === 'edge.connect') created.add(o.args.edge.id) }
  const roles: RoleSpec[] = [], roleOf = new Map<string, string>()
  const used = (id: string) => {
    if (mode === 'macro' || created.has(id) || roleOf.has(id) || !fixture.composition.nodes[id]) return
    const n = fixture.composition.nodes[id]!, role = `$${roles.length + 1}`
    roleOf.set(id, role)
    const ports = new Set<string>(), params = new Set<string>()
    for (const o of ops) {
      if (o.type === 'param.set' && o.args.nodeId === id) params.add(o.args.paramId)
      if (o.type === 'edge.connect') { if (o.args.edge.source.nodeId === id) ports.add(o.args.edge.source.portId); if (o.args.edge.target.nodeId === id) ports.add(o.args.edge.target.portId) }
    }
    roles.push({ role, kind: n.kind, ports: [...ports], params: [...params], example: n.label, from: id })
  }
  for (const o of ops) mapIds(o, (x) => { used(x); return x })
  const fresh = [...created]
  const generic = mode === 'tool' ? ops.map((o) => mapIds(o, (x) => roleOf.get(x) ?? x)) : ops
  const s = { mode, ops: generic, roles, fresh }
  return { id: `skill-${fnv1a(name + JSON.stringify(s)).slice(0, 8)}`, name, origin, ...s, state: 'draft', revision: revisionOf(s), fixture: structuredClone(fixture) }
}

export type Bindings = Record<string, NodeId>
/** 역할마다 그 노드가 맞는 모양인지(종류·포트·값). 틀리면 이유 */
export function checkBindings(s: Skill, p: Project, b: Bindings): string[] {
  const why: string[] = []
  for (const r of s.roles) {
    const n = p.composition.nodes[b[r.role] ?? '']
    if (!n) { why.push(`${r.role}(예: ${r.example}): 노드를 정하지 않았거나 없는 노드`); continue }
    if (n.kind !== r.kind) why.push(`${r.role}: ${r.kind} 종류가 필요한데 ${n.label}은 ${n.kind}`)
    for (const port of r.ports) if (!n.ports.some((x) => x.id === port)) why.push(`${r.role}: ${n.label}에 ${port} 포트가 없음`)
    for (const par of r.params) if (!n.params.some((x) => x.id === par)) why.push(`${r.role}: ${n.label}에 ${par} 값이 없음`)
  }
  return why
}

let runSeq = 0
/** 실행할 명령(아직 적용 안 함). 새 ID는 실행마다 새로. macro는 그대로 */
export function instantiate(s: Skill, b: Bindings, salt = `${Date.now().toString(36)}${(++runSeq).toString(36)}`): Op[] {
  if (s.mode === 'macro') return s.ops.map((o) => structuredClone(o))
  const fresh = new Map(s.fresh.map((id) => [id, `${id}-${salt}`]))
  return s.ops.map((o) => mapIds(o, (x) => ROLE.test(x) ? (b[x] ?? x) : fresh.get(x) ?? x))
}

export type RunResult = { ok: true; state: CommandState; ops: Op[] } | { ok: false; message: string }
/** 원래 문서를 바꾸지 않는 시험 실행(dry-run). 성공하면 적용할 새 문서를 돌려줌(호출하는 쪽이 store.dispatch로 한 칸) */
export function dryRun(s: Skill, state: CommandState, b: Bindings = {}, salt?: string): RunResult {
  const why = checkBindings(s, state.document, b)
  if (why.length) return { ok: false, message: why.join(' · ') }
  const ops = instantiate(s, b, salt)
  const r = executeTransaction(state, { id: `run-${s.id}`, label: s.name, origin: s.origin, ops })
  return r.ok ? { ok: true, state: r.state, ops } : { ok: false, message: r.error.message }
}

/** 격리 시험: 기록할 때 작품에서, 기록 때와 같은 노드를 역할에 넣어 돌려 봄. 통과하면 tested */
export function testSkill(s: Skill, exampleBindings: Bindings, now = Date.now()): Skill {
  const r = dryRun(s, { document: s.fixture, revision: 0 }, exampleBindings, 'test')
  const test = { ok: r.ok, at: now, message: r.ok ? `기록한 작품에서 시험 통과(명령 ${r.ops.length}개) — 실제 장치·외부 프로그램은 시험하지 않음` : r.message }
  return { ...s, state: r.ok ? 'tested' : 'draft', test }
}

/** 기록할 때와 같은 노드를 역할에 넣은 묶음(격리 시험용) */
export const exampleBindings = (s: Skill): Bindings => Object.fromEntries(s.roles.map((r) => [r.role, r.from]))
/** 등록은 사람만, 시험 통과한 것만 */
export function registerSkill(s: Skill, by: 'user' | 'ai'): Skill | { error: string } {
  if (by !== 'user') return { error: '등록은 사람이 해요(AI가 만든 초안도 사람이 보고 등록)' }
  if (s.state !== 'tested' || !s.test?.ok) return { error: '격리 시험을 통과한 것만 등록할 수 있어요' }
  return { ...s, state: 'registered' }
}

/** 작품이 고정한 판과 지금 스킬 판이 같은가(V-C). 다르면 자동으로 새 판을 쓰지 않음 */
export const pinMatches = (s: Skill, pinned: string) => s.revision === pinned
/** 내용을 고치면 새 판 + 다시 draft(시험 다시) */
export function editSkill(s: Skill, ops: Op[]): Skill {
  const next = { mode: s.mode, ops: structuredClone(ops), roles: s.roles, fresh: s.fresh }
  const { test: _old, ...rest } = s
  void _old
  return { ...rest, ops: next.ops, revision: revisionOf(next), state: 'draft' }
}

/** 저장된 판 지문이 내용과 맞는가(파일을 손으로 고쳐 내용이 바뀌었는데 '등록됨'으로 남지 않게) */
export const revisionOk = (s: Skill) => revisionOf(s) === s.revision

/**
 * PD-10 다른 작품·노드에 재바인딩: 역할마다 이 작품에서 들어맞는 노드(종류·포트·값 모양이 같은 것). 원래 이름은 힌트일 뿐 — 이름으로 고르지 않음.
 * selected가 그 역할에 맞으면 맨 앞(사람이 고른 것이 먼저).
 */
export function roleCandidates(s: Skill, p: Project, selected: NodeId | null = null): Record<string, { id: NodeId; label: string }[]> {
  const out: Record<string, { id: NodeId; label: string }[]> = {}
  for (const r of s.roles) {
    const fit = p.composition.nodeOrder.filter((id) => checkBindings({ ...s, roles: [r] }, p, { [r.role]: id }).length === 0)
    fit.sort((a, b) => (a === selected ? -1 : b === selected ? 1 : 0))
    out[r.role] = fit.map((id) => ({ id, label: p.composition.nodes[id]!.label }))
  }
  return out
}

/** PD-10 도구 고치기(값): 기록한 값 하나를 바꿈 → 새 판 + 다시 초안(시험 → 등록을 다시). 이미 이 도구를 쓴 작품은 그대로(그때 명령이 작품에 들어가 있음) */
export function recordedValues(s: Skill): { index: number; role: string; paramId: string; base: number }[] {
  return s.ops.flatMap((o, index) => (o.type === 'param.set' && typeof o.args.base === 'number' ? [{ index, role: o.args.nodeId, paramId: o.args.paramId, base: o.args.base }] : []))
}
export function editValue(s: Skill, index: number, base: number): Skill {
  const ops = s.ops.map((o, i) => (i === index && o.type === 'param.set' ? { ...o, args: { ...o.args, base } } : o))
  return editSkill(s, ops)
}
export const trashSkill = (s: Skill, now = Date.now()): Skill => ({ ...s, trashed: now })
export const restoreSkill = (s: Skill): Skill => { const { trashed: _t, ...rest } = s; void _t; return rest }
