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
import { FUNCS, MAX_DELAYS, MAX_DELAY_SECONDS, MAX_NAMES, parseExpr, MAX_LOOP_N, MAX_LOOP_WORK } from '../model/expr.ts'
import { PICTURE_NO_STATE } from '../model/expr-glsl.ts'
import { pictureProblem } from './expr-picture.ts'
import type { Project } from '../model/types.ts'

/**
 * PK-12 2단계: **구조화된 실패**. 문제 글(problems)은 그대로 두고(사람·옛 호출부), 같은 순서로 코드·위치·고칠 힌트를 단다 —
 * 고치기 반복이 AI에게 "무엇이 왜 틀렸고 무엇을 쓸 수 있는지"를 정확히 돌려주고, 화면·기록이 실패 종류를 셀 수 있게.
 * 코드는 기술 사실만(취향·점수 없음 — Issue #40).
 */
export type FailureCode =
  | 'not-json' | 'bad-shape' | 'too-many-steps' | 'unsupported-step' | 'unknown-kind' | 'bad-alias' | 'bad-label'
  | 'hallucinated-node' | 'hallucinated-port' | 'wrong-port-direction' | 'not-offered' | 'unauthorized-output'
  | 'invalid-expr' | 'not-expr-node' | 'bad-value' | 'hallucinated-edge' | 'command-rejected'
  // 돌려 본 관찰(ai-observe·evidence-observer)
  | 'disconnected-output' | 'all-zero' | 'numbers-broke' | 'contract' | 'observation'
  // AI-INTENT-01 첫 짓기: 시연용 노드 · 요청 대응표 없음·안 맞음(ai-intent)
  | 'mock-node' | 'intent-missing' | 'intent-unmet'
  // AI-XBUILD-MUST-01 첫 짓기: 요청이 부른 이어진 앱의 짓기 단계가 없음(ai-xbuild-must)
  | 'app-step-missing'
  // CW-704: AI가 쓴 식 그림·식 소리를 앱이 만들어 본 결과(ai-code-observe)
  | 'shader-compile' | 'dsp-compile' | 'dsp-clip' | 'picture-flat'
  // 모델 부르기(자동 재시도 없음 — AGENTS "자동 재시도 금지")
  | 'model-unavailable' | 'model-timeout' | 'model-busy' | 'model-error'
export interface Failure {
  code: FailureCode
  text: string
  /** 답의 몇 번째 단계·노드·포트(있으면) */
  at?: { step?: number; node?: string; port?: string }
  /** 고칠 힌트(쓸 수 있는 포트·비슷한 이름 등 — 함수·포트 단위) */
  fix?: string
}
/** AI가 "이 도구에는 그 능력이 없다"고 제안한 것 — 실행하지 않고 사람에게 보임(PK-12 tool capability proposal) */
export interface CapabilityProposal { need: string; why: string; engine?: string }
/** AI가 정직하게 "이 요청은 이렇게는 못 한다"고 답한 것(잘못된 높은 수준 지시 — 지어내 맞추지 않음) */
export interface Declined { reasons: string[]; capabilities: CapabilityProposal[] }
export type PlanOutcome =
  | { ok: true; proposal: Proposal; ops: Op[]; summary: string; blockedEdges: number; capabilities?: CapabilityProposal[]; reasons?: string[] }
  | { ok: false; problems: string[]; failures?: Failure[]; declined?: Declined }
const failed = (failures: Failure[], declined?: Declined): Extract<PlanOutcome, { ok: false }> => ({ ok: false, problems: failures.map((f) => f.text), failures, ...(declined ? { declined } : {}) })
/** AI에게 보이지 않는 노드(외부 프로그램 연결·잇기) — AI는 이쪽으로 보내는 길을 새로 만들지 않는다(PK-18 외부 쓰기 거래 전, 사람이 직접) */
const HIDDEN_KINDS = new Set(['external', 'mapping'])
const isHidden = (n: Project['composition']['nodes'][string] | undefined) => !!n && (HIDDEN_KINDS.has(n.kind) || !!n.effects?.includes('external-write'))
/** 비슷한 이름(지어낸 id 고치기 힌트): 앞뒤 일부가 같거나 편집 거리 ≤ 3 */
function nearest(want: string, have: readonly string[], k = 3): string[] {
  const d = (a: string, b: string) => { const m = a.length, n = b.length, row = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { let prev = row[0]!; row[0] = i; for (let j = 1; j <= n; j++) { const t = row[j]!; row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t } } return row[n]! }
  const w = want.toLowerCase()
  return have.map((h) => ({ h, s: h.toLowerCase().includes(w) || w.includes(h.toLowerCase()) ? 0 : d(w, h.toLowerCase()) })).filter((x) => x.s <= 3).sort((a, b) => a.s - b.s).slice(0, k).map((x) => x.h)
}

