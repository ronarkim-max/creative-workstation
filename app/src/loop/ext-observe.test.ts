import { describe, expect, it } from 'vitest'
import { observeDiff } from './ext-observe.ts'
import type { TdOp, TdStructure } from './td-structure.ts'

const op = (path: string, extra: Partial<TdOp> = {}): TdOp => ({ path, name: path.split('/').at(-1)!, type: 'x', family: 'BOX', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'value', label: '값', value: 1, mode: 'constant' }], ...extra })
const S = (...ops: TdOp[]): TdStructure => ({ v: 1, root: '/max', ops })

describe('D9-2 바깥에서 바뀐 것(관측 묶음)', () => {
  it('T03: 사람이 바깥 창에서 더함·지움·선·값 바꿈 → 묶음 하나', () => {
    const a = S(op('/max/osc'), op('/max/gain', { inputs: ['/max/osc'] }))
    const b = S(op('/max/osc', { pars: [{ name: 'value', label: '값', value: 3, mode: 'constant' }] }), op('/max/new'))
    expect(observeDiff(a, b)).toEqual({ added: ['new (/max/new)'], removed: ['gain (/max/gain)'], rewired: [], values: ['osc.값 1 → 3'] })
    expect(observeDiff(S(op('/max/g')), S(op('/max/g', { inputs: ['/max/x'] }))).rewired).toEqual(['g'])
  })
  it('T04: 우리가 지은 ai_ 물체·우리가 넣은 값은 echo라 안 보임 · 식이 정하는 값도 안 보임', () => {
    const a = S(op('/max/osc'))
    const b = S(op('/max/osc', { pars: [{ name: 'value', label: '값', value: 5, mode: 'constant' }] }), op('/max/ai_ab12cd_b1'), op('/cw_probe/x'))
    expect(observeDiff(a, b, new Map([['/max/osc.value', 5]]))).toEqual({ added: [], removed: [], rewired: [], values: [] })
    const e = (v: number): TdOp => op('/td/n', { pars: [{ name: 'tx', label: 'tx', value: v, mode: 'expression' }] })
    expect(observeDiff(S(e(1)), S(e(2))).values).toEqual([])
  })
  it('T07: 바깥 프로그램이 자기 실행 취소로 되돌린 것도 결과로 보임(무엇을 눌렀는지는 모름)', () => {
    const before = S(op('/max/a'), op('/max/b')), undone = S(op('/max/a'))
    expect(observeDiff(before, undone).removed).toEqual(['b (/max/b)'])
  })
})
