import { describe, expect, it } from 'vitest'
import { executeTransaction } from './commands.ts'
import { analyzeExecution } from './execution.ts'
import { BLOCK_REASON_TEXT, delayFixOps } from './fixes.ts'
import { createSeedProject } from './seed.ts'
import type { Project } from './types.ts'

/** 예제 Mapper 입력을 더하기로 바꾸고 Mapper 출력 → 자기 입력(Delay 없음)을 이은 작품 */
function withLoop(): Project {
  const p = createSeedProject()
  const port = p.composition.nodes['node-mapper']!.ports.find((x) => x.id === 'in')!
  port.accepts = 'multi'; port.combine = 'control-sum'
  p.composition.edges.loop = { id: 'loop', source: { nodeId: 'node-mapper', portId: 'out' }, target: { nodeId: 'node-mapper', portId: 'in' } }
  p.composition.edgeOrder.push('loop')
  return p
}
const blocked = (p: Project) => { const r = analyzeExecution(p.composition); return r.ok ? r.edges.filter((e) => e.status === 'blocked') : [] }

describe('Q-12 0-지연 고리 한 번에 풀기(사람이 고를 때만)', () => {
  it('고리 연결 사이에 Delay 1을 넣는 한 거래 → 판정이 실행 가능으로, 원래 연결은 Delay를 지나 그대로', () => {
    const p = withLoop()
    expect(blocked(p).map((e) => e.edgeId)).toEqual(['loop'])
    const ops = delayFixOps(p, 'loop', 'node-fix-1')!
    const r = executeTransaction({ document: p, revision: 0 }, { id: 't', label: 'Delay 넣어 고리 풀기', origin: 'user', ops })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const after = r.state.document
    expect(blocked(after)).toEqual([])
    const d = after.composition.nodes['node-fix-1']!
    expect(d.delay).toEqual({ amount: 1, unit: 'control-ticks' })
    const into = (id: string, port: string) => after.composition.edgeOrder.map((x) => after.composition.edges[x]!).filter((e) => e.target.nodeId === id && e.target.portId === port).map((e) => e.source.nodeId)
    expect(into('node-fix-1', 'in')).toEqual(['node-mapper'])
    expect(into('node-mapper', 'in').sort()).toEqual(['node-fix-1', 'node-sensor-noise'])
    expect(p.composition.edges.loop, '원래 작품은 그대로(새 문서로만)').toBeTruthy()
  })

  it('없는 연결·종류가 다른 연결·이미 있는 ID는 고치기를 지어내지 않음', () => {
    const p = withLoop()
    expect(delayFixOps(p, 'nope', 'node-fix-1')).toBeNull()
    expect(delayFixOps(p, 'loop', 'node-mapper')).toBeNull()
    p.composition.nodes['node-mapper']!.ports.find((x) => x.id === 'out')!.domain = 'audio'
    expect(delayFixOps(p, 'loop', 'node-fix-1')).toBeNull()
  })

  it('막힌 이유마다 사람 말이 있다', () => {
    for (const text of Object.values(BLOCK_REASON_TEXT)) expect(text.length).toBeGreaterThan(5)
  })
})
