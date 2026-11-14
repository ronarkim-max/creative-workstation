import { describe, expect, it } from 'vitest'
import { branchNoteText, editedMoment } from './branch-notes.ts'
import type { StructureMoment } from '../loop/td-structure.ts'

const moment = (at: number, rotate: number, extra: Record<string, unknown>[] = []): StructureMoment => ({ at, structure: { v: 1, root: '/p/out', ops: [
  { path: '/p/out', name: 'out', type: 'nullTOP', family: 'TOP', x: 0, y: 0, inputs: ['/p/turn'], refs: [], pars: [] },
  { path: '/p/turn', name: 'turn', type: 'transformTOP', family: 'TOP', x: 0, y: 0, inputs: [], refs: [], pars: [
    { name: 'rotate', label: 'Rotate', value: rotate, mode: 'constant' },
    { name: 'tx', label: 'Translate X', value: 0, mode: 'expression', expr: 'absTime.seconds' },
    { name: 'bypass', label: 'Bypass', value: false, mode: 'constant' },
    ...extra as never[],
  ] },
] } })

describe('TIMELINE-EDIT-01 새 분기로 — 그 순간 값 위에 바꾼 값만 얹음(기록은 그대로)', () => {
  it('바꾼 고정 값만 사본에 들어가고, 기록된 순간 객체는 바뀌지 않는다 · 식은 잠금 · 없는 자리는 뺀 것으로 알림', () => {
    const m = moment(1000, 3)
    const before = JSON.stringify(m)
    const r = editedMoment(m, [
      { path: '/p/turn', par: 'rotate', value: 45 },
      { path: '/p/turn', par: 'tx', value: 9 }, // 식 — 잠금
      { path: '/p/turn', par: 'bypass', value: 'yes' }, // 형이 다름 — 넣지 않음
      { path: '/p/gone', par: 'x', value: 1 },
    ])
    expect(JSON.stringify(m)).toBe(before) // 기록 그대로
    expect(r.moment.at).toBe(1000)
    const turn = r.moment.structure.ops[1]!
    expect(turn.pars.find((p) => p.name === 'rotate')!.value).toBe(45)
    expect(turn.pars.find((p) => p.name === 'tx')).toEqual({ name: 'tx', label: 'Translate X', value: 0, mode: 'expression', expr: 'absTime.seconds' })
    expect(turn.pars.find((p) => p.name === 'bypass')!.value).toBe(false)
    expect(r.changed).toEqual([{ op: 'turn', label: 'Rotate', before: 3, after: 45 }])
    expect(r.skipped).toEqual(['/p/gone.x'])
  })
  it('같은 값·NaN은 바꾼 것으로 세지 않는다', () => {
    const r = editedMoment(moment(1, 3), [{ path: '/p/turn', par: 'rotate', value: 3 }, { path: '/p/turn', par: 'bypass', value: false }])
    expect(r.changed).toEqual([])
    expect(editedMoment(moment(1, 3), [{ path: '/p/turn', par: 'rotate', value: Number.NaN }]).changed).toEqual([])
  })
  it('메모: 한 순간 / 구간(시작 순간·끝·기록 수·그 구간에 기록된 바뀜 — 기록에 있는 것만)', () => {
    const one = branchNoteText([moment(0, 3)], [{ op: 'turn', label: 'Rotate', before: 3, after: 45 }])
    expect(one).toMatch(/순간에서 갈라짐 · 바꾼 값: turn\.Rotate 3 → 45$/)
    const range = [moment(0, 3), moment(4000, 7), moment(9000, 7)]
    const t = branchNoteText(range, [])
    expect(t).toMatch(/^구간 .*–.*\(9초 · 기록 3개\)의 시작 순간에서 갈라짐/)
    expect(t).toContain('이 구간에 기록된 바뀜: turn.rotate')
    expect(t).toMatch(/바꾼 값 없음/)
    expect(branchNoteText([moment(0, 3), moment(1000, 3)], [])).toContain('이 구간에 기록된 바뀜 없음')
  })
})
