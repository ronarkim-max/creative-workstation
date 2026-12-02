import { describe, expect, it } from 'vitest'
import { proposeIslands } from './pd-island.ts'

const tr = (patch: string, source?: string) => ({ id: 't', pd: { patch, source } })

describe('P3 1조각 — 섬 나눔 제안(D2 제안만 · 실행 안 바꿈)', () => {
  it('이어지지 않은 두 덩어리 → 섬 둘 · 비용은 모름', () => {
    const p = proposeIslands(tr('obj 10 10 osc~ 440; obj 10 40 dac~; connect 0 0 1 0; obj 99 10 noise~; obj 99 40 dac~; connect 2 0 3 0;'))
    expect(p.blocked).toEqual([]); expect(p.islands).toEqual([['0', '1'], ['2', '3']]); expect(p.cost).toBe('unknown')
  })
  it('연결이 없어도 같은 이름(s/r · 배열 · 지연선)이면 한 섬 · 이유가 남음', () => {
    const p = proposeIslands(tr('obj 0 0 s x; obj 0 9 r x; obj 9 0 delwrite~ d 100; obj 9 9 delread~ d 10; obj 20 0 tabread t; obj 20 9 table t;'))
    expect(p.islands).toEqual([['0', '1'], ['2', '3'], ['4', '5']]) // 짝끼리는 서로 독립
    expect(proposeIslands(tr('obj 0 0 s x; obj 0 9 r x;')).islands).toEqual([])
    expect(p.tiedBy).toMatchObject({ x: ['0', '1'], d: ['2', '3'], t: ['4', '5'] })
  })
  it('하위 패치는 통째 한 단위 · 안의 [r]도 밖의 [s]와 묶음', () => {
    const src = '#N canvas 0 0 400 300 12;\n#X obj 10 10 s k;\n#N canvas 0 0 200 200 sub 0;\n#X obj 10 10 r k;\n#X restore 10 80 pd sub;\n#X obj 200 10 osc~;\n'
    const p = proposeIslands(tr('', src))
    expect(p.tiedBy.k).toEqual(['0', '1']); expect(p.islands).toEqual([['0', '1'], ['2']])
  })
  it('모르면 못 나눔: block~ · 이름 없는 send · ; 메시지 · abstraction', () => {
    const H = '#N canvas 0 0 400 300 12;\n', OSC = '#X obj 9 9 osc~;\n'
    const cases: [string, string][] = [['#X obj 0 0 block~ 128;\n', 'block~'], ['#X obj 0 0 send;\n', '이름 없음'], ['#X msg 0 0 \\; x 1;\n', ';'], ['#X obj 0 0 voice;\n', 'voice']]
    for (const [box, why] of cases) {
      const p = proposeIslands({ id: 't', pd: { patch: '', source: H + box + OSC, use: { voice: 1 } } })
      expect(p.islands).toEqual([]); expect(p.blocked.join()).toContain(why)
    }
    expect(proposeIslands({ id: 't', pd: { patch: '', source: H + OSC + OSC } }).islands).toEqual([['0'], ['1']]) // 같은 틀에서 막는 상자만 빼면 나뉨
  })
})