/** AI-DEEP-01(사용자 11-20 23:03 "존나 높은 퀄리티"): 한 답의 단계 상한 24 → 64 — 깊게 지은 작품이 24단계에 잘리지 않게(데스크톱 PLAN_SCHEMA와 같은 수) */
export const MAX_STEPS = 64

const NODE_REF = /^(\$[A-Za-z0-9_-]{1,32}|[A-Za-z0-9_-]{1,128})$/
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export function planFromAI(raw: string, base: CommandState, makeId: () => string = () => crypto.randomUUID()): PlanOutcome {
  let answer: unknown
  try { answer = JSON.parse(raw) } catch { return failed([{ code: 'not-json', text: '답이 JSON이 아니에요' }]) }
  if (!isObj(answer) || !Array.isArray(answer.steps)) return failed([{ code: 'bad-shape', text: '{"steps": [...]} 모양이 아니에요' }])
  if (answer.steps.length === 0) return failed([{ code: 'bad-shape', text: '단계가 없어요' }])
  if (answer.steps.length > MAX_STEPS) return failed([{ code: 'too-many-steps', text: `단계가 ${MAX_STEPS}개보다 많아요(한 번에 작게)` }])
  const doc = base.document, alias = new Map<string, string>(), failures: Failure[] = [], ops: Op[] = []
  const fail = (code: FailureCode, text: string, at?: Failure['at'], fix?: string) => { failures.push({ code, text, ...(at ? { at } : {}), ...(fix ? { fix } : {}) }) }
  const offered = doc.composition.nodeOrder.filter((id) => !isHidden(doc.composition.nodes[id]))
  const capabilities: CapabilityProposal[] = [], reasons: string[] = []
  const addedPorts = new Map<string, { ports: string[]; params: string[]; dirs: Record<string, 'in' | 'out'>; domains: Record<string, string> }>()
  /** use: 'read'(from) · 'write'(to·set·code) — 보이지 않는 노드에 쓰기 = 허락 안 된 출력 */
  const node = (ref: unknown, use: 'read' | 'write' = 'write', k?: number): string | null => {
    if (typeof ref !== 'string' || !NODE_REF.test(ref)) { fail('hallucinated-node', `노드 이름이 이상해요: ${JSON.stringify(ref)}`, { ...(k !== undefined ? { step: k + 1 } : {}) }); return null }
    if (ref.startsWith('$')) { const id = alias.get(ref); if (!id) fail('bad-alias', `${ref}: 앞에서 더하지 않은 별명`, { step: k !== undefined ? k + 1 : undefined, node: ref }, alias.size ? `이 답에서 더한 별명: ${[...alias.keys()].join(', ')}` : '먼저 {"add": ..., "as": ...}로 더하세요'); return id ?? null }
    // real-app 2026-11-07(사용자 PC, qwen3:4b-instruct 실제 호출): 모델이 이 답에서 더한 노드를 "$" 없이 별명 그대로 불렀음 → 3번 다 거절.
    // 이 답 안에서 앞서 선언한 별명과 정확히 같으면 그 노드로(지어낸 ID를 받는 것이 아님 — 있는 노드와 이름이 겹치면 있는 노드가 이김)
    if (!Object.hasOwn(doc.composition.nodes, ref) && alias.has(`$${ref}`)) return alias.get(`$${ref}`)!
    if (!Object.hasOwn(doc.composition.nodes, ref)) {
      const near = nearest(ref, offered)
      fail('hallucinated-node', `없는 노드: ${ref}${alias.size ? ` (이 답에서 더한 노드는 ${[...alias.keys()].join(', ')}처럼 $를 붙여 부르세요)` : ''}`, { ...(k !== undefined ? { step: k + 1 } : {}), node: ref }, near.length ? `비슷한 있는 노드: ${near.join(', ')}` : `있는 노드는 graph.nodes의 id만(${offered.length}개)`)
      return null
    }
    // PK-12: AI에게 보이지 않은 노드(외부 프로그램 보내기·잇기). 쓰기 = 허락 안 된 출력, 읽기 = 보여 주지 않은 것
    if (isHidden(doc.composition.nodes[ref])) {
      const n = doc.composition.nodes[ref]!
      if (use === 'write') fail('unauthorized-output', `${n.label}(${ref})는 바깥 프로그램으로 보내는 자리예요 — AI는 이쪽 출력을 새로 만들거나 바꿀 수 없어요(외부 쓰기는 사람이, PK-18 거래 뒤)`, { ...(k !== undefined ? { step: k + 1 } : {}), node: ref }, '바깥으로 보내는 능력이 필요하면 {"capability": {"need": ..., "why": ...}} 단계로 제안하세요(실행하지 않고 사람에게 보임)')
      else fail('not-offered', `${n.label}(${ref})는 AI에게 보여 준 노드가 아니에요`, { ...(k !== undefined ? { step: k + 1 } : {}), node: ref }, 'graph.nodes에 있는 노드만 쓰세요')
      return null
    }
    return ref
  }
  const portsOf = (id: string) => addedPorts.get(id) ?? { ports: doc.composition.nodes[id]?.ports.map((p) => p.id) ?? [], params: doc.composition.nodes[id]?.params.map((p) => p.id) ?? [], dirs: Object.fromEntries(doc.composition.nodes[id]?.ports.map((p) => [p.id, p.direction]) ?? []) as Record<string, 'in' | 'out'>, domains: Object.fromEntries(doc.composition.nodes[id]?.ports.map((p) => [p.id, p.domain]) ?? []) as Record<string, string> }
  // real-app 2026-11-07(로컬 qwen3 실제 답): 출력 포트(energy)를 to에 써서 명령 검사에서 3번 다 거절 — 방향을 여기서 보고 쓸 수 있는 포트를 알려 줌(고치기 재료)
  const end = (s: unknown, want: 'in' | 'out', k: number) => {
    if (typeof s !== 'string' || !s.includes('.')) { fail('bad-shape', `"노드.포트" 모양이 아니에요: ${JSON.stringify(s)}`, { step: k + 1 }); return null }
    const i = s.lastIndexOf('.'), id = node(s.slice(0, i), want === 'in' ? 'write' : 'read', k), port = s.slice(i + 1)
    if (!id) return null
    const pp = portsOf(id), ok = pp.ports.filter((x) => pp.dirs[x] === want), list = ok.map((x) => `${x}(${pp.domains[x] ?? '?'})`).join(', ') || '없음'
    if (!pp.ports.includes(port)) { fail('hallucinated-port', `${s.slice(0, i)}에 ${port} 포트가 없어요 (${want === 'in' ? '입력' : '출력'} 포트: ${ok.join(', ') || '없음'})`, { step: k + 1, node: id, port }, `${want === 'in' ? '입력' : '출력'} 포트(도메인): ${list}`); return null }
    if (pp.dirs[port] !== want) { fail('wrong-port-direction', `${s.slice(0, i)}.${port}는 ${want === 'in' ? '출력' : '입력'} 포트라 ${want === 'in' ? '"to"' : '"from"'}에 못 써요 (${want === 'in' ? '입력' : '출력'} 포트: ${ok.join(', ') || '없음'})`, { step: k + 1, node: id, port }, `방향: from = 출력(out), to = 입력(in) · 이 노드의 ${want === 'in' ? '입력' : '출력'} 포트: ${list}`); return null }
    return { nodeId: id, portId: port }
  }
  /** PD-02: AI가 쓴 계산 법칙 — 식 노드에만, 해석 안 되면 어디가 틀렸는지 그대로 돌려줌(고치기 반복의 재료). 명령(node.code.set)이 다시 검사한다 */
  const codeStep = (ref: unknown, source: unknown, k: number) => {
    const id = node(ref, 'write', k); if (!id) return
    const target = doc.composition.nodes[id], added = addedPorts.has(id)
    const isExpr = added ? ops.some((o) => o.type === 'node.add' && o.args.node.id === id && o.args.node.code?.lang === 'expr') : target?.code?.lang === 'expr'
    if (!isExpr) { fail('not-expr-node', `${k + 1}번째: ${String(ref)}는 식 노드가 아니라 code를 쓸 수 없어요(식 노드는 "add": "expr")`, { step: k + 1, node: id }); return }
    if (typeof source !== 'string' || !source.trim()) { fail('invalid-expr', `${k + 1}번째: code.source가 비었어요`, { step: k + 1, node: id }); return }
    const addOp = ops.find((o) => o.type === 'node.add' && o.args.node.id === id), kind = added ? (addOp?.type === 'node.add' ? addOp.args.node.kind : undefined) : target?.kind
    const r = parseExpr(source, { picture: kind === 'visual' })
    if (!r.ok) { fail('invalid-expr', `${k + 1}번째 식 "${source.slice(0, 80)}" ${r.at}번째 글자: ${r.error}`, { step: k + 1, node: id }, `쓸 수 있는 함수: ${Object.keys(FUNCS).join(', ')} · 변수: x, t, pi, prev, px, dt${kind === 'visual' ? ', u(가로 0~1), v(세로 0~1, 위가 0)' : ''}`); return }
    if (kind === 'visual') { const why = pictureProblem(source); if (why) { fail('invalid-expr', `${k + 1}번째 식 그림: ${why}`, { step: k + 1, node: id }); return } } // 그릴 수 없는 식은 AI가 고치게
    ops.push({ type: 'node.code.set', args: { nodeId: id, source } })
  }
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null)
  let y = 0
  for (const [k, step] of answer.steps.entries()) {
    if (!isObj(step)) { fail('bad-shape', `${k + 1}번째 단계가 객체가 아니에요`, { step: k + 1 }); continue }
    const keys = Object.keys(step)
    if ('add' in step) {
      if (!isCatalogKind(step.add)) { fail('unknown-kind', `${k + 1}번째: 노드 목록에 없는 종류 ${JSON.stringify(step.add)}(지원 안 함)`, { step: k + 1 }, `있는 종류: ${catalogSummary().map((c) => c.kind).join(', ')} · 없으면 "expr"로 새 법칙을 쓰거나 {"capability": ...}로 제안`); continue }
      if (typeof step.as !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(step.as) || alias.has(`$${step.as}`)) { fail('bad-alias', `${k + 1}번째: 별명(as)이 없거나 겹쳐요`, { step: k + 1 }); continue }
      const n = template(step.add), id = makeId()
      n.id = id; alias.set(`$${step.as}`, id); addedPorts.set(id, { ports: n.ports.map((p) => p.id), params: n.params.map((p) => p.id), dirs: Object.fromEntries(n.ports.map((p) => [p.id, p.direction])), domains: Object.fromEntries(n.ports.map((p) => [p.id, p.domain])) })
      // AI가 붙인 이름(사람이 구조에서 알아보게). 이름은 의미 없는 글 — 길이만 제한, 사람은 언제든 바꿈(node.rename)
      if ('label' in step) { if (typeof step.label === 'string' && step.label.trim() && step.label.length <= 60) n.label = step.label.trim(); else fail('bad-label', `${k + 1}번째: label은 1~60자 글이어야 해요`, { step: k + 1 }) }
      ops.push({ type: 'node.add', args: { node: n, position: { x: 60, y: 900 + 140 * y++ } } })
      if ('code' in step) codeStep(`$${step.as}`, step.code, k)
    } else if ('code' in step && isObj(step.code)) {
      codeStep(step.code.node, step.code.source, k)
    } else if ('connect' in step && isObj(step.connect)) {
      const from = end(step.connect.from, 'out', k), to = end(step.connect.to, 'in', k)
      if (from && to) ops.push({ type: 'edge.connect', args: { edge: { id: makeId(), source: from, target: to }, ...(step.connect.replace === true ? { replace: true } : {}) } })
    } else if ('set' in step && isObj(step.set)) {
      const id = node(step.set.node, 'write', k), param = step.set.param, value = step.set.value
      if (!id) continue
      const pp = portsOf(id)
      if (typeof param !== 'string' || !pp.params.includes(param)) { fail('hallucinated-port', `${String(step.set.node)}에 ${String(param)} 값이 없어요`, { step: k + 1, node: id }, `이 노드의 값(param): ${pp.params.join(', ') || '없음'}`); continue }
      if (typeof value !== 'number' || !Number.isFinite(value)) { fail('bad-value', `${String(step.set.node)}.${param}: 값이 숫자가 아니에요`, { step: k + 1, node: id }); continue }
      ops.push({ type: 'param.set', args: { nodeId: id, paramId: param, base: value } })
    } else if ('disconnect' in step) {
      if (typeof step.disconnect !== 'string' || !Object.hasOwn(doc.composition.edges, step.disconnect)) { fail('hallucinated-edge', `없는 연결: ${JSON.stringify(step.disconnect)}`, { step: k + 1 }, '끊을 수 있는 연결은 graph.edges의 id'); continue }
      const e = doc.composition.edges[step.disconnect]!
      if (isHidden(doc.composition.nodes[e.target.nodeId]) || isHidden(doc.composition.nodes[e.source.nodeId])) { fail('unauthorized-output', `${step.disconnect}는 바깥 프로그램과 잇는 연결이에요 — AI는 바깥으로 가는 출력을 바꾸지 않아요(사람이 직접)`, { step: k + 1 }); continue }
      ops.push({ type: 'edge.disconnect', args: { edgeId: step.disconnect } })
    } else if ('capability' in step) {
      // PK-12 도구 능력 제안: 실행하지 않음 — 사람에게 "이런 능력이 있으면 이 요청을 할 수 있다"로 보임
      const c = isObj(step.capability) ? step.capability : null, need = c && text(c.need, 300), why = c && text(c.why, 600)
      if (!need || !why) { fail('bad-shape', `${k + 1}번째: capability는 {"need": 글, "why": 글}이어야 해요`, { step: k + 1 }); continue }
      capabilities.push({ need, why, ...(c && typeof c.engine === 'string' && c.engine.length <= 40 ? { engine: c.engine } : {}) })
    } else if ('unable' in step) {
      const why = text(step.unable, 600)
      if (!why) { fail('bad-shape', `${k + 1}번째: unable은 이유 글(1~600자)이어야 해요`, { step: k + 1 }); continue }
      reasons.push(why)
    } else fail('unsupported-step', `${k + 1}번째: 지원 안 하는 단계 ${keys.join(',') || '(빈 것)'}`, { step: k + 1 }, '단계 종류: add · connect · set · disconnect · code · capability · unable')
  }
  if (failures.length) return failed(failures)
  // 바꾸는 단계 없이 능력 제안·못 함 이유만: 정직한 답(고치기로 다시 묻지 않음) — 작품은 그대로
  if (!ops.length) return failed([{ code: 'bad-shape', text: `AI가 바꾸지 않고 답했어요${reasons.length ? ` — 못 하는 이유: ${reasons.join(' / ')}` : ''}${capabilities.length ? ` — 필요한 능력 제안 ${capabilities.length}개` : ''}` }], { reasons, capabilities })
  const tx = { id: `ai-plan-${makeId()}`, label: 'AI 구조 제안', origin: 'ai' as const, ops }
  const dry = executeTransaction(base, tx)
  if (!dry.ok) return failed([{ code: 'command-rejected', text: `명령 검사에서 거절: ${dry.error.message}` }])
  const blocked = dry.execution.ok ? dry.execution.edges.filter((e) => e.status === 'blocked').length : 0
  const made = createProposal(base, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
  if (!made.ok) return failed([{ code: 'command-rejected', text: made.error.message }])
  const n = (t: Op['type']) => ops.filter((o) => o.type === t).length
  return { ok: true, proposal: made.proposal, ops, blockedEdges: blocked, ...(capabilities.length ? { capabilities } : {}), ...(reasons.length ? { reasons } : {}), summary: `노드 ${n('node.add')}개 더함 · 연결 ${n('edge.connect')}개 · 값 ${n('param.set')}개 · 끊기 ${n('edge.disconnect')}개${n('node.code.set') ? ` · 새로 쓴 계산 법칙(식) ${n('node.code.set')}개` : ''}${blocked ? ` · 실행 판정에서 막힌 연결 ${blocked}개(작품에는 남음)` : ''}${capabilities.length ? ` · AI가 제안한 도구 능력 ${capabilities.length}개(실행 안 함)` : ''}` }
}

