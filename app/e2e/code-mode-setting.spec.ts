/**
 * D5(12-02 과제별 라우터 — 옛 CM-08 한 줄을 바꿈) · CM-08 화면 시험(사용자 11-26 13:3x "재벤치 뒤 결정" — 그동안 설정 칸에 켜기 한 줄 · 12-02부터 임시 기본 켬): 명령 검색 '설정'의 '코드 모드(하이브리드)' 한 줄 —
 * 기본 꺼짐 · 누르면 켬(데스크톱에 보냄 — 이 화면 시험에서는 가짜 다리로 보낸 값을 받음) · 이 컴퓨터에 기억(다시 열어도 켬) · 끄면 꺼짐.
 * 등급: e2e(진짜 앱 화면 · 데스크톱 다리는 가짜 — 데스크톱이 실제로 그 모드로 부르는 것은 desktop/cm-setting.test.cjs).
 */
import { test, expect } from './fixtures.ts'
import type { Page } from '@playwright/test'

const openLine = async (page: Page) => {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('AI 길')
  return page.getByRole('option', { name: /^AI 길: / }).first()
}

test('D5 AI 길 한 줄: 기본 Auto · 누르면 Direct(데스크톱에 보냄) · 이 컴퓨터에 기억 · Code Mode · 다시 Auto', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cmSent: string[] }
    w.__cmSent = []
    const extra = { codeModeSet: async (on: boolean, mode?: string) => { w.__cmSent.push(`${on}:${mode}`); return { on, mode, next: null, env: 'off', effective: { hybrid: on, write: on } } } }
    // 앱이 creativeConnections를 읽기 전에 붙여 둠(다른 다리 함수는 없음 = 브라우저와 같음)
    Object.defineProperty(globalThis, 'creativeConnections', { configurable: true, get: () => extra })
  })
  await page.goto('/')
  let line = await openLine(page)
  await expect(line).toHaveText(/AI 길: Auto\(과제마다 고름\) — 다음 AI 부름: 과제마다 Direct 또는 Code Mode\(쓰기 후보까지\) · 누르면 Direct\(직접 도구만\)/)
  if (process.env.CW_SHOT) await page.screenshot({ path: `${process.env.CW_SHOT}/d5-line-auto.png` })
  await line.click()
  line = await openLine(page)
  await expect(line).toHaveText(/AI 길: Direct\(직접 도구만\) — 다음 AI 부름: 직접 도구만 · 누르면 Code Mode/)
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => (globalThis as unknown as { __cmSent: string[] }).__cmSent)).toEqual(['true:auto', 'false:direct'])
  expect(await page.evaluate(() => (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem('cw.codeMode.v1'))).toBe('{"on":false,"mode":"direct"}')
  await page.reload()
  line = await openLine(page)
  await expect(line).toHaveText(/AI 길: Direct/) // 사람이 고른 길은 기본값이 덮지 않음
  await line.click()
  line = await openLine(page)
  await expect(line).toHaveText(/AI 길: Code Mode\(cm_\* 도구만\)/)
  if (process.env.CW_SHOT) await page.screenshot({ path: `${process.env.CW_SHOT}/d5-line-code-mode.png` })
  await line.click()
  line = await openLine(page)
  await expect(line).toHaveText(/AI 길: Auto/)
  expect(errors).toEqual([])
})
