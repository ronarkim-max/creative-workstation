import { describe, expect, it } from 'vitest'
import { localAIError } from './local-ai-error.ts'

describe('AI-ERR-TEXT: 로컬 AI 오류 글', () => {
  it('Electron 개발용 머리말을 떼고, 꺼진 Ollama는 할 일을 말한다(원래 원인은 뒤에 남김)', () => {
    const m = localAIError(new Error("Error invoking remote method 'cw:local-ai': Error: Local AI unavailable: connect ECONNREFUSED 127.0.0.1:11434"))
    expect(m).toMatch(/^로컬 AI\(Ollama\)가 켜져 있지 않아/)
    expect(m).toContain('ECONNREFUSED 127.0.0.1:11434')
    expect(m).not.toContain('Error invoking remote method')
  })
  it('다른 오류는 "로컬 AI: …"로, 머리말만 뗀다', () => {
    expect(localAIError(new Error("Error invoking remote method 'cw:local-ai': Error: model not found"))).toBe('로컬 AI: model not found')
    expect(localAIError('')).toBe('로컬 AI: 응답 실패')
  })
})
