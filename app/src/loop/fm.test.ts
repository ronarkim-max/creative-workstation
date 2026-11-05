import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { FM_NODE, MAX_DEPTH_HZ, fmReachesResult, fmSettings } from './fm.ts'

describe('실제 소리: FM 설정(Chowning 1973)', () => {
  it('변조 깊이 = 지수 × 변조파 주파수, 지수 = FM Index × 조절(Mapper × 바람) × 꽂은 움직임', () => {
    const p = createSeedProject()
    const s = fmSettings(p, 0.5, 1, 1)
    expect(s.active).toBe(true)
    expect(s.carrier).toBe(220); expect(s.ratio).toBe(1); expect(s.modFreq).toBe(220)
    expect(s.index).toBeCloseTo(2.5 * 0.5)
    expect(s.depth).toBeCloseTo(2.5 * 0.5 * 220)
    expect(fmSettings(p, 0.5, 1, 2).index).toBeCloseTo(2.5)
    expect(fmSettings(p, 0, 1, 1).index).toBe(0) // 조절이 없으면 순수한 반송파(사인)
  })
  it('깊이는 안전 상한, 이상한 입력은 0으로', () => {
    const p = createSeedProject()
    p.composition.nodes[FM_NODE]!.params.find((x) => x.id === 'carrier')!.base = 2000
    p.composition.nodes[FM_NODE]!.params.find((x) => x.id === 'index')!.base = 10
    expect(fmSettings(p, 1, 2, 16).depth).toBe(MAX_DEPTH_HZ)
    expect(fmSettings(p, 1, Number.NaN, 1).index).toBe(0)
  })
  it('결과에 이어져 있지 않거나 소리 노드가 없으면 소리를 내지 않고 이유를 준다', () => {
    const p = createSeedProject()
    expect(fmReachesResult(p)).toBe(true)
    delete p.composition.edges['edge-audio-result']
    expect(fmSettings(p, 0.5, 1, 1)).toMatchObject({ active: false, reason: expect.stringContaining('이어져 있지 않아요') })
    delete p.composition.nodes[FM_NODE]
    expect(fmSettings(p, 0.5, 1, 1)).toMatchObject({ active: false, reason: expect.stringContaining('없어요') })
  })
})

describe('결과에 이어진 소리 노드마다 목소리(붙이거나 복제한 것도)', () => {
  it('결과의 소리 입력에 이어진 FM 노드만, 조절은 그 노드의 mod 입력에 이어진 Mapper에서', async () => {
    const { fmVoices } = await import('./fm.ts')
    const { controlAt } = await import('./control-graph.ts')
    const { windAt } = await import('./signal.ts')
    const p = createSeedProject()
    const one = fmVoices(p, 1, () => 1)
    expect([...one.voices.keys()]).toEqual([FM_NODE])
    expect(controlAt(p, FM_NODE, 'mod', 1)).toBeCloseTo(windAt(1, 7, 0.5) * 0.6 * 0.9) // 바람 × (amount 0.6 + offset 0) × (1 − 0.5 × smoothing 0.2) — 전과 같은 값
    // 복제한 FM(Carrier 440)을 결과에 이으면(원래 연결 대체) 그 목소리
    const copy = { ...structuredClone(p.composition.nodes[FM_NODE]!), id: 'fm-2', label: 'FM 2' }
    copy.params.find((x) => x.id === 'carrier')!.base = 440
    p.composition.nodes['fm-2'] = copy; p.composition.nodeOrder.push('fm-2')
    delete p.composition.edges['edge-audio-result']
    p.composition.edges['e2'] = { id: 'e2', source: { nodeId: 'fm-2', portId: 'out' }, target: { nodeId: 'node-result', portId: 'audio' } }
    const two = fmVoices(p, 1, () => 1)
    expect([...two.voices.keys()]).toEqual(['fm-2'])
    expect(two.voices.get('fm-2')!.carrier).toBe(440)
    expect(controlAt(p, 'fm-2', 'mod', 1)).toBe(0) // 조절 입력이 비어 있으면 순수한 반송파
    expect(two.voices.get('fm-2')!.index).toBe(0)
  })
})
