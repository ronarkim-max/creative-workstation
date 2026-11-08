/**
 * PD-12 CW-402·GAP-008: 검토한 변경을 작품 박자의 다음 마디에 적용(Shadow 준비→arm→commit). 등급: e2e(진짜 브라우저 · 실제 결과 시계).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('PD-12 박자에 맞춰 적용: 모의 제안 → 박자 켜기(실행 취소 한 칸) → 다음 마디에 예약 → 목표 시각에 적용 · 실행 취소로 되돌림', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '나란히', exact: true }).click()
  await page.getByRole('switch', { name: 'AI 요청' }).or(page.getByRole('button', { name: 'AI 요청', exact: true })).first().click()
  const ai = page.getByRole('region', { name: 'AI 요청' })
  await ai.locator('summary', { hasText: '모의 제안 시험' }).click()
  await ai.getByRole('button', { name: '선택 대상에 제안 만들기' }).click()
  await page.getByRole('switch', { name: '변경 검토' }).or(page.getByRole('button', { name: '변경 검토', exact: true })).first().click()
  const sched = page.getByRole('group', { name: '박자에 맞춰 적용' })
  await expect(sched).toBeVisible()
  await sched.getByRole('button', { name: /박자 켜기/ }).click()
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /박자: 120 BPM/)
  await sched.getByLabel('적용 시점').selectOption('bar')
  await sched.getByRole('button', { name: '박자에 맞춰 적용' }).click()
  await expect(page.locator('body')).toContainText('다음 마디(')
  await expect(page.locator('body')).toContainText('적용했어요 — 목표', { timeout: 6000 })
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /모의 제안/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /박자: 120 BPM/)
})
