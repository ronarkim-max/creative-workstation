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
 * 범위 밖(정직): AI 지침형·실행 코드형 스킬 없음(P7 코드 노드 뒤). 값·범위의 일반화(시연에서 찾은 규칙)는 PK-17 `skill-evidence.ts` / 적용 미리 보기는 `skill-apply.ts`.
 *
 * PK-17(2026-11-09) 이 파일에 더한 것(옛 도구는 그대로 읽히고 판 지문도 같음 — 새 칸이 없으면 계산이 전과 같다):
 *  - edgeRefs: 기록에서 **이미 있던 연결을 끊은 것**은 연결 ID가 아니라 "어느 역할의 어느 포트 → 어느 역할의 어느 포트"로 기억한다
 *    (다른 작품에서는 같은 연결의 ID가 다름 — 전에는 다른 작품에서 끊기가 실패했다).
 *  - generalize: 시연에서 찾은 값 규칙·범위 맞추기(skill-evidence.ts). 실행 결과를 바꾸므로 판 지문에 들어간다.
 *  - evidence: 무엇을 받고·무엇을 만들고·어디까지 확인됐나(관찰·재현·다른 작품 시험). 실행을 바꾸지 않으므로 판 지문 밖.
 *  - previous: 등록됐던 옛 판(작품이 고정한 판으로 다시 쓰기 — V-C). proposedFor: AI가 낸 고친 판(원래 도구를 바꾸지 않는 별도 초안).
 */
import { executeTransaction, type CommandState, type Op, type Transaction } from '../model/commands.ts'
import type { GraphNode, NodeId, Project } from '../model/types.ts'
import { fnv1a } from './closure.ts'
import type { SkillEvidence, SkillGeneralize } from './skill-evidence.ts'
import { pdSendNames } from './pd-out.ts'
import { pdSourcePath, pdTrackOfPath } from '../model/links.ts'

export interface RoleSpec { role: string; kind: GraphNode['kind']; ports: string[]; params: string[]; example: string; /** 기록할 때 그 역할이었던 노드 ID(격리 시험에 씀) */ from: string
  /** AIX-4(사용자 일괄 승인 → 권장안 코드로): **Pd 원천 역할** — 받기 노드가 듣는 앱 안 Pd 트랙(그 트랙 패치에 [s|send 이 이름]이 있어야). 묶는 값 = 트랙 id, from = 기록 때 트랙 id. 역할 이름 `$pN` */
  pd?: { chan: string } }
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
  /** PK-17: 끊은 기존 연결 = 역할·포트 끝점(ID가 아니라) */
  edgeRefs?: Record<string, EdgeRef>
  /** PK-17: 시연에서 찾은 값 규칙·범위 맞추기(실행을 바꿈 → 판 지문 안) */
  generalize?: SkillGeneralize
  /** PK-17: 받는 것·만드는 것·확인된 정도(실행을 바꾸지 않음 → 판 지문 밖) */
  evidence?: SkillEvidence
  /** PK-17 V-C: 등록됐던 옛 판(새 판으로 고쳐도 옛 작품이 고정한 판으로 다시 쓸 수 있게). 최근 것이 앞 */
  previous?: SkillRevision[]
  /** PK-17: AI가 낸 고친 판이면 원래 도구 ID(원래 도구는 그대로 — 사람이 보고 따로 등록) */
  proposedFor?: string
}
export interface EdgeRef { source: { nodeId: string; portId: string }; target: { nodeId: string; portId: string } }
export interface SkillRevision { revision: string; ops: Op[]; roles: RoleSpec[]; fresh: string[]; edgeRefs?: Record<string, EdgeRef>; generalize?: SkillGeneralize; at: number }
export const MAX_PREVIOUS = 8

