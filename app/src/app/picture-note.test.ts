// PK-02 / DEF-02: 짓기 뒤 그림 상태를 '연결됨' 하나로 뭉개지 않고 사람에게 정확히 말하는지
import { describe, expect, it } from 'vitest'
import { buildPictureText, pictureNoteText } from './external-picture.tsx'

describe('PK-02 짓기 뒤 그림 상태 문장', () => {
  it('짓는 중 · 다시 시작 중 · 안 오는 이유를 각각 말하고, 다 됐으면 조용하다', () => {
    expect(pictureNoteText('Blender', 'picture:building')).toMatch(/짓는 중/)
    expect(pictureNoteText('Blender', 'picture:recovering')).toMatch(/다시 시작/)
    expect(pictureNoteText('Blender', 'picture:no-frames:Blender 창이 가려지거나 최소화')).toBe('Blender 그림이 안 와요 · Blender 창이 가려지거나 최소화')
    expect(pictureNoteText('Blender', 'picture:ready')).toBeNull()
  })
  it('짓기 결과 한 줄: 앞뒤 장 번호 · 복구됨 · 이유', () => {
    expect(buildPictureText({ state: 'ready', framesBefore: 40, framesAfter: 41 })).toContain('40→41')
    expect(buildPictureText({ state: 'recovered', framesBefore: 40, framesAfter: 44 })).toMatch(/다시 시작했고 돌아왔어요/)
    expect(buildPictureText({ state: 'no-frames', framesBefore: 40, framesAfter: 40, reason: '그리기 실패: X' })).toContain('그리기 실패: X')
    expect(buildPictureText(undefined)).toBe('')
  })
})
