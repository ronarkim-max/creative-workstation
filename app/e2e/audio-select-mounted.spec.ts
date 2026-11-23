/**
 * PK-08 붙인 뒤(총괄, 요청 PK-08-mount): 결과 화면에서 "이 소리의 이 순간"을 골라 → 원인 후보(작품 1의 FM 노드) → 규칙 열기(구조 화면 그 노드) ·
 * 뜯기(라이브러리 항목). 등급: e2e(진짜 Chromium Web Audio — 귀로 듣기는 사람 몫).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('PK-08 결과 화면 소리 고르기: 파형 끌기 → FM 노드 후보 → 규칙 열기 · 뜯기', { tag: '@realtime' }, async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 1)
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await stage.hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  await expect(page.getByTestId('audio-plug-meter')).toHaveAttribute('data-audio-state', 'sounding')
  await page.waitForTimeout(3000) // 탭 고리 버퍼에 몇 초 쌓이게(실제 소리 시간)
  await stage.hover(); await page.getByRole('button', { name: '소리 고르기' }).click()
  const panel = page.getByRole('dialog', { name: '소리 고르기' })
  await expect(panel).toBeVisible()
  const wave = panel.getByTestId('audio-select-wave'), box = (await wave.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2); await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 5 }); await page.mouse.up()
  const cand = panel.getByTestId('audio-select-candidate').first()
  await expect(cand).toContainText(/Audio FM|node-audio-fm/)
  await cand.getByRole('button', { name: '뜯기' }).click()
  await expect(page.getByText(/소리 구간에서 뜯었어요/)).toBeVisible()
  await cand.getByRole('button', { name: '규칙 열기' }).click()
  await expect(page.locator('.react-flow__node.selected', { hasText: 'Audio FM' })).toBeVisible()
})
