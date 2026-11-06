import { describe, expect, it } from 'vitest'
import { describeResult, frozenNames } from './external-edits.ts'

describe('Q-18 실행하지 않은 식을 숨기지 않음(사용자 선택 "값으로 넣고 알리기")', () => {
  it('데스크톱이 보내지 않은 것 + TD가 안전 목록 밖이라 실행 안 한 것을 합쳐 이름으로 보인다', () => {
    const r = { status: 'applied' as const, frozen: ['turn.tx'], detail: '2 expression(s) not on the safe list were set as their recorded value: look.tz, turn.tx' }
    expect(frozenNames(r)).toEqual(['turn.tx', 'look.tz'])
    const plug = describeResult('td', r, '끼웠어요', 'plug')
    expect(plug).toContain('식 2개(turn.tx, look.tz)는 안전 목록 밖이라 실행하지 않고 그때 값으로 넣었어요')
    expect(plug).toContain('원래 식은 라이브러리 조각에 그대로')
    const branch = describeResult('td', { status: 'applied', detail: '1 recorded expression(s) not on the safe list were not applied (the copy keeps the current one): turn.rotate' }, '복사본', 'branch')
    expect(branch).toContain('기록의 식 1개(turn.rotate)는 실행하지 않았어요')
  })
  it('바꾼 것이 없으면 덧붙이지 않음', () => {
    expect(describeResult('td', { status: 'applied', detail: '' }, '끼웠어요', 'plug')).toBe('끼웠어요 · TouchDesigner가 적용했다고 답했어요 · 실행 취소로 되돌리기')
  })
})