const ROLE = /^\$\d+$/
/** 판 지문: 실행을 바꾸는 내용만. PK-17 칸(edgeRefs·generalize)은 있을 때만 넣어 옛 도구의 지문이 그대로 맞게 */
const revisionOf = (s: Pick<Skill, 'mode' | 'ops' | 'roles' | 'fresh' | 'edgeRefs' | 'generalize'>) =>
  fnv1a(JSON.stringify([s.mode, s.ops, s.roles, s.fresh, ...(s.edgeRefs && Object.keys(s.edgeRefs).length ? [s.edgeRefs] : []), ...(s.generalize ? [s.generalize] : [])]))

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
  const ops = foldImplicit(txs.flatMap((t) => t.ops.map((o) => structuredClone(o))), fixture)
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
  // PK-17: 이미 있던 연결을 끊었으면 그 두 끝 노드도 역할(포트 포함) — 다른 작품에서는 끝점으로 그 연결을 찾음
  const cut = (o: Op) => o.type === 'edge.disconnect' && mode === 'tool' && !created.has(o.args.edgeId) ? fixture.composition.edges[o.args.edgeId] : undefined
  for (const o of ops) {
    mapIds(o, (x) => { used(x); return x })
    const e = cut(o)
    if (e) for (const end of [e.source, e.target]) { used(end.nodeId); const r = roles.find((q) => q.from === end.nodeId); if (r && !r.ports.includes(end.portId)) r.ports.push(end.portId) }
  }
  const edgeRefs: Record<string, EdgeRef> = {}
  for (const o of ops) { const e = cut(o); if (e && o.type === 'edge.disconnect') edgeRefs[o.args.edgeId] = { source: { nodeId: roleOf.get(e.source.nodeId) ?? e.source.nodeId, portId: e.source.portId }, target: { nodeId: roleOf.get(e.target.nodeId) ?? e.target.nodeId, portId: e.target.portId } } }
  const fresh = [...created]
  let generic = mode === 'tool' ? ops.map((o) => mapIds(o, (x) => roleOf.get(x) ?? x)) : ops
  if (mode === 'tool') { // AIX-4: 새로 만든 받기 노드가 듣는 Pd 원천(트랙)도 역할로 — 다른 작품에서는 그 작품의 Pd 트랙을 고름
    const pdRole = new Map<string, string>()
    generic = generic.map((o) => {
      if (o.type !== 'node.add') return o
      const ex = (o.args.node as GraphNode).external
      if (!ex || ex.program !== 'pd' || typeof ex.path !== 'string') return o
      const tr = pdTrackOfPath(ex.path); if (!tr) return o
      let role = pdRole.get(ex.path)
      if (!role) { role = `$p${pdRole.size + 1}`; pdRole.set(ex.path, role); roles.push({ role, kind: 'external', ports: [], params: [], example: fixture.music?.tracks.find((t) => t.id === tr)?.name ?? tr, from: tr, pd: { chan: String(ex.chan) } }) }
      const c = structuredClone(o) as typeof o; (c.args.node as GraphNode).external = { ...ex, path: role }; return c
    })
  }
  const s = { mode, ops: generic, roles, fresh, ...(Object.keys(edgeRefs).length ? { edgeRefs } : {}) }
  return { id: `skill-${fnv1a(name + JSON.stringify(s)).slice(0, 8)}`, name, origin, ...s, state: 'draft', revision: revisionOf(s), fixture: structuredClone(fixture) }
}

/**
 * PK-17: 실행 취소 기록의 명령은 "펼친" 모양이다 — 바꿔 잇기(replace)는 그 입력의 원래 연결 끊기 + 잇기, 노드 빼기는 이어진 연결 끊기들 + 빼기로 남는다.
 * 그 끊기를 그대로 두면 다른 작품에서 "그 특정 연결"을 찾게 돼(그 작품에는 다른 것이 이어져 있음) 엉뚱한 역할이 생긴다. 그래서
 *  - 기존 연결 끊기 바로 뒤에 같은 입력으로 잇기 → 끊기를 빼고 그 잇기를 replace로(그 작품에서 그 입력에 무엇이 있든 바꿔 잇기)
 *  - 기존 연결 끊기들 바로 뒤에 그 끝 노드 빼기 → 끊기를 뺌(빼기가 이어진 연결을 함께 뺌)
 * 그 밖의 끊기(사람이 따로 끊은 것)는 그대로 — 끝점(역할·포트)으로 찾는다(edgeRefs).
 */
