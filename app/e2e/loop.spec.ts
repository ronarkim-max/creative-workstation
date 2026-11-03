import { test, expect } from '@playwright/test'

test('결과를 보다가 잡으면 라이브러리에 쌓이고 이름·지우기·되돌리기가 되며 다시 켜도 남는다', async ({ page }) => {
  await page.goto('/')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await expect(stage).toBeVisible()
  await expect(page.getByTestId('clean-result-canvas')).toHaveAttribute('data-wind', /\d/)
  await page.waitForTimeout(1500)

  // 우클릭 메뉴로 잡는 길이를 바꾼다 (버튼보다 우클릭+단축키 원칙)
  await stage.click({ button: 'right', position: { x: 300, y: 200 } })
  const menu = page.getByRole('menu', { name: '결과 화면 메뉴' })
  await expect(menu).toBeVisible()
  await expect(menu.getByRole('menuitemradio', { name: '10초' })).toHaveAttribute('aria-checked', 'true')
  await menu.getByRole('menuitemradio', { name: '5초' }).click()
  await expect(menu).toBeHidden()
  await expect(page.getByRole('button', { name: /잡기 5초/ })).toBeVisible()

  // 단축키 C로 잡기 → 알림
  await stage.focus()
  await page.keyboard.press('c')
  await expect(page.getByRole('status').filter({ hasText: '잡았어요' })).toBeVisible()

  // L로 라이브러리 → 자동 이름 항목 1개, 마우스 올리면 미리보기
  await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await expect(drawer).toBeVisible()
  const items = drawer.locator('.library-item')
  await expect(items).toHaveCount(1)
  await expect(items.first()).toContainText('자동 이름')
  await items.first().hover()
  await expect(page.getByRole('tooltip')).toContainText('멈칫')
  await page.screenshot({ path: 'test-results/loop-library.png' })

  // 더블클릭으로 이름 바꾸기
  await items.first().dblclick()
  const nameInput = drawer.getByRole('textbox', { name: '이름' })
  await nameInput.fill('바람 멈칫 첫 번째')
  await nameInput.press('Enter')
  await expect(items.first()).toContainText('바람 멈칫 첫 번째')
  await expect(items.first()).not.toContainText('자동 이름')

  // 우클릭 → 태그
  await items.first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '태그 붙이기' }).click()
  const tags = drawer.getByRole('textbox', { name: '태그 (쉼표로 구분)' })
  await tags.fill('리듬, 거친'); await tags.press('Enter')
  await expect(items.first()).toContainText('#리듬')
  await drawer.getByRole('searchbox', { name: '라이브러리 검색' }).fill('거친')
  await expect(items).toHaveCount(1)
  await drawer.getByRole('searchbox', { name: '라이브러리 검색' }).fill('없는말')
  await expect(items).toHaveCount(0)
  await drawer.getByRole('searchbox', { name: '라이브러리 검색' }).fill('')

  // 지우기 → 되돌리기
  await items.first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '지우기' }).click()
  await expect(items).toHaveCount(0)
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(items).toHaveCount(1)

  // 작품 Undo와 별개: 잡기는 작품을 바꾸지 않는다
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: '결과', exact: true }).click()

  // 다시 켜도 라이브러리와 잡는 길이가 남는다
  await page.reload()
  await expect(page.getByRole('button', { name: /잡기 5초/ })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await expect(page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item')).toContainText('바람 멈칫 첫 번째')
})

test('구조 화면이나 입력 중에는 C가 잡기로 동작하지 않는다', async ({ page }) => {
  await page.goto('/')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.keyboard.press('c')
  await expect(page.getByRole('status').filter({ hasText: '잡았어요' })).toHaveCount(0)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  const search = page.getByRole('searchbox', { name: '라이브러리 검색' })
  await search.fill('c')
  await expect(search).toHaveValue('c')
  await expect(page.getByRole('status').filter({ hasText: '잡았어요' })).toHaveCount(0)
})
