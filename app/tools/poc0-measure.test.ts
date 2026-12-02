import { expect, it } from 'vitest'
import { patchOf } from './poc0-measure.ts'
import { parsePd } from '../src/model/pd-record.ts'

it('PoC-0 M1 패치: 신호 상자 n개(osc~·*~ 쌍) + dac~ 하나 · 선 3개씩', () => {
  for (const n of [50, 400]) {
    const d = parsePd(patchOf(n))
    expect(d.nodes.length).toBe(n + 1); expect(d.edges.length).toBe(3 * (n / 2)); expect(d.problems).toEqual([])
  }
})
