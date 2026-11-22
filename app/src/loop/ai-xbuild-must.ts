/**
 * AI-XBUILD-MUST-01 (11-20 00:25 PC 실측 9판: "숨 쉬는 3D 표면의 면적이 Max의 낮은 사인파 소리 높이를 움직이는 작품" → Max 패치·MCP가 이어져
 * 있었는데 답에 {"max"} 짓기 단계가 없고 실행되지 않는 {"send"} 제안 1개만 — 카드 "Max ✓ · 도구 0번", 대응표 "Max 없음").
 * 원인(코드): ① 요청 글에 "Max를 불렀으면 Max 단계를 꼭"이 없었고(짓기 문법은 graph.build 안에 '해도 됨'으로만), ② 바깥 세계 설명은
 * 이어진 Max에 "보내기는 send 단계로 제안만"이라고 알려 send가 더 쉬운 길이었고, ③ 답 검사가 앱 단계가 빠져도 통과시켰다.
 * 고침(사용자 "코드로"): 요청이 부른 앱 중 이어진 앱(required)을 요청 글·graph.build에 반드시로 적고, 빠지면 돌려 봄 문제로 고쳐 묻는다
 * (planWithRepair 같은 상한 · 사유 app-step-missing:<앱> — 마지막 답은 그래도 띄움, 사용자 결정 11-18 21:58).
 * 그리고 첫 짓기에서 Max가 이어져 있으면 Max로 보내기(send)를 승인 대기로 두지 않고 그물 보내기 노드(mesh writeNode)로 작품 명령에 넣는다
 * — 같은 실행 취소 한 칸(노드가 빠지면 보내기도 멈춤) · 쓰는 곳은 앱이 연 다리 패치의 UI 상자 값(cw_max_patch.js가 그 패치 것만 받음).
 * 순수(화면·다리 없음).
 */
import { executeTransaction, type CommandState, type Op } from '../model/commands.ts'
import { createProposal } from '../model/session.ts'
import type { Failure, Observe, PlanOutcome } from './ai-plan.ts'
import type { SendIntent } from './ai-world.ts'
import { APP_FED_TAG, meshFeedGap, writeNode } from './mesh.ts'
import { traceControl } from './control-graph.ts'
import { XAPP_NAMES, type XApp, type XBuild, type XReady } from './ai-xbuild.ts'

/** 요청 글이 부르는 앱(원어·한글 낱말만 — 대응표 ai-intent-outside와 같은 규칙) */
export const APP_WORDS: readonly { key: XApp; short: string; re: RegExp; instead: string }[] = [
  { key: 'max', short: 'Max', re: /(^|[^a-z])max([^a-z]|$)|맥스/i, instead: '소리로' },
  { key: 'td', short: 'TD', re: /touch ?designer|(^|[^a-z])td([^a-z]|$)|터치 ?디자이너/i, instead: '그림으로' },
  { key: 'pd', short: 'Pd', re: /pure ?data|(^|[^a-z])pd([^a-z]|$)|퓨어 ?데이터/i, instead: '소리로' },
  { key: 'blender', short: 'Blender', re: /blender|블렌더/i, instead: '3D로' },
]
export const namedApps = (text: string): XApp[] => APP_WORDS.filter((a) => a.re.test(text)).map((a) => a.key)
/** 요청이 부르고 지금 지을 수 있는 앱 = 답에 그 앱 단계가 꼭 있어야 하는 앱 */
export const requiredApps = (request: string, ready: XReady): XApp[] => namedApps(request).filter((a) => ready[a] ?? true)

/** 요청 글 끝에 붙이는 '꼭'(짧게 — 요청 글 상한 2000자) */
export function mustInstruction(required: readonly XApp[]): string {
  if (!required.length) return ''
  return `- 요청이 ${required.map((a) => XAPP_NAMES[a]).join('·')}를 불렀고 지금 이어져 있어요 — 답 steps에 ${required.map((a) => `{"${a}": …}`).join('·')} 짓기 단계를 꼭 넣으세요(graph.build.steps 모양). {"send"}는 짓기가 아니에요(그 앱 안에 아무것도 만들지 않음).`
}