export function foldImplicit(ops: Op[], fixture: Project): Op[] {
  const out: Op[] = []
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i]!
    const e = o.type === 'edge.disconnect' ? fixture.composition.edges[o.args.edgeId] : undefined
    if (e) {
      const next = ops[i + 1]
      if (next?.type === 'edge.connect' && next.args.edge.target.nodeId === e.target.nodeId && next.args.edge.target.portId === e.target.portId) { ops[i + 1] = { ...next, args: { ...next.args, replace: true } }; continue }
      let j = i + 1
      while (ops[j]?.type === 'edge.disconnect') j++
      const rm = ops[j]
      if (rm?.type === 'node.remove' && (rm.args.nodeId === e.source.nodeId || rm.args.nodeId === e.target.nodeId)) continue
    }
    out.push(o)
  }
  return out
}

export type Bindings = Record<string, NodeId>
/** 역할마다 그 노드가 맞는 모양인지(종류·포트·값). 틀리면 이유 */
export function checkBindings(s: Skill, p: Project, b: Bindings): string[] {
  const why: string[] = []
  for (const r of s.roles) {
    if (r.pd) { // AIX-4: Pd 원천 — 그 트랙이 있고 패치에 [s|send 이름]이 있어야
      const t = p.music?.tracks.find((x) => x.id === b[r.role])
      if (!t?.pd) why.push(`${r.role}: 이 작품에 고른 Pd 트랙이 없어요 — 필요한 것: 패치에 [send ${r.pd.chan}]가 있는 앱 안 Pd 트랙 · 시연 때는 ${r.example}`)
      else if (!pdSendNames(t.pd.patch).includes(r.pd.chan)) why.push(`${r.role}: ${t.name} 패치에 [send ${r.pd.chan}]가 없어요`)
      continue
    }
    const n = p.composition.nodes[b[r.role] ?? '']
    // CW-604: 원래 작품의 노드가 여기 없을 때 — 무엇이 필요한지와 고칠 길을 함께 말한다(도구는 노드 id가 아니라 역할의 모양으로 찾음)
    if (!n) { const need = [...r.ports.map((x) => `${x} 포트`), ...r.params.map((x) => `${x} 값`)].join('·'); why.push(`${r.role}: 이 작품에 맞는 노드가 없어요(또는 고르지 않음) — 필요한 것: ${r.kind} 종류${need ? `에 ${need}` : ''} · 시연 때는 ${r.example}. 그런 노드를 더하거나 역할 칸에서 직접 고르면 쓸 수 있어요`); continue }
    if (n.kind !== r.kind) why.push(`${r.role}: ${r.kind} 종류가 필요한데 ${n.label}은 ${n.kind}`)
    for (const port of r.ports) if (!n.ports.some((x) => x.id === port)) why.push(`${r.role}: ${n.label}에 ${port} 포트가 없음`)
    for (const par of r.params) if (!n.params.some((x) => x.id === par)) why.push(`${r.role}: ${n.label}에 ${par} 값이 없음`)
  }
  return why
}

