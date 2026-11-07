// CW-508 역발명 후보: 실제로 돌린 서로 다른 원리 · 원래 원리라고 하지 않음 · 구별 불가를 말함. 등급 unit.
import { describe, expect, it } from 'vitest'
import { ParticleSim } from './particles.ts'
import { windAt } from './signal.ts'
import { features, inverseCandidates } from './inverse.ts'

const dt = 1 / 30
describe('CW-508', () => {
  it('알려진 원인(바람 seed 7)에서 온 관찰: 바람 후보가 아주 가깝고, 모든 후보는 "재구성"이며 기준선(그대로 재생)은 원리가 아님', () => {
    const obs = Array.from({ length: 300 }, (_, i) => windAt(i * dt, 7, 0.5))
    const r = inverseCandidates(obs, dt)
    const sines = r.candidates.find((c) => c.principle === 'layered-sines')!
    expect(sines.distance).toBeLessThan(0.02)
    expect(sines.params.seed).toBe(7)
    expect(r.candidates.find((c) => c.principle === 'replay')!.kind).toBe('baseline')
    expect(r.candidates.filter((c) => c.principle !== 'replay').every((c) => c.kind === 'reconstruction')).toBe(true)
    expect(r.note).not.toContain('원래 원리를 찾았')
  })
  it('같은 결과·다른 알고리즘 반례: 평균·흔들림만 보존하면 바람과 입자 무리가 모두 가까워 "구별 불가"라고 말하고 둘 다 남김', () => {
    const sim = new ParticleSim(200, 5), obs: number[] = []
    for (let i = 0; i < 300; i++) { sim.step(dt, { speed: 1, coupling: 0.1, noise: 0.6 }, 0.5); obs.push(sim.coherence()) }
    const r = inverseCandidates(obs, dt, ['mean', 'spread'])
    expect(r.indistinguishable.length).toBeGreaterThanOrEqual(2)
    expect(r.note).toContain('가를 수 없어요')
    expect(r.candidates.length).toBe(3) // 가까운 것 하나만 남기지 않음
  })
  it('후보 곡선은 실제로 돌린 값(특징이 다시 계산됨) · 빈 관찰은 0 특징', () => {
    const obs = Array.from({ length: 120 }, (_, i) => Math.sin(i / 5))
    for (const c of inverseCandidates(obs, dt).candidates) expect(features(c.series, dt)).toEqual(c.features)
    expect(features([], dt).mean).toBe(0)
  })
})

describe('CW-508 후보 → 실제 노드', async () => {
  const { candidateOps } = await import('./invent.ts')
  const { executeTransaction } = await import('../model/commands.ts')
  const { simExampleProject } = await import('./particles.ts')
  const { controlAt } = await import('./control-graph.ts')
  it('겹친 사인 후보를 넣으면 Sensor(seed·rate)+식이 생기고, 식 출력이 후보 곡선과 같다(바람 seed 7 관찰)', () => {
    const obs = Array.from({ length: 300 }, (_, i) => 2 * windAt(i * dt, 7, 0.5) + 0.1)
    const c = inverseCandidates(obs, dt).candidates.find((x) => x.principle === 'layered-sines')!
    let n = 0
    const ops = candidateOps(simExampleProject(), c, () => `id${++n}`)!
    const r = executeTransaction({ document: simExampleProject(), revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const doc = r.state.document
    // 식 노드의 출력 = 어딘가에 이어지면 읽힘 — 여기선 식 노드 입력 쪽을 직접 계산해 비교
    for (const i of [10, 100, 250]) expect(controlAt(doc, 'id2', 'in', i * dt) * c.params.gain! + c.params.offset!).toBeCloseTo(c.series[i]!, 6)
    expect(candidateOps(simExampleProject(), inverseCandidates(obs, dt).candidates[0]!)).toBeNull() // 기준선(그대로 재생)은 원리가 아님
  })
})
