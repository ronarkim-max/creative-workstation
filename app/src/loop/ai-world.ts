/**
 * AI-WORLD-01 (사용자 2026-11-16 21:59 "R4 핵심부터" ① AI가 작품을 짓기 · EXTERNAL-BASE-01 "작품을 외부 워크스테이션에 기반으로"):
 * 한 문장 → 다매체 작품 **전체** 구조를 짓는 AI 계획에 외부 앱(TD·Blender·Max·Live)의 **지금 받은 실제 구조**를 넣는다.
 *
 * AI에게 보이는 것(describeWorld): 앱마다 이어졌나 · 읽을 수 있는 실제 값(경로·값·범위) · 보낼 수 있는 자리(경로·값) · 앱 안 실제 계산 종류 · 매체 규칙.
 * AI 답에 더해지는 단계(planWorld — 나머지는 기존 planFromAI가 그대로 검사):
 *   { "read": { "app": "live", "path": "<받은 구조의 경로>", "par": "<값 이름>", "as": "<별명>" } }
 *       → Live 값 입력 노드(external-read · 읽기만). 받은 구조에 없는 경로·값은 거절하고 있는 것을 알려 줌(지어낸 경로 금지).
 *   { "send": { "from": "<노드>.<포트>", "app": "td"|"blender"|"max", "path": "<경로>", "par"?: "<값 이름>", "why": "<글>" } }
 *       → **실행하지 않는** 외부 쓰기 제안(PK-18: 바깥으로 보내는 길은 사람이 승인) — 검토 화면에 따로 보이고 사람이 잇기·값 넣기로 만든다.
 * 규칙(매체 동등): 어떤 매체부터 짓라고 강제하지 않는다 · 이어지지 않은 앱이 필요한 부분은 앱 안 실제 계산(식 그림·식 소리·음악·3D·입자)으로
 * 대신하거나 {"unable"}·{"capability"}로 이유를 말한다 — 가짜 값·MOCK 노드 금지.
 */
import { executeTransaction, type CommandState } from '../model/commands.ts'
import { createProposal } from '../model/session.ts'
import type { Op } from '../model/commands.ts'
import type { TdStructure } from './td-structure.ts'
import { liveInputNode, LIVE_INPUT_PORT } from './live-input.ts'
import { planFromAI, type Failure, type PlanOutcome } from './ai-plan.ts'

export type WorldApp = 'td' | 'blender' | 'max' | 'live'
export const WORLD_APP_NAMES: Record<WorldApp, string> = { td: 'TouchDesigner', blender: 'Blender', max: 'Max', live: 'Ableton Live' }
export interface WorldInputs { td: TdStructure | null; blender: TdStructure | null; max: TdStructure | null; ableton: TdStructure | null }
export interface WorldValue { path: string; par: string; label: string; value: number; range?: [number, number] }
export interface WorldAppView { app: WorldApp; connected: boolean; readable: WorldValue[]; sendTargets: WorldValue[]; note: string }
/** 실행하지 않는 외부 쓰기 제안 — 사람이 승인해 잇기·값 넣기로 만든다 */
export interface SendIntent { app: Exclude<WorldApp, 'live'>; path: string; par?: string; from: string; why: string; known: boolean }

const MAX_LISTED = 24
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const structOf = (i: WorldInputs, app: WorldApp): TdStructure | null => (app === 'live' ? i.ableton : i[app])
const switchy = /device on|activator|on\/off|button|toggle|\bmute|\bsolo|\barm/i, bridgeLike = /producer.?pal|cw.?bridge|creative.?workstation|ableton.?mcp/i

