/**
 * MAX-FEEDBACK-01 측정 — 새로 만든 .maxpat의 되먹임 고리를 (가) 작품의 식 노드 + 식 그림(실제 결과 바퀴 SimLive) (나) Blender Simulation Zone(진짜 bpy가 짓고 프레임마다 평가)
 * 으로 옮겨, 기준 수열(Max 뜻 모형 — 상자를 선 따라 도는 계산 · RECONSTRUCTED · 실제 Max 실행 아님)과 걸음마다 견준다.
 * 쓰기: node tools/maxfb-measure-entry.ts [--blender <bpy가 깔린 python>] [--out <파일>] [--frames 60]
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyzeMaxpat } from '../src/loop/maxpat-analyze.ts'
import { parseMaxpat } from '../src/loop/maxpat-source.ts'
import { eqToGnSpec, feedbackOffers, inputSeries, simulateLoop, type FbInput } from '../src/loop/max-feedback.ts'
import { feedbackCases, type FbCase } from '../src/loop/max-feedback.fixture.ts'
import { FB_PICTURE, feedbackPictureOps } from '../src/loop/max-feedback-project.ts'
import { createSeedProject } from '../src/model/seed.ts'
import { executeTransaction } from '../src/model/commands.ts'
import { SimLive } from '../src/loop/sim-live.ts'
import { pictureLayers, pictureRaster } from '../src/loop/expr-picture.ts'

const BUILD = fileURLToPath(new URL('../../integrations/blender-embed/gn_feedback_from_spec.py', import.meta.url))
const DT = 1 / 30
export const INPUTS: { name: string; input: FbInput; expr: string }[] = [
  { name: 'impulse', input: { mode: 'impulse', amp: 1 }, expr: 't < 1.5 * dt ? 1 : 0' },
  { name: 'step', input: { mode: 'step', amp: 0.25 }, expr: '0.25' },
  { name: 'sine', input: { mode: 'sine', amp: 0.7, w: 0.37 }, expr: '0.7 * sin(round(t / dt) * 0.37)' },
]
const analyze = (c: FbCase) => { const r = parseMaxpat(c.text, `${c.name}.maxpat`); if (!r.ok) throw new Error(r.error); return analyzeMaxpat(r.source) }
const diff = (a: readonly number[], b: readonly number[]) => (a.length === b.length ? a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), 0) : Infinity)
const r6 = (v: number) => Math.round(v * 1e6) / 1e6

export interface PictureRun { input: string; steps: number; maxAbsDiff: number; pictureXMaxAbsDiff: number; pixelsFollow: boolean; head: number[] }
/** (가) 그림 쪽: 작품에 넣고 실제 결과 바퀴를 N걸음 — 되먹임 식 노드의 값·식 그림의 x를 기준 수열과 견줌 + 값이 다른 두 걸음의 그림 화소가 다름 */
export function measurePicture(c: FbCase, N: number): { runs: PictureRun[]; expr: string } {
  const a = analyze(c), offer = feedbackOffers(a)[0]!, runs: PictureRun[] = []
  for (const inp of c.hasInput ? INPUTS : [{ name: '(입력 없음)', input: { mode: 'socket' } as FbInput, expr: '' }]) {
    const seed = createSeedProject(), r = feedbackPictureOps(seed, offer, 'm', { input: inp.expr || undefined }); if ('error' in r) throw new Error(r.error)
    const tx = executeTransaction({ document: seed, revision: 0 }, { id: 'fb', label: 'fb', origin: 'user', ops: r.ops }); if (!tx.ok) throw new Error(tx.error.message)
    const p = tx.state.document, xs = inputSeries(inp.input, N), ref = simulateLoop(a, a.loops[0]!, xs, offer.steps); if (!Array.isArray(ref)) throw new Error(ref.error)
    const book = new SimLive(), got: number[] = [], px: number[] = []; let t = 0
    for (let n = 0; n < N; n++) { t += DT; const live = book.step(p, t, DT); got.push(live.get(r.ids.loop)!); px.push(pictureLayers(p, t, undefined, live).layers.find((l) => l.id === r.ids.picture)!.x) }
    const i = ref.findIndex((v) => Math.abs(v) > 0.05), j = ref.findIndex((v, k) => k > i && Math.abs(v - ref[i]!) > 0.05)
    const ra = pictureRaster(FB_PICTURE, got[i] ?? 0, 0, DT, 16, 9), rb = pictureRaster(FB_PICTURE, got[j] ?? 0, 0, DT, 16, 9)
    runs.push({ input: inp.name, steps: N, maxAbsDiff: diff(got, ref), pictureXMaxAbsDiff: diff(px, ref), pixelsFollow: i >= 0 && j >= 0 && typeof ra !== 'string' && typeof rb !== 'string' && ra.some((v, k) => v !== rb[k]), head: ref.slice(0, 8).map(r6) })
  }
  return { runs, expr: offer.expr! }
}

