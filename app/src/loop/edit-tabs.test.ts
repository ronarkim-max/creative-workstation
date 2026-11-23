/** APP-RUN-01 — 편집 탭 목록은 화면 상태일 뿐: 열고 닫기가 앱 실행·연결 함수를 부르지 않음(파일 글로 확인) */
import { describe, expect, it } from 'vitest'
import { editTabs } from './edit-tabs.ts'
import SRC from './edit-tabs.ts?raw'

describe('edit-tabs', () => {
  it('열기·닫기·같은 것 두 번 열어도 하나', () => {
    editTabs.reset(); let n = 0; const off = editTabs.subscribe(() => n++)
    editTabs.open('td'); editTabs.open('td'); expect([...editTabs.get()]).toEqual(['td']); expect(n).toBe(1)
    editTabs.close('td'); editTabs.close('td'); expect(editTabs.has('td')).toBe(false); expect(n).toBe(2)
    off()
  })
  it('다리(creativeConnections)·데스크톱 실행 함수를 부르지 않음', () => {
    expect(SRC).not.toMatch(/creativeConnections|appRun|stop\w*Picture|start\w*Picture|stopMax|startMax/)
  })
})
