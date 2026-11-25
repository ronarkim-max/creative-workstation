import { describe, expect, it } from 'vitest'
import { pickAt, spanOfConnection, spanOfObject, statementSpans } from './pd-select.ts'

const P = 'obj 10 10 osc~ 220;\nmsg 10 40 \\$1 15;\nobj 10 70 dac~;\nconnect 0 0 2 0;\nconnect 1 0 2 1;\n'
describe('PD-INTEG Pd 구조 ↔ 패치 글 선택 맞춤', () => {
  it('문장 자리 · 메시지 안 탈출한 세미콜론은 끊지 않음', () => {
    expect(statementSpans(P).map((s) => s.head)).toEqual(['obj', 'msg', 'obj', 'connect', 'connect'])
    expect(statementSpans('msg 0 0 a \\; b 1;').length).toBe(1)
  })
  it('상자 i·선 → 그 문장, 커서 → 상자·선(서로 되돌아옴)', () => {
    const s = spanOfObject(P, 2)!; expect(P.slice(s.start, s.end)).toBe('obj 10 70 dac~;')
    expect(pickAt(P, s.start + 3)).toEqual({ kind: 'object', i: 2 })
    const c = spanOfConnection(P, [1, 0, 2, 1])!; expect(P.slice(c.start, c.end)).toBe('connect 1 0 2 1;')
    expect(pickAt(P, c.start)).toEqual({ kind: 'connection', c: [1, 0, 2, 1] })
  })
  it('clear 뒤부터 다시 셈(Pd 만들기 차례와 같음)', () => {
    const q = 'obj 0 0 f;\nclear;\nobj 1 1 osc~;\n'
    const s = spanOfObject(q, 0)!; expect(q.slice(s.start, s.end)).toBe('obj 1 1 osc~;')
    expect(pickAt(q, 1)).toEqual({ kind: 'object', i: 0 }) // clear 전 상자(지금은 없는 것)도 그 차례로 — 구조에 없으면 화면은 못 고름
  })
})
