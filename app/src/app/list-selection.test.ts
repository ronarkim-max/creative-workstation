import { describe, expect, it } from 'vitest'
import { nextSelection, selectAll } from './list-selection.ts'

const order = ['a', 'b', 'c', 'd', 'e']
const none = { selection: [], anchor: null }
describe('UX-MULTISELECT 공통 고르기 규칙', () => {
  it('클릭은 그것만, 기준이 됨', () => {
    expect(nextSelection(order, { selection: ['a', 'b'], anchor: 'a' }, 'c')).toEqual({ selection: ['c'], anchor: 'c' })
  })
  it('Shift+클릭은 기준에서 거기까지(거꾸로도)', () => {
    const s1 = nextSelection(order, none, 'b')
    expect(nextSelection(order, s1, 'd', { shift: true }).selection).toEqual(['b', 'c', 'd'])
    expect(nextSelection(order, s1, 'a', { shift: true }).selection).toEqual(['a', 'b'])
  })
  it('Ctrl+클릭은 하나씩 더하고 빼며, 목록 순서를 지킨다', () => {
    let s = nextSelection(order, none, 'd')
    s = nextSelection(order, s, 'a', { ctrl: true })
    expect(s.selection).toEqual(['a', 'd'])
    s = nextSelection(order, s, 'd', { ctrl: true })
    expect(s.selection).toEqual(['a'])
  })
  it('Ctrl+Shift는 범위를 더한다', () => {
    let s = nextSelection(order, none, 'a')
    s = nextSelection(order, s, 'c', { ctrl: true })
    s = nextSelection(order, s, 'e', { ctrl: true, shift: true })
    expect(s.selection).toEqual(['a', 'c', 'd', 'e'])
  })
  it('목록에 없는 것은 무시, Ctrl+A는 전부', () => {
    expect(nextSelection(order, none, 'zz')).toEqual(none)
    expect(selectAll(order).selection).toEqual(order)
  })
})
