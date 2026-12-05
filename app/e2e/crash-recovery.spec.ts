/**
 * CRASH-REC-01: 앱 화면(렌더러)이 갑자기 죽어도 마지막 편집이 "이어서 하기"에 들어가는지 — **진짜 Chromium 렌더러를 죽인다**(chrome://crash).
 * 이 컴퓨터 저장소(localStorage)는 브라우저 쪽 프로세스가 들고 있어 화면이 죽어도 남는다 — 그것을 직접 확인한다.
 * 등급: e2e(진짜 화면 · 진짜 렌더러 죽음 · 같은 브라우저 문맥에 새 화면 = main이 같은 창에 다시 띄우는 것과 같은 저장소).
 * Electron main이 다시 띄우는 몫은 desktop/renderer-crash.test.cjs(가짜 창) + PC 확인 순서(이 VM에는 Electron 없음).
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'

test('CRASH-REC-01: 편집 1초 뒤 렌더러가 죽어도 다시 띄운 화면에서 "이어서 하기"로 그 값 · 어느 작품인지 보임', async ({ page, context }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.37'); await amount.press('Enter')
  await expect(page.getByRole('button', { name: '저장 •' })).toBeVisible()
  await page.waitForTimeout(1200) // 자동 저장(0.8초) 한 번 지난 뒤 — 그보다 짧은 편집은 잃을 수 있다고 화면이 말함
  // 진짜 렌더러 죽음
  const crashed = page.waitForEvent('crash', { timeout: 10000 })
  await page.goto('chrome://crash').catch(() => undefined)
  await crashed
  // 같은 창에 다시 띄운 것처럼 같은 문맥의 새 화면
  const again = await context.newPage()
  await again.goto('/')
  const dlg = again.getByRole('alertdialog', { name: '저장하지 않은 작업 복구' })
  await expect(dlg).toContainText('지난번에 저장하지 않은 작업이 남아 있어요')
  await expect(dlg).toContainText('작품 파일은 바꾸지 않음')
  await expect(dlg).toContainText('「')
  await again.screenshot({ path: 'test-results/crash-recovery-prompt.png' })
  await dlg.getByRole('button', { name: '이어서 하기' }).click()
  await again.getByRole('button', { name: '구조', exact: true }).click(); await again.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(again.getByRole('spinbutton', { name: 'Amount 값' })).toHaveValue('0.37')
  await expect(again.getByRole('button', { name: '저장 •' })).toBeVisible() // 복구한 것은 아직 파일이 아님(원본 파일을 덮지 않음)
})
