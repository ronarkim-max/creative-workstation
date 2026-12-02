/**
 * W2-AI(마스터 플랜 3절 B · 사용자 12-02 "구조 탐색은 읽기+후보까지"): SEMPORT-07·08 구조 탐색·개입을 **제품 길**에서 부르는 입구.
 * 데스크톱 Code Mode capability(desktop/cm-struct.cjs — pd.struct.explore·pd.struct.intervene, 읽기)가 따로 프로세스로 부름(pd_render_check와 같은 꼴).
 *   node tools/pd-struct-cli.ts  (표준 입력 {op:'explore', mode?, budget, seed, bins?} | {op:'intervene', genome, tol?, bases?})  → JSON 한 줄
 * 오프라인 그리기만(앱 Pd 트랙·작품·오디오 스레드와 무관 · 작품 파일은 안 씀, pd-serve 그리기는 임시 .fudi만 씀). 미학 점수 없음 — 칸 = 두 소리 성질(무게중심 · 시간 변화).
 */
import { readFileSync } from 'node:fs'
import { nativeAvailable } from './pd-dsptest/engine.ts'
import { archiveOf, explore, extractPrinciple, interventions, patchOf, principleOf, RANGES, ruleSet, summary, transplant, setStructEngine, KINDS, type Mode, type StructGenome } from './pd-struct-explore.ts'

const MODES: Mode[] = ['struct-map-elites', 'struct-random', 'param-only']
function okGenome(g: unknown): g is StructGenome {
  const x = g as StructGenome
  return !!x && typeof x.base === 'number' && x.base >= 1 && x.base <= 20000 && Array.isArray(x.stages) && x.stages.length <= 4 && x.stages.every((s) => s && KINDS.includes(s.kind)
    && Object.entries(s).every(([k, v]) => k === 'kind' || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 20000)))
}
const cell = (g: StructGenome) => ({ genome: g, principle: principleOf(g), rules: ruleSet(g), patch: patchOf(g) })
try {
  const q = JSON.parse(readFileSync(0, 'utf8')) as Record<string, unknown>
  const engine = nativeAvailable() ? 'native' : 'wasm'; setStructEngine(engine)
  const basis = { engine: engine === 'native' ? 'pd-serve(Pd 0.56.5, 새 프로세스)' : 'wasm(앱 pd-lite — 같은 C)', axes: ['스펙트럼 무게중심(log2 Hz)', '시간 변화(20 ms RMS 포락 변동 계수)'], ranges: RANGES, score: '미학 점수 없음 — 칸 가운데에 가까운 것이 칸 대표 · 무음도 깨짐 아님', grade: '오프라인 그리기(16 kHz · 1초) 측정' }
  let out: unknown
  if (q.op === 'explore') {
    const mode = (MODES.includes(q.mode as Mode) ? q.mode : 'struct-map-elites') as Mode
    const budget = Number(q.budget), seed = Number(q.seed ?? 1)
    if (!Number.isInteger(budget) || budget < 1 || budget > 96) throw new Error('budget = 1~96(실제 그리기 횟수)')
    const bins = Array.isArray(q.bins) && q.bins.length === 2 && q.bins.every((b) => Number.isInteger(b) && b >= 2 && b <= 12) ? q.bins as [number, number] : undefined
    const a = explore(mode, { budget, seed: Number.isFinite(seed) ? seed : 1, ...(bins ? { bins } : {}) })
    out = { ok: true, mode, seed, basis, summary: summary(a), cells: archiveOf(a).cells.map((c) => ({ cell: c.cell, desc: c.desc, ...cell(c.genome) })) }
  } else if (q.op === 'intervene') {
    if (!okGenome(q.genome)) throw new Error('genome = { base: Hz, stages: [{kind: delayfb|lop|ring|clip, …}] (0~4단) } — explore 답의 cells[].genome 그대로')
    const g = q.genome, tol = typeof q.tol === 'number' && q.tol > 0 && q.tol <= 1 ? q.tol : 0.1
    const iv = interventions(g), pr = extractPrinciple(g, tol)
    const bases = Array.isArray(q.bases) ? (q.bases as unknown[]).filter((b): b is number => typeof b === 'number' && b >= 1 && b <= 20000).slice(0, 4) : []
    out = { ok: true, basis: { ...basis, claim: '개입으로 달라짐 = 이 시험에서 영향을 지지(필요충분 원인이라 하지 않음) · 원본 유전자는 안 바꿈(사본에서만)' }, phenomenon: iv.base, repro: { same: iv.repro, frames: iv.reproFrames, hash: iv.reproHash[0].slice(0, 16) },
      effects: iv.effects, principle: { ...cell({ base: g.base, stages: pr.stages }), desc: pr.desc, tried: pr.tried, tol }, ...(bases.length ? { transplant: transplant(pr.stages, bases, iv.base.desc, tol) } : {}) }
  } else throw new Error("op = 'explore' | 'intervene'")
  console.log(JSON.stringify(out))
} catch (e) { console.log(JSON.stringify({ ok: false, error: (e as Error).message.slice(0, 400) })); process.exitCode = 2 }