export interface GnRun { input: string; steps: number; maxAbsDiff: number; maxAbs: number; states: string[]; simulationZone: boolean; blender: string }
/** (나) 3D 쪽: spec → 진짜 Blender가 새 .blend를 지음 → 프레임 1..N을 차례로 평가해 메시 높이를 읽음 → 기준 수열과 견줌 */
export function measureGn(c: FbCase, N: number, py: string, dir: string): GnRun[] {
  const a = analyze(c), offer = feedbackOffers(a)[0]!, out: GnRun[] = []
  if (!offer.read.ok) throw new Error(offer.read.why)
  const runs: { name: string; input: FbInput; x?: number }[] = c.hasInput ? [...INPUTS.map((i) => ({ name: i.name, input: i.input })), { name: 'socket x=0.25(그룹 입력 — 사람이 주는 값)', input: { mode: 'socket' }, x: 0.25 }] : [{ name: '(입력 없음)', input: { mode: 'socket' } }]
  for (const [k, inp] of runs.entries()) {
    const spec = eqToGnSpec(offer.read.eq, offer.steps, inp.input); if ('error' in spec) throw new Error(spec.error)
    const sp = join(dir, `${c.name}-${k}.json`), blend = join(dir, `${c.name}-${k}.blend`); writeFileSync(sp, JSON.stringify(spec))
    execFileSync(py, [BUILD, 'build', sp, blend], { stdio: 'pipe', timeout: 600_000 })
    const txt = execFileSync(py, [BUILD, 'run', blend, String(N), ...(inp.x === undefined ? [] : [String(inp.x)])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 600_000 })
    const line = txt.split('\n').find((l) => l.startsWith('CW_FEEDBACK_RUN ')); if (!line) throw new Error(`Blender 답 없음: ${txt.slice(-300)}`)
    const got = JSON.parse(line.slice(16)) as { values: number[]; blender: string; states: string[]; nodes: string[] }
    const xs = inp.x === undefined ? inputSeries(inp.input, N) : inputSeries({ mode: 'step', amp: inp.x }, N), ref = simulateLoop(a, a.loops[0]!, xs, offer.steps); if (!Array.isArray(ref)) throw new Error(ref.error)
    out.push({ input: inp.name, steps: N, maxAbsDiff: diff(got.values, ref), maxAbs: ref.reduce((m, v) => Math.max(m, Math.abs(v)), 0), states: got.states, simulationZone: got.nodes.includes('GeometryNodeSimulationInput') && got.nodes.includes('GeometryNodeSimulationOutput'), blender: got.blender })
  }
  return out
}

export function measureAll(N: number, py?: string) {
  const dir = py ? mkdtempSync(join(tmpdir(), 'cw-maxfb-')) : ''
  const cases = feedbackCases().map((c) => {
    const a = analyze(c), offers = feedbackOffers(a), o = offers[0]!
    if (!c.ok) return { name: c.name, moved: false, loops: a.loops.length, refused: offers.map((x) => (x.read.ok ? '(읽힘)' : x.read.why)), expectedWhy: c.why, refusedAsExpected: offers.every((x) => !x.read.ok) && offers.some((x) => !x.read.ok && x.read.why.includes(c.why!)) }
    if (!o.read.ok) return { name: c.name, moved: false, loops: a.loops.length, refused: [o.read.why], error: '옮길 수 있어야 하는데 거절됨' }
    const pic = measurePicture(c, N)
    return { name: c.name, moved: true, loops: a.loops.length, domain: o.read.eq.domain, equation: o.read.eq.text, delayMs: o.read.eq.delayMs, stepsAt30fps: o.steps, expr: pic.expr, kept: o.kept, lost: o.lost, picture: pic.runs, ...(py ? { blender: measureGn(c, N, py, dir) } : {}) }
  })
  const moved = cases.filter((c) => c.moved), pr = moved.flatMap((c) => ('picture' in c ? c.picture! : [])), br = moved.flatMap((c) => ('blender' in c && c.blender ? c.blender : []))
  return {
    what: 'MAX-FEEDBACK-01 — Max 되먹임 고리 → 식 노드+식 그림(실제 결과 바퀴) · Blender Simulation Zone(진짜 Blender)',
    reference: 'Max 뜻 모형(상자를 선 따라 도는 계산 · RECONSTRUCTED) — 실제 Max 실행에서 잰 것이 아님',
    framesPerRun: N,
    summary: {
      patches: cases.length, moved: moved.length, refused: cases.filter((c) => !c.moved).length, refusedAsExpected: cases.filter((c) => !c.moved && 'refusedAsExpected' in c && c.refusedAsExpected).length,
      picture: { runs: pr.length, maxAbsDiff: pr.reduce((m, r) => Math.max(m, r.maxAbsDiff, r.pictureXMaxAbsDiff), 0), pixelsFollow: pr.filter((r) => r.pixelsFollow).length },
      blender: py ? { runs: br.length, maxAbsDiff: br.reduce((m, r) => Math.max(m, r.maxAbsDiff), 0), maxRelDiff: br.reduce((m, r) => Math.max(m, r.maxAbsDiff / Math.max(1, r.maxAbs)), 0), allSimulationZone: br.every((r) => r.simulationZone), version: br[0]?.blender ?? null } : 'Blender 없이 돌림(--blender 없음)',
    },
    cases,
  }
}

export function main(argv = process.argv.slice(2)) {
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined }
  const text = JSON.stringify(measureAll(Number(arg('--frames') ?? 60), arg('--blender')), null, 1), out = arg('--out')
  if (out) writeFileSync(out, text + '\n'); else process.stdout.write(text + '\n')
}
