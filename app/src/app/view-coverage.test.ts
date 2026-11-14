import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { resultCoverage } from './view.ts'

describe('Q-06 결과가 실제로 읽는 노드', () => {
  it('예제는 모두 반영(입자는 고정 이름, 센서·Mapper·FM은 실제 소리가 연결대로), 붙인 것·끊긴 FM은 반영 안 됨', () => {
    const p = createSeedProject()
    const c = resultCoverage(p)
    expect([...c.entries()].sort()).toEqual([['node-audio-fm', 'wired'], ['node-mapper', 'wired'], ['node-particle-motion', 'fixed'], ['node-result', 'wired'], ['node-sensor-noise', 'wired']].sort()) // 센서는 실제 소리의 조절 입력 위쪽(연결대로)
    const copy = { ...structuredClone(p.composition.nodes['node-mapper']!), id: 'm2' }
    p.composition.nodes['m2'] = copy; p.composition.nodeOrder.push('m2')
    delete p.composition.edges['edge-audio-result']
    const c2 = resultCoverage(p)
    expect(c2.has('m2')).toBe(false)
    expect(c2.has('node-audio-fm')).toBe(false) // 결과에 안 이어진 소리는 소리 나지 않음
    expect(c2.get('node-mapper')).toBe('fixed') // MOCK 그림은 고정 이름으로 여전히 읽음
    expect(c2.get('node-sensor-noise')).toBe('fixed')
  })
})