let runSeq = 0
/** PK-17: 끊을 기존 연결을 이 작품에서 끝점으로 찾음(역할 → 고른 노드). 못 찾으면 이유 */
export function resolveEdges(s: Skill, p: Project, b: Bindings): { ids: Map<string, string>; missing: string[] } {
  const ids = new Map<string, string>(), missing: string[] = []
  for (const [old, ref] of Object.entries(s.edgeRefs ?? {})) {
    const at = (e: EdgeRef['source']) => ({ nodeId: ROLE.test(e.nodeId) ? (b[e.nodeId] ?? e.nodeId) : e.nodeId, portId: e.portId })
    const src = at(ref.source), dst = at(ref.target)
    const hit = p.composition.edgeOrder.find((id) => { const e = p.composition.edges[id]!; return e.source.nodeId === src.nodeId && e.source.portId === src.portId && e.target.nodeId === dst.nodeId && e.target.portId === dst.portId })
    if (hit) ids.set(old, hit); else missing.push(`끊을 연결이 이 작품에 없음: ${ref.source.nodeId}.${ref.source.portId} → ${ref.target.nodeId}.${ref.target.portId}`)
  }
  return { ids, missing }
}
/** 실행할 명령(아직 적용 안 함). 새 ID는 실행마다 새로. macro는 그대로. edges = resolveEdges의 대응(끊은 연결) */
export function instantiate(s: Skill, b: Bindings, salt = `${Date.now().toString(36)}${(++runSeq).toString(36)}`, edges: ReadonlyMap<string, string> = new Map()): Op[] {
  if (s.mode === 'macro') return s.ops.map((o) => structuredClone(o))
  const fresh = new Map(s.fresh.map((id) => [id, `${id}-${salt}`]))
  const pdRoles = new Set(s.roles.filter((r) => r.pd).map((r) => r.role))
  return s.ops.map((o) => {
    const m = mapIds(o, (x) => ROLE.test(x) ? (b[x] ?? x) : fresh.get(x) ?? edges.get(x) ?? x)
    if (m.type === 'node.add') { const node = m.args.node as GraphNode, ex = node.external; if (ex && pdRoles.has(String(ex.path)) && b[String(ex.path)]) node.external = { ...ex, path: pdSourcePath(b[String(ex.path)]!) } } // AIX-4
    return m
  })
}

