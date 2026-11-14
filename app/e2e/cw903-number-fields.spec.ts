/**
 * CW-903 "어떤 panel에 가도 control 의미와 정밀 입력/Undo 동일" — 패널마다 숫자 칸의 뜻이 Inspector와 같은가(진짜 브라우저 · 실제 버튼).
 * 11-14 찾은 결함: 장면 막대의 템포(BPM) 칸은 키보드로 "140"을 치면 첫 글자 "1"이 범위 밖이라 버려져 칠 수 없었음 → 공통 숫자 칸(NumberField)으로 고침.
 * 같은 뜻: 치는 동안은 초안 · Enter·칸 떠나기 = 반영(실행 취소 한 칸) · Esc = 취소 · 범위 밖 = 반영 안 하고 이유 · 화살표 = 한 칸.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

async function sceneBar(page: Page) {
  await page.goto('/?start=work1'); await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '장면' }).click()
  const bar = page.getByRole('region', { name: '장면' })
  await bar.getByLabel('박자 켜기').check()
  return bar
}
const undoTitle = async (page: Page) => { await page.getByRole('button', { name: '구조', exact: true }).click(); const t = await page.getByRole('button', { name: '실행 취소' }).getAttribute('title'); await page.getByRole('button', { name: '결과', exact: true }).click(); return t }

test('CW-903 템포 칸: 키보드로 쳐서 Enter = 반영(실행 취소 한 칸) · Esc = 취소 · 범위 밖은 이유를 말하고 그대로 · 화살표 한 칸 — Inspector 숫자 칸과 같은 뜻', async ({ page }) => {
  test.setTimeout(90_000)
  const bar = await sceneBar(page), bpm = bar.getByRole('spinbutton', { name: '템포(BPM)' })
  await expect(bpm).toHaveValue('120')
  await bpm.click(); await page.keyboard.press('Control+a'); await page.keyboard.type('140'); await page.keyboard.press('Enter')
  await expect(bpm).toHaveValue('140'); expect(await undoTitle(page)).toMatch(/박자: 140 BPM/)
  await bpm.click(); await page.keyboard.press('Control+a'); await page.keyboard.type('95'); await page.keyboard.press('Escape')
  await expect(bpm).toHaveValue('140')
  await bpm.click(); await page.keyboard.press('Control+a'); await page.keyboard.type('5'); await page.keyboard.press('Enter')
  await expect(bpm).toHaveValue('140'); await expect(bar.getByTestId('number-field-why')).toContainText('20~400 사이여야 해요')
  expect(await undoTitle(page)).toMatch(/박자: 140 BPM/) // 범위 밖은 기록에 안 쌓임
  await bpm.click(); await page.keyboard.press('ArrowUp'); await expect(bpm).toHaveValue('141')
  await page.keyboard.press('Shift+ArrowDown'); await expect(bpm).toHaveValue('131')
  const beats = bar.getByRole('spinbutton', { name: '마디당 박' })
  await beats.click(); await page.keyboard.press('Control+a'); await page.keyboard.type('12'); await page.keyboard.press('Tab')
  await expect(beats).toHaveValue('12'); expect(await undoTitle(page)).toMatch(/131 BPM · 12박/)
})
