/**
 * MAX-FEEDBACK-01 — Max 패치의 되먹임 고리 → 점화식 → 그림 쪽 보통 구조(식 노드 + 식 그림) · Blender Simulation Zone spec.
 * 등급: unit(새로 만든 .maxpat 글 · 진짜 분석기 · 진짜 결과 바퀴 SimLive · 진짜 식 그림 계산). 기준 수열은 Max 뜻 모형(RECONSTRUCTED — 실제 Max 실행 아님).
 * 확인하는 뜻: ① 읽은 점화식 = 손으로 적은 정답 = 상자를 선 따라 도는 모형 ② 옮긴 식 노드가 **실제 결과 바퀴**에서 같은 수열을 냄(프레임마다) ③ 그 값이 식 그림의 x로 들어가 화소가 따라 바뀜
 * ④ 받는 꼴이 아니면 이유와 함께 거절(비슷한 식으로 바꾸지 않음) ⑤ 작품에 넣기는 명령 한 묶음(Undo 한 번).
 */
import { describe, expect, it } from 'vitest'
import { analyzeMaxpat } from './maxpat-analyze.ts'
import { parseMaxpat } from './maxpat-source.ts'
import { eqToExpr, eqToGnSpec, feedbackOffers, inputSeries, keptLost, readFeedback, runEq, simulateLoop, stepsOf } from './max-feedback.ts'
import { feedbackCases, type FbCase } from './max-feedback.fixture.ts'
import { FB_PICTURE, feedbackPictureOps } from './max-feedback-project.ts'
import { createSeedProject } from '../model/seed.ts'
import { executeTransaction } from '../model/commands.ts'
import { SimLive } from './sim-live.ts'
import { pictureLayers, pictureRaster, pictureColor } from './expr-picture.ts'
import type { Project } from '../model/types.ts'

const analyze = (c: FbCase) => { const r = parseMaxpat(c.text, `${c.name}.maxpat`); if (!r.ok) throw new Error(r.error); return analyzeMaxpat(r.source) }
const N = 60, DT = 1 / 30
const truth = (c: FbCase, xs: number[]) => { const y: number[] = []; for (let n = 0; n < xs.length; n++) y.push(c.step!(n - c.steps! >= 0 ? y[n - c.steps!]! : (c.init ?? 0), xs[n]!)); return y }
const maxDiff = (a: number[], b: number[]) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i]!)), a.length === b.length ? 0 : Infinity)
function put(c: FbCase): { p: Project; ids: { input: string | null; loop: string; picture: string } } {
  const a = analyze(c), offer = feedbackOffers(a)[0]!, seed = createSeedProject()
  const r = feedbackPictureOps(seed, offer, 't', { input: 't < 1.5 * dt ? 1 : 0' }); if ('error' in r) throw new Error(r.error) // 견줄 입력: 첫 걸음에만 1
  const tx = executeTransaction({ document: seed, revision: 0 }, { id: 'fb', label: 'fb', origin: 'user', ops: r.ops }); if (!tx.ok) throw new Error(tx.error.message)
  return { p: tx.state.document, ids: r.ids }
}

describe('MAX-FEEDBACK-01 고리 → 점화식', () => {
  const ok = feedbackCases().filter((c) => c.ok), no = feedbackCases().filter((c) => !c.ok)
  it('새로 만든 패치가 충분함: 옮길 것 5개 이상(계수·지연·모양이 서로 다름) · 거절할 것 여럿', () => { expect(ok.length).toBeGreaterThanOrEqual(5); expect(no.length).toBeGreaterThanOrEqual(4); expect(new Set(ok.map((c) => c.steps)).size).toBeGreaterThanOrEqual(5) })
  for (const c of ok) it(`${c.name}: 읽은 점화식 = 손으로 적은 정답 = 상자를 선 따라 도는 모형(${N}걸음 · 입력 셋)`, () => {
    const a = analyze(c); expect(a.loops).toHaveLength(1)
    const r = readFeedback(a, a.loops[0]!); if (!r.ok) throw new Error(r.why)
    expect(stepsOf(r.eq)).toBe(c.steps); expect(r.eq.hasInput).toBe(c.hasInput); expect(r.eq.init).toBe(c.init ?? 0)
    for (const input of [{ mode: 'impulse', amp: 1 }, { mode: 'step', amp: 0.25 }, { mode: 'sine', amp: 0.7, w: 0.37 }] as const) {
      const xs = inputSeries(input, N), want = truth(c, xs), sim = simulateLoop(a, a.loops[0]!, xs, c.steps!)
      if (!Array.isArray(sim)) throw new Error(sim.error)
      expect(maxDiff(runEq(r.eq, xs, c.steps!), want)).toBe(0)
      expect(maxDiff(sim, want)).toBe(0)
      if (c.hasInput && input.mode === 'impulse') expect(want.some((v, i) => i > 0 && v !== 0)).toBe(true) // 되먹임이 실제로 돎(첫 걸음 뒤에도 값이 남)
    }
  })
  for (const c of no) it(`${c.name}: 옮기지 않고 이유를 말함("${c.why}")`, () => {
    const a = analyze(c); expect(a.loops.length).toBeGreaterThanOrEqual(1)
    const offers = feedbackOffers(a)
    expect(offers.every((o) => !o.read.ok && !o.expr && !o.gn)).toBe(true)
    expect(offers.map((o) => (o.read.ok ? '' : o.read.why)).join(' / ')).toContain(c.why!)
  })
  it('잃는 것을 적음: 신호 고리는 ms → 프레임, 제어 고리는 두드림 → 프레임', () => {
    const [comb, , , , , , counter] = ok
    const a = analyze(comb!), r = readFeedback(a, a.loops[0]!); if (!r.ok) throw new Error(r.why)
    expect(keptLost(r.eq, 3).lost.join(' ')).toMatch(/100 ms.*3프레임/)
    const b = analyze(counter!), q = readFeedback(b, b.loops[0]!); if (!q.ok) throw new Error(q.why)
    expect(keptLost(q.eq, 1).lost.join(' ')).toContain('두드릴')
    expect(eqToExpr(r.eq, 99)).toHaveProperty('error'); expect(eqToGnSpec(r.eq, 0)).toHaveProperty('error')
  })
})

