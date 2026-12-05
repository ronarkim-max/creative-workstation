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

describe('P3 — abstraction·[clone] 정의 안 이름', () => {
  const H = '#N canvas 0 0 400 300 12;\n'
  const def = (name: string, body: string) => ({ name, version: 1, text: H + body, sha256: 'x' })
  const run = (top: string, defs: ReturnType<typeof def>[]) => proposeIslands({ id: 't', pd: { patch: '', source: H + top, defs, use: Object.fromEntries(defs.map((d) => [d.name, 1])) } })
  it('정의 안 [r k]는 밖 [s k]와 한 섬 · 이름 없는 정의 인스턴스는 따로', () => {
    const p = run('#X obj 0 0 s k;\n#X obj 0 30 voice;\n#X obj 90 0 osc~;\n', [def('voice', '#X obj 0 0 r k;\n#X obj 0 30 outlet;\n')])
    expect(p.blocked).toEqual([]); expect(p.tiedBy.k).toEqual(['0', '1']); expect(p.islands).toEqual([['0', '1'], ['2']])
  })
  it('$1은 인스턴스 인자로 — 다른 인자면 안 묶이고 같은 인자면 묶임', () => {
    const v = [def('voice', '#X obj 0 0 r \\$1-in;\n')]
    expect(run('#X obj 0 0 voice a;\n#X obj 0 30 voice b;\n', v).islands).toEqual([['0'], ['1']])
    expect(run('#X obj 0 0 voice a;\n#X obj 0 30 voice a;\n', v).tiedBy['a-in']).toEqual(['0', '1'])
  })
  it('$0: 정의 안은 인스턴스마다 다름(안 묶음) · 맨 위는 같은 패치라 묶음', () => {
    expect(run('#X obj 0 0 voice;\n#X obj 0 30 voice;\n', [def('voice', '#X obj 0 0 s \\$0-x;\n#X obj 0 9 r \\$0-x;\n')]).islands).toEqual([['0'], ['1']])
    expect(run('#X obj 0 0 s \\$0-x;\n#X obj 0 30 r \\$0-x;\n', []).islands).toEqual([])
  })
  it('[clone]: 복제마다 $1 — 정의 안 [r g]가 밖과 이어지면 한 섬 · 정의 없거나 인자를 모르면 못 나눔', () => {
    const p = run('#X obj 0 0 clone voice 3;\n#X obj 0 30 s g;\n#X obj 90 0 osc~;\n', [def('voice', '#X obj 0 0 r g;\n#X obj 0 9 r v\\$1;\n')])
    expect(p.islands).toEqual([['0', '1'], ['2']])
    expect(run('#X obj 0 0 voice;\n#X obj 9 9 osc~;\n', []).blocked.join()).toContain('모르는 객체')
    expect(run('#X obj 0 0 voice;\n#X obj 9 9 osc~;\n', [def('voice', '#X obj 0 0 r \\$2;\n')]).blocked.join()).toContain('값을 모름')
    expect(proposeIslands({ id: 't', pd: { patch: '', source: H + '#X obj 0 0 voice;\n#X obj 9 9 osc~;\n', defs: [], use: { voice: 1 } } }).blocked.join()).toContain('정의가 작품에 없음')
  })
})

describe('P3 독립 검토 1차 3 — 엔진 전역 씨앗 · 실행 중 이름 바꾸기', () => {
  it('(a) [random]·[noise~]·[array random]은 엔진 하나의 전역 씨앗을 나눠 씀 → 서로 다른 덩어리여도 한 섬', () => {
    const two = 'obj 0 0 key;\nobj 0 30 random 100;\nobj 0 60 sig~;\nobj 0 90 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nobj 99 0 key;\nobj 99 30 random 100;\nobj 99 60 sig~;\nobj 99 90 dac~;\nconnect 4 0 5 0;\nconnect 5 0 6 0;\nconnect 6 0 7 0;'
    expect(proposeIslands(tr(two)).islands).toEqual([])
    expect(proposeIslands(tr('obj 0 0 noise~;\nobj 0 30 dac~;\nconnect 0 0 1 0;\nobj 99 0 random 3;\nobj 200 0 osc~ 1;')).islands).toEqual([['0', '1', '2'], ['3']])
  })
  it('(b) [list]로 만든 set이 이름 객체 입구로 → 이름 쓰는 덩어리 전부 한 섬 · 수만 내는 [f] → [tabread]는 그대로 나뉨', () => {
    const dyn = 'obj 0 0 r go;\nobj 0 30 list prepend set;\nobj 0 60 list trim;\nobj 0 90 tabread a;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 2 0 3 0;\nobj 99 0 table a;\nobj 200 0 table b;\nobj 300 0 osc~;\nobj 300 30 dac~;\nconnect 6 0 7 0;'
    const p = proposeIslands(tr(dyn))
    expect(p.islands).toEqual([['0', '1', '2', '3', '4', '5'], ['6', '7']]) // [table b]도 [tabread] 덩어리와 한 섬
    expect(Object.keys(p.tiedBy).join()).toContain('이름을 실행 중 바꿀 수 있는 길')
    const safe = 'obj 0 0 f;\nobj 0 30 tabread a;\nconnect 0 0 1 0;\nobj 99 0 table a;\nobj 200 0 table b;'
    expect(proposeIslands(tr(safe)).islands).toEqual([['0', '1', '2'], ['3']])
  })
})
