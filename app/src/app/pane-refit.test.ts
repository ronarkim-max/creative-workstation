import { describe, expect, it } from 'vitest'
import { bigResize } from './pane-refit'
describe('PANE-REFIT bigResize', () => {
  it('처음 크기는 맞추지 않는다(React Flow fitView가 함)', () => { expect(bigResize(null, { w: 800, h: 400 })).toBe(false) })
  it('구조 ↔ 나란히처럼 폭이 크게 바뀌면 맞춘다', () => { expect(bigResize({ w: 1200, h: 400 }, { w: 700, h: 400 })).toBe(true) })
  it('선 하나 빼서 아래 목록이 한 줄 줄어든 정도의 높이 변화는 그대로 둔다', () => { expect(bigResize({ w: 800, h: 400 }, { w: 800, h: 428 })).toBe(false) })
  it('높이가 크게 바뀌면 맞춘다', () => { expect(bigResize({ w: 800, h: 400 }, { w: 800, h: 560 })).toBe(true) })
})
