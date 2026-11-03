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

test('잡은 것의 움직이는 방식을 끌어다 놓으면 3D 물체가 그렇게 움직이고, 세기·새롭게·끄기·빼기·Undo가 된다', async ({ page }) => {
  await page.goto('/')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await page.waitForTimeout(3000)
  await stage.focus(); await page.keyboard.press('c')
  await page.keyboard.press('l')
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  const item = drawer.locator('.library-item').first()
  await expect(canvas).toHaveAttribute('data-shape-count', '0')

  // 끌어다 놓기 → 3D 물체가 생기고 꽂힘(한 번 = Undo 1단계)
  await item.dragTo(stage, { targetPosition: { x: 300, y: 300 } })
  await expect(page.getByRole('status').filter({ hasText: '꽂았어요' })).toBeVisible()
  const plugs = page.getByRole('complementary', { name: '꽂힌 것' })
  await expect(plugs.locator('section')).toHaveCount(1)
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  const factors = new Set<string>()
  for (let i = 0; i < 12; i++) { factors.add(await canvas.getAttribute('data-shape-factor') ?? ''); await page.waitForTimeout(150) }
  expect(factors.size).toBeGreaterThan(1) // 잡은 움직임을 따라 회전 속도가 변한다
  await page.screenshot({ path: 'test-results/loop-plug.png' })

  // 세기 0 → 움직임 영향 없음
  await plugs.getByRole('slider', { name: '세기' }).fill('0')
  await expect(plugs.locator('output').first()).toHaveText('0.00')
  await page.waitForTimeout(300)
  await expect(canvas).toHaveAttribute('data-shape-factor', '1.000')
  await plugs.getByRole('slider', { name: '세기' }).fill('1')

  // 잠깐 끄기 / 다시 켜기
  await plugs.getByRole('button', { name: '잠깐 끄기' }).click()
  await expect(plugs.locator('section.off')).toHaveCount(1)
  await page.waitForTimeout(300)
  await expect(canvas).toHaveAttribute('data-shape-factor', '1.000')
  await plugs.getByRole('button', { name: '다시 켜기' }).click()

  // 똑같이 ↔ 새롭게
  await plugs.getByRole('slider', { name: '똑같이 ↔ 새롭게' }).fill('0.7')
  await expect(plugs.locator('output').nth(1)).toHaveText('0.70')

  // 우클릭으로 하나 더 꽂기 → 같은 물체에 독립 복사본
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: /3D 물체에 꽂기/ }).click()
  await expect(plugs.locator('section')).toHaveCount(2)
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  await expect(page.getByRole('menuitem', { name: '장면 그대로 붙이기' })).toHaveCount(0)

  // 빼기 → Ctrl+Z로 되돌리기
  await plugs.getByRole('button', { name: '빼기' }).last().click()
  await expect(plugs.locator('section')).toHaveCount(1)
  await stage.focus(); await page.keyboard.press('Control+z')
  await expect(plugs.locator('section')).toHaveCount(2)

  // 구조 화면에도 같은 구조가 보인다(결과와 구조는 같은 작품)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(8)
  await expect(page.getByRole('button', { name: '3D Shape (Mock)', exact: true })).toBeVisible()
})

test('잡은 순간에서 "여기서부터 다시"를 하면 새 버전이 그 순간부터 돌고 원래 작품과 나란히 비교된다', async ({ page }) => {
  await page.goto('/')
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await page.waitForTimeout(2500)
  await stage.focus(); await page.keyboard.press('c'); await page.keyboard.press('l')
  const item = page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first()
  await item.click({ button: 'right' })
  await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
  await expect(page.getByRole('status').filter({ hasText: '새 버전' })).toBeVisible()
  const left = page.getByRole('region', { name: '원래 작품' }), right = page.getByRole('region', { name: '다시 돌린 버전' })
  await expect(left).toBeVisible(); await expect(right).toBeVisible()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await expect(bar.getByRole('button', { name: '나란히' })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: 'test-results/loop-side.png' })

  // 새 버전에서 값을 바꿔도 원래 작품은 그대로
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: 'B 실험' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.15'); await amount.press('Enter')
  await page.getByRole('button', { name: 'A 원본' }).click()
  await expect(amount).toHaveValue('0.6')

  // 원래로 돌아가도 버전은 지워지지 않고 우클릭 메뉴에 남는다
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).click({ button: 'right', position: { x: 200, y: 200 } })
  await expect(page.getByRole('menuitemradio', { name: /다시:/ })).toBeVisible()
  await expect(page.getByRole('menuitemradio', { name: '원래 작품' })).toHaveAttribute('aria-checked', 'true')
})
