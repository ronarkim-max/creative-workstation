import { describe, expect, it } from 'vitest'
import { parseProject } from '../model/format.ts'
import { openErrorMessage } from './open-error.ts'

describe('OPEN-ERROR-KO-01 작품 파일 열기 실패 안내', () => {
  it('잘린 파일: 쉬운 말 · 위치(줄·글자) · 지금 작품은 그대로 · 원문은 괄호에 그대로', () => {
    const r = parseProject('{"format":"creative-workstation","version":3,"document":{"name":"손상 시험","nodes":[{"id":"a"')
    expect(r.ok).toBe(false)
    if (r.ok) return
    const m = openErrorMessage(r.error)
    expect(m).toMatch(/^파일을 열지 못했어요 — 파일이 중간에 잘렸거나/)
    expect(m).toContain('지금 작품은 그대로예요')
    expect(m).toContain(`(원문: ${r.error.message})`)
  })
  it('모든 오류 코드에 한국어 설명이 있음(모르는 코드도 빈 말이 아님)', () => {
    for (const code of ['invalid-input', 'too-large', 'invalid-json', 'too-deep', 'unsupported-schema', 'dangerous-key', 'non-finite-number', 'negative-zero', 'non-json-value', 'invalid-shape', 'unknown-field', 'invalid-document', 'new-code'] as const) {
      const m = openErrorMessage({ code: code as never, message: 'X' })
      expect(m).toMatch(/^파일을 열지 못했어요 — [가-힣]/)
      expect(m).toContain('(원문: X)')
    }
  })
  it('줄·글자 위치를 원문에서 꺼냄', () => {
    expect(openErrorMessage({ code: 'invalid-json', message: 'Not valid JSON: Unexpected end (line 1 column 91)' })).toContain('1번째 줄 91번째 글자 근처')
  })
})
