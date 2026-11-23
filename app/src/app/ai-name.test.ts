// AI 이름(2026-11-07 사용자 요청): Claude를 고르면 버튼·알림·실행 취소 이름이 "Claude", Codex면 "GPT", 나머지는 "로컬 AI". 등급: unit.
import { describe, expect, it } from 'vitest'
import { aiName, aiNameOf, setAIModel } from './ai-name.ts'
import { localAIError } from './local-ai-error.ts'

describe('고른 AI의 이름', () => {
  it('구독 CLI는 그 이름, Ollama 모델은 로컬 AI', () => {
    expect(aiNameOf('cli:claude')).toBe('Claude')
    expect(aiNameOf('cli:codex')).toBe('GPT')
    expect(aiNameOf('qwen3:4b-instruct')).toBe('로컬 AI')
  })
  it('고르면 오류 글의 이름도 따라 바뀐다', () => {
    setAIModel('cli:claude')
    expect(aiName()).toBe('Claude')
    expect(localAIError(new Error('Claude (구독 · Claude Code CLI)가 240초 안에 답하지 않았어요'))).toMatch(/^Claude: /)
    setAIModel('qwen3:4b-instruct')
    expect(localAIError(new Error('x'))).toBe('로컬 AI: x')
  })
})
