/**
 * 작품 파일 CLI (품질 감사 Q-14): GUI와 **같은 함수**로 작품을 읽고 검사하고 바꾼다. 원래 파일은 절대 덮지 않는다.
 *   node tools/cw.ts check <작품.json>                      — 열기 검사(앱의 "열기"와 같은 parseProject)
 *   node tools/cw.ts plan  <작품.json>                      — 무엇이 실제로 무엇을 움직이는지(구조 화면 표시와 같은 plan)
 *   node tools/cw.ts origin <작품.json>                     — CW-607: 노드마다 규칙(코드·식·매개변수)인지 뜯은 기록의 재생인지 · 옮겨 온 것(꼬리표) · 바퀴마다 계산·결과에 닿음(실행 계약)
 *   node tools/cw.ts apply <작품.json> <바꿀것.json>         — 미리 해 보기(dry run): 쓰지 않고 결과만
 *   node tools/cw.ts apply <작품.json> <바꿀것.json> --out <새.json> — 새 파일로 저장(있는 파일·원래 파일에는 안 씀)
 *   node tools/cw.ts capabilities                          — 할 수 있는 명령·실행자·상한(AI가 먼저 읽기)
 *   node tools/cw.ts describe <작품.json>                    — PD-02: AI가 보는 작품(앱의 AI와 같은 describeGraph) + 지금 실제 출력 관찰(6초 돌려 봄)
 *   node tools/cw.ts propose <작품.json> <AI답.json> [--out <새.json>] — PD-02: AI 답(앱 AI와 같은 {"steps":[...]} 계약)을 검사·적용해 보고
 *                                                            실제로 돌려 본 관찰(결과에 닿나·숫자 깨짐·출력 변화)을 낸다. 문제가 있으면 쓰지 않음
 *   --json 을 붙이면 기계가 읽는 JSON
 * <바꿀것.json> = 앱의 실행 취소 1번 단위(Transaction): { "label": "...", "ops": [ { "type": "param.set", "args": {...} }, ... ] }
 *   앱 안의 명령과 같은 executeTransaction을 거치므로 규칙·오류 코드·원자성(하나라도 틀리면 아무것도 안 바뀜)이 같다.
 * 끝 코드: 0 성공 · 1 작품/명령 문제 · 2 사용법/파일 문제
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { OP_HELP, executeTransaction, type Transaction } from '../src/model/commands.ts'
import { MAX_LINK_ROUTES } from '../src/model/links.ts'
import { MAX_VOICES } from '../src/loop/fm.ts'
import { EXECUTOR_LABEL } from '../src/loop/plan.ts'
import { parseProject, serializeProject } from '../src/model/session.ts'
import { plan, planText } from '../src/loop/plan.ts'
import { catalogSummary } from '../src/loop/templates.ts'
import { EFFECT_KINDS } from '../src/model/types.ts'
import { UNITS } from '../src/model/units.ts'
import { describeGraph, planFromAI } from '../src/loop/ai-plan.ts'
import { observeChange, runOutputs } from '../src/loop/ai-observe.ts'
import { generationProof, generationText } from '../src/loop/generation-proof.ts'

const USAGE = '사용법: node tools/cw.ts check|plan|describe|origin <작품.json> [--json] · apply <작품.json> <바꿀것.json> [--out <새.json>] [--json] · propose <작품.json> <AI답.json> [--out <새.json>] [--json] · capabilities [--json]'
const argv = process.argv.slice(2)
const json = argv.includes('--json')
const outAt = argv.indexOf('--out')
const out = outAt >= 0 ? argv[outAt + 1] : undefined
const pos = argv.filter((a, i) => a !== '--json' && i !== outAt && !(outAt >= 0 && i === outAt + 1))
const [cmd, file, txFile] = pos

const fail = (code: 1 | 2, message: string, extra: object = {}): never => {
  if (json) console.log(JSON.stringify({ ok: false, message, ...extra }))
  else console.error(message)
  process.exit(code)
}
const read = (p: string) => { try { return readFileSync(p, 'utf8') } catch (e) { return fail(2, `파일을 읽을 수 없어요: ${(e as Error).message}`) } }

if (cmd === 'capabilities') {
  const caps = { ops: OP_HELP, executors: EXECUTOR_LABEL, limits: { linkRoutes: MAX_LINK_ROUTES, soundVoices: MAX_VOICES }, transaction: '{ label, ops: [{ type, args }] } — 하나라도 틀리면 아무것도 안 바뀜', safety: '이 CLI는 작품 파일만 다룬다(외부 프로그램에 직접 쓰지 않음), 원래 파일은 덮지 않음',
    // CW-700: 더할 수 있는 노드(화면·AI와 같은 목록) · effect · 단위 · 외부 프로그램은 여기서 모름(있다고 가정하지 않음) · 되돌리기 범위
    nodeKinds: catalogSummary(), effects: EFFECT_KINDS, units: Object.keys(UNITS),
    external: { touchdesigner: 'unknown', blender: 'unknown', max: 'unknown', why: 'CLI는 연결하지 않아 설치·연결 여부를 모름 — 앱 안에서 연결된 것만 쓸 수 있음' },
    undo: '작품 명령은 실행 취소 한 칸(앱). CLI는 새 파일로만 씀. 외부 프로그램·장치로 나간 것(소리·TD·Blender 변경)은 되돌려지지 않을 수 있음' }
  console.log(json ? JSON.stringify(caps, null, 2) : [`명령 ${Object.keys(OP_HELP).length}개:`, ...Object.entries(OP_HELP).map(([k, v]) => `  ${k} ${v.args} — ${v.does}`), `실행자: ${Object.values(EXECUTOR_LABEL).join(' · ')}`, `상한: 잇기 ${MAX_LINK_ROUTES} · 소리 목소리 ${MAX_VOICES}`, `더할 수 있는 노드: ${caps.nodeKinds.map((k) => `${k.kind}(${k.label})`).join(' · ')} (실제로 무엇이 계산하는지는 작품마다 plan이 정함)`, `외부 프로그램: ${caps.external.why}`, caps.transaction, caps.safety, caps.undo].join('\n'))
  process.exit(0)
}
if (!['check', 'plan', 'origin', 'apply', 'describe', 'propose'].includes(cmd ?? '') || !file || ((cmd === 'apply' || cmd === 'propose') && !txFile) || (outAt >= 0 && (!out || (cmd !== 'apply' && cmd !== 'propose')))) fail(2, USAGE)
const parsed = parseProject(read(file!))
if (!parsed.ok) fail(1, `열 수 없는 작품: ${parsed.error.message}`, { error: parsed.error })
const doc = (parsed as Extract<typeof parsed, { ok: true }>).document

if (cmd === 'check') {
  const c = doc.composition
  console.log(json ? JSON.stringify({ ok: true, nodes: c.nodeOrder.length, edges: c.edgeOrder.length }) : `열 수 있는 작품 · 노드 ${c.nodeOrder.length}개 · 연결 ${c.edgeOrder.length}개`)
} else if (cmd === 'describe') {
  // AI가 작품을 보는 것: 구조(앱 AI와 같은 함수) + 지금 실제 출력(6초 돌려 본 범위, 근사)
  const { outputs } = runOutputs(doc, 6)
  const view = { graph: describeGraph(doc), observed: outputs.map((o) => ({ node: o.id, what: o.what, min: Math.min(...o.values), max: Math.max(...o.values) })), observedGrade: 'replayed-approx(6초, 1/30초 간격)' }
  console.log(json ? JSON.stringify(view, null, 2) : [`노드 ${view.graph.nodes.length}개 · 연결 ${view.graph.edges.length}개`, ...view.observed.map((o) => `  ${o.node} ${o.what}: ${o.min.toFixed(3)}~${o.max.toFixed(3)}`)].join('\n'))
} else if (cmd === 'propose') {
  const base = { document: doc, revision: 0 }
  const outcome = planFromAI(read(txFile!), base)
  if (!outcome.ok) fail(1, `AI 답을 쓸 수 없어요(아무것도 바뀌지 않음): ${outcome.problems.join(' / ')}`, { problems: outcome.problems })
  const ok = outcome as Extract<typeof outcome, { ok: true }>
  const applied = executeTransaction(base, ok.proposal.transaction)
  if (!applied.ok) fail(1, `적용해 보기 실패: ${applied.error.message}`)
  const after = (applied as Extract<typeof applied, { ok: true }>).state.document
  const seen = observeChange(doc, after, 6)
  const result = { ok: seen.problems.length === 0, summary: ok.summary, ops: ok.ops.map((o) => o.type), facts: seen.facts, problems: seen.problems, grade: seen.grade, ...(out && !seen.problems.length ? { out } : {}) }
  if (out && !seen.problems.length) {
    if (resolve(out) === resolve(file!)) fail(2, '원래 작품 파일에는 쓰지 않아요 — 다른 이름을 주세요')
    if (existsSync(out)) fail(2, `이미 있는 파일에는 쓰지 않아요: ${out}`)
    writeFileSync(out, serializeProject(after), { flag: 'wx' })
  }
  console.log(json ? JSON.stringify(result, null, 2) : [`AI 답: ${ok.summary}`, '돌려 본 결과(근사):', ...seen.facts.map((f) => `  ${f}`), ...(seen.problems.length ? ['문제(고쳐서 다시):', ...seen.problems.map((p) => `  ${p}`)] : []), out ? (seen.problems.length ? '문제가 있어 쓰지 않음' : `새 파일로 저장: ${out}`) : '미리 해 보기(쓰지 않음)'].join('\n'))
  if (seen.problems.length) process.exit(1)
} else if (cmd === 'origin') {
  const g = generationProof(doc)
  console.log(json ? JSON.stringify(g, null, 2) : generationText(g))
} else if (cmd === 'plan') {
  const p = plan(doc)
  console.log(json ? JSON.stringify(p, null, 2) : planText(p))
} else {
  let raw: unknown
  try { raw = JSON.parse(read(txFile!)) } catch (e) { fail(2, `바꿀 것 파일이 JSON이 아니에요: ${(e as Error).message}`) }
  const t = (raw ?? {}) as Partial<Transaction>
  const tx = { id: typeof t.id === 'string' ? t.id : 'cli', label: typeof t.label === 'string' ? t.label : 'CLI', origin: t.origin ?? 'user', ops: t.ops } as Transaction
  const result = executeTransaction({ document: doc, revision: 0 }, tx)
  if (!result.ok) fail(1, `바꿀 수 없어요(아무것도 바뀌지 않음): ${result.error.code} · ${result.error.message}`, { error: result.error })
  const ok = result as Extract<typeof result, { ok: true }>
  const summary = { ok: true, dryRun: !out, ops: ok.entry.ops.map((o) => o.type), writes: ok.entry.writeKeys, executable: ok.execution.ok ? ok.execution.executable : false, ...(out ? { out } : {}) }
  if (out) {
    if (resolve(out) === resolve(file!)) fail(2, '원래 작품 파일에는 쓰지 않아요 — 다른 이름을 주세요')
    if (existsSync(out)) fail(2, `이미 있는 파일에는 쓰지 않아요: ${out}`)
    writeFileSync(out, serializeProject(ok.state.document), { flag: 'wx' })
  }
  console.log(json ? JSON.stringify(summary) : `${out ? `새 파일로 저장: ${out}` : '미리 해 보기(쓰지 않음)'} · 명령 ${summary.ops.join(', ')} · 바뀌는 곳 ${summary.writes.length}개 · 구조 판정(Mock) ${summary.executable ? '실행 가능' : '실행 불가 있음'}`)
}
