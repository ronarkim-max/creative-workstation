// PK-12 1단계: AI 제안이 새로 만든 실행 계약 문제만 고치기 반복의 문제로 · 원래 있던 문제·외부 연결 없음은 AI 탓 아님. 등급: unit.
import { describe, expect, it } from 'vitest'
import { contractDelta, withContract } from './evidence-observer.ts'
import { aiCanvasProject, exprNode } from './templates.ts'
import { writeNode, readNode } from './mesh.ts'
import type { Project } from '../model/types.ts'
import type { CommandState } from '../model/commands.ts'

const clone = (p: Project): Project => JSON.parse(JSON.stringify(p))
const add = (p: Project, ...ns: ReturnType<typeof exprNode>[]) => { for (const n of ns) { p.composition.nodes[n.id] = n; p.composition.nodeOrder.push(n.id) } }

describe('PK-12 계약 근거가 붙은 AI 관찰', () => {
  it('제안이 새로 만든 두 번 계산·빈 보내기는 문제, 계산 주인은 사실', () => {
    const before = aiCanvasProject('a'), after = clone(before)
    add(after, readNode('node-r', { program: 'td', path: '/x', chan: 'c' }, 'r', 0, 1), exprNode('node-e1', 'x*2'), exprNode('node-e2', 'x * 2'), writeNode('node-w', { program: 'blender', path: '/O', par: 'p', label: 'p' }, 'p'))
    const c = after.composition
    for (const [id, t] of [['e1', 'node-e1'], ['e2', 'node-e2']] as const) { c.edges[id] = { id, source: { nodeId: 'node-r', portId: 'value' }, target: { nodeId: t, portId: 'in' } }; c.edgeOrder.push(id) }
    const d = contractDelta(before, after)
    expect(d.problems.some((x) => /같은 식·같은 입력이 2번/.test(x))).toBe(true)
    expect(d.problems.some((x) => /들어오는 값이 없어/.test(x))).toBe(true)
    expect(d.facts[0]).toMatch(/^계산 주인: /)
    expect(d.problems.some((x) => /구조를 아직 받지 않았어요|이어져 있지 않아요/.test(x))).toBe(false) // 연결 상태는 AI 탓 아님
  })
  it('원래 있던 문제는 새 문제로 세지 않음', () => {
    const before = aiCanvasProject('b')
    add(before, writeNode('node-w', { program: 'blender', path: '/O', par: 'p', label: 'p' }, 'p'))
    expect(contractDelta(before, clone(before)).problems).toEqual([])
  })
  it('withContract는 안쪽 관찰(실제 출력)을 그대로 두고 더하기만', () => {
    const doc = aiCanvasProject('c'), base = { document: doc } as unknown as CommandState
    const inner = () => ({ facts: ['출력 바뀜'], problems: ['안쪽 문제'] })
    const o = withContract(base, inner)({ ok: true, proposal: { transaction: { id: 't', label: 'x', origin: 'ai', ops: [] } } } as never)
    expect(o.problems[0]).toBe('안쪽 문제'); expect(o.facts[0]).toBe('출력 바뀜')
  })
})
