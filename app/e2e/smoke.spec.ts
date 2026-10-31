import { expect, test } from '@playwright/test'

test('앱이 브라우저에서 오류 없이 열리고 React Flow 캔버스가 렌더된다', async ({ page }) => {
  const consoleErrors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))

  await page.goto('/')

  await expect(page.getByRole('heading', { level: 1, name: 'Creative Workstation' })).toBeVisible()
  await expect(page.getByRole('status')).toContainText('MOCK')

  // React Flow 노드 2개와 엣지 1개가 실제 DOM에 렌더되는지 확인
  await expect(page.locator('.react-flow__node')).toHaveCount(2)
  await expect(page.locator('.react-flow__edge')).toHaveCount(1)

  // 캔버스가 실제 크기를 가지는지 (부모 높이 0으로 인한 빈 화면 방지)
  const box = await page.locator('.react-flow').boundingBox()
  expect(box?.height ?? 0).toBeGreaterThan(300)
  expect(box?.width ?? 0).toBeGreaterThan(600)

  // 사용자가 처음 보는 초기 화면을 시각 검증용으로 남긴다
  await page.screenshot({ path: 'test-results/ui-001-t01-initial.png' })

  // fitView가 최대 배율로 확대되지 않아 zoom in/out 모두 가능한 상태여야 한다
  await expect(page.getByRole('button', { name: 'Zoom In' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Zoom Out' })).toBeEnabled()

  // zoom 컨트롤이 실제로 viewport transform을 바꾸는지 확인
  const viewport = page.locator('.react-flow__viewport')
  const before = await viewport.getAttribute('style')
  await page.getByRole('button', { name: 'Zoom Out' }).click()
  await expect.poll(async () => viewport.getAttribute('style')).not.toBe(before)

  await page.screenshot({ path: 'test-results/ui-001-t01-after-zoom-out.png' })

  expect(consoleErrors).toEqual([])
})
