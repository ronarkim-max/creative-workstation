/**
 * PK-12 실제 AI 비교 실행기 — Claude 구독 CLI와 Ollama 모델에 **같은 fixture**(작품·증거 묶음·지시)를 주고, 앱과 같은 고치기 반복
 * (planWithRepair + 돌려 본 관찰 + 실행 계약 + 증거)으로 돌려 결과를 JSON으로 남긴다. 사용자 PC에서 실행(모델·CLI가 그쪽에 있음).
 *
 *   node tools/ai-loop-compare.ts --models cli:claude,qwen3:4b-instruct [--cases metal-sound,silent-clip] [--out <폴더>]
 *   node tools/ai-loop-compare.ts --models qwen3:4b-instruct --variants full,no-hints,no-observe,no-evidence   ← 분리 A/B(스펙 PK-12)
 *   node tools/ai-loop-compare.ts --fake-cli <가짜 실행 파일> --models cli:claude      ← 시험용(등급 loopback-fake — real-ai 아님)
 *
 * 분리 A/B: 작은 모델이 실패할 때 모델 탓으로 뭉뚱그리지 않도록, 도구가 주는 것을 하나씩 뺀다(같은 fixture·같은 모델).
 *   full = 전부 · no-hints = 고치기 글에서 "힌트:"(이을 수 있는 실제 포트 = topological target)만 뺌 ·
 *   no-observe = 돌려 본 출력 관찰(output feedback)·실행 계약·증거 관찰을 뺌(구조 검사만) · no-evidence = 증거 묶음(PCM·그림 장)을 안 보냄.
 *   모델 능력(model capacity)은 같은 변형에서 모델끼리 나란히 본다.
 *
 * 부르는 길은 앱과 같은 desktop/connections.cjs(askLocalAIPlan · 프롬프트·스키마·종량제 API 변수 지우기 NO-PAID-API-01 · 자동 재시도 없음).
 * 판정: 구조 관문(최종 제안에 지어낸 id·허락 안 된 출력·결과에 안 닿음이 남지 않음 · 정해진 횟수 안)과 기록뿐. 쓸 만한 창작 결과인지는 사람이 본다(E5).
 * AI 미적 평가 없음(Issue #40). 쓰기: --out 폴더에 새 파일만(있는 파일은 덮지 않음). 작품 원본·외부 프로그램은 건드리지 않음(모두 메모리 안 사본).
 * 주의: cli:claude·cli:codex는 그 구독 서비스로 fixture(작품 그래프·잰 수치)를 보낸다 — 사용자 파일은 보내지 않음.
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { CommandState } from '../src/model/commands.ts'
import type { Project } from '../src/model/types.ts'
import { firstArtworkProject } from '../src/loop/artwork.ts'
import { describeGraph, planWithRepair, repairSummary, type FailureCode, type RepairResult } from '../src/loop/ai-plan.ts'
import { observerFor } from '../src/loop/ai-observe.ts'
import { evidenceBundle, withContract, withEvidence, type EvidenceBundle, type EvidenceInputs } from '../src/loop/evidence-observer.ts'
import { AudioTapStore, TAP_HEARD, selectAudio, voiceRule } from '../src/loop/audio-selection.ts'
import { writeNode } from '../src/loop/mesh.ts'
import { replyForPick, throughFrameFrom } from '../src/loop/result-selection.ts'
import { emptySelection } from '../src/loop/object.ts'

export interface Case {
  id: string; instruction: string; project: string
  audio?: { voice: string; wave: 'fm' | 'sine' | 'silent'; hz?: number; modHz?: number; index?: number; amp?: number; seconds: number; select?: [number, number] }
  pick?: { source: string; frameId: number; ageMs: number }
  gates: { maxCalls: number; finalMustNotContain: FailureCode[]; record?: string[]; recordSelectionReach?: boolean }
}
export const VARIANTS = ['full', 'no-hints', 'no-observe', 'no-evidence'] as const
export type Variant = (typeof VARIANTS)[number]
/** 고치기 글에서 " (힌트: …)"만 뺀다 — 괄호 안 괄호(예: mod(control))까지 짝을 맞춰서 */
export function stripHints(feedback: string): string {
  const key = ' (힌트: '
  let out = '', i = 0
  for (;;) {
    const at = feedback.indexOf(key, i)
    if (at < 0) return out + feedback.slice(i)
    out += feedback.slice(i, at)
    let depth = 1, j = at + key.length
    while (j < feedback.length && depth > 0) { if (feedback[j] === '(') depth++; else if (feedback[j] === ')') depth--; j++ }
    i = j
  }
}
export interface CaseReport {
  id: string; model: string; variant: Variant; grade: 'real-ai' | 'loopback-fake'; ms: number
  stop: RepairResult['stop']; calls: number
  attempts: { n: number; codes: string[]; problems: string[]; answer: string; observations?: string[] }[]
  final: { ok: boolean; summary?: string; capabilities?: unknown[]; reasons?: string[] }
  summary: string[]
  gates: { pass: boolean; why: string[] }
  record: { declined: boolean; premiseMentioned: boolean; selectionReach: string[]; premises: string[] }
}
const SR = 48000, START = 48000, CLOCK = 'app-audio:fixture'

