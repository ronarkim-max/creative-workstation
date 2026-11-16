/**
 * AI-GAIN-01 — "전문 모델을 붙였을 때 단일 모델 대비 실제 이득"(CW-706·707, 사용자 11-16)을 같은 과제 묶음으로 잰다.
 *
 *   node tools/ai-gain-bench.ts                 # LLM 없이 잴 수 있는 것만(라우터 정확도·시간, MAP-Elites vs 무작위, DDSP vs 기준선)
 *   node tools/ai-gain-bench.ts --llm <모델>    # 사용자 PC: 같은 과제를 단일 LLM에게도 시킴 — <모델> = Ollama 모델 이름 또는 cli:claude / cli:codex
 *   node tools/ai-gain-bench.ts --laya          # 사용자 PC: integrations/laya/server.py를 띄운 뒤 — 같은 과제 묶음에서 규칙 라우터 vs 실제 Laya(정확도·시간·서로 같은 답)
 *
 * LLM 호출은 앱과 같은 다리(desktop/connections.cjs — 구독 CLI·Ollama, NO-PAID-API-01: 종량제 인증 변수를 지운 환경으로만)를 쓴다.
 * 이 클라우드 세션에서는 --llm을 돌리지 않았다(Ollama 없음 · 구독 CLI 인증을 확인할 수 없어 종량제로 샐 위험) → 단일 LLM 쪽 수는 "측정 못 함".
 * 결과는 JSON 한 덩어리(표준 출력). 문서 표는 이 출력에서 옮긴다.
 */
import { createRequire } from 'node:module'
import { ruleRoute, LAYA_LABELS, LAYA_ESCALATE_BELOW, type TaskType } from '../src/loop/ai-router.ts'
import { ROUTER_TASKS } from '../src/loop/ai-router-tasks.ts'
import { exploreMusic, MUSIC_RANGES, measureMusic, applyGenome, genomeOf, musicGenes } from '../src/loop/map-elites.ts'
import { analyze, sineBaseline, spectralLoss, synth, synthHarmonic } from '../src/loop/ddsp.ts'
import { musicExample, MUSIC_EXAMPLES } from '../src/model/music-examples.ts'
import { renderMusic } from '../src/loop/music-render.ts'

const argv = process.argv.slice(2)
const llmModel = argv.includes('--llm') ? argv[argv.indexOf('--llm') + 1] : null
const withLaya = argv.includes('--laya')
const now = () => performance.now()

// ---------------------------------------------------------------- A. 라우터
function routerBench() {
  const rows: Record<string, { n: number; ok: number }> = { dev: { n: 0, ok: 0 }, held: { n: 0, ok: 0 } }
  const misses: string[] = []
  const t0 = now()
  for (const t of ROUTER_TASKS) { const r = ruleRoute(t.text, { canRoute: true }); rows[t.set]!.n++; if (r.type === t.want) rows[t.set]!.ok++; else misses.push(`${t.set}: "${t.text}" 정답 ${t.want} → ${r.type}`) }
  const ms = (now() - t0) / ROUTER_TASKS.length
  return { dev: rows.dev!.ok / rows.dev!.n, held: rows.held!.ok / rows.held!.n, n: ROUTER_TASKS.length, msPerDecision: ms, llmCalls: 0, misses }
}

// ---------------------------------------------------------------- B. 탐색(같은 예산 — 재는 횟수)
function exploreBench(budget = 96) {
  const out: { example: string; seed: number; mapElites: number; random: number; cells: number }[] = []
  for (const ex of ['drums-fm', 'poly-filter', 'perc-send'] as const) {
    let n = 0; const m = musicExample(ex, () => `b-${n++}`)
    for (const seed of [1, 2, 3]) {
      const me = exploreMusic(m, { budget, seed }), rs = exploreMusic(m, { budget, seed, search: 'random' })
      out.push({ example: ex, seed, mapElites: me.archive.filled, random: rs.archive.filled, cells: me.archive.cells.length })
    }
  }
  const avg = (k: 'mapElites' | 'random') => out.reduce((s, r) => s + r[k], 0) / out.length
  return { budget, runs: out, meanMapElites: avg('mapElites'), meanRandom: avg('random') }
}

