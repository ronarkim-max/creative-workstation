/**
 * REF-ATTACH-01(#111) 갈래 C — PC 실제 모델 종단(첨부 근거 → AI 계획 → 앱이 값·식을 넣음 → 검증). **같은 프롬프트, 근거 두 벌(내용만 다름)** 을
 * 앱과 같은 길(buildRequest + withRefs + planWithRepair · desktop/connections.cjs askLocalAIPlan — 자동 재시도 없음 · 종량제 변수 지움)로 돌리고
 * 두 초안에서 근거가 닿은 노드의 값·식·연결이 실제로 다른지 비교해 JSON으로 남긴다.
 *
 *   node tools/ref-real-run-entry.ts --model <Ollama 모델 | cli:claude | cli:codex> [--a refs-a.json] [--b refs-b.json] [--tries 3] [--out <폴더>]
 *
 * - 근거 파일 기본값: docs/working/evidence/REF-ATTACH/refs-{a,b}.json(e2e/ref-plan.spec.ts가 진짜 Chromium·진짜 분석기로 e2e/assets/ref/{a,b}/를 읽어 남긴 것;
 *   다시 만들기: CW_REF_DUMP=../docs/working/evidence/REF-ATTACH npx playwright test e2e/ref-plan.spec.ts). Node에는 영상·그림 해독기가 없어 근거는 파일로 받는다.
 * - 보내는 것: 지시 글 + 작품 그래프 + 근거 요약·숫자(원본 파일·경로는 보내지 않음). cli:*는 그 구독 서비스로 감. 돈 드는 API 없음(NO-PAID-API-01).
 * - 판정은 구조뿐(제안이 나왔나 · 세 지시를 근거로 썼나 · 근거가 닿은 노드 값·식이 두 벌에서 다른가). 창작적으로 쓸 만한지는 사람이 본다(Issue #40).
 * - 쓰기: --out 폴더에 새 파일 하나(있는 파일은 덮지 않음). 작품 원본·외부 프로그램은 건드리지 않음.
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aiCanvasProject } from '../src/loop/templates.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { planWithRepair, type FailureCode } from '../src/loop/ai-plan.ts'
import { buildRequest } from '../src/loop/ai-build.ts'
import { withRefs, type RefOutcome } from '../src/loop/ref-apply.ts'
import { parseDirectives } from '../src/loop/ref-directives.ts'
import { applyProposal } from '../src/model/session.ts'
import type { WorldInputs } from '../src/loop/ai-world.ts'
import type { AnalyzedRef } from '../src/loop/ref-evidence.ts'

export const REF_REAL_PROMPT = '사진의 색감은 입자에, 영상 4~10초의 떨림은 리듬에, Max 패치의 변조 구조는 소리에 써줘'
type Ask = (input: { instruction: string; graph: unknown; feedback: string | null }) => Promise<{ model: string; content: string }>
const NONE: WorldInputs = { td: null, blender: null, max: null, ableton: null }

export interface RefNodeView { label: string; kind: string; evidence: string[]; features: string[]; params: Record<string, number>; code: string | null }
export interface RefDraft { set: string; ok: boolean; stop: string; calls: number; ms: number; leftCodes: FailureCode[]; directives: number; uses: { evidence: string; node: string; param?: string; note: string }[]; usedNodes: RefNodeView[]; edges: string[]; summary: string; error?: string }

/** 한 벌: 같은 프롬프트 + 이 근거 → 실제 모델 계획(고치기 반복 포함) → 앱이 채택 → 근거가 닿은 노드만 뽑음 */
export async function draftWith(set: string, refs: readonly AnalyzedRef[], ask: Ask, prompt = REF_REAL_PROMPT, tries = 3): Promise<RefDraft> {
  const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState()
  const req0 = buildRequest(base, null, NONE, undefined), req = withRefs(req0, prompt, refs)
  const directives = parseDirectives(prompt, refs.map((r) => r.attachment)).length
  const t0 = Date.now()
  let n = 0
  try {
    const r = await planWithRepair(async (feedback) => (await ask({ instruction: prompt, graph: req.graph, feedback })).content, base, tries, () => `${set}-${++n}`, req0.observe, undefined, req.parse)
    const left = [...new Set((r.attempts[r.attempts.length - 1]?.failures ?? []).map((f) => f.code))]
    if (!r.outcome.ok) return { set, ok: false, stop: r.stop, calls: r.calls, ms: Date.now() - t0, leftCodes: left, directives, uses: [], usedNodes: [], edges: [], summary: r.outcome.problems.slice(0, 3).join(' · ') }
    const out = r.outcome as Extract<RefOutcome, { ok: true }>
    applyProposal(store, out.proposal)
    const doc = store.getCommittedState().document, ids = Object.keys(doc.composition.nodes)
    const short = new Map(ids.map((id, i) => [id, `n${i}`])) // 노드 id는 매번 다름 → 순서 이름으로 모양 비교
    const featOf = new Map(refs.flatMap((rf) => rf.status.state === 'ok' || rf.status.state === 'partial' ? rf.status.evidence.map((e) => [e.id, `${rf.attachment.kind}-${rf.attachment.ordinal}:${e.feature}`] as const) : []))
    const evOf = (x: { tags?: readonly string[] }) => (x.tags ?? []).filter((t) => t.startsWith('참고:')).map((t) => t.slice(3).split(' ')[0]!) // 꼬리표 = "참고:<근거 id> <한 줄>"
    const usedNodes = Object.values(doc.composition.nodes).filter((x) => evOf(x).length).map((x) => ({ label: x.label, kind: x.kind, evidence: evOf(x), features: evOf(x).map((e) => featOf.get(e) ?? e), params: Object.fromEntries(x.params.map((p) => [p.id, p.base])), code: x.code?.source ?? null }))
    const edges = Object.values(doc.composition.edges).map((e) => `${short.get(e.source.nodeId)}.${e.source.portId}->${short.get(e.target.nodeId)}.${e.target.portId}`).sort()
    return { set, ok: true, stop: r.stop, calls: r.calls, ms: Date.now() - t0, leftCodes: left, directives, uses: (out.refUses ?? []).map((u) => ({ evidence: u.evidenceId, node: u.nodeId ?? '', ...(u.param ? { param: u.param } : {}), note: u.note })), usedNodes, edges, summary: out.summary }
  } catch (e) {
    return { set, ok: false, stop: 'error', calls: n, ms: Date.now() - t0, leftCodes: [], directives, uses: [], usedNodes: [], edges: [], summary: '', error: e instanceof Error ? e.message : String(e) }
  }
}

