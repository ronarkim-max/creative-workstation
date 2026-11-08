/**
 * CW-702 AI가 **구조**(노드·연결·값)를 제안하는 계약 + CW-704 제한된 고치기 반복.
 *
 * AI 답은 믿지 않는 입력이다. 받는 모양(JSON):
 *   { "steps": [ { "add": "<노드 종류>", "as": "<별명>" } | { "connect": { "from": "<노드>.<포트>", "to": "<노드>.<포트>", "replace"?: true } }
 *              | { "set": { "node": "<노드>", "param": "<값 id>", "value": <숫자> } } | { "disconnect": "<연결 id>" } ] }
 *              | { "code": { "node": "<노드>", "source": "<식>" } }   ← PD-02: AI가 **새 계산 법칙**을 글로 씀(식 노드, 상태 prev·px 가능)
 *   add 단계에 "label"(이름)·"code"를 붙이면 더한 식 노드의 식이 처음부터 그것(같은 트랜잭션 — 실행 취소 한 칸).
 *   <노드> = 있는 노드 ID 또는 "$별명"(이 답에서 더한 노드). 새 ID는 **앱이 만든다**(AI가 지은 ID를 쓰지 않음).
 * 규칙: 종류는 노드 목록(templates.ts)에 있는 것만 · 없는 노드·포트·연결은 거절하고 목록으로 알려 줌(지어낸 ID) ·
 *       값 범위·연결 판정은 기존 명령이 검사 · 전부 한 트랜잭션(origin 'ai') → 제안(base 판·읽은 키) — 적용은 기존 검토·충돌 경로.
 *       모르는 단계 종류는 "지원 안 함"으로 거절(거짓 성공 없음).
 * 고치기 반복: 문제 목록을 다시 AI에게 주고 최대 N번(기본 2). 매번 시도·문제·호출 수를 남김. 마지막까지 실패하면 작품은 그대로.
 * AI의 자기 평가 점수는 받지 않는다 — 판정은 명령·실행 판정(구조)으로만.
 */