export type RunResult = { ok: true; state: CommandState; ops: Op[] } | { ok: false; message: string }
/** 원래 문서를 바꾸지 않는 시험 실행(dry-run). 성공하면 적용할 새 문서를 돌려줌(호출하는 쪽이 store.dispatch로 한 칸) */
export function dryRun(s: Skill, state: CommandState, b: Bindings = {}, salt?: string): RunResult {
  const why = checkBindings(s, state.document, b)
  const edges = resolveEdges(s, state.document, b)
  if (why.length || edges.missing.length) return { ok: false, message: [...why, ...edges.missing].join(' · ') }
  const ops = instantiate(s, b, salt, edges.ids)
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
/** 내용을 고치면 새 판 + 다시 draft(시험 다시). PK-17: 등록됐던 판이면 옛 판으로 남김(옛 작품이 고정한 판 — V-C) */
export function editSkill(s: Skill, ops: Op[], now = Date.now()): Skill {
  const next = { mode: s.mode, ops: structuredClone(ops), roles: s.roles, fresh: s.fresh, ...(s.edgeRefs ? { edgeRefs: s.edgeRefs } : {}), ...(s.generalize ? { generalize: s.generalize } : {}) }
  const { test: _old, ...rest } = s
  void _old
  return { ...rest, ops: next.ops, revision: revisionOf(next), state: 'draft', ...(s.state === 'registered' ? { previous: keepPrevious(s, now) } : {}) }
}
/** 지금 판(등록됨)을 옛 판 목록 맨 앞에(같은 판은 한 번만, 최대 MAX_PREVIOUS) */
export function keepPrevious(s: Skill, now = Date.now()): SkillRevision[] {
  const cur: SkillRevision = { revision: s.revision, ops: structuredClone(s.ops), roles: structuredClone(s.roles), fresh: [...s.fresh], ...(s.edgeRefs ? { edgeRefs: structuredClone(s.edgeRefs) } : {}), ...(s.generalize ? { generalize: structuredClone(s.generalize) } : {}), at: now }
  return [cur, ...(s.previous ?? []).filter((r) => r.revision !== s.revision)].slice(0, MAX_PREVIOUS)
}
/** PK-17: 내용(일반화 규칙)만 바꾼 새 판 — 값 규칙·범위 맞추기를 바꾸면 실행이 바뀌므로 다시 시험·등록 */
export function withGeneralize(s: Skill, generalize: SkillGeneralize | undefined, now = Date.now()): Skill {
  const { test: _old, generalize: _g, ...rest } = s
  void _old; void _g
  const next = { ...rest, ...(generalize ? { generalize } : {}) }
  return { ...next, revision: revisionOf(next), state: 'draft', ...(s.state === 'registered' ? { previous: keepPrevious(s, now) } : {}) }
}
/**
 * PK-17 V-C: 작품이 고정한 옛 판으로 쓰는 모양(등록됐던 판만 남아 있음). 지금 판이면 그대로. 없으면 null(라이브러리에 그 판이 없음 — 지어내지 않음).
 * 옛 판의 지문을 다시 계산해 맞지 않으면(파일을 손으로 고침) null.
 */
export function skillAt(s: Skill, revision: string): Skill | null {
  if (s.revision === revision) return s
  const r = (s.previous ?? []).find((x) => x.revision === revision)
  if (!r) return null
  const v: Skill = { ...s, ops: r.ops, roles: r.roles, fresh: r.fresh, revision: r.revision, state: 'registered', test: { ok: true, at: r.at, message: '옛 판(등록됐던 그대로)' } }
  delete v.edgeRefs; delete v.generalize; delete v.previous
  if (r.edgeRefs) v.edgeRefs = r.edgeRefs
  if (r.generalize) v.generalize = r.generalize
  return revisionOf(v) === r.revision ? v : null
}
/**
 * PK-17 AI 무단 교체 금지: 사람이 고치면 그 도구의 새 판(editSkill), AI가 고치면 **원래 도구를 바꾸지 않고** 별도 초안(origin ai · proposedFor).
 * 등록은 사람만(registerSkill), 옛 판·이미 쓴 작품은 그대로.
 */
export function proposeRevision(s: Skill, ops: Op[], by: 'user' | 'ai', now = Date.now()): Skill {
  if (by === 'user') return editSkill(s, ops, now)
  const d = editSkill({ ...s, state: 'draft' }, ops, now)
  const { previous: _p, trashed: _t, ...rest } = d
  void _p; void _t
  return { ...rest, id: `${s.id}-ai-${fnv1a(JSON.stringify(ops) + now).slice(0, 6)}`, name: `${s.name} (AI 제안)`.slice(0, 80), origin: 'ai', proposedFor: s.id }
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
    if (r.pd) { out[r.role] = (p.music?.tracks ?? []).filter((t) => checkBindings({ ...s, roles: [r] }, p, { [r.role]: t.id }).length === 0).map((t) => ({ id: t.id, label: `${t.name} · [send ${r.pd!.chan}]` })); continue } // AIX-4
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
/**
 * F-7(R0 인벤토리): 도구의 기록된 값 줄에 보일 이름 — 내부 이름(`node-form3d-99688686.tension`) 대신 노드 이름·값 이름.
 * 찾는 순서: ① 이 작품에서 그 역할에 고른 노드 ② 도구가 스스로 만드는 노드(기록된 node.add — 뒤의 이름 바꾸기까지) ③ 못 찾으면 기록된 글 그대로(지어내지 않음).
 * 정확한 내부 이름은 화면의 풀이(title)에 남긴다 — 숨기지 않고 한 겹 뒤로.
 */
export function recordedValueName(s: Skill, v: { role: string; paramId: string }, nodeInWork?: { label: string; params: readonly { id: string; label: string }[] } | null): { text: string; exact: string } {
  const exact = `${v.role}.${v.paramId}`
  type Named = { label: string; params: readonly { id: string; label: string }[] }
  const made = (): Named | null => {
    let label: string | null = null, params: Named['params'] = []
    for (const o of s.ops) {
      if (o.type === 'node.add' && o.args.node.id === v.role) { label = o.args.node.label; params = o.args.node.params }
      else if (o.type === 'node.rename' && o.args.nodeId === v.role && label !== null) label = o.args.label
    }
    return label === null ? null : { label, params }
  }
  const node: Named | null = nodeInWork ?? made()
  if (!node) return { text: exact, exact }
  return { text: `${node.label} · ${node.params.find((x) => x.id === v.paramId)?.label ?? v.paramId}`, exact }
}
export function editValue(s: Skill, index: number, base: number): Skill {
  const ops = s.ops.map((o, i) => (i === index && o.type === 'param.set' ? { ...o, args: { ...o.args, base } } : o))
  return editSkill(s, ops)
}
export const trashSkill = (s: Skill, now = Date.now()): Skill => ({ ...s, trashed: now })
export const restoreSkill = (s: Skill): Skill => { const { trashed: _t, ...rest } = s; void _t; return rest }
