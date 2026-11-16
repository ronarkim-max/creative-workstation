/**
 * ① AI가 작품을 짓기 — PC 실측 도구(사용자 2026-11-16 21:59). 사용자 PC의 **Ollama(127.0.0.1:11434)**에 앱과 같은 작업 묶음을 보내고,
 * 앱과 같은 길(desktop/connections.cjs askLocalAIPlan — 같은 프롬프트·스키마·종량제 변수 지우기 · 자동 재시도 없음)과
 * 같은 고치기 반복(planWithRepair + 돌려 본 관찰 + 실행 계약 + 식 그림·식 소리 코드 관찰 + 바깥 세계 검사 planWorld)으로 돌려 JSON을 남긴다.
 *
 *   node tools/ai-real-run.ts --model qwen3:4b-instruct [--tasks a,b] [--world <받은 구조.json>] [--tries 3] [--out <폴더>]
 *
 * - 돈 드는 길 없음: Ollama 모델, 또는 구독 CLI(cli:claude · cli:codex — 사용자 11-16 "클로드 코덱스도 탑재시킨다"; 앱과 같은 runCli, plan 권한·read-only 샌드박스,
 *   PATH에 없으면 CW_CLI_CLAUDE · CW_CLI_CODEX에 절대 경로). 종량제 API 변수는 connections.cjs가 지움(NO-PAID-API-01).
 *   주의: cli:*는 그 구독 서비스로 작업 묶음(지시·작품 그래프)을 보낸다 — 사용자 파일은 보내지 않음.
 * - --world: TD·Blender·Max·Live에서 받은 구조 {td, blender, max, ableton}(각 TdStructure 또는 null). 없으면 바깥 앱 모두 "연결 안 됨"으로 보냄(지어내지 않음).
 * - 판정은 구조 관문(제안이 나왔는가 · 남은 실패 코드 · 몇 번 불렀나 · 시간)뿐. 창작적으로 쓸 만한지는 사람이 본다(Issue #40 — AI 미적 점수 없음).
 * - Node에는 GPU가 없어 셰이더는 앱이 만든 GLSL 글 검사 + CPU 근사 그림까지만(실제 GPU 컴파일은 화면 경로에서).
 * - 쓰기: --out 폴더에 새 파일 하나(있는 파일은 덮지 않음). 작품 원본·외부 프로그램은 건드리지 않음(메모리 안 사본).
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aiCanvasProject } from '../src/loop/templates.ts'
import { createDocumentStore } from '../src/model/history.ts'
import { planWithRepair, type FailureCode } from '../src/loop/ai-plan.ts'
import { buildRequest } from '../src/loop/ai-build.ts'
import { planGroups, firstPassingSignatures } from '../src/loop/ai-invent.ts'
import type { WorldInputs } from '../src/loop/ai-world.ts'

export interface RealTask { id: string; instruction: string }
/** 기본 작업 묶음: 매체 순서를 정하지 않은 문장들(소리·그림·3D·바깥 값이 동등) */
export const TASKS: RealTask[] = [
  { id: 'breath', instruction: '숨 쉬듯 천천히 부풀었다 가라앉는 소리와 그 숨에 맞춰 번지는 빛 무늬를 하나의 작품으로 지어 줘' },
  { id: 'swarm-skin', instruction: '입자 떼가 모일수록 3D 표면이 떨리고 그 떨림이 낮은 소리가 되게 해 줘' },
  { id: 'new-law', instruction: '지금 목록에 없는 새로운 계산 법칙(상태가 있는 식)으로 스스로 변해 가는 그림을 만들어 줘' },
  { id: 'outside', instruction: '이어진 바깥 프로그램 값이 있으면 그것을 입력으로 쓰고, 없으면 앱 안 계산만으로 소리와 그림이 함께 변하는 작품을 지어 줘' },
]
type Ask = (input: { instruction: string; graph: unknown; feedback: string | null }) => Promise<{ model: string; content: string }>
const NONE: WorldInputs = { td: null, blender: null, max: null, ableton: null }

export interface RealReport { id: string; model: string; grade: 'real-ai' | 'fake-answer'; ok: boolean; stop: string; calls: number; repairs: number; ms: number; firstCodes: FailureCode[]; leftCodes: FailureCode[]; groups: number; invented: number; corrected: number; sends: number; reads: number; summary: string; error?: string }

