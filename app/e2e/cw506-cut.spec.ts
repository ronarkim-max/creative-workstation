/**
 * CW-506 "사용자가 어떤 외부 값을 유지/제거/새로 대체할지 이해하고 되돌릴 수 있다" — 실제 조각 과제(진짜 Chromium · 실제 결과 바퀴 · 실제 버튼).
 * 과제 1(대체): 작품 1의 3D 표면을 Mapper·발진기·입자를 잘라 뜯음 → 작업대에서 잘린 Push에 고정 값 → 돌려 보기 → 고친 대로 붙이기 → 붙인 것에 그 값 → 실행 취소로 전부 빠짐.
 * 과제 2(유지): 같은 조각을 이번엔 원래 받던 Mapper에 다시 이음(고정 값을 넣어 둬도 고른 연결이 이김) → 붙이고 잇기 → 실행 취소.
 * 과제 3(제거·숫자로 못 채우는 입력·상태)은 artwork.spec PD-04 · port.spec이 이미 본다(같은 흐름 — 여기서 되풀이하지 않음).
 * 11-14 찾은 결함: 과제 1에서 작업대의 고정 값이 붙이기에서 말없이 빠졌음(미리 본 것 ≠ 붙인 것) → 고침.
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const SURFACE = '3D 형태 (실제 표면 계산)'
async function tearSurface(page: Page) {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 2)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  for (const name of ['Particles (실제 시뮬레이션)', '결합 발진기(박동)', 'Mapper', 'Sensor/Noise']) await cut.getByRole('checkbox', { name, exact: true }).uncheck()
  // 무엇을 바깥에서 받아야 하는지 뜯기 전에 보임(유지/제거/대체를 고를 근거)
  await expect(panel.getByTestId('object-closure')).toContainText('Push(원래 Mapper에서)')
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await expect(bench).toContainText('비우면 0(안 이음)')
  return bench
}
const pasted = (page: Page) => page.locator('.react-flow__node', { hasText: `${SURFACE} · 붙임` })
const fixedNode = (page: Page) => page.locator('.react-flow__node', { hasText: '고정 값 → Push' })

test('CW-506 과제 1 대체: 작업대에서 잘린 Push에 넣은 고정 값이 붙인 조각에도 그대로 들어가고, 실행 취소 한 번으로 전부 빠진다', async ({ page }) => {
  test.setTimeout(120_000)
  const bench = await tearSurface(page)
  await bench.getByLabel('Push 고정 값').fill('0.7')
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  await expect(bench.locator('.bench-series').first()).toBeVisible()
  await bench.getByRole('button', { name: '고친 대로 작품에 붙이기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '잘린 입력 1개(Push)는 작업대에서 넣은 고정 값으로' })).toBeVisible()
  await expect(pasted(page)).toHaveCount(1); await expect(fixedNode(page)).toHaveCount(1)
  await expect(page.locator('.react-flow__edge')).not.toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(pasted(page)).toHaveCount(0); await expect(fixedNode(page)).toHaveCount(0)
})

test('CW-506 과제 2 유지: 같은 조각을 원래 받던 Mapper에 다시 이으면(고정 값을 넣어 둬도) 고른 연결이 이기고 고정 값 노드는 생기지 않으며, 실행 취소 한 번으로 빠진다', async ({ page }) => {
  test.setTimeout(120_000)
  const bench = await tearSurface(page)
  await bench.getByLabel('Push 고정 값').fill('0.7')
  const asm = bench.getByTestId('bench-port')
  await asm.getByLabel('Push 받을 곳').selectOption('node-mapper.out')
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  await page.getByRole('button', { name: '나란히', exact: true }).click() // 붙이고 잇기는 보기를 바꾸지 않음(결과 화면 그대로) — 구조를 열어 확인
  await expect(pasted(page)).toHaveCount(1); await expect(fixedNode(page)).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(pasted(page)).toHaveCount(0)
})