describe('MAX-FEEDBACK-01 그림 쪽으로 옮김 — 실제 결과 바퀴', () => {
  for (const c of feedbackCases().filter((x) => x.ok)) it(`${c.name}: 식 노드가 프레임마다 같은 수열 · 식 그림의 x와 화소가 따라감`, () => {
    const { p, ids } = put(c), book = new SimLive(), got: number[] = [], px: number[] = []
    const xs = c.hasInput ? inputSeries({ mode: 'impulse', amp: 1 }, N) : inputSeries({ mode: 'socket' }, N), want = truth(c, xs)
    let t = 0
    for (let n = 0; n < N; n++) {
      t += DT
      const live = book.step(p, t, DT)
      got.push(live.get(ids.loop)!)
      const layer = pictureLayers(p, t, undefined, live).layers.find((l) => l.id === ids.picture)!
      expect(layer.problem).toBeNull(); px.push(layer.x)
    }
    expect(maxDiff(got, want)).toBeLessThan(1e-9)
    expect(maxDiff(px, want)).toBeLessThan(1e-9)
    expect(book.exprs.get(ids.loop)!.finite).toBe(true)
    // 화소: (u, v) = (0.25, 0.5) 칸의 색 = 그 값의 색(그림 식이 그 점에서 x)
    const k = want.findIndex((v, i) => i > 2 && Math.abs(v) > 0.05), v = want[k]!
    const r = pictureRaster(FB_PICTURE, v, 0, DT, 2, 1); if (typeof r === 'string') throw new Error(r)
    expect([...r.slice(0, 3)]).toEqual([...Uint8ClampedArray.from(pictureColor(v * Math.sin(0.25 * 2 * Math.PI) * (0.5 + 0.5 * Math.cos(0))))]) // 2×1 그림의 첫 칸 가운데 = (0.25, 0.5)
    expect([...pictureRaster(FB_PICTURE, 0, 0, DT, 2, 1) as Uint8ClampedArray].slice(0, 3)).not.toEqual([...r.slice(0, 3)])
  })
  it('작품에 넣기 = 명령 한 묶음: 노드 셋·연결 셋 · 결과의 그림에 이어짐 · 옮긴 식은 사람이 고치는 보통 식', () => {
    const c = feedbackCases()[0]!, { p, ids } = put(c), seed = createSeedProject()
    expect(Object.keys(p.composition.nodes).length - Object.keys(seed.composition.nodes).length).toBe(3)
    expect(Object.keys(p.composition.edges).length - Object.keys(seed.composition.edges).length).toBe(3)
    expect(p.composition.nodes[ids.loop]!.code).toEqual({ lang: 'expr', source: 'y = (x + delay(y, 2 * dt) * 0.9); y' })
    expect(pictureLayers(p, 0.1).layers.some((l) => l.id === ids.picture)).toBe(true)
    // 처음 값이 있는 제어 고리: 더하기는 0에서 센 것 + 처음 값(같은 수열) · 곱하기는 "아직 0이면 처음 값에서"
    const dec = feedbackOffers(analyze(feedbackCases().find((x) => x.name === 'decay-float')!))[0]!
    expect(dec.expr).toBe('y = (y == 0 ? 1 : y) * 0.85; y'); expect(dec.lost.join(' ')).toContain('처음 값에서 다시 시작')
  })
})