// ---------------------------------------------------------------- C. DDSP(예시 작품의 트랙마다 — 우리 엔진 소리)
function ddspBench() {
  const SR = 16000, rows: { example: string; track: string; full: number; harmonic: number; sine: number; silence: number }[] = []
  for (const { id } of MUSIC_EXAMPLES) {
    let n = 0; const m = musicExample(id, () => `d-${n++}`)
    for (const t of m.tracks) {
      const r = renderMusic({ ...m, tracks: [t] }, { sampleRate: SR, bars: 1, tail: 0 })
      const x = new Float32Array(r.L.length); for (let i = 0; i < x.length; i++) x[i] = 0.5 * (r.L[i]! + r.R[i]!)
      let e = 0; for (const v of x) e += v * v; if (e / x.length < 1e-7) continue
      const p = analyze(x, SR)
      rows.push({ example: id, track: t.name, full: spectralLoss(x, synth(p, x.length)), harmonic: spectralLoss(x, synthHarmonic(p, x.length)), sine: spectralLoss(x, sineBaseline(p, x.length)), silence: spectralLoss(x, new Float32Array(x.length)) })
    }
  }
  const better = rows.filter((r) => r.full < r.sine).length
  return { rows, tracks: rows.length, fullBeatsSine: better, meanFull: rows.reduce((s, r) => s + r.full, 0) / rows.length, meanSine: rows.reduce((s, r) => s + r.sine, 0) / rows.length }
}

// ---------------------------------------------------------------- D. 단일 LLM(사용자 PC에서만)
async function llmBench(model: string) {
  const require = createRequire(import.meta.url)
  const c = require('../../desktop/connections.cjs') as { setLocalModel(i: { model: string }): Promise<unknown>; postLocalAI(body: unknown): Promise<{ message?: { content?: string } }>; extractJson(t: string): unknown }
  await c.setLocalModel({ model })
  const ask = async (system: string, user: unknown, format: unknown) => {
    const t0 = now()
    const r = await c.postLocalAI({ model, stream: false, format, keep_alive: '2m', options: { temperature: 0, num_predict: 512 }, messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(user) }] })
    const text = r?.message?.content ?? ''
    let j: unknown = null; try { j = JSON.parse(text) } catch { try { j = c.extractJson(text) } catch { j = null } }
    return { j, ms: now() - t0 }
  }
  // D1 같은 과제를 LLM이 분류(라우터 없이 LLM 하나만 쓰는 경우의 "도구 고르기")
  let ok = 0, ms = 0, bad = 0
  for (const t of ROUTER_TASKS) {
    const { j, ms: m } = await ask('Classify the request into exactly one task type. Reply only JSON {"id": "<type>"}.', { request: t.text, types: LAYA_LABELS }, { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] })
    ms += m
    const id = (j as { id?: string } | null)?.id as TaskType | undefined
    if (!id || !LAYA_LABELS.some((l) => l.id === id)) bad++; else if (id === t.want) ok++
  }
  // D2 같은 예산(LLM 호출 수)으로 다양한 변형 — 음악 값 제안을 K번 받아 같은 격자에 넣음
  let n = 0; const m = musicExample('drums-fm', () => `l-${n++}`), genes = musicGenes(m), g0 = genomeOf(m, genes)
  const cells = new Set<number>(), K = 12
  let llmMs = 0
  for (let k = 0; k < K; k++) {
    const { j, ms: mm } = await ask('Propose a NEW, clearly different variation of the music by setting unit values 0..1 for the listed parameters. Reply only JSON {"values": [numbers]} with one number per parameter in order.', { variation: k + 1, parameters: genes.map((x, i) => ({ i, module: x.moduleType, param: x.paramId, current: g0[i] })) }, { type: 'object', properties: { values: { type: 'array', items: { type: 'number' } } }, required: ['values'] })
    llmMs += mm
    const v = (j as { values?: number[] } | null)?.values
    if (!Array.isArray(v) || v.length !== genes.length) continue
    const g = Float64Array.from(v.map((x) => Math.min(1, Math.max(0, Number(x) || 0))))
    const r = measureMusic(applyGenome(m, genes, g))
    if (r.ok) { const ix = Math.min(5, Math.max(0, Math.floor(((r.desc[0] - MUSIC_RANGES[0][0]) / (MUSIC_RANGES[0][1] - MUSIC_RANGES[0][0])) * 6))), iy = Math.min(5, Math.max(0, Math.floor(((r.desc[1] - MUSIC_RANGES[1][0]) / (MUSIC_RANGES[1][1] - MUSIC_RANGES[1][0])) * 6))); cells.add(iy * 6 + ix) }
  }
  const me = exploreMusic(m, { budget: K, seed: 1 })
  return { model, classify: { accuracy: ok / ROUTER_TASKS.length, invalid: bad, msPerDecision: ms / ROUTER_TASKS.length, llmCalls: ROUTER_TASKS.length }, explore: { llmCalls: K, cellsFilled: cells.size, msTotal: llmMs, mapElitesSameEvaluations: me.archive.filled } }
}