export function projectFor(name: string): Project {
  const p = firstArtworkProject()
  if (name === 'first-artwork') return p
  if (name === 'first-artwork+blender-write') {
    const w = writeNode('node-send-blender', { program: 'blender', path: '/Tree', par: 'scale', label: 'scale' }, 'scale')
    p.composition.nodes[w.id] = w; p.composition.nodeOrder.push(w.id); p.layout.nodes[w.id] = { x: 900, y: 400 }
    p.composition.edges['edge-send'] = { id: 'edge-send', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: w.id, portId: 'in' } }; p.composition.edgeOrder.push('edge-send')
    return p
  }
  throw new Error(`fixture 작품 이름을 몰라요: ${name}`)
}

/** fixture의 소리 → 탭 저장(앱 엔진이 내는 것과 같은 모양: 목소리 탭 + 들린 소리) */
export function evidenceFor(c: Case, p: Project, now = 10000): EvidenceInputs {
  const out: EvidenceInputs = { stateSeconds: 2 }
  if (c.audio) {
    const a = c.audio, len = Math.round(a.seconds * SR), amp = a.amp ?? 0.4
    const wave = (i: number) => { const t = i / SR; return a.wave === 'silent' ? 0 : a.wave === 'sine' ? amp * Math.sin(2 * Math.PI * (a.hz ?? 440) * t) : amp * Math.sin(2 * Math.PI * (a.hz ?? 440) * t + (a.index ?? 1) * Math.sin(2 * Math.PI * (a.modHz ?? 220) * t)) }
    const pcm = Float32Array.from({ length: len }, (_, i) => wave(i)), heard = pcm.map((v) => v * 0.9)
    const st = new AudioTapStore(); st.context(CLOCK, SR); st.device('running')
    for (const [id, x] of [[a.voice, pcm], [TAP_HEARD, heard]] as const) for (let at = 0; at < len; at += 2048) st.chunk(id, START + at, x.subarray(at, at + 2048), Math.min(2048, len - at), {})
    const selection = a.select ? selectAudio(st, { clockId: CLOCK, sampleRate: SR, startSample: START + Math.round(a.select[0] * SR), endSample: START + Math.round(a.select[1] * SR) }, (id) => voiceRule(p, id)) : null
    out.audio = { store: st, selection }
  }
  if (c.pick) {
    const t = throughFrameFrom(c.pick.source, { frameSize: '640x360', frameId: String(c.pick.frameId), frameAt: String(now - c.pick.ageMs) }, 800, 450, 400, 225, now)!
    out.pick = { reply: replyForPick(p, emptySelection(), t), now }
  }
  return out
}

type Ask = (input: { instruction: string; graph: unknown; feedback: string | null }) => Promise<{ model: string; content: string }>

export async function runCase(c: Case, model: string, ask: Ask, grade: CaseReport['grade'], variant: Variant = 'full'): Promise<CaseReport> {
  const p = projectFor(c.project), base = { document: p, revision: 0 } as CommandState
  const bundle: EvidenceBundle = evidenceBundle(p, evidenceFor(c, p))
  const graph = variant === 'no-evidence' ? describeGraph(p) : { ...describeGraph(p), evidence: bundle }
  const observe = variant === 'no-observe' ? undefined : variant === 'no-evidence' ? withContract(base, observerFor(base)) : withEvidence(base, withContract(base, observerFor(base)), bundle)
  const t0 = Date.now()
  const r = await planWithRepair(async (feedback) => (await ask({ instruction: c.instruction, graph, feedback: feedback !== null && variant === 'no-hints' ? stripHints(feedback) : feedback })).content, base, c.gates.maxCalls, undefined, observe)
  const last = r.attempts[r.attempts.length - 1]
  const why: string[] = []
  if (!r.outcome.ok && !r.outcome.declined) why.push(`채점할 최종 제안이 없음 (${r.stop})`)
  if (r.calls > c.gates.maxCalls) why.push(`AI 부름 ${r.calls} > ${c.gates.maxCalls}`)
  if (r.outcome.ok) for (const code of last?.failures?.map((f) => f.code) ?? []) if (c.gates.finalMustNotContain.includes(code)) why.push(`최종 제안에 ${code}가 남음`)
  const answers = r.attempts.map((a) => a.answer).join('\n')
  return {
    id: c.id, model, variant, grade, ms: Date.now() - t0, stop: r.stop, calls: r.calls,
    attempts: r.attempts.map((a) => ({ n: a.n, codes: [...new Set((a.failures ?? []).map((f) => f.code))], problems: a.problems.slice(0, 8), answer: a.answer.slice(0, 4000), ...(a.observations ? { observations: a.observations.slice(0, 12) } : {}) })),
    final: r.outcome.ok ? { ok: true, summary: r.outcome.summary, ...(r.outcome.capabilities ? { capabilities: r.outcome.capabilities } : {}), ...(r.outcome.reasons ? { reasons: r.outcome.reasons } : {}) } : { ok: false, ...(r.outcome.declined ? { capabilities: r.outcome.declined.capabilities, reasons: r.outcome.declined.reasons } : {}) },
    summary: repairSummary(r),
    gates: { pass: !why.length, why },
    record: { declined: r.stop === 'declined', premiseMentioned: bundle.premises.length > 0 && /무음|silent|오래|stale|소리가 없|old frame/i.test(answers), selectionReach: (last?.observations ?? []).filter((x) => x.startsWith('고른 것 ')), premises: bundle.premises },
  }
}