/** 받은 구조에서 숫자 값(상수만 — 식·바인드로 묶인 값은 그 앱이 계산하므로 보내는 자리에서 뺌) */
function values(s: TdStructure, forSend: boolean, cap = MAX_LISTED): WorldValue[] {
  const out: WorldValue[] = []
  for (const o of s.ops) {
    if (bridgeLike.test(o.name)) continue
    for (const p of o.pars) {
      if (!num(p.value) || switchy.test(`${p.name} ${p.label}`)) continue
      if (forSend && p.mode !== 'constant') continue
      out.push({ path: o.path, par: p.name, label: `${o.name} · ${p.label}`.slice(0, 80), value: p.value, ...(p.range ? { range: p.range } : {}) })
      if (out.length >= cap) return out
    }
  }
  return out
}

/** AI에게 보여 줄 바깥 세계(받은 실제 구조에서만 — 지어내지 않음) */
export function describeWorld(i: WorldInputs): { apps: WorldAppView[]; rules: string[]; steps: Record<string, string> } {
  const apps: WorldAppView[] = (['td', 'blender', 'max', 'live'] as const).map((app) => {
    const s = structOf(i, app)
    if (!s) return { app, connected: false, readable: [], sendTargets: [], note: `${WORLD_APP_NAMES[app]} 구조를 아직 받지 못함(꺼짐·연결 안 됨) — 이 앱의 값은 쓸 수 없음` }
    const readable = app === 'live' ? values(s, false) : [], sendTargets = app === 'live' ? [] : values(s, true)
    // WORLD-CUT-SAYS(11-18 실측): 값은 앞에서 MAX_LISTED개만 실림 — 잘렸으면 잘렸다고 적는다(AI가 "전부 읽었다"고 여기지 않게 · 없는 값은 unknown)
    const shown = readable.length + sendTargets.length, all = values(s, app !== 'live', Infinity).length
    const cut = all > shown ? ` · 값 ${all}개 중 앞 ${shown}개만 이 목록에 있음(나머지 ${all - shown}개는 실리지 않음 — 모르는 값은 지어내지 말 것)` : ''
    return { app, connected: true, readable, sendTargets, note: `${WORLD_APP_NAMES[app]} 실제 구조 ${s.ops.length}단계 받음${app === 'live' ? ' · 값은 read 단계로 작품 입력이 됨(읽기만)' : ' · 보내기는 send 단계로 제안만(사람이 승인)'}${cut}` }
  })
  return {
    apps,
    rules: [
      '매체 순서를 정하지 마세요 — 소리·그림·3D·빛 중 무엇부터든, 서로가 서로를 움직여도 됨',
      '이어진 앱(connected: true)의 실제 값·자리는 위 목록의 path·par만 쓰세요(지어낸 경로는 거절됨)',
      '이어지지 않은 앱이 필요한 부분은 앱 안 실제 계산 노드(expr 식·visual 식 그림·expr-voice 식 소리·sim 입자·form3d 3D)로 대신하거나 {"unable": 이유}로 말하세요 — 가짜 값·MOCK 금지',
      '작품의 결과는 Result 노드의 audio·image 입력에 닿아야 들리고 보임',
    ],
    steps: {
      read: '{"read": {"app": "live", "path": "<apps[live].readable의 path>", "par": "<그 par>", "as": "<별명>"}} — Live 값을 작품 입력으로(출력 포트 "value", 0..1)',
      send: '{"send": {"from": "<노드>.<출력 포트>", "app": "td|blender|max", "path": "<sendTargets의 path>", "par": "<그 par>", "why": "<왜>"}} — 바깥으로 보내기 제안(앱이 실행하지 않음, 사람이 승인)',
    },
  }
}

type PlanOk = Extract<PlanOutcome, { ok: true }>
export type WorldOutcome = (PlanOk & { sends: SendIntent[]; reads: number }) | Extract<PlanOutcome, { ok: false }>

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * read·send 단계를 처리하고 나머지는 planFromAI가 그대로 검사. read 노드는 이 답의 별명($as)으로 다른 단계에서 부를 수 있다.
 * 전부 한 트랜잭션(origin 'ai', 실행 취소 한 칸) — read 노드를 먼저 더한 판에서 나머지를 검사한 뒤, 원래 판 기준으로 제안을 다시 만든다.
 */
