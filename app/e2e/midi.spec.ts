/**
 * PD-12 GAP-025 MIDI 우클릭 배우기. 등급: e2e(진짜 브라우저 · 가짜 MIDI 장치 `?fakeMidi=1` — 진짜 장치 안 씀, NIGHT-SENSOR-01).
 * 구조에서 조절 입력 우클릭 → "MIDI 노브로 움직이기" → 노브를 돌리면(가짜) 그 입력에 MIDI 입력 노드가 이어지고 → 실행 취소 한 번이면 둘 다 없어짐.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('PD-12 GAP-025: 조절 입력 우클릭 → MIDI 배우기 → 가짜 노브 → 이어짐(가짜라고 보임) → 실행 취소 한 칸', async ({ page }) => {
  await page.goto('/?start=work1&fakeMidi=1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const form = page.locator('.react-flow__node').filter({ hasText: '3D 형태' })
  await form.locator('.port-row', { hasText: 'Push' }).click({ button: 'right' })
  const menu = page.getByRole('menu', { name: '단자 메뉴' })
  await expect(menu).toBeVisible()
  await menu.getByRole('menuitem', { name: 'MIDI 노브로 움직이기(배우기)' }).click()
  await expect(page.locator('.midi-learn')).toContainText('MIDI 노브를 돌려 주세요')
  await expect(page.locator('.midi-learn')).toContainText('가짜 MIDI(시험)')
  await page.evaluate(() => (globalThis as unknown as { cwFakeMidi: { cc(a: number, b: number, c: number): void } }).cwFakeMidi.cc(1, 74, 127))
  await expect(page.locator('.midi-learn')).toHaveCount(0)
  const node = page.locator('.react-flow__node').filter({ hasText: '가짜 MIDI(시험) CC74' })
  await expect(node).toHaveCount(1)
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /MIDI 배우기: CC74/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(node).toHaveCount(0)
})

test('PD-12 GAP-025: 배우는 중 Esc = 취소(노브를 돌려도 아무것도 안 바뀜)', async ({ page }) => {
  await page.goto('/?start=work1&fakeMidi=1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.locator('.react-flow__node').filter({ hasText: '3D 형태' }).locator('.port-row', { hasText: 'Pulse' }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'MIDI 노브로 움직이기(배우기)' }).click()
  await expect(page.locator('.midi-learn')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.midi-learn')).toHaveCount(0)
  await page.evaluate(() => (globalThis as unknown as { cwFakeMidi: { cc(a: number, b: number, c: number): void } }).cwFakeMidi.cc(1, 20, 64))
  await expect(page.locator('.react-flow__node').filter({ hasText: 'MIDI' })).toHaveCount(0)
})
