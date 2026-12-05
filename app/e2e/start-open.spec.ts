/**
 * V1-SETUP-01(사용자 2026-12-04 "작품을 열면 그냥 한번에 열려야지"): 처음 켠 화면(시작 카드)에서 바로 작품 파일을 연다.
 * 설치 프로그램이 넣은 예시 작품(.cw.json)을 처음 사용자도 열 수 있어야 함 — 예전에는 처음 카드에 열기 길이 없었음.
 * Blender 장면이 든 작품의 옆 .blend 가져오기는 open-blend-near-real.spec.ts(진짜 Electron·bpy)가 맡음.
 */
import { test, expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const DEMO03 = fileURLToPath(new URL('../../integrations/artworks/demo-03/project/demo-03.cw.json', import.meta.url))

test('V1-SETUP-01: 처음 시작 카드의 "작품 열기"로 예시 작품을 바로 연다', async ({ page }) => {
  await page.goto('/')
  const card = page.getByRole('region', { name: '시작' })
  await expect(card.getByText('무엇으로 시작할까요?')).toBeVisible()
  const chooser = page.waitForEvent('filechooser')
  await card.getByRole('button', { name: '작품 열기' }).click()
  await (await chooser).setFiles(DEMO03)
  await expect(page.locator('main.workstation')).toHaveAttribute('data-started', 'true')
  await expect(page.getByText('무엇으로 시작할까요?')).toHaveCount(0)
})
