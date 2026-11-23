import { describe, expect, it } from 'vitest'
import { pictureChip } from './picture-chip.ts'
import { OLD_TD_TEXT } from './td-paste-line.ts'

describe('결과 화면 상태 칩(짧게)', () => {
  it('옛 다리·알림·실패·기다림', () => {
    expect(pictureChip('TD', 'waiting', OLD_TD_TEXT)).toBe('TD ✗ 다리 옛것')
    expect(pictureChip('TD', 'waiting', 'TouchDesigner 그림이 안 와요 · x')).toBe('TD ! 알림')
    expect(pictureChip('TD', 'failed', null)).toBe('TD ✗ 못 받음')
    expect(pictureChip('TD', 'waiting', null)).toBe('TD … 기다림')
    expect(pictureChip('Blender', 'unavailable', null)).toBe('Blender — 앱에서만')
  })
})
