/**
 * RUE P3 · D2-T08 [VM] 측정 도구(제품 코드 아님 — PoC-0 lib 재사용): 큰 패치(독립 보이스 덩어리 k개)를 원래 계획(엔진 하나)과
 * 섬 계획(제품 커널 worklets/pd-islands.ts — 섬마다 엔진)으로 돌리고, 덩어리 하나를 고친 뒤 처리기 호출(128프레임)마다 걸린 시간을 잰다.
 *   node tools/rue-poc0/p3-islands.ts [--groups 4] [--boxes 460] [--reps 5] [--out 파일]
 * 결과: 계획마다 예산(2.667 ms)을 넘은 호출 수 · 가장 나쁜 호출 ms · 마지막 DSP 정렬 ms(health) — VM 값은 PC와 다름(PC 몫 FC-13).
 */
import { writeFileSync } from 'node:fs'
import { pdKernel } from '../../src/worklets/pd-kernel.ts'
import { pdIslandKernel } from '../../src/worklets/pd-islands.ts'
import { applicableIslands } from '../../src/model/pd-island-split.ts'
import { verifyIslands } from '../../src/loop/pd-island-verify.ts'
import { BUDGET_MS, env, r3, stat, voicesPatch, wasmModule } from './lib.ts'

const arg = (k: string, d: number) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? Number(process.argv[i + 1]) : d }
const out = (() => { const i = process.argv.indexOf('--out'); return i >= 0 ? process.argv[i + 1] : null })()
/** 덩어리 k개를 한 패치로(번호 다시 매김) — 덩어리 g의 첫 osc~ 주파수에 seed */
export function joined(groups: number, boxes: number, seed = 0): { patch: string; texts: string[] } {
  const parts = Array.from({ length: groups }, (_, g) => voicesPatch(boxes, g * 7 + (g === 0 ? seed : 0)).fudi)
  const L: string[] = [], C: string[] = []
  let base = 0
  for (const p of parts) {
    const st = p.split('\n'), objs = st.filter((s) => !s.startsWith('connect'))
    L.push(...objs)
    for (const s of st.filter((x) => x.startsWith('connect'))) { const w = s.replace(';', '').split(' '); C.push(`connect ${+w[1]! + base} ${w[2]} ${+w[3]! + base} ${w[4]};`) }
    base += objs.length
  }
  return { patch: [...L, ...C].join('\n'), texts: parts }
}
function run(plan: 'track' | 'islands', groups: number, boxes: number) {
  const mod = wasmModule(), pi = pdIslandKernel(pdKernel(48000, () => mod as never), { eager: true })
  const a = joined(groups, boxes, 0), b = joined(groups, boxes, 3)
  const isl = (x: ReturnType<typeof joined>) => {
    const ap = applicableIslands({ id: 't', pd: { patch: x.patch } })
    if (ap.islands.length !== groups) throw new Error(`섬 ${ap.islands.length}개(기대 ${groups}) — ${ap.blocked.join()}`)
    const v = verifyIslands({ patch: x.patch }, 't', mod as never, ap.islands)
    if (!v.ok) throw new Error(v.why)
    return v.plan.texts!
  }
  const g = (x: ReturnType<typeof joined>) => ({ engine: 'pd', patch: x.patch, ...(plan === 'islands' ? { islands: isl(x) } : {}) })
  const ga = g(a), gb = g(b)
  // oxlint-disable-next-line no-explicit-any
  const p: any = pi.build(ga, null), L = new Float32Array(128), R = new Float32Array(128)
  let f = 0
  const q = () => { const t0 = performance.now(); pi.process(p, L, R, 0, 128, { frame0: f }); f += 128; return performance.now() - t0 }
  for (let i = 0; i < 200; i++) q()
  const t0 = performance.now(); pi.build(gb, p); const buildCallMs = performance.now() - t0 // 메시지 처리(그래프 교체) — 처리기 안이지만 그리기 밖
  const calls: number[] = []
  for (let i = 0; i < 600; i++) calls.push(q())
  // oxlint-disable-next-line no-explicit-any
  const h: any = pi.health(p)
  const bad = calls.map((x, i) => [i, r3(x)]).filter((x) => (x[1] as number) > BUDGET_MS)
  return { bad, over: calls.filter((x) => x > BUDGET_MS).length, worst: Math.max(...calls), buildCallMs, dspMs: h.dspMs, dspIsl: h.dspIsl ?? null, building: h.building }
}
const groups = arg('groups', 4), boxes = arg('boxes', 460), reps = arg('reps', 5)
const res: Record<string, unknown> = { env: env('VM'), groups, boxesPerGroup: voicesPatch(boxes).boxes, totalBoxes: voicesPatch(boxes).boxes * groups, budgetMs: r3(BUDGET_MS) }
for (const plan of ['track', 'islands'] as const) {
  const rs = Array.from({ length: reps }, () => run(plan, groups, boxes))
  const S = (xs: number[]) => { const t = stat(xs); return { p50: r3(t.p50), max: r3(t.max) } }
  res[plan] = { overCallsFirstRep: rs[0]!.bad, overBudgetCalls: S(rs.map((r) => r.over)), worstCallMs: S(rs.map((r) => r.worst)), graphSwapMs: S(rs.map((r) => r.buildCallMs)), lastDspMs: S(rs.map((r) => r.dspMs)), dspIsl: rs[0]!.dspIsl?.map(r3) ?? null, stillBuilding: rs.some((r) => r.building) }
}
console.log(JSON.stringify(res))
if (out) writeFileSync(out, JSON.stringify(res, null, 1))
