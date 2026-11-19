import { describe, expect, it } from 'vitest'
import { refusedText } from './external-picture.tsx'
import { OLD_TD_TEXT, TD_PASTE_LINE } from './td-paste-line.ts'

describe('CW-BRIDGE-HOME: 옛 TD 다리 알림', () => {
  it('옛 스크립트·인사 없음 → 짧은 글(줄은 복사 단추) · 틀린 비밀 값은 다른 글', () => {
    expect(refusedText('TouchDesigner', 'refused:old-script')).toBe(OLD_TD_TEXT)
    expect(refusedText('TouchDesigner', 'refused:no-hello')).toBe(OLD_TD_TEXT)
    expect(refusedText('TouchDesigner', 'refused:bad-token')).not.toBe(OLD_TD_TEXT)
    expect(refusedText('TouchDesigner', 'connected')).toBeNull()
  })
  it('붙여 넣는 줄은 고정 자리를 가리키고 실행본 폴더·사용자 이름·비밀 값이 없음', () => {
    expect(TD_PASTE_LINE).toContain("'Documents', 'Creative-Workstation', 'bridge', 'touchdesigner_autostart.py'")
    expect(TD_PASTE_LINE).not.toMatch(/<이 폴더>|C:\\|token/i)
  })
})