/** 식 언어 설명(AI·사람 공통 — model/expr.ts의 실제 목록에서 만듦, 손으로 쓴 목록 아님) */
export const EXPR_LANGUAGE = {
  variables: { x: '들어온 값(in 포트, 여러 연결이면 더함)', t: '결과 시계(초)', pi: 'π', prev: '이 노드의 바로 앞 출력(상태 — 처음 0)', px: '바로 앞 입력(상태 — 처음 0)', dt: '한 바퀴 시간(초) — 식 소리(expr-voice)에서는 1/샘플률' },
  statements: `앞에 \`이름 = 식;\` 줄을 여러 개 쓰고 마지막에 내보낼 식 — **상태 이름은 ${MAX_NAMES}개까지**(넘으면 식 오류). 이름은 다음 바퀴까지 남는 상태(그 줄 앞에서 읽으면 앞 바퀴 값, 처음 0). 예: \`ph = (ph + 220 * dt) % 1; sin(2 * pi * ph)\``,
  pictures: `식 그림(kind "visual"이고 식을 가진 노드 — 픽셀마다 따로 계산, u·v = 화면 자리 0..1)에는 **${PICTURE_NO_STATE.join(' · ')}를 못 쓴다**(앞 걸음·기억이 없음 — 쓰면 그림 식 오류). 시간에 따라 바뀌는 그림은 t로, 기억이 필요한 값은 조절·소리 식 노드에서 계산해 x로 넣는다`,
  voices: '"expr-voice" 노드는 이 식을 소리 샘플마다(1초에 수만 번) 계산해 실제 소리 파형으로 낸다(−1..1로 잘림, Level 곱함, x = in 포트). 결과(Result)의 audio 입력에 이어야 들린다',
  functions: Object.fromEntries(Object.entries(FUNCS).map(([k, v]) => [k, v[0]])),
  memory: `delay(값, 초) = 그 값이 그만큼 전에 가졌던 값(아직 없으면 0) — 자리마다 자기 기억, 한 식에 ${MAX_DELAYS}자리 · ${MAX_DELAY_SECONDS}초까지, 가장 짧게 한 바퀴(샘플). 상태 이름과 함께 쓰면 되먹임: 메아리 \`y = x + 0.5 * delay(y, 0.25); y\` · 튕기는 현 \`s = (t < 0.01 ? sin(t * 9000) : 0) + 0.498 * (delay(s, 1 / 110) + delay(s, 1 / 110 + dt)); s\`. 되먹임은 한 바퀴 더 늦다(정확한 길이는 초에서 dt를 뺌). 조절 식에서는 바퀴 수로 센다(초 ÷ dt)`,
  loops: `정해진 횟수 반복(EXPR-LOOP-01): sum(k, 횟수, 식) = k = 0…횟수−1에서 식을 더함 · fold(k, 횟수, a, 시작값, 식) = a를 시작값에서 시작해 횟수만큼 a ← 식(식이 a·k를 읽음). 횟수는 글로 쓴 정수(1~${MAX_LOOP_N}, 식 아님) · 한 번 계산의 반복 합 ${MAX_LOOP_WORK}까지 · 반복 안 delay 안 됨 · 4겹까지. 예) 가산 합성 \`sum(k, 24, sin(2 * pi * 110 * (k + 1) * t) / (k + 1))\` · 반복 지도 \`fold(k, 12, a, x, a * 3.9 * (1 - a))\``,
  operators: '+ - * / % ^ < > <= >= == != && || ! ?:',
  notes: '자바스크립트 아님 · 반복은 정해진 횟수 sum·fold만(기억은 delay로) · 할당은 줄 머리 상태 이름만 · 2000자 · NaN/∞는 0으로 내고 표시 · prev/px를 쓰면 결과 바퀴마다 이어 계산(상태 있는 새 법칙)',
}
/** AI에게 보여 줄 그래프(지금 노드·포트·값·식·연결 + 더할 수 있는 종류 + 식 언어). 외부 프로그램 연결 노드는 뺌(그쪽은 잇기 제안이 따로). 앱 화면·CLI 공통 */
export function describeGraph(p: Project) {
  const c = p.composition
  const ids = c.nodeOrder.filter((id) => !isHidden(c.nodes[id]))
  return {
    nodes: ids.map((id) => { const n = c.nodes[id]!; return { id, label: n.label, kind: n.kind, ports: n.ports.map((x) => ({ id: x.id, direction: x.direction, domain: x.domain, ...(x.unit ? { unit: x.unit } : {}) })), params: n.params.map((x) => ({ id: x.id, min: x.min, max: x.max, value: x.base })), ...(n.code ? { code: n.code.source } : {}), ...(isRecordingNode(n) ? { recording: recordingFacts(n.material) } : {}), ...(isLiveInput(n) ? { liveInput: `Live ${n.external.label} — 바깥 입력(지금 값, 관찰·다시 돌리기에서는 0)` } : {}), ...(isGrooveNode(n) ? { rhythm: grooveFactText(grooveFacts(n.material, n.params.find((x) => x.id === 'grid')?.base ?? 4), n.params.find((x) => x.id === 'grid')?.base ?? 4) } : {}) } }),
    edges: c.edgeOrder.map((id) => c.edges[id]).filter((e) => !!e && ids.includes(e.source.nodeId) && ids.includes(e.target.nodeId)).map((e) => ({ id: e!.id, from: `${e!.source.nodeId}.${e!.source.portId}`, to: `${e!.target.nodeId}.${e!.target.portId}` })),
    kinds: catalogSummary().map((k) => ({ kind: k.kind, label: k.label, ports: k.ports, params: k.params.map((x) => x.id) })),
    exprLanguage: EXPR_LANGUAGE,
    extraSteps: EXTRA_STEPS,
  }
}
/** PK-12: 바꾸지 않는 정직한 단계 두 가지(앱이 실행하지 않고 사람에게 보임). 시스템 프롬프트에도 넣을 것 — requests/PK-12-ai-evidence.md */
export const EXTRA_STEPS = {
  capability: '{"capability": {"need": "<이 도구에 없어서 요청을 못 하는 능력>", "why": "<graph.evidence·노드의 어떤 사실 때문에>", "engine"?: "<td|blender|max|live|app>"}} — 노드 목록·권한에 없는 능력이 필요할 때 지어내지 말고 제안(실행 안 함)',
  unable: '{"unable": "<요청을 이대로는 못 하는 이유 — graph.evidence의 사실로>"} — 요청의 전제가 증거와 다를 때(고른 소리가 무음·그림이 오래됨·없는 물체) 억지로 바꾸지 말고 이유를 말함',
}