/** 두 벌 비교: 같은 근거 자리(feature)에 닿은 노드끼리 값·식이 다른가 · 근거와 상관없는 연결 모양이 같은가(모델이 매번 다르게 지으면 false — 사실대로) */
export function compareDrafts(a: RefDraft, b: RefDraft) {
  const byFeat = (d: RefDraft) => new Map(d.usedNodes.flatMap((x) => x.features.map((f) => [f, x] as const))) // 같은 자리 = 같은 자료(종류·번호)의 같은 특징
  const A = byFeat(a), B = byFeat(b)
  const features = [...new Set([...A.keys(), ...B.keys()])].sort().map((f) => {
    const x = A.get(f), y = B.get(f)
    const changed = !!x && !!y && (x.code !== y.code || Object.keys({ ...x.params, ...y.params }).some((k) => Math.abs((x.params[k] ?? NaN) - (y.params[k] ?? NaN)) > 1e-6 || (x.params[k] === undefined) !== (y.params[k] === undefined)))
    return { feature: f, inA: !!x, inB: !!y, changed, a: x ? { label: x.label, code: x.code, params: x.params } : null, b: y ? { label: y.label, code: y.code, params: y.params } : null }
  })
  return { bothOk: a.ok && b.ok, allDirectivesUsed: a.uses.length >= a.directives && b.uses.length >= b.directives, featuresChanged: features.filter((f) => f.changed).length, features, sameShape: a.edges.join('|') === b.edges.join('|') }
}

