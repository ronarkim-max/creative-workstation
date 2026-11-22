import { describe, expect, it } from 'vitest'
import { nearNotice } from './blend-near.ts'

const copy = `${'b'.repeat(64)}.blend`, want = [{ copy, name: 'tidewell.blend' }]
describe('OPEN-BLEND-NEAR-01 작품 파일 옆 장면 가져오기 알림', () => {
  it('가져옴 → 어디서 가져왔는지 한 줄(지문 같음) · 이미 있음 → 말 없음', () => {
    expect(nearNotice(want, { status: 'ok', results: [{ copy, state: 'imported', from: 'tidewell.blend' }] })).toBe('작품 파일 옆 tidewell.blend에서 장면을 가져왔어요(지문 같음)')
    expect(nearNotice(want, { status: 'ok', results: [{ copy, state: 'have' }] })).toBeNull()
  })
  it('지문이 다르면 가져오지 않았다고 정직하게 — 이름이 같아도', () => {
    const t = nearNotice(want, { status: 'ok', results: [{ copy, state: 'missing', mismatched: ['tidewell.blend'] }] })!
    expect(t).toContain('tidewell.blend(지문 bbbbbbbb…)이 이 컴퓨터에 없어요')
    expect(t).toContain('작품 파일 옆 tidewell.blend는 지문이 달라 가져오지 않았어요')
    expect(nearNotice(want, { status: 'ok', results: [{ copy, state: 'missing', mismatched: [] }] })).toContain('.blend가 없어요')
    expect(nearNotice(want, { status: 'error', why: '작품 파일 경로를 몰라요' })).toContain('작품 파일 경로를 몰라요')
  })
})
