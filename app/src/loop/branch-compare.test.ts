/**
 * CW-602 "변화가 소리에서만/시각에서만/둘 다에 영향을 주는지 확인 가능하며 audio crossfade만으로 graph morph라고 주장하지 않는다" — 버전 나란히 재기.
 * 등급: unit(진짜 작품을 같은 시계·같은 seed로 다시 돌린 실제 출력 줄). 판단은 값을 바꾼 노드의 종류가 아니라 **다시 돌린 출력이 실제로 달라졌는지**로 한다.
 */
import { describe, expect, it } from 'vitest'
import { executeTransaction, type Op } from '../model/commands.ts'
import type { Project } from '../model/types.ts'
import { simExampleProject, SIM_NODE_TEMPLATE_ID as SIM } from './particles.ts'
import { AFFECTS_TEXT, compareVersions } from './branch-compare.ts'

const apply = (p: Project, ops: Op[]) => { const r = executeTransaction({ document: p, revision: 0 }, { id: 'x', label: 'x', origin: 'user', ops }); if (!r.ok) throw new Error(r.error.message); return r.state.document }
const base = simExampleProject()
const v = (id: string, ops: Op[]) => ({ id, name: id, base, document: apply(base, ops) })

describe('CW-602 버전이 어느 매체를 바꿨나', () => {
  it('소리 값만 바꾼 버전 = 소리만 · 입자를 바꾼 버전(정렬도가 소리로 감) = 둘 다 · 이름만 바꾼 버전 = 달라진 출력 없음 · 소리로 가는 길을 끊고 입자를 바꾼 버전 = 그림 쪽만', () => {
    const c = compareVersions({ name: '원래', document: base }, [
      v('sound', [{ type: 'param.set', args: { nodeId: 'node-audio-fm', paramId: 'index', base: 4 } }]),
      v('particles', [{ type: 'param.set', args: { nodeId: SIM, paramId: 'coupling', base: 0.9 } }]),
      v('rename', [{ type: 'node.rename', args: { nodeId: SIM, label: '새 이름' } } as Op]),
      v('picture', [{ type: 'edge.disconnect', args: { edgeId: 'edge-sim-fm' } }, { type: 'param.set', args: { nodeId: SIM, paramId: 'coupling', base: 0.9 } }]),
    ], 3)
    const affects = Object.fromEntries(c.columns.map((col) => [col.id, col.affects]))
    expect(affects.original).toBeNull()
    expect(affects.sound).toBe('sound')
    expect(affects.particles).toBe('both')
    expect(affects.rename).toBe('none')
    expect(affects.picture === 'both' || affects.picture === 'picture').toBe(true) // 길을 끊은 것 자체가 소리를 바꾸면 둘 다 — 실제 출력대로
    // 줄마다 매체가 붙고, 판정은 그 줄들의 "원래와 다름"에서만 나온다(지어내지 않음)
    for (const col of c.columns.slice(1)) {
      const i = c.columns.indexOf(col), hit = new Set(c.rows.filter((r) => r.differs[i]).map((r) => r.medium))
      expect(col.affects === 'both').toBe(hit.has('sound') && hit.has('picture'))
      expect(col.affects === 'none').toBe(hit.size === 0)
    }
    expect(AFFECTS_TEXT.sound).toBe('소리만 달라짐')
  })
})
