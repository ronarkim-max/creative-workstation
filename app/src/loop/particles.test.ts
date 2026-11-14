// CW-305/306 실제 입자 시뮬레이션 + 바람 → 입자 → 소리 한 바퀴. 등급 unit(그리기 픽셀은 rasterize — 화면 그리기와 같은 위치).
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import { parseProject, serializeProject } from '../model/session.ts'
import type { Project } from '../model/types.ts'
import { controlAt } from './control-graph.ts'
import { fmVoices } from './fm.ts'
import { ParticleSim, isSimNode, rasterize, resultSimIds, simExampleProject, simSettings, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { plan, supportLine } from './plan.ts'

const hash = (px: Uint8ClampedArray) => { let h = 2166136261; for (let i = 0; i < px.length; i += 4) h = Math.imul(h ^ px[i]!, 16777619) >>> 0; return h }
const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 't', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
/** 결과 화면 고리와 같은 일: 시각마다 그래프의 force를 읽어 한 단계, 정렬도를 live로 */
function run(p: Project, seconds: number) {
  const n = p.composition.nodes[SIM]!, s = simSettings(n), sim = new ParticleSim(s.count, s.seed)
  const coh: number[] = [], idx: (number | null)[] = []
  for (let t = 0; t < seconds; t += 1 / 30) {
    sim.step(1 / 30, s, controlAt(p, SIM, 'force', t))
    const live = new Map([[SIM, sim.coherence()]])
    coh.push(sim.coherence())
    idx.push(fmVoices(p, t, () => 1, undefined, live).voices.get('node-audio-fm')?.index ?? null)
  }
  return { sim, coh, idx }
}

describe('CW-305 실제 입자 시뮬레이션', () => {
  it('같은 seed·같은 입력이면 같은 상태(결정적), seed가 다르면 다른 픽셀', () => {
    const a = new ParticleSim(200, 3), b = new ParticleSim(200, 3), c = new ParticleSim(200, 4)
    for (let i = 0; i < 60; i++) for (const s of [a, b, c]) s.step(1 / 30, { speed: 1, coupling: 0.5, noise: 0.3 }, 1)
    expect(hash(rasterize(a, 64, 64))).toBe(hash(rasterize(b, 64, 64)))
    expect(hash(rasterize(a, 64, 64))).not.toBe(hash(rasterize(c, 64, 64)))
  })
  it('결합이 크고 잡음이 작으면 정렬도가 오르고(모임), 결합 0·잡음 1이면 낮게 남는다(흩어짐) — 실제 상태의 변화', () => {
    const order = (coupling: number, noise: number) => { const s = new ParticleSim(400, 9); for (let i = 0; i < 240; i++) s.step(1 / 30, { speed: 1, coupling, noise }, 1); return s.coherence() }
    expect(order(0.9, 0.05)).toBeGreaterThan(0.6)
    expect(order(0, 1)).toBeLessThan(0.25)
  })
  it('force(그래프 입력)가 크면 더 멀리 움직인다 · 비정상 force·dt는 상태를 망치지 않는다', () => {
    const moved = (f: number) => { const s = new ParticleSim(100, 1), x0 = Float32Array.from(s.x); for (let i = 0; i < 30; i++) s.step(1 / 30, { speed: 1, coupling: 0, noise: 0 }, f); let d = 0; for (let i = 0; i < 100; i++) d += Math.abs(Math.sin(Math.PI * (s.x[i]! - x0[i]!))); return d }
    expect(moved(2)).toBeGreaterThan(moved(0) * 1.5)
    const s = new ParticleSim(50, 2); s.step(Number.NaN, { speed: 1, coupling: 0.5, noise: 0.5 }, 1); s.step(1 / 30, { speed: 1, coupling: 0.5, noise: 0.5 }, Number.NaN)
    for (let i = 0; i < 50; i++) expect(Number.isFinite(s.x[i]!) && Number.isFinite(s.a[i]!)).toBe(true)
  })
})

describe('CW-306 바람 → 입자 → 소리 (한 작품)', () => {
  it('예제 작품은 v3로 저장·다시 열리고, plan이 입자 = 실제 시뮬레이션, 소리 = 입자 정렬도를 거쳐 실제 소리라고 말한다', () => {
    const p = simExampleProject()
    const again = parseProject(serializeProject(p))
    expect(again.ok).toBe(true)
    expect(resultSimIds(p)).toEqual([SIM])
    const pl = plan(p), ex = (id: string) => pl.nodes.find((n) => n.id === id)!.executors
    expect(ex(SIM)).toEqual(expect.arrayContaining(['sim', 'web-audio']))
    expect(ex('node-sensor-noise')).toEqual(['sim']) // 바람은 입자를 움직이고, 소리에는 입자 **상태**를 거쳐서만 닿음(같은 순간 직접 연결 아님 — 그렇게 말함)
    expect(ex('node-mapper')).not.toContain('mock-visual') // MOCK 입자 노드가 없으니 MOCK 그림도 없음
    expect(supportLine(p.composition.nodes[SIM]!, ex(SIM))).toBe('visual · 실제 입자 시뮬레이션 · 정렬도가 실제 소리 조절')
    expect(pl.nodes.find((n) => n.id === SIM)!.replay!.grade).toBe('needs-state')
  })
  it('소리의 변조 지수는 입자 정렬도를 따른다(지수 = 기본 지수 × 정렬도)', () => {
    const { coh, idx } = run(simExampleProject(), 4)
    const base = simExampleProject().composition.nodes['node-audio-fm']!.params.find((x) => x.id === 'index')!.base
    coh.forEach((c, i) => expect(idx[i]!).toBeCloseTo(base * Math.min(2, c), 6))
    expect(new Set(idx.map((v) => v!.toFixed(3))).size).toBeGreaterThan(10) // 실제로 변함
  })
  it('구조를 바꾸면 그림·소리가 함께 바뀐다: Coupling 값 · 바람 → 입자 연결 끊기 · 입자 → 소리 끊기', () => {
    const p = simExampleProject(), base = run(p, 3)
    const tight = run(apply(p, [{ type: 'param.set', args: { nodeId: SIM, paramId: 'coupling', base: 1 } }, { type: 'param.set', args: { nodeId: SIM, paramId: 'noise', base: 0 } }]), 3)
    expect(tight.coh.at(-1)!).toBeGreaterThan(base.coh.at(-1)! + 0.1)
    expect(hash(rasterize(tight.sim, 64, 64))).not.toBe(hash(rasterize(base.sim, 64, 64)))
    const noWind = run(apply(p, [{ type: 'edge.disconnect', args: { edgeId: 'edge-mapper-sim' } }]), 3)
    expect(hash(rasterize(noWind.sim, 64, 64))).not.toBe(hash(rasterize(base.sim, 64, 64)))
    const noSound = run(apply(p, [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } }]), 3)
    expect(noSound.idx.every((v) => v === 0)).toBe(true) // 소리는 입자에서만 조절받았음 → 0
  })
  it('두 전혀 다른 그래프(입자 → 결과 · 입자 없음)는 다른 실제 출력을 만든다 — 입자 노드를 지우면 결과에서 사라짐', () => {
    const p = simExampleProject()
    const gone = apply(p, [{ type: 'node.remove', args: { nodeId: SIM } }])
    expect(resultSimIds(gone)).toEqual([])
    expect(isSimNode(gone.composition.nodes[SIM])).toBe(false)
    expect(plan(gone).nodes.some((n) => n.executors.includes('sim'))).toBe(false)
  })
})