export async function main(argv: string[]) {
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const model = arg('--model')
  if (!model) { console.error('사용법: node tools/ref-real-run-entry.ts --model <Ollama 모델 | cli:claude | cli:codex> [--a refs-a.json] [--b refs-b.json] [--tries 3] [--out 폴더]'); process.exit(2) }
  const ev = (k: string) => resolve(arg(k) ?? fileURLToPath(new URL(`../../docs/working/evidence/REF-ATTACH/refs-${k.slice(2)}.json`, import.meta.url)))
  const load = (f: string) => (JSON.parse(readFileSync(f, 'utf8')) as { refs: AnalyzedRef[] }).refs
  const fa = ev('--a'), fb = ev('--b'), ra = load(fa), rb = load(fb)
  const conn = createRequire(import.meta.url)('../../desktop/connections.cjs') as { setLocalModel(x: { model: string }): Promise<{ chosen: string }>; askLocalAIPlan: Ask }
  try { await conn.setLocalModel({ model }) } catch (e) { console.error(`${model}: 고를 수 없음 — ${e instanceof Error ? e.message : String(e)} (Ollama가 켜져 있고 모델이 받아져 있는지, cli:*면 CLI가 PATH에 있는지 확인)`); process.exit(1) }
  const tries = Math.max(1, Math.min(5, Number(arg('--tries') ?? 3) || 3))
  const a = await draftWith('a', ra, conn.askLocalAIPlan, REF_REAL_PROMPT, tries), b = await draftWith('b', rb, conn.askLocalAIPlan, REF_REAL_PROMPT, tries)
  for (const d of [a, b]) console.log(`${d.set}: ${d.ok ? 'OK' : 'NO'} · ${d.stop} · ${d.calls}번 · ${d.ms}ms · 근거 ${d.uses.length}/${d.directives} · 남음 ${d.leftCodes.join('+') || '-'}${d.error ? ` · ${d.error}` : ''}`)
  const cmp = compareDrafts(a, b)
  for (const f of cmp.features) console.log(`  ${f.feature}: ${f.changed ? '달라짐' : f.inA && f.inB ? '같음' : '한쪽만'} · a ${f.a ? f.a.code ?? JSON.stringify(f.a.params) : '-'} | b ${f.b ? f.b.code ?? JSON.stringify(f.b.params) : '-'}`)
  const dir = resolve(arg('--out') ?? fileURLToPath(new URL('../../docs/working/evidence/REF-ATTACH/', import.meta.url)))
  mkdirSync(dir, { recursive: true })
  const file = resolve(dir, `ref-real-run-${model.replace(/[^\w.-]+/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  if (existsSync(file)) { console.error(`이미 있는 파일에는 쓰지 않아요: ${file}`); process.exit(2) }
  writeFileSync(file, JSON.stringify({ about: '#111 첨부 근거 → 실제 AI 계획 PC 실측 — 같은 프롬프트 · 근거 두 벌 · 관문은 구조만', at: new Date().toISOString(), model, route: model.startsWith('cli:') ? `subscription-cli ${model}` : 'local-ollama 127.0.0.1:11434', paidApi: 'none', prompt: REF_REAL_PROMPT, evidenceFiles: { a: fa, b: fb }, node: process.version, platform: process.platform, compare: cmp, drafts: [a, b] }, null, 2))
  console.log(`두 벌 모두 성공 ${cmp.bothOk} · 지시 모두 근거 ${cmp.allDirectivesUsed} · 달라진 근거 자리 ${cmp.featuresChanged}/${cmp.features.length} · 연결 모양 같음 ${cmp.sameShape}\n기록: ${file}`)
}
