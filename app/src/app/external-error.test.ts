import { describe, expect, it } from 'vitest'
import { externalError } from './external-error.ts'

describe('EXT-ERR-TEXT 외부 연결 실패 글', () => {
  it('Electron 개발용 머리말을 떼고, 대답 없는 경우 할 일을 말한다(원문은 남김)', () => {
    const m = externalError(new Error("Error invoking remote method 'cw:blender': Error: Blender bridge did not reply within 1500 ms"), 'Blender')
    expect(m).not.toContain('Error invoking remote method')
    expect(m).toContain('Blender가 대답하지 않았어요')
    expect(m).toContain('Blender bridge did not reply within 1500 ms')
  })
  it('다른 실패는 머리말만 떼고 그대로 보인다', () => {
    expect(externalError(new Error("Error invoking remote method 'cw:osc': Error: value out of range"), 'Max')).toBe('연결 실패 · value out of range')
  })
  it('글이 없으면 기본 문장', () => {
    expect(externalError(undefined, 'Max')).toBe('연결 실패 · 응답을 받지 못했습니다.')
  })
})