/** 돌려 봄에 더하는 검사: 꼭 있어야 할 앱 단계가 답에 없으면 고칠 문제(사유 app-step-missing:<앱>) */
export function missingAppFailures(required: readonly XApp[], spec: XBuild | undefined): Failure[] {
  return required.filter((a) => !spec?.[a]).map((a) => ({
    code: 'app-step-missing' as const,
    text: `app-step-missing:${a} — 요청이 ${XAPP_NAMES[a]}를 불렀고 ${XAPP_NAMES[a]}가 이어져 있는데 답에 {"${a}": …} 짓기 단계가 없어요`,
    fix: `graph.build.steps.${a} 모양대로 {"${a}": …} 단계를 steps에 더하세요(앱 안 노드와 이어지게 — listen 신호·area 등). send는 짓기가 아니에요`,
  }))
}
/**
 * builtByMcp: 이번 짓기의 AI 부름이 MCP 도구로 그 앱 안에 실제로 지은 앱(부름 기록의 writes > 0 — 예: Pd MCP가 상자를 만듦) — 그 앱은 짓기 단계가 없어도 됨.
 */
export function withAppCheck(inner: Observe, required: readonly XApp[], builtByMcp: () => ReadonlySet<XApp> = () => new Set()): Observe {
  if (!required.length) return inner
  return (o) => {
    const done = builtByMcp(), seen = inner(o), miss = missingAppFailures(required.filter((a) => !done.has(a)), (o as { xbuild?: XBuild }).xbuild)
    if (!miss.length) return seen
    const base = seen.failures ?? seen.problems.map((text) => ({ code: 'observation' as const, text }))
    return { facts: seen.facts, problems: [...seen.problems, ...miss.map((f) => f.text)], failures: [...base, ...miss] }
  }
}

const fed = <N extends { tags?: string[] }>(n: N): N => ({ ...n, tags: [...(n.tags ?? []), APP_FED_TAG] })
/** 부름 기록의 writes(앱 → 쓴 수)에서 실제로 쓴 앱만 */
export function mcpBuiltApps(writes: unknown): XApp[] {
  if (!writes || typeof writes !== 'object') return []
  return (['blender', 'td', 'max', 'pd'] as const).filter((a) => { const n = (writes as Record<string, unknown>)[a]; return typeof n === 'number' && n > 0 })
}
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export interface SentToMax { path: string; par: string; from: string; nodeId: string }
type Ok = Extract<PlanOutcome, { ok: true }> & { sends?: SendIntent[]; reads?: number }

/**
 * 첫 짓기 + Max가 이어짐: Max로 보내기 제안을 그물 보내기 노드 + 잇기로 바꿔 같은 거래(한 칸)에 넣는다. Max 다리는 UI 상자의 'value'만 받으므로
 * 그 밖의 값은 제안으로 남긴다(이유와 함께). 별명($as)은 답의 add 순서로 푼다(앞의 Live 읽기 노드는 건너뜀). 거래가 거절되는 보내기는 제안으로 남김.
 */
