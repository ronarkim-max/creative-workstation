/** PD-12 GAP-024 가벼운 미리보기. 등급: e2e(진짜 브라우저 · 명령 검색 · 이 컴퓨터에 기억). */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('PD-12 가벼운 미리보기: 명령 검색으로 3D 가볍게 → 결과에 늘 표시(작품·내보내기는 원래) · 작품 기록은 그대로 · 다시 원래로', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const undo = page.getByRole('button', { name: '실행 취소' })
  const before = await undo.getAttribute('title')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: '명령 검색' }).fill('3D 가볍게')
  await page.keyboard.press('Enter')
  const note = page.getByRole('note').filter({ hasText: '가벼운 미리보기' })
  await expect(note).toContainText('3D')
  await expect(note).toContainText('작품·내보내기는 원래 품질')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  expect(await undo.getAttribute('title')).toBe(before) // 작품 기록 안 바뀜
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.keyboard.press('Control+k')
  await page.getByRole('combobox', { name: '명령 검색' }).fill('3D 원래 품질')
  await page.keyboard.press('Enter')
  await expect(note).toHaveCount(0)
})