import { grooveFactText, grooveFacts, isGrooveNode } from './groove.ts'
import { isRecordingNode, recordingFacts } from './recording.ts'
import { isLiveInput } from './live-input.ts'
import { executeTransaction, type CommandState, type Op } from '../model/commands.ts'
import { createProposal, type Proposal } from '../model/session.ts'
import { catalogSummary, isCatalogKind, template } from './templates.ts'
import { FUNCS, parseExpr } from '../model/expr.ts'
import type { Project } from '../model/types.ts'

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
  const addedPorts = new Map<string, { ports: string[]; params: string[]; dirs: Record<string, 'in' | 'out'> }>()
  const node = (ref: unknown): string | null => {
    if (typeof ref !== 'string' || !NODE_REF.test(ref)) { problems.push(`노드 이름이 이상해요: ${JSON.stringify(ref)}`); return null }
    if (ref.startsWith('$')) { const id = alias.get(ref); if (!id) problems.push(`${ref}: 앞에서 더하지 않은 별명`); return id ?? null }
    // real-app 2026-11-07(사용자 PC, qwen3:4b-instruct 실제 호출): 모델이 이 답에서 더한 노드를 "$" 없이 별명 그대로 불렀음 → 3번 다 거절.
    // 이 답 안에서 앞서 선언한 별명과 정확히 같으면 그 노드로(지어낸 ID를 받는 것이 아님 — 있는 노드와 이름이 겹치면 있는 노드가 이김)
    if (!Object.hasOwn(doc.composition.nodes, ref) && alias.has(`$${ref}`)) return alias.get(`$${ref}`)!
    if (!Object.hasOwn(doc.composition.nodes, ref)) { problems.push(`없는 노드: ${ref}${alias.size ? ` (이 답에서 더한 노드는 ${[...alias.keys()].join(', ')}처럼 $를 붙여 부르세요)` : ''}`); return null }
    return ref
  }
  const portsOf = (id: string) => addedPorts.get(id) ?? { ports: doc.composition.nodes[id]?.ports.map((p) => p.id) ?? [], params: doc.composition.nodes[id]?.params.map((p) => p.id) ?? [], dirs: Object.fromEntries(doc.composition.nodes[id]?.ports.map((p) => [p.id, p.direction]) ?? []) as Record<string, 'in' | 'out'> }
  // real-app 2026-11-07(로컬 qwen3 실제 답): 출력 포트(energy)를 to에 써서 명령 검사에서 3번 다 거절 — 방향을 여기서 보고 쓸 수 있는 포트를 알려 줌(고치기 재료)
  const end = (s: unknown, want: 'in' | 'out') => {
    if (typeof s !== 'string' || !s.includes('.')) { problems.push(`"노드.포트" 모양이 아니에요: ${JSON.stringify(s)}`); return null }
    const i = s.lastIndexOf('.'), id = node(s.slice(0, i)), port = s.slice(i + 1)
    if (!id) return null
    const pp = portsOf(id), ok = pp.ports.filter((x) => pp.dirs[x] === want)
    if (!pp.ports.includes(port)) { problems.push(`${s.slice(0, i)}에 ${port} 포트가 없어요 (${want === 'in' ? '입력' : '출력'} 포트: ${ok.join(', ') || '없음'})`); return null }
    if (pp.dirs[port] !== want) { problems.push(`${s.slice(0, i)}.${port}는 ${want === 'in' ? '출력' : '입력'} 포트라 ${want === 'in' ? '"to"' : '"from"'}에 못 써요 (${want === 'in' ? '입력' : '출력'} 포트: ${ok.join(', ') || '없음'})`); return null }
    return { nodeId: id, portId: port }
  }
  /** PD-02: AI가 쓴 계산 법칙 — 식 노드에만, 해석 안 되면 어디가 틀렸는지 그대로 돌려줌(고치기 반복의 재료). 명령(node.code.set)이 다시 검사한다 */
  const codeStep = (ref: unknown, source: unknown, k: number) => {
    const id = node(ref); if (!id) return
    const target = doc.composition.nodes[id], added = addedPorts.has(id)
    const isExpr = added ? ops.some((o) => o.type === 'node.add' && o.args.node.id === id && o.args.node.code?.lang === 'expr') : target?.code?.lang === 'expr'
    if (!isExpr) { problems.push(`${k + 1}번째: ${String(ref)}는 식 노드가 아니라 code를 쓸 수 없어요(식 노드는 "add": "expr")`); return }
    if (typeof source !== 'string' || !source.trim()) { problems.push(`${k + 1}번째: code.source가 비었어요`); return }
    const r = parseExpr(source)
    if (!r.ok) { problems.push(`${k + 1}번째 식 "${source.slice(0, 80)}" ${r.at}번째 글자: ${r.error}`); return }
    ops.push({ type: 'node.code.set', args: { nodeId: id, source } })
  }
  let y = 0
  for (const [k, step] of answer.steps.entries()) {
    if (!isObj(step)) { problems.push(`${k + 1}번째 단계가 객체가 아니에요`); continue }
    const keys = Object.keys(step)
    if ('add' in step) {
      if (!isCatalogKind(step.add)) { problems.push(`${k + 1}번째: 노드 목록에 없는 종류 ${JSON.stringify(step.add)}(지원 안 함)`); continue }
      if (typeof step.as !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(step.as) || alias.has(`$${step.as}`)) { problems.push(`${k + 1}번째: 별명(as)이 없거나 겹쳐요`); continue }
      const n = template(step.add), id = makeId()
      n.id = id; alias.set(`$${step.as}`, id); addedPorts.set(id, { ports: n.ports.map((p) => p.id), params: n.params.map((p) => p.id), dirs: Object.fromEntries(n.ports.map((p) => [p.id, p.direction])) })
      // AI가 붙인 이름(사람이 구조에서 알아보게). 이름은 의미 없는 글 — 길이만 제한, 사람은 언제든 바꿈(node.rename)
      if ('label' in step) { if (typeof step.label === 'string' && step.label.trim() && step.label.length <= 60) n.label = step.label.trim(); else problems.push(`${k + 1}번째: label은 1~60자 글이어야 해요`) }
      ops.push({ type: 'node.add', args: { node: n, position: { x: 60, y: 900 + 140 * y++ } } })
      if ('code' in step) codeStep(`$${step.as}`, step.code, k)
    } else if ('code' in step && isObj(step.code)) {
      codeStep(step.code.node, step.code.source, k)
    } else if ('connect' in step && isObj(step.connect)) {
      const from = end(step.connect.from, 'out'), to = end(step.connect.to, 'in')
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
  return { ok: true, proposal: made.proposal, ops, blockedEdges: blocked, summary: `노드 ${n('node.add')}개 더함 · 연결 ${n('edge.connect')}개 · 값 ${n('param.set')}개 · 끊기 ${n('edge.disconnect')}개${n('node.code.set') ? ` · 새로 쓴 계산 법칙(식) ${n('node.code.set')}개` : ''}${blocked ? ` · 실행 판정에서 막힌 연결 ${blocked}개(작품에는 남음)` : ''}` }
}

/** 식 언어 설명(AI·사람 공통 — model/expr.ts의 실제 목록에서 만듦, 손으로 쓴 목록 아님) */
export const EXPR_LANGUAGE = {
  variables: { x: '들어온 값(in 포트, 여러 연결이면 더함)', t: '결과 시계(초)', pi: 'π', prev: '이 노드의 바로 앞 출력(상태 — 처음 0)', px: '바로 앞 입력(상태 — 처음 0)', dt: '한 바퀴 시간(초) — 식 소리(expr-voice)에서는 1/샘플률' },
  statements: '앞에 `이름 = 식;` 줄을 여러 개(최대 8개 이름) 쓰고 마지막에 내보낼 식 — 이름은 다음 바퀴까지 남는 상태(그 줄 앞에서 읽으면 앞 바퀴 값, 처음 0). 예: `ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)`',
  voices: '"expr-voice" 노드는 이 식을 소리 샘플마다(1초에 수만 번) 계산해 실제 소리 파형으로 낸다(−1..1로 잘림, Level 곱함, x = in 포트). 결과(Result)의 audio 입력에 이어야 들린다',
  functions: Object.fromEntries(Object.entries(FUNCS).map(([k, v]) => [k, v[0]])),
  operators: '+ - * / % ^ < > <= >= == != && || ! ?:',
  notes: '자바스크립트 아님 · 반복 없음 · 할당은 줄 머리 상태 이름만 · 2000자 · NaN/∞는 0으로 내고 표시 · prev/px를 쓰면 결과 바퀴마다 이어 계산(상태 있는 새 법칙)',
}
/** AI에게 보여 줄 그래프(지금 노드·포트·값·식·연결 + 더할 수 있는 종류 + 식 언어). 외부 프로그램 연결 노드는 뺌(그쪽은 잇기 제안이 따로). 앱 화면·CLI 공통 */
export function describeGraph(p: Project) {
  const c = p.composition, skip = new Set(['external', 'mapping'])
  const ids = c.nodeOrder.filter((id) => !skip.has(c.nodes[id]?.kind ?? ''))
  return {
    nodes: ids.map((id) => { const n = c.nodes[id]!; return { id, label: n.label, kind: n.kind, ports: n.ports.map((x) => ({ id: x.id, direction: x.direction, domain: x.domain, ...(x.unit ? { unit: x.unit } : {}) })), params: n.params.map((x) => ({ id: x.id, min: x.min, max: x.max, value: x.base })), ...(n.code ? { code: n.code.source } : {}), ...(isRecordingNode(n) ? { recording: recordingFacts(n.material) } : {}), ...(isLiveInput(n) ? { liveInput: `Live ${n.external.label} — 바깥 입력(지금 값, 관찰·다시 돌리기에서는 0)` } : {}), ...(isGrooveNode(n) ? { rhythm: grooveFactText(grooveFacts(n.material, n.params.find((x) => x.id === 'grid')?.base ?? 4), n.params.find((x) => x.id === 'grid')?.base ?? 4) } : {}) } }),
    edges: c.edgeOrder.map((id) => c.edges[id]).filter((e) => !!e && ids.includes(e.source.nodeId) && ids.includes(e.target.nodeId)).map((e) => ({ id: e!.id, from: `${e!.source.nodeId}.${e!.source.portId}`, to: `${e!.target.nodeId}.${e!.target.portId}` })),
    kinds: catalogSummary().map((k) => ({ kind: k.kind, label: k.label, ports: k.ports, params: k.params.map((x) => x.id) })),
    exprLanguage: EXPR_LANGUAGE,
  }
}

export interface Attempt { n: number; answer: string; problems: string[]; observations?: string[] }
/** 제한된 고치기 반복(CW-704). ask(feedback) = AI 한 번 부르기. 최대 tries번(기본 2 = 처음 + 고치기 1). 판정은 planFromAI만 */
/**
 * PD-02 observe → validate → revise: 구조 검사를 통과한 제안을 **실제로 돌려 본** 관찰(loop/ai-observe.ts). problems가 있으면 그 문제를 AI에게 다시 줌.
 * 판정은 기술 사실만(결과에 닿는가·숫자가 깨지는가·아무것도 안 바뀌는가) — 보기 좋은가·취향 점수는 쓰지 않는다.
 */
export type Observe = (proposal: Extract<PlanOutcome, { ok: true }>) => { facts: string[]; problems: string[] }
export async function planWithRepair(ask: (feedback: string | null) => Promise<string>, base: CommandState, tries = 2, makeId?: () => string, observe?: Observe, explainError: (e: unknown) => string = (e) => `AI 부르기 실패: ${e instanceof Error ? e.message : String(e)}`): Promise<{ outcome: PlanOutcome; attempts: Attempt[]; calls: number }> {
  const attempts: Attempt[] = []
  let feedback: string | null = null, outcome: PlanOutcome = { ok: false, problems: ['시도 안 함'] }
  for (let n = 1; n <= Math.max(1, Math.min(5, tries)); n++) {
    let answer = ''
    try { answer = await ask(feedback) } catch (e) { outcome = { ok: false, problems: [explainError(e)] }; attempts.push({ n, answer: '', problems: outcome.problems }); break }
    outcome = planFromAI(answer, base, makeId)
    const seen = outcome.ok && observe ? observe(outcome) : null
    attempts.push({ n, answer, problems: outcome.ok ? (seen?.problems ?? []) : outcome.problems, ...(seen ? { observations: seen.facts } : {}) })
    if (outcome.ok && !seen?.problems.length) break
    if (outcome.ok && seen && n === Math.max(1, Math.min(5, tries))) break // 마지막 시도: 구조는 되지만 관찰 문제가 남음 — 제안은 주되 문제를 함께 보여 줌(attempts)
    feedback = outcome.ok ? `앞 답을 실제로 돌려 본 결과의 문제: ${seen!.problems.join(' / ')} (관찰: ${seen!.facts.slice(0, 6).join(' / ')}) — 같은 모양으로 고쳐 주세요` : `앞 답의 문제: ${outcome.problems.join(' / ')} — 같은 모양으로 고쳐 주세요`
  }
  return { outcome, attempts, calls: attempts.length }
}
