/**
 * CM-08 화면 시험(사용자 11-26 13:3x "재벤치 뒤 결정" — 그동안 설정 칸에 켜기 한 줄 · 12-02부터 임시 기본 켬): 명령 검색 '설정'의 '코드 모드(하이브리드)' 한 줄 —
 * 기본 꺼짐 · 누르면 켬(데스크톱에 보냄 — 이 화면 시험에서는 가짜 다리로 보낸 값을 받음) · 이 컴퓨터에 기억(다시 열어도 켬) · 끄면 꺼짐.
 * 등급: e2e(진짜 앱 화면 · 데스크톱 다리는 가짜 — 데스크톱이 실제로 그 모드로 부르는 것은 desktop/cm-setting.test.cjs).
 */
import { test, expect } from './fixtures.ts'
import type { Page } from '@playwright/test'

const openLine = async (page: Page) => {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill('코드 모드')
  return page.getByRole('option', { name: /^코드 모드\(하이브리드\) / }).first()
}

test('CM-08 코드 모드 한 줄: 임시 기본 켬 · 끔 = 데스크톱에 보냄 · 이 컴퓨터에 기억(끔을 지킴) · 켬', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __cmSent: boolean[] }
    w.__cmSent = []
    const extra = { codeModeSet: async (on: boolean) => { w.__cmSent.push(on); return { on, env: 'off', effective: { hybrid: on, write: on } } } }
    // 앱이 creativeConnections를 읽기 전에 붙여 둠(다른 다리 함수는 없음 = 브라우저와 같음)
    Object.defineProperty(globalThis, 'creativeConnections', { configurable: true, get: () => extra })
  })
  await page.goto('/')
  let line = await openLine(page)
  // CM-08 12-02 사용자 답 '과제별 라우터' — 라우터 설계 전까지 임시 기본 켬(줄 글에 늘 보임)
  await expect(line).toHaveText(/코드 모드\(하이브리드\) 켜짐 — 다음 AI 부름: 하이브리드\(쓰기 후보까지\) · 기본 켬\(임시·라우터 대기\) · 누르면 끄기/)
  if (process.env.CW_SHOT) await page.screenshot({ path: `${process.env.CW_SHOT}/cm-line-on.png` })
  await line.click()
  line = await openLine(page)
  await expect(line).toHaveText(/코드 모드\(하이브리드\) 꺼짐 — 다음 AI 부름: 예전 길\(직접 도구만\) · 기본 켬\(임시·라우터 대기\) · 누르면 켜기/)
  if (process.env.CW_SHOT) await page.screenshot({ path: `${process.env.CW_SHOT}/cm-line-off.png` })
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => (globalThis as unknown as { __cmSent: boolean[] }).__cmSent)).toEqual([true, false])
  expect(await page.evaluate(() => (globalThis as unknown as { localStorage: { getItem(k: string): string | null } }).localStorage.getItem('cw.codeMode.v1'))).toBe('{"on":false}')
  await page.reload()
  line = await openLine(page)
  await expect(line).toHaveText(/꺼짐/) // 사람이 고른 끔은 새 기본값이 덮지 않음
  expect(await page.evaluate(() => (globalThis as unknown as { __cmSent: boolean[] }).__cmSent)).toEqual([false])
  await line.click()
  line = await openLine(page)
  await expect(line).toHaveText(/켜짐 — /)
  expect(errors).toEqual([])
})
