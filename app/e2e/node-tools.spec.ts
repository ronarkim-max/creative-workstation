import { expect, test } from './fixtures.ts'
import { readFile } from 'node:fs/promises'

test('노드 생성·독립 복제·삭제를 Undo와 파일 왕복으로 보존한다', { tag: '@core' }, async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByLabel('추가할 노드 종류').selectOption('mapper')
  await page.getByRole('button', { name: '노드 추가', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await expect(page.locator('.react-flow__edge')).toHaveCount(5)
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await amount.fill('0.8'); await amount.press('Enter')
  await page.getByRole('button', { name: '선택 노드 복제', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await expect(amount).toHaveValue('0.8')
  await amount.fill('0.3'); await amount.press('Enter')
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByRole('button', { name: /^저장( •)?$/ }).click(),
  ])
  const path = await download.path(); if (!path) throw Error('Missing saved project')
  const bytes = await readFile(path)
  await page.getByRole('button', { name: '선택 노드 삭제', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await page.getByRole('button', { name: '다시 실행', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await page.getByLabel('작품 파일 열기').setInputFiles({ name: 'nodes.json', mimeType: 'application/json', buffer: bytes })
  await page.getByRole('alertdialog', { name: '저장하지 않은 변경' }).getByRole('button', { name: '저장하지 않고 계속' }).click() // 저장 뒤 지웠으니 묻는다(PROJECT-RECOVERY-01)
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await expect(page.locator('.react-flow__edge')).toHaveCount(5)
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toBeDisabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate('document.documentElement.scrollWidth <= innerWidth')).toBe(true)
  await expect(page.getByRole('button', { name: '노드 추가', exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('.react-flow__node')).toHaveCount(7)
  await page.screenshot({ path: 'test-results/node-tools-mobile.png', fullPage: true })
  expect(errors).toEqual([])
})

test('구조 화면: 선을 눌러 고르고 Backspace로 끊으면 실행 취소로 돌아오고, 노드는 같이 지워지지 않는다', async ({ page }) => {
  await page.goto('/?start=example'); await page.getByRole('button', { name: '구조', exact: true }).click()
  const edges = page.locator('.react-flow__edge'), nodes = page.locator('.react-flow__node')
  const e0 = await edges.count(), n0 = await nodes.count()
  expect(e0).toBeGreaterThan(0)
  // 눌리는 범위가 굵은지: 투명 눌림 선이 32px
  const hit = page.locator('.react-flow__edge-interaction').first()
  await expect(hit).toHaveAttribute('stroke-width', '32')
  await nodes.first().click() // 노드를 먼저 골라 둔다 — 선 삭제가 이 노드를 같이 지우면 안 됨
  // 실제 마우스로: 화면 안에서 맨 위에 보이는 선의 가운데를 찾아 누른다
  const spot = await page.evaluate(`(() => {
    for (const el of document.querySelectorAll('.react-flow__edge-interaction')) {
      const m = el.getPointAtLength(el.getTotalLength() / 2), c = el.getScreenCTM(); if (!c) continue
      const x = m.x * c.a + c.e, y = m.y * c.d + c.f
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
      if (document.elementFromPoint(x, y) === el) return { x, y, id: el.closest('.react-flow__edge')?.getAttribute('data-id') }
    }
    return null
  })()`) as { x: number; y: number; id: string } | null
  expect(spot).not.toBeNull()
  await page.mouse.click(spot!.x, spot!.y)
  await expect(page.locator(`.react-flow__edge[data-id="${spot!.id}"]`)).toHaveClass(/selected/)
  await page.keyboard.press('Backspace')
  await expect(edges).toHaveCount(e0 - 1)
  await expect(nodes).toHaveCount(n0)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(edges).toHaveCount(e0)
})
