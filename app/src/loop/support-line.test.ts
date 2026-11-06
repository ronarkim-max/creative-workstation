// CW-208 실행 지원 표시: 노드 머리 한 줄이 plan(무엇이 실제로 읽나)과 같고, 연결 하나를 끊으면 표시도 바뀐다.
import { describe, expect, it } from 'vitest'
import { executeTransaction } from '../model/commands.ts'
import { createSeedProject } from '../model/seed.ts'
import type { Project } from '../model/types.ts'
import { plan, supportLine } from './plan.ts'

const lines = (p: Project) => new Map(plan(p).nodes.filter((n) => n.origin === 'graph').map((n) => [n.id, supportLine(p.composition.nodes[n.id]!, n.executors)]))

describe('CW-208 노드 머리 한 줄 = plan', () => {
  it('예제: FM은 실제 소리, Mapper는 실제 소리 조절 + 그림은 Mock(전에는 그냥 "Mock"), 바람은 Mock 신호가 실제 소리를 조절, 입자는 Mock', () => {
    const l = lines(createSeedProject())
    expect(l.get('node-audio-fm')).toBe('audio · 실제 소리(Web Audio)')
    expect(l.get('node-mapper')).toBe('mapper · 실제 소리 조절에 쓰임 · 그림은 Mock')
    expect(l.get('node-sensor-noise')).toBe('source · Mock 신호 → 실제 소리 조절 · 그림은 Mock')
    expect(l.get('node-particle-motion')).toBe('visual · Mock')
    expect(l.get('node-result')).toBe('output · 결과 출력') // 전에는 "Mock" — 실제 소리가 여기로 나간다
  })
  it('소리 → 결과 연결을 끊으면: FM·Mapper·바람에서 "실제 소리"가 사라진다(지어내지 않음)', () => {
    const p = createSeedProject()
    const edge = Object.values(p.composition.edges).find((e) => e.source.nodeId === 'node-audio-fm')!
    const r = executeTransaction({ document: p, revision: 0 }, { id: 'cut', label: 'cut', origin: 'user', ops: [{ type: 'edge.disconnect', args: { edgeId: edge.id } }] })
    if (!r.ok) throw new Error(r.error.message)
    const l = lines(r.state.document)
    for (const id of ['node-audio-fm', 'node-mapper', 'node-sensor-noise']) expect(l.get(id)).not.toContain('실제 소리')
    expect(l.get('node-mapper')).toBe('mapper · Mock') // 그림만 남음
  })
})