export function runMaxSends(o: Ok, raw: string, base: CommandState, makeId: () => string = () => crypto.randomUUID()): Ok & { sentMax?: SentToMax[]; sendNotes?: string[] } {
  const sends = o.sends ?? [], mine = sends.filter((s) => s.app === 'max')
  if (!mine.length) return o
  let answer: unknown
  try { answer = JSON.parse(raw) } catch { return o }
  const steps = isObj(answer) && Array.isArray(answer.steps) ? answer.steps : []
  const adds = steps.filter((s): s is Record<string, unknown> => isObj(s) && 'add' in s && typeof s.as === 'string')
  const added = o.ops.filter((x) => x.type === 'node.add').map((x) => (x as { args: { node: { id: string } } }).args.node.id).slice(o.reads ?? 0)
  const alias = new Map<string, string>(adds.flatMap((s, i) => (added[i] ? [[`$${s.as as string}`, added[i]!] as [string, string]] : [])))
  let ops: Op[] = [...o.ops]
  const sent: SentToMax[] = [], notes: string[] = [], left: SendIntent[] = sends.filter((s) => s.app !== 'max')
  for (const [i, s] of mine.entries()) {
    const par = s.par ?? 'value', dot = s.from.lastIndexOf('.'), who = s.from.slice(0, dot), port = s.from.slice(dot + 1)
    const nodeId = who.startsWith('$') ? alias.get(who) : who
    if (par !== 'value') { left.push(s); notes.push(`${s.path}·${par}: Max 다리는 UI 상자의 value만 바꿔요 — 제안으로 남김`); continue }
    if (!nodeId || !port) { left.push(s); notes.push(`${s.from}: 보낼 노드를 못 찾았어요 — 제안으로 남김`); continue }
    const wid = `node-aimax-${makeId()}`.slice(0, 64)
    const label = (s.why || s.path).slice(0, 60)
    const more: Op[] = [
      { type: 'node.add', args: { node: fed(writeNode(wid, { program: 'max', path: s.path, par, label }, label)), position: { x: 1500, y: 80 + 120 * i } } },
      { type: 'edge.connect', args: { edge: { id: `edge-aimax-${makeId()}`.slice(0, 64), source: { nodeId, portId: port }, target: { nodeId: wid, portId: 'in' } } } },
    ]
    const dry = executeTransaction(base, { id: 'ai-max-send-dry', label: 'AI 구조 제안', origin: 'ai', ops: [...ops, ...more] })
    if (!dry.ok) { left.push(s); notes.push(`${s.from} → Max ${s.path}: ${dry.error.message.slice(0, 120)} — 제안으로 남김`); continue }
    // AI-MAX-LINK-01: 그물(meshStep)과 같은 규칙 — 앱이 계산할 수 없는 값에 이으면 보내기 노드가 소리 없이 쉬므로 짓지 않고 이유.
    // BLEND-MAX-01(사용자 결정 11-23 ①(가)): 내장 Blender 잰 값 포트(m:<물체>:<값>)는 그물이 사이드카의 지금 값으로 읽으므로 이제 지음(값이 오기 전에는 쉼)
    const tr = traceControl(dry.state.document, wid, 'in'), gap = meshFeedGap(dry.state.document, wid)
    if (!tr.nodes.length || gap) { left.push(s); notes.push(`${s.from} → Max ${s.path}: 앱 계산으로 따라갈 수 없는 값이라 계속 보낼 수 없어요(${gap ?? '이은 값 없음'}) — 제안으로 남김`); continue }
    ops = [...ops, ...more]; sent.push({ path: s.path, par, from: s.from, nodeId: wid })
  }
  if (!sent.length) return { ...o, sendNotes: notes }
  const tx = { id: `ai-plan-${makeId()}`, label: 'AI 구조 제안', origin: 'ai' as const, ops }
  const dry = executeTransaction(base, tx)
  if (!dry.ok) return { ...o, sendNotes: [...notes, dry.error.message] }
  const made = createProposal(base, tx, { readKeys: dry.entry.readKeys, scope: dry.entry.writeKeys })
  if (!made.ok) return { ...o, sendNotes: [...notes, made.error.message] }
  const summary = o.summary.replace(/ · 바깥으로 보내기 제안 \d+개\(실행 안 함 — 사람이 승인\)/, '')
    + ` · Max로 보내기 ${sent.length}개 실행(그물 — 실행 취소 한 칸)${left.length ? ` · 보내기 제안 ${left.length}개(실행 안 함)` : ''}`
  return { ...o, ops, proposal: made.proposal, summary, sends: left, sentMax: sent, ...(notes.length ? { sendNotes: notes } : {}) }
}
