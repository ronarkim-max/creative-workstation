/**
 * CW-702 AI가 **구조**(노드·연결·값)를 제안하는 계약 + CW-704 제한된 고치기 반복.
 *
 * AI 답은 믿지 않는 입력이다. 받는 모양(JSON):
 *   { "steps": [ { "add": "<노드 종류>", "as": "<별명>" } | { "connect": { "from": "<노드>.<포트>", "to": "<노드>.<포트>", "replace"?: true } }
 *              | { "set": { "node": "<노드>", "param": "<값 id>", "value": <숫자> } } | { "disconnect": "<연결 id>" } ] }
 *   <노드> = 있는 노드 ID 또는 "$별명"(이 답에서 더한 노드). 새 ID는 **앱이 만든다**(AI가 지은 ID를 쓰지 않음).
 * 규칙: 종류는 노드 목록(templates.ts)에 있는 것만 · 없는 노드·포트·연결은 거절하고 목록으로 알려 줌(지어낸 ID) ·
 *       값 범위·연결 판정은 기존 명령이 검사 · 전부 한 트랜잭션(origin 'ai') → 제안(base 판·읽은 키) — 적용은 기존 검토·충돌 경로.
 *       모르는 단계 종류는 "지원 안 함"으로 거절(거짓 성공 없음).
 * 고치기 반복: 문제 목록을 다시 AI에게 주고 최대 N번(기본 2). 매번 시도·문제·호출 수를 남김. 마지막까지 실패하면 작품은 그대로.
 * AI의 자기 평가 점수는 받지 않는다 — 판정은 명령·실행 판정(구조)으로만.
 */
import { executeTransaction, type CommandState, type Op } from '../model/commands.ts'
import { createProposal, type Proposal } from '../model/session.ts'
import { isCatalogKind, template } from './templates.ts'

export type PlanOutcome = { ok: true; proposal: Proposal; ops: Op[]; summary: string; blockedEdges: number } | { ok: false; problems: string[] }

