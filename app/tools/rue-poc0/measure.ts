/**
 * RUE PoC-0 측정 실행(CLI) — 정본 docs/working/PD_UNIFIED_ENGINE_PLAN_20261126.md §9 · 결과 docs/working/final/RUE_POC0_MEASURE_20261126.md
 * 제품 코드를 고치지 않는다: 제품 pd-lite.wasm + pdEngine(pde_*)만 쓴다. 설치·SAB·스레드 없음.
 *
 * 실행(저장소 app/ 에서, Node 22+ — .ts를 그대로 돌림):
 *   node tools/rue-poc0/measure.ts --where VM                  # M1~M5·M7 전부(반복 20)
 *   node tools/rue-poc0/measure.ts --where PC --only M1,M3,M4,M5 --out ../docs/working/evidence/RUE-POC0-20261126/pc.json
 *   node tools/rue-poc0/measure.ts --smoke                     # 도구가 도는지만(반복 1, 작은 크기 — 값은 쓰지 않음)
 * 선택: --reps N(기본 20) · --sizes 50,100,…(M1) · --quanta N(M4·M5, 기본 2000)
 * PC(Windows)에서: 저장소를 받은 뒤 `cd app; npm ci`(이미 있으면 생략) → 위 PC 줄. 다른 무거운 일(빌드·게임·브라우저 많이)을 끄고 전원 '최고 성능'.
 * M6(AI 조작 경로)은 여기 없다 — 통합 경로가 아직 없음(결과 문서 M6 절).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { env, r3, fmt, BUDGET_MS } from './lib.ts'
import { m1, m2, m3Row, m4Row, m5Row, m7 } from './measures.ts'

const argv = process.argv.slice(2)
const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
const smoke = argv.includes('--smoke')
const where = arg('--where') ?? 'VM'
const reps = Number(arg('--reps') ?? (smoke ? 1 : 20))
const quanta = Number(arg('--quanta') ?? (smoke ? 50 : 2000))
const only = new Set((arg('--only') ?? 'M1,M2,M3,M4,M5,M7').split(','))
const sizes = (arg('--sizes') ?? (smoke ? '50,100' : '50,100,200,400,800,1600,3200')).split(',').map(Number)
const out = arg('--out')

const res: Record<string, unknown> = { env: env(where), smoke, reps, budgetMs: BUDGET_MS }
const say = (s: string) => process.stdout.write(s + '\n')
say(`RUE PoC-0 · ${where} · ${JSON.stringify(res.env)}`)

if (only.has('M1')) {
  const r = m1(sizes, reps, ['voices', 'chain'], smoke ? 0 : 6); res.M1 = r
  for (const x of [...r.rows, ...r.fine]) say(`M1 ${x.shape} 신호상자 ${x.signalBoxes}: __dsp1 ${fmt(x.dspOnMs)} · 짓기(16문장 조각) 최대 ${fmt(x.buildSliceMaxMs)} · 지우기 조각 최대 ${fmt(x.clearSliceMaxMs)} · DSP 켠 채 상자 하나 ${fmt(x.addOneDspOnMs)} · 틱 ${fmt(x.tickMs)}`)
  say(`M1 예산 ${r3(BUDGET_MS)} ms를 넘는 첫 크기(voices): p50 ${r.crossP50} · p95 ${r.crossP95} · 부하 ${r.loadStart}→${r.loadEnd}`)
}
if (only.has('M2')) { const r = m2(); res.M2 = r; say(`M2 ${JSON.stringify(r)}`) }
if (only.has('M3')) {
  const rows = []
  const news = smoke ? [100] : [400, 800, 1600]
  for (const n of news) for (const mode of ['same', 'L1-fixed16', 'L1-budget'] as const) {
    const x = m3Row(mode, smoke ? 100 : 800, n, reps); rows.push(x)
    say(`M3 ${mode} 옛${x.oldBoxes}→새${n}: 가장 나쁜 호출 ${fmt(x.worst)} · 예산 넘은 호출/회 ${fmt(x.overBudgetPerRun)} · __dsp1 든 호출 ${fmt(x.dspQuantum)} · 준비 ${fmt(x.prep)} · 정리 ${fmt(x.retire)} · 평소 ${fmt(x.steady)} · 준비까지 ms ${fmt(x.readyMs)} · 조용 ms ${fmt(x.silentMs)} · 페이드 최대 걸음 ${fmt(x.fadeMaxStep)} / 평소 ${fmt(x.steadyMaxStep)} · 그냥 바꿨으면 뜀 ${fmt(x.hardJump)}`)
  }
  res.M3 = rows
}
if (only.has('M4')) {
  const rows = []
  for (const boxes of smoke ? [50] : [50, 200]) for (const k of smoke ? [1, 2] : [1, 2, 4, 8, 16, 32]) { const x = m4Row(k, boxes, quanta); rows.push(x); say(`M4 섬 ${k} × 상자 ${x.boxesPerIsland}: 호출 ${fmt(x.quantumMs)} · 넘음 ${x.overBudget}/${x.quanta} · 만들기 ${fmt(x.createMs)} · wasm ${r3(x.wasmBytes / 2 ** 20)} MB · rss +${x.rssDeltaMB} MB`) }
  res.M4 = rows
}
if (only.has('M5')) {
  const rows = []
  for (const [n, m] of smoke ? [[1, 0], [2, 4]] : [[1, 0], [1, 16], [4, 16], [4, 64], [8, 64], [8, 256], [16, 256]]) { const x = m5Row(n!, m!, quanta); rows.push(x); say(`M5 섬 ${n} + Renat ${m}: 호출 ${fmt(x.quantumMs)} · 넘음 ${x.overBudget}/${x.quanta}`) }
  res.M5 = rows
}
if (only.has('M7')) { const r = m7(); res.M7 = r; say(`M7 ${JSON.stringify(r)}`) }
;(res.env as { loadEnd?: number[] }).loadEnd = env(where).load
if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, JSON.stringify(res, null, 1)); say(`→ ${out}`) }
