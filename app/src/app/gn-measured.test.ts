/** Codex 5차: GnGraph 노드 크기 기억 — 지운 노드·다른 그래프·같은 id의 다른 노드에 옛 크기를 넘기지 않음. 등급: unit(순수). */
import { describe, expect, it } from 'vitest'
import { boxShape, measuredFor, recordMeasured } from './gn-measured.ts'
import type { GnNode } from '../loop/blend-sidecar.ts'

const node = (name: string, type = 'ShaderNodeRGB', o: Partial<GnNode> = {}): GnNode => ({ name, type, label: '', location: [0, 0], inputs: [{ name: 'Fac', index: 0, dir: 'in', type: 'VALUE', value: 0.5, linked: false, editable: true }], outputs: [{ name: 'Color', index: 0, dir: 'out', type: 'RGBA', linked: false, editable: false }], ...o })
const box = (n: GnNode) => ({ id: n.name, node: n })

describe('gn-measured', () => {
  it('같은 id·같은 모양이면 넘김 · 값만 바뀌어도 같은 모양', () => {
    const a = node('A'); let m = recordMeasured({}, [box(a)], [{ id: 'A', width: 180, height: 90 }])
    const a2 = node('A', 'ShaderNodeRGB', { inputs: [{ ...a.inputs[0]!, value: 0.9 }] })
    expect(measuredFor(m, 'A', a2)).toEqual({ width: 180, height: 90 })
    m = recordMeasured(m, [box(a2)], []); expect(Object.keys(m)).toEqual(['A'])
  })
  it('같은 id라도 종류·이어짐·소켓이 다르면 옛 크기를 안 넘김', () => {
    const a = node('A'); const m = recordMeasured({}, [box(a)], [{ id: 'A', width: 180, height: 90 }])
    expect(measuredFor(m, 'A', node('A', 'ShaderNodeInvert'))).toBeUndefined()
    expect(measuredFor(m, 'A', node('A', 'ShaderNodeRGB', { inputs: [{ ...a.inputs[0]!, linked: true }] }))).toBeUndefined()
    expect(measuredFor(m, 'A', node('A', 'ShaderNodeRGB', { inputs: [] }))).toBeUndefined()
    expect(boxShape(a)).not.toBe(boxShape(node('A', 'ShaderNodeRGB', { label: '다른 이름표' })))
    expect(measuredFor(m, 'A', node('A', 'ShaderNodeRGB', { inputs: [{ ...a.inputs[0]!, editable: false }] })), '값 칸이 없어짐(editable)').toBeUndefined()
  })
  it('지운 노드는 버림 — 다른 id를 100번 더하고 지워도 기억은 지금 노드 수만큼', () => {
    let m = recordMeasured({}, [], [])
    const keep = node('Keep')
    for (let i = 0; i < 100; i++) { const t = node(`T${i}`); m = recordMeasured(m, [box(keep), box(t)], [{ id: t.name, width: 100, height: 50 }, { id: 'Keep', width: 120, height: 60 }]) }
    m = recordMeasured(m, [box(keep)], [])
    expect(Object.keys(m)).toEqual(['Keep'])
  })
  it('바뀐 것이 없으면 같은 물체(다시 그리기 고리 없음)', () => {
    const a = node('A'); const m = recordMeasured({}, [box(a)], [{ id: 'A', width: 180, height: 90 }])
    expect(recordMeasured(m, [box(a)], [{ id: 'A', width: 180, height: 90 }])).toBe(m)
  })
})