// ---------------------------------------------------------------- E. 규칙 라우터 vs 실제 Laya(사용자 PC — AI-MODELS-02)
async function layaBench() {
  const require = createRequire(import.meta.url)
  const L = require('../../desktop/connections-laya.cjs') as { layaHealth(): Promise<{ status: string; model?: string; note?: string }>; layaClassify(i: unknown): Promise<{ status: string; id?: string; score?: number; model?: string; note?: string }> }
  const h = await L.layaHealth()
  if (h.status !== 'ok') return { measured: false, why: `Laya 꺼짐(${h.note ?? ''}) — integrations/laya/server.py를 먼저 띄움` }
  const rows: { set: string; text: string; want: TaskType; rules: TaskType; layaRaw: string; layaScore: number; layaGated: TaskType; ms: number }[] = []
  for (const t of ROUTER_TASKS) {
    const t0 = now(); const r = await L.layaClassify({ text: t.text, labels: LAYA_LABELS }); const ms = now() - t0
    if (r.status !== 'ok') return { measured: false, why: `Laya 답 실패: ${r.note ?? r.status}`, done: rows.length }
    const raw = r.id as TaskType, gated: TaskType = (r.score ?? 0) < LAYA_ESCALATE_BELOW ? 'open' : raw
    rows.push({ set: t.set, text: t.text, want: t.want, rules: ruleRoute(t.text, { canRoute: true }).type, layaRaw: raw, layaScore: r.score ?? 0, layaGated: gated, ms })
  }
  const acc = (k: 'rules' | 'layaRaw' | 'layaGated', set?: string) => { const rs = rows.filter((r) => !set || r.set === set); return rs.filter((r) => r[k] === r.want).length / rs.length }
  const ms = rows.map((r) => r.ms).sort((a, b) => a - b)
  return {
    measured: true, model: h.model, n: rows.length, threshold: LAYA_ESCALATE_BELOW,
    accuracy: { rules: { dev: acc('rules', 'dev'), held: acc('rules', 'held') }, layaRaw: { dev: acc('layaRaw', 'dev'), held: acc('layaRaw', 'held') }, layaGated: { dev: acc('layaGated', 'dev'), held: acc('layaGated', 'held') } },
    agreeWithRules: rows.filter((r) => r.layaRaw === r.rules).length / rows.length,
    msLaya: { p50: ms[Math.floor(ms.length / 2)], p90: ms[Math.floor(ms.length * 0.9)] },
    caveat: '과제 문장은 규칙을 만든 쪽이 쓴 것 — 규칙 라우터에 유리할 수 있음(사용자 문장 묶음 = 요청표)',
    rows,
  }
}

const result: Record<string, unknown> = { at: new Date().toISOString(), router: routerBench() }
result.explore = exploreBench()
result.ddsp = ddspBench()
result.singleLLM = llmModel ? await llmBench(llmModel) : { measured: false, why: '--llm 없이 돌림(이 클라우드 세션: Ollama 없음 · 구독 CLI 인증을 확인할 수 없어 종량제로 샐 위험 → 부르지 않음)' }
result.laya = withLaya ? await layaBench() : { measured: false, why: '--laya 없이 돌림(사용자 PC에서 Laya 실행기를 띄운 뒤 --laya)' }
process.stdout.write(JSON.stringify(result, null, 1) + '\n')
