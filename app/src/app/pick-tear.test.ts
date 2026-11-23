import { describe, expect, it, vi } from 'vitest'
import type { ExternalItem } from '../loop/external-fragment.ts'
import type { TdStructure } from '../loop/td-structure.ts'
import { tearStepToLibrary } from './pick-tear.ts'

const S: TdStructure = { v: 1, root: '/project1/out1', ops: [
  { path: '/project1/noise1', name: 'noise1', type: 'noiseTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [{ name: 'period', label: 'Period', value: 4, mode: 'constant' }] },
  { path: '/project1/out1', name: 'out1', type: 'outTOP', family: 'TOP', x: 200, y: 0, inputs: ['/project1/noise1'], refs: [], pars: [] },
] }

describe('고른 외부 단계 하나를 라이브러리로(R0-PICK-TEAR-01)', () => {
  it('그 단계만 넣고(위쪽은 안 넣음) 바깥과 이어지던 자리를 기억한다 — 한 일을 글로 돌려준다', () => {
    const got: ExternalItem[] = []
    const said = tearStepToLibrary(S, 'td', '/project1/out1', (it) => { got.push(it); return null })
    expect(got.length).toBe(1)
    const item = got[0]!
    expect(item.ops.map((o) => o.path)).toEqual(['/project1/out1'])
    expect(item.sockets).toEqual([expect.objectContaining({ from: '/project1/noise1', to: '/project1/out1' })])
    expect(said).toContain('단계 1개 · 바깥 연결 1곳')
  })
  it('구조를 못 받았으면 넣지 않고 그렇게 말한다', () => {
    const add = vi.fn((_item: ExternalItem) => null)
    expect(tearStepToLibrary(null, 'blender', '/Front', add)).toContain('아직 Blender 구조를 못 받았어요')
    expect(add).not.toHaveBeenCalled()
  })
  it('그 단계가 지금 구조에 없으면 넣지 않고 이유를 돌려준다(다른 것을 대신 넣지 않음)', () => {
    const add = vi.fn((_item: ExternalItem) => null)
    expect(tearStepToLibrary(S, 'td', '/project1/gone', add)).toContain('지금 구조에 없어요')
    expect(add).not.toHaveBeenCalled()
  })
  it('라이브러리가 거절하면(가득 참 등) 그 이유를 그대로 돌려준다', () => {
    expect(tearStepToLibrary(S, 'td', '/project1/noise1', () => '라이브러리가 가득 찼어요')).toBe('라이브러리가 가득 찼어요')
  })
})