export interface Attempt { n: number; answer: string; problems: string[]; failures?: Failure[]; observations?: string[] }
/** 반복이 멈춘 이유(구조화) — 화면·기록·비교 실행기가 같은 말로 */
export type StopReason = 'accepted' | 'accepted-with-problems' | 'declined' | 'retries-exhausted' | 'no-progress' | 'model-unavailable' | 'model-timeout' | 'model-busy' | 'model-error'
export const STOP_TEXT: Record<StopReason, string> = {
  accepted: '제안 통과', 'accepted-with-problems': '구조는 통과 · 돌려 본 문제가 남음(함께 보여 줌)', declined: 'AI가 이대로는 못 한다고 답함(작품 그대로)',
  'retries-exhausted': '정한 횟수만큼 고쳐도 안 됨(작품 그대로)', 'no-progress': '고쳐 달라고 했지만 같은 답·같은 문제가 되풀이돼 멈춤(작품 그대로)',
  'model-unavailable': 'AI를 부를 수 없음(꺼짐·설치 안 됨) — 다시 시도하지 않음', 'model-timeout': 'AI가 시간 안에 답하지 않음 — 자동으로 다시 부르지 않음',
  'model-busy': '다른 AI 요청이 진행 중', 'model-error': 'AI 부르기 실패 — 자동으로 다시 부르지 않음',
}
/** 모델 부르기 실패를 종류로(원래 글은 text에 그대로). 자동 재시도 없음 */
export function classifyModelError(e: unknown): FailureCode {
  const m = e instanceof Error ? e.message : String(e ?? '')
  if (/ECONNREFUSED|Local AI unavailable|실행할 수 없어요|ENOENT|not installed|설치 안 됨/i.test(m)) return 'model-unavailable'
  if (/timed out|답하지 않았어요|ETIMEDOUT/i.test(m)) return 'model-timeout'
  if (/already running/i.test(m)) return 'model-busy'
  return 'model-error'
}
/** 데스크톱이 받는 고치기 글 상한(connections.cjs askLocalAIPlan feedback 4000자) — 넘으면 요청 자체가 거절되던 결함을 막는다 */
export const FEEDBACK_MAX = 3800
/** 고치기 글: 실패(코드·고칠 힌트)를 먼저, 관찰 사실은 남는 자리만큼. 늘 FEEDBACK_MAX 이하 */
export function repairFeedback(kind: 'plan' | 'observed', failures: readonly Failure[], facts: readonly string[] = []): string {
  const head = kind === 'observed' ? '앞 답을 실제로 돌려 본 결과의 문제: ' : '앞 답의 문제: ', tail = ' — 같은 모양으로 고쳐 주세요'
  let out = head, room = FEEDBACK_MAX - head.length - tail.length
  const items = failures.map((f) => `[${f.code}] ${f.text}${f.fix ? ` (힌트: ${f.fix})` : ''}`)
  let shown = 0
  for (const it of items) { const piece = (shown ? ' / ' : '') + it; if (piece.length > room) break; out += piece; room -= piece.length; shown++ }
  if (shown < items.length) { const more = ` / …외 ${items.length - shown}개`; if (more.length <= room) { out += more; room -= more.length } }
  if (facts.length && room > 40) {
    let obs = ' (관찰: ', n = 0
    for (const f of facts.slice(0, 6)) { const piece = (n ? ' / ' : '') + f; if (obs.length + piece.length + 1 > room) break; obs += piece; n++ }
    if (n) out += obs + ')'
  }
  return (out + tail).slice(0, FEEDBACK_MAX)
}
/**
 * 제한된 고치기 반복(CW-704 · PK-12). ask(feedback) = AI 한 번 부르기. 최대 tries번(1..5, 패널 기본 3). 판정은 planFromAI(+관찰)만.
 *  - 모델 부르기 실패(꺼짐·시간 초과·바쁨)는 **다시 부르지 않는다**(AGENTS "자동 재시도 금지") — 멈춘 이유를 구조화해 돌려줌.
 *  - 같은 답이나 같은 문제가 되풀이되면 남은 횟수가 있어도 멈춤(no-progress — 쓸모없는 호출을 쌓지 않음).
 *  - AI가 "못 함"·"능력 제안"만 답하면 정직한 답으로 멈춤(declined — 억지로 바꾸게 다시 묻지 않음).
 */