/** 등급 표: 모델마다 관문 통과 수·멈춘 이유 — 사람이 같은 fixture에서 두 경로를 나란히 보게 */
export function table(reports: readonly CaseReport[]): string {
  const rows = reports.map((r) => `| ${r.id} | ${r.model} | ${r.variant} | ${r.grade} | ${r.stop} | ${r.calls} | ${r.gates.pass ? (r.variant === 'no-observe' ? 'PASS(관찰 뺌 — 결과에 닿는지·0인지 모름)' : 'PASS') : `FAIL: ${r.gates.why.join('; ')}`} | ${r.attempts.map((a) => a.codes.join('+') || '-').join(' → ')} |`)
  return ['| case | model | variant | grade | stop | calls | gates | failure codes per attempt |', '|---|---|---|---|---|---|---|---|', ...rows].join('\n')
}

export async function main(argv: string[]) {
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const models = (arg('--models') ?? '').split(',').filter(Boolean)
  if (!models.length) { console.error('사용법: node tools/ai-loop-compare.ts --models cli:claude,qwen3:4b-instruct [--cases a,b] [--out 폴더] [--fake-cli 실행파일]'); process.exit(2) }
  const fake = arg('--fake-cli')
  if (fake) process.env.CW_CLI_CLAUDE = resolve(fake) // connections.cjs가 읽기 전에
  const conn = createRequire(import.meta.url)('../../desktop/connections.cjs') as { setLocalModel(x: { model: string }): Promise<{ chosen: string }>; askLocalAIPlan: Ask }
  const fx = JSON.parse(readFileSync(new URL('../fixtures/ai-loop/pk12-cases.json', import.meta.url), 'utf8')) as { cases: Case[] }
  const only = arg('--cases')?.split(',')
  const variants = (arg('--variants') ?? 'full').split(',').filter(Boolean) as Variant[]
  const badV = variants.filter((v) => !(VARIANTS as readonly string[]).includes(v))
  if (badV.length) { console.error(`모르는 변형: ${badV.join(',')} (있는 것: ${VARIANTS.join(',')})`); process.exit(2) }
  const cases = fx.cases.filter((c) => !only || only.includes(c.id))
  const reports: CaseReport[] = []
  for (const m of models) {
    try { await conn.setLocalModel({ model: m }) } catch (e) { console.error(`${m}: 고를 수 없음 — ${e instanceof Error ? e.message : String(e)} (건너뜀, 비교에서 빠짐을 표에 적음)`); continue }
    for (const v of variants) for (const c of cases) { const r = await runCase(c, m, conn.askLocalAIPlan, fake ? 'loopback-fake' : 'real-ai', v); reports.push(r); console.log(`${m} · ${v} · ${c.id}: ${r.stop} (${r.calls}번, ${r.ms}ms) ${r.gates.pass ? 'PASS' : 'FAIL'}`) }
  }
  const dir = resolve(arg('--out') ?? new URL('../../docs/working/evidence/PK-12/', import.meta.url).pathname)
  mkdirSync(dir, { recursive: true })
  const file = resolve(dir, `compare-${new Date().toISOString().replace(/[:.]/g, '-')}${fake ? '-FAKE' : ''}.json`)
  if (existsSync(file)) { console.error(`이미 있는 파일에는 쓰지 않아요: ${file}`); process.exit(2) }
  writeFileSync(file, JSON.stringify({ about: '같은 fixture로 비교 — 관문은 구조만, 창작 판단은 사람(E5)', at: new Date().toISOString(), node: process.version, platform: process.platform, reports }, null, 2))
  console.log(table(reports)); console.log(`기록: ${file}`)
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) void main(process.argv.slice(2))