const NODE_REF = /^(\$[A-Za-z0-9_-]{1,32}|[A-Za-z0-9_-]{1,128})$/
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function planFromAI(raw: string, base: CommandState, makeId: () => string = () => crypto.randomUUID()): PlanOutcome {
  let answer: unknown
  try { answer = JSON.parse(raw) } catch { return { ok: false, problems: ['답이 JSON이 아니에요'] } }
  if (!isObj(answer) || !Array.isArray(answer.steps)) return { ok: false, problems: ['{"steps": [...]} 모양이 아니에요'] }
  if (answer.steps.length === 0) return { ok: false, problems: ['단계가 없어요'] }
  if (answer.steps.length > 24) return { ok: false, problems: ['단계가 24개보다 많아요(한 번에 작게)'] }
  const doc = base.document, alias = new Map<string, string>(), problems: string[] = [], ops: Op[] = []
  const addedPorts = new Map<string, { ports: string[]; params: string[] }>()
  const node = (ref: unknown): string | null => {
    if (typeof ref !== 'string' || !NODE_REF.test(ref)) { problems.push(`노드 이름이 이상해요: ${JSON.stringify(ref)}`); return null }
    if (ref.startsWith('$')) { const id = alias.get(ref); if (!id) problems.push(`${ref}: 앞에서 더하지 않은 별명`); return id ?? null }
    if (!Object.hasOwn(doc.composition.nodes, ref)) { problems.push(`없는 노드: ${ref}`); return null }
    return ref
  }
  const portsOf = (id: string) => addedPorts.get(id) ?? { ports: doc.composition.nodes[id]?.ports.map((p) => p.id) ?? [], params: doc.composition.nodes[id]?.params.map((p) => p.id) ?? [] }
  const end = (s: unknown) => {
    if (typeof s !== 'string' || !s.includes('.')) { problems.push(`"노드.포트" 모양이 아니에요: ${JSON.stringify(s)}`); return null }
    const i = s.lastIndexOf('.'), id = node(s.slice(0, i)), port = s.slice(i + 1)
    if (!id) return null
    if (!portsOf(id).ports.includes(port)) { problems.push(`${s.slice(0, i)}에 ${port} 포트가 없어요`); return null }
    return { nodeId: id, portId: port }
  }
  let y = 0
  for (const [k, step] of answer.steps.entries()) {
    if (!isObj(step)) { problems.push(`${k + 1}번째 단계가 객체가 아니에요`); continue }
    const keys = Object.keys(step)
    if ('add' in step) {
      if (!isCatalogKind(step.add)) { problems.push(`${k + 1}번째: 노드 목록에 없는 종류 ${JSON.stringify(step.add)}(지원 안 함)`); continue }
      if (typeof step.as !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(step.as) || alias.has(`$${step.as}`)) { problems.push(`${k + 1}번째: 별명(as)이 없거나 겹쳐요`); continue }
      const n = template(step.add), id = makeId()
      n.id = id; alias.set(`$${step.as}`, id); addedPorts.set(id, { ports: n.ports.map((p) => p.id), params: n.params.map((p) => p.id) })
      ops.push({ type: 'node.add', args: { node: n, position: { x: 60, y: 900 + 140 * y++ } } })
    } else if ('connect' in step && isObj(step.connect)) {
      const from = end(step.connect.from), to = end(step.connect.to)
      if (from && to) ops.push({ type: 'edge.connect', args: { edge: { id: makeId(), source: from, target: to }, ...(step.connect.replace === true ? { replace: true } : {}) } })
    } else if ('set' in step && isObj(step.set)) {
      const id = node(step.set.node), param = step.set.param, value = step.set.value
      if (!id) continue
      if (typeof param !== 'string' || !portsOf(id).params.includes(param)) { problems.push(`${String(step.set.node)}에 ${String(param)} 값이 없어요`); continue }
      if (typeof value !== 'number' || !Number.isFinite(value)) { problems.push(`${String(step.set.node)}.${param}: 값이 숫자가 아니에요`); continue }
      ops.push({ type: 'param.set', args: { nodeId: id, paramId: param, base: value } })
    } else if ('disconnect' in step) {
      if (typeof step.disconnect !== 'string' || !Object.hasOwn(doc.composition.edges, step.disconnect)) { problems.push(`없는 연결: ${JSON.stringify(step.disconnect)}`); continue }
      ops.push({ type: 'edge.disconnect', args: { edgeId: step.disconnect } })
    } else problems.push(`${k + 1}번째: 지원 안 하는 단계 ${keys.join(',') || '(빈 것)'}`)
  }
  if (problems.length) return { ok: false, problems }
  const tx = { id: `ai-plan-${makeId()}`, label: 'AI 구조 제안', origin: 'ai' as const, ops }
  const dry = executeTransaction(base, tx)
  if (!dry.ok) return { ok: false, problems: [`명령 검사에서 거절: ${dry.error.message}`] }
  const blocked = dry.execution.ok ? dry.execution.edges.filter((e) => e.status === 'blocked').length : 0
  const made = createProposal(base, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
  if (!made.ok) return { ok: false, problems: [made.error.message] }
  const n = (t: Op['type']) => ops.filter((o) => o.type === t).length
  return { ok: true, proposal: made.proposal, ops, blockedEdges: blocked, summary: `노드 ${n('node.add')}개 더함 · 연결 ${n('edge.connect')}개 · 값 ${n('param.set')}개 · 끊기 ${n('edge.disconnect')}개${blocked ? ` · 실행 판정에서 막힌 연결 ${blocked}개(작품에는 남음)` : ''}` }
}

export interface Attempt { n: number; answer: string; problems: string[] }
/** 제한된 고치기 반복(CW-704). ask(feedback) = AI 한 번 부르기. 최대 tries번(기본 2 = 처음 + 고치기 1). 판정은 planFromAI만 */
export async function planWithRepair(ask: (feedback: string | null) => Promise<string>, base: CommandState, tries = 2, makeId?: () => string): Promise<{ outcome: PlanOutcome; attempts: Attempt[]; calls: number }> {
  const attempts: Attempt[] = []
  let feedback: string | null = null, outcome: PlanOutcome = { ok: false, problems: ['시도 안 함'] }
  for (let n = 1; n <= Math.max(1, Math.min(5, tries)); n++) {
    let answer = ''
    try { answer = await ask(feedback) } catch (e) { outcome = { ok: false, problems: [`AI 부르기 실패: ${e instanceof Error ? e.message : String(e)}`] }; attempts.push({ n, answer: '', problems: outcome.problems }); break }
    outcome = planFromAI(answer, base, makeId)
    attempts.push({ n, answer, problems: outcome.ok ? [] : outcome.problems })
    if (outcome.ok) break
    feedback = `앞 답의 문제: ${outcome.problems.join(' / ')} — 같은 모양으로 고쳐 주세요`
  }
  return { outcome, attempts, calls: attempts.length }
}
