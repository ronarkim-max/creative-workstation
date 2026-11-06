// CW-008 문서 진실성: 매뉴얼이 지금 실제로 되는 것보다 적게도, 많게도 말하지 않는다.
import { describe, expect, it } from 'vitest'
import { MANUAL } from './manual-data'

const byId = (id: string) => MANUAL.find((e) => e.id === id)!.body

describe('CW-008 매뉴얼 진실성', () => {
  it('노드 편집: 소리·조절 노드는 실제 소리 계산에 쓰이고 나머지는 Mock이라고 말한다(전엔 "실행하지 않는다")', () => {
    const body = byId('nodes')
    expect(body).not.toContain('실행하지 않습니다')
    expect(body).toContain('실제 소리')
    expect(body).toContain('Mock')
  })
  it('결과 보기: 실제 소리는 "소리 켜기" 뒤, 외부 그림이 없을 때만 Mock', () => {
    expect(byId('result')).toContain('실제 소리(Web Audio)')
    expect(byId('result')).toContain('Mock')
  })
})