/**
 * PD-02 observe → validate → revise: 구조 검사를 통과한 제안을 **실제로 돌려 본** 관찰(loop/ai-observe.ts). problems가 있으면 그 문제를 AI에게 다시 줌.
 * 판정은 기술 사실만(결과에 닿는가·숫자가 깨지는가·아무것도 안 바뀌는가) — 보기 좋은가·취향 점수는 쓰지 않는다.
 */
export type Observe = (proposal: Extract<PlanOutcome, { ok: true }>) => { facts: string[]; problems: string[]; failures?: Failure[] }
export interface RepairResult { outcome: PlanOutcome; attempts: Attempt[]; calls: number; stop: StopReason }
export async function planWithRepair(ask: (feedback: string | null) => Promise<string>, base: CommandState, tries = 2, makeId?: () => string, observe?: Observe, explainError: (e: unknown) => string = (e) => `AI 부르기 실패: ${e instanceof Error ? e.message : String(e)}`, parse: (raw: string, base: CommandState, makeId?: () => string) => PlanOutcome = planFromAI): Promise<RepairResult> {
  const attempts: Attempt[] = [], max = Math.max(1, Math.min(5, Math.floor(tries) || 1))
  let feedback: string | null = null, outcome: PlanOutcome = { ok: false, problems: ['시도 안 함'], failures: [] }, stop: StopReason = 'retries-exhausted'
  const sigOf = (fs: readonly Failure[]) => fs.map((f) => `${f.code}|${f.text}`).sort().join('\n')
  for (let n = 1; n <= max; n++) {
    let answer = ''
    try { answer = await ask(feedback) } catch (e) {
      const code = classifyModelError(e), text = explainError(e)
      outcome = failed([{ code, text }]); attempts.push({ n, answer: '', problems: outcome.problems, failures: outcome.failures! }); stop = code as StopReason; break
    }
    outcome = parse(answer, base, makeId) // AI-WORLD-01: 바깥 앱 단계(read·send)를 읽는 판(ai-world planWorld)도 같은 반복
    const seen = outcome.ok && observe ? observe(outcome) : null
    const fails: Failure[] = outcome.ok ? (seen ? (seen.failures ?? seen.problems.map((text) => ({ code: 'observation' as const, text }))) : []) : (outcome.failures ?? outcome.problems.map((text) => ({ code: 'observation' as const, text })))
    attempts.push({ n, answer, problems: outcome.ok ? (seen?.problems ?? []) : outcome.problems, failures: fails, ...(seen ? { observations: seen.facts } : {}) })
    if (!outcome.ok && outcome.declined) { stop = 'declined'; break }
    if (outcome.ok && !fails.length) { stop = 'accepted'; break }
    const prev = attempts[attempts.length - 2]
    if (prev && (prev.answer === answer || (prev.failures && sigOf(prev.failures) === sigOf(fails)))) { stop = outcome.ok ? 'accepted-with-problems' : 'no-progress'; break }
    if (n === max) { stop = outcome.ok ? 'accepted-with-problems' : 'retries-exhausted'; break } // 마지막 시도: 구조는 되지만 관찰 문제가 남음 — 제안은 주되 문제를 함께 보여 줌(attempts)
    feedback = repairFeedback(outcome.ok ? 'observed' : 'plan', fails, seen?.facts ?? [])
  }
  return { outcome, attempts, calls: attempts.length, stop }
}
/** 사람이 읽는 반복 결과(패널·기록 공통): 멈춘 이유 · 시도마다 실패 종류 · 못 한 이유 · 제안한 능력 */
export function repairSummary(r: RepairResult): string[] {
  const out = [`${STOP_TEXT[r.stop]} · AI 부름 ${r.calls}번`]
  for (const a of r.attempts) if (a.failures?.length) {
    const codes = [...new Set(a.failures.map((f) => f.code))]
    out.push(`${a.n}번째: ${codes.join(', ')} — ${a.failures.slice(0, 3).map((f) => f.text).join(' · ')}${a.failures.length > 3 ? ` …외 ${a.failures.length - 3}개` : ''}`)
  }
  const dec = !r.outcome.ok ? r.outcome.declined : undefined, caps = r.outcome.ok ? r.outcome.capabilities ?? [] : dec?.capabilities ?? [], reasons = r.outcome.ok ? r.outcome.reasons ?? [] : dec?.reasons ?? []
  for (const why of reasons) out.push(`AI가 못 한다고 한 이유: ${why}`)
  for (const c of caps) out.push(`AI가 제안한 도구 능력(실행 안 함): ${c.need}${c.engine ? ` [${c.engine}]` : ''} — ${c.why}`)
  return out
}
