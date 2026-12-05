import { describe, expect, it } from 'vitest'
import { createSeedProject } from '../model/seed.ts'
import { resultCoverage } from './view.ts'

describe('Q-06 결과가 실제로 읽는 노드', () => {
  it('예제는 모두 연결대로 반영(MOCK-REMOVE-01: 입자도 이제 force 입력대로), 붙인 것·끊긴 FM은 반영 안 됨', () => {
    const p = createSeedProject()
    const c = resultCoverage(p)
    expect([...c.entries()].sort()).toEqual([['node-audio-fm', 'wired'], ['node-mapper', 'wired'], ['node-particle-motion', 'wired'], ['node-result', 'wired'], ['node-sensor-noise', 'wired']].sort()) // 센서는 실제 소리·궤도 입자의 조절 입력 위쪽(연결대로)
    const copy = { ...structuredClone(p.composition.nodes['node-mapper']!), id: 'm2' }
    p.composition.nodes['m2'] = copy; p.composition.nodeOrder.push('m2')
    delete p.composition.edges['edge-audio-result']
    const c2 = resultCoverage(p)
    expect(c2.has('m2')).toBe(false)
    expect(c2.has('node-audio-fm')).toBe(false) // 결과에 안 이어진 소리는 소리 나지 않음
    expect(c2.get('node-mapper')).toBe('wired') // 궤도 입자의 force 입력 위쪽(연결대로)
    expect(c2.get('node-sensor-noise')).toBe('wired')
    // 입자 force 연결도 끊으면 Mapper·센서는 아무도 안 읽음(전에는 고정 이름으로 읽었음)
    delete p.composition.edges['edge-mapper-particle']; p.composition.edgeOrder = p.composition.edgeOrder.filter((id) => id !== 'edge-mapper-particle')
    const c3 = resultCoverage(p)
    expect(c3.has('node-mapper')).toBe(false); expect(c3.has('node-sensor-noise')).toBe(false); expect(c3.get('node-particle-motion')).toBe('wired')
  })
})
