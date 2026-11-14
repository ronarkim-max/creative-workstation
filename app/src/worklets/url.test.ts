import { describe, expect, it } from 'vitest'
import { workletBase, workletUrl } from './url.ts'

describe('WORKLET-FILE-BASE 처리기 파일 주소', () => {
  it("기본 빌드(BASE_URL '/')에서도 문서 기준 상대 경로 — file:// 배포본에서 드라이브 뿌리를 가리키지 않는다", () => {
    expect(workletBase('/')).toBe('./')
    expect(workletBase(undefined)).toBe('./')
    expect(workletUrl('cw-tap').startsWith('/')).toBe(false)
    expect(workletUrl('cw-tap')).toMatch(/assets\/cw-tap-worklet\.js$/)
  })
  it('따로 정한 base는 그대로', () => {
    expect(workletBase('./')).toBe('./')
    expect(workletBase('/sub/')).toBe('/sub/')
  })
})