export function planWorld(raw: string, base: CommandState, world: WorldInputs, makeId: () => string = () => crypto.randomUUID()): WorldOutcome {
  let answer: unknown
  try { answer = JSON.parse(raw) } catch { return planFromAI(raw, base, makeId) as WorldOutcome }
  if (!isObj(answer) || !Array.isArray(answer.steps)) return planFromAI(raw, base, makeId) as WorldOutcome
  const failures: Failure[] = [], readOps: Op[] = [], sends: SendIntent[] = [], alias = new Map<string, string>()
  const rest: unknown[] = [], sendRaw: { k: number; s: Record<string, unknown> }[] = []
  for (const [k, step] of answer.steps.entries()) {
    if (isObj(step) && isObj(step.read)) {
      const r = step.read, app = r.app, s = world.ableton
      if (app !== 'live') { failures.push({ code: 'unsupported-step', text: `${k + 1}번째: read는 지금 Live 값만 돼요(${String(app)})`, at: { step: k + 1 }, fix: 'TD·Blender·Max 값을 작품에 쓰려면 그 앱이 보내는 채널을 사람이 잇기로 만들어야 해요 — {"capability"}로 제안' }); continue }
      if (!s) { failures.push({ code: 'not-offered', text: `${k + 1}번째: Live 구조를 받지 못해서(연결 안 됨) 값을 읽을 수 없어요`, at: { step: k + 1 }, fix: '앱 안 실제 계산으로 대신하거나 {"unable": 이유}' }); continue }
      const op = s.ops.find((o) => o.path === r.path), par = op?.pars.find((p) => p.name === r.par)
      if (!op || !par || !num(par.value)) { const near = values(s, false).slice(0, 6).map((v) => `${v.path}·${v.par}`).join(', '); failures.push({ code: 'hallucinated-node', text: `${k + 1}번째: Live 구조에 ${String(r.path)}·${String(r.par)} 숫자 값이 없어요`, at: { step: k + 1 }, fix: `있는 값: ${near || '없음'}` }); continue }
      if (typeof r.as !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(r.as) || alias.has(`$${r.as}`)) { failures.push({ code: 'bad-alias', text: `${k + 1}번째: read의 별명(as)이 없거나 겹쳐요`, at: { step: k + 1 } }); continue }
      const id = makeId(), lo = par.range?.[0] ?? 0, hi = par.range?.[1] ?? 1
      alias.set(`$${r.as}`, id)
      readOps.push({ type: 'node.add', args: { node: liveInputNode(id, { path: op.path, par: par.name, label: `${op.name} · ${par.label}` }, lo, hi), position: { x: -260, y: 200 + 140 * readOps.length } } })
    } else if (isObj(step) && isObj(step.send)) sendRaw.push({ k, s: step.send })
    else rest.push(step)
  }
  // send: 받은 구조의 실제 자리인지만 확인(실행 안 함). from은 나머지 검사 뒤 별명을 풀어 사람이 읽을 이름으로
  for (const { k, s } of sendRaw) {
    const app = s.app
    if (app !== 'td' && app !== 'blender' && app !== 'max') { failures.push({ code: 'unsupported-step', text: `${k + 1}번째: send는 td·blender·max만(Live는 read)`, at: { step: k + 1 } }); continue }
    const st = world[app], why = typeof s.why === 'string' ? s.why.trim().slice(0, 300) : ''
    if (typeof s.from !== 'string' || !s.from.includes('.') || typeof s.path !== 'string') { failures.push({ code: 'bad-shape', text: `${k + 1}번째: send는 {"from": "노드.포트", "app", "path"}`, at: { step: k + 1 } }); continue }
    const known = !!st?.ops.some((o) => o.path === s.path && (typeof s.par !== 'string' || o.pars.some((p) => p.name === s.par)))
    if (!st) { failures.push({ code: 'not-offered', text: `${k + 1}번째: ${WORLD_APP_NAMES[app]}가 이어지지 않아 보낼 곳이 없어요`, at: { step: k + 1 }, fix: '앱 안 실제 계산으로 대신하거나 {"unable": 이유}' }); continue }
    if (!known) { const near = values(st, true).slice(0, 6).map((v) => `${v.path}·${v.par}`).join(', '); failures.push({ code: 'hallucinated-node', text: `${k + 1}번째: ${WORLD_APP_NAMES[app]} 구조에 ${s.path}${typeof s.par === 'string' ? `·${s.par}` : ''}가 없어요`, at: { step: k + 1 }, fix: `보낼 수 있는 자리: ${near || '없음'}` }); continue }
    sends.push({ app, path: s.path, ...(typeof s.par === 'string' ? { par: s.par } : {}), from: s.from, why, known })
  }
  if (failures.length && !rest.length) return { ok: false, problems: failures.map((f) => f.text), failures }
  // read 노드를 먼저 더한 판에서 나머지 단계를 검사 — 별명은 그 노드 id로 바꿔 넣음(planFromAI는 있는 노드로 봄)
  let mid = base
  if (readOps.length) {
    const pre = executeTransaction(base, { id: `ai-world-read-${makeId()}`, label: 'AI 바깥 값 읽기', origin: 'ai', ops: readOps })
    if (!pre.ok) return { ok: false, problems: [`명령 검사에서 거절: ${pre.error.message}`], failures: [{ code: 'command-rejected', text: pre.error.message }] }
    mid = pre.state
  }
  const swap = (v: unknown): unknown => typeof v === 'string' ? v.replace(/\$([A-Za-z0-9_-]{1,32})(?=\.|$)/g, (m) => alias.get(m) ?? m) : Array.isArray(v) ? v.map(swap) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, swap(b)])) : v
  const restSteps = rest.map(swap)
  if (!restSteps.length) {
    if (failures.length) return { ok: false, problems: failures.map((f) => f.text), failures }
    if (!readOps.length) return planFromAI(raw, base, makeId) as WorldOutcome
  }
  const inner = restSteps.length ? planFromAI(JSON.stringify({ ...answer, steps: restSteps }), mid, makeId) : null
  if (inner && !inner.ok) return { ...inner, problems: [...failures.map((f) => f.text), ...inner.problems], failures: [...failures, ...(inner.failures ?? [])] }
  if (failures.length) return { ok: false, problems: failures.map((f) => f.text), failures }
  const ops = [...readOps, ...(inner && inner.ok ? inner.ops : [])]
  const tx = { id: `ai-plan-${makeId()}`, label: 'AI 구조 제안', origin: 'ai' as const, ops }
  const dry = executeTransaction(base, tx)
  if (!dry.ok) return { ok: false, problems: [`명령 검사에서 거절: ${dry.error.message}`], failures: [{ code: 'command-rejected', text: dry.error.message }] }
  const made = createProposal(base, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
  if (!made.ok) return { ok: false, problems: [made.error.message], failures: [{ code: 'command-rejected', text: made.error.message }] }
  const sendText = sends.map((x) => ({ ...x, from: x.from.replace(/^[^.]+/, (id) => [...alias.entries()].find(([, v]) => v === id)?.[0] ?? id) }))
  const summary = `${inner && inner.ok ? inner.summary : '노드 0개 더함'}${readOps.length ? ` · Live 값 읽기 ${readOps.length}개` : ''}${sends.length ? ` · 바깥으로 보내기 제안 ${sends.length}개(실행 안 함 — 사람이 승인)` : ''}`
  return { ok: true, proposal: made.proposal, ops, summary, blockedEdges: inner && inner.ok ? inner.blockedEdges : 0, ...(inner && inner.ok && inner.capabilities ? { capabilities: inner.capabilities } : {}), ...(inner && inner.ok && inner.reasons ? { reasons: inner.reasons } : {}), sends: sendText, reads: readOps.length }
}
export { LIVE_INPUT_PORT }