export async function runTask(t: RealTask, model: string, ask: Ask, world: WorldInputs = NONE, tries = 3, grade: RealReport['grade'] = 'real-ai'): Promise<RealReport> {
  const store = createDocumentStore(aiCanvasProject()), base = store.getCommittedState(), req = buildRequest(base, null, world, undefined)
  const t0 = Date.now()
  let n = 0
  try {
    const r = await planWithRepair(async (feedback) => (await ask({ instruction: t.instruction, graph: req.graph, feedback })).content, base, tries, () => `run-${++n}`, req.observe, undefined, req.parse)
    const codes = (i: number) => [...new Set((r.attempts[i]?.failures ?? []).map((f) => f.code))]
    const groups = r.outcome.ok ? planGroups(r.outcome, base, r.calls > 1 ? firstPassingSignatures(r.attempts, base) : null) : []
    const extra = r.outcome.ok ? (r.outcome as { sends?: unknown[]; reads?: number }) : {}
    return { id: t.id, model, grade, ok: r.outcome.ok, stop: r.stop, calls: r.calls, repairs: Math.max(0, r.calls - 1), ms: Date.now() - t0, firstCodes: codes(0), leftCodes: codes(r.attempts.length - 1), groups: groups.length, invented: groups.filter((g) => g.invented).length, corrected: groups.filter((g) => g.corrected).length, sends: extra.sends?.length ?? 0, reads: extra.reads ?? 0, summary: r.outcome.ok ? r.outcome.summary : r.outcome.problems.slice(0, 3).join(' · ') }
  } catch (e) {
    return { id: t.id, model, grade, ok: false, stop: 'error', calls: n, repairs: 0, ms: Date.now() - t0, firstCodes: [], leftCodes: [], groups: 0, invented: 0, corrected: 0, sends: 0, reads: 0, summary: '', error: e instanceof Error ? e.message : String(e) }
  }
}

export function totals(rs: readonly RealReport[]) {
  const done = rs.filter((r) => r.ok)
  return { tasks: rs.length, succeeded: done.length, successRate: rs.length ? done.length / rs.length : 0, repairsTotal: rs.reduce((a, r) => a + r.repairs, 0), fixedByRepair: done.filter((r) => r.repairs > 0).length, msAvg: rs.length ? Math.round(rs.reduce((a, r) => a + r.ms, 0) / rs.length) : 0 }
}

export async function main(argv: string[]) {
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const model = arg('--model')
  if (!model) { console.error('사용법: node tools/ai-real-run.ts --model <Ollama 모델 | cli:claude | cli:codex> [--tasks a,b] [--world 구조.json] [--tries 3] [--out 폴더]'); process.exit(2) }
  const conn = createRequire(import.meta.url)('../../desktop/connections.cjs') as { setLocalModel(x: { model: string }): Promise<{ chosen: string }>; askLocalAIPlan: Ask }
  try { await conn.setLocalModel({ model }) } catch (e) { console.error(`${model}: 고를 수 없음 — ${e instanceof Error ? e.message : String(e)} (Ollama가 켜져 있고 모델이 받아져 있는지 확인)`); process.exit(1) }
  const worldFile = arg('--world'), world: WorldInputs = worldFile ? { ...NONE, ...(JSON.parse(readFileSync(resolve(worldFile), 'utf8')) as Partial<WorldInputs>) } : NONE
  const only = arg('--tasks')?.split(','), tries = Math.max(1, Math.min(5, Number(arg('--tries') ?? 3) || 3))
  const reports: RealReport[] = []
  for (const t of TASKS.filter((x) => !only || only.includes(x.id))) { const r = await runTask(t, model, conn.askLocalAIPlan, world, tries); reports.push(r); console.log(`${t.id}: ${r.ok ? 'OK' : 'NO'} · ${r.stop} · ${r.calls}번 · ${r.ms}ms · 처음 ${r.firstCodes.join('+') || '-'} → 남음 ${r.leftCodes.join('+') || '-'}`) }
  const dir = resolve(arg('--out') ?? fileURLToPath(new URL('../../docs/working/evidence/AI-BUILD/', import.meta.url)))
  mkdirSync(dir, { recursive: true })
  const file = resolve(dir, `real-run-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
  if (existsSync(file)) { console.error(`이미 있는 파일에는 쓰지 않아요: ${file}`); process.exit(2) }
  const sum = totals(reports)
  writeFileSync(file, JSON.stringify({ about: '① AI 짓기 PC 실측 — 관문은 구조만, 창작 판단은 사람', at: new Date().toISOString(), model, route: model.startsWith('cli:') ? `subscription-cli ${model}` : 'local-ollama 127.0.0.1:11434', paidApi: 'none', world: Object.fromEntries(Object.entries(world).map(([k, v]) => [k, v ? `${(v as { ops: unknown[] }).ops.length} ops` : null])), node: process.version, platform: process.platform, totals: sum, reports }, null, 2))
  console.log(`성공 ${sum.succeeded}/${sum.tasks} · 고치기 ${sum.repairsTotal}번 · 평균 ${sum.msAvg}ms\n기록: ${file}`)
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) void main // Windows: URL pathname은 /C:/…라 맞지 않음 → fileURLToPath(process.argv.slice(2))
