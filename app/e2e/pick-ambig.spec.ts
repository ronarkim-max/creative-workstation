import { test, expect } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { tearSomething } from './loop-helpers.ts'

// PICK-AMBIG-01(사용자 결정 11-16 · 요청표 24 · CW-501): 겹친 후보가 둘 이상이고 화면 거리가 비슷할 때만 작은 목록 — 평소 한 번 클릭은 그대로
test('PICK-AMBIG-01: 3D 물체 위 입자 점을 누르면 겹친 것 목록 → 둘째(입자)를 고르면 선택·고른 물체 칸이 그것 · 겹치지 않은 곳은 목록 없음', async ({ page }) => {
  test.setTimeout(120_000) // 입자가 움직여서 물체 위 입자 점에 걸릴 때까지 여러 번 누름
  await page.goto('/?start=example')
  const stage = page.getByRole('region', { name: '결과 전용 화면' }), canvas = page.getByTestId('clean-result-canvas')
  await recordedAtLeast(page, 3)
  await tearSomething(page)
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const item = page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first()
  await item.dragTo(stage, { targetPosition: { x: 300, y: 300 } }) // 3D 물체 하나(입자 위에 겹쳐 그려짐)
  await expect(canvas).toHaveAttribute('data-shape-count', '1')
  await page.keyboard.press('Escape')
  const list = page.getByRole('listbox', { name: '겹친 것 고르기' })
  const box = (await canvas.boundingBox())!
  // 겹치지 않은 곳: 물체 원판 밖(왼쪽 위 구석) — 입자만 있거나 아무것도 없음 → 목록 없음(평소 클릭)
  for (const [x, y] of [[0.04, 0.06], [0.06, 0.94], [0.97, 0.08]] as const) {
    await canvas.click({ position: { x: box.width * x, y: box.height * y } })
    await expect(list).toHaveCount(0)
  }
  // 물체 원판 안(가운데 0.55·0.5 둘레)에서 입자 점 바로 위가 걸릴 때까지 눌러 봄 — 입자는 움직이므로 자리를 바꿔 가며
  let opened = false
  for (let i = 0; i < 80 && !opened; i++) {
    const a = (i * 2.399963) % (Math.PI * 2), rr = 0.03 + (i % 9) * 0.012
    await canvas.click({ position: { x: box.width * (0.55 + Math.cos(a) * rr), y: box.height * (0.5 + Math.sin(a) * rr * 1.6) } })
    opened = await list.isVisible()
  }
  expect(opened, '물체 위에서 입자 점에 걸린 누름이 있어야 함').toBe(true)
  const opts = list.getByRole('option')
  await expect(opts).toHaveCount(2)
  await expect(opts.nth(0)).toContainText('물체'); await expect(opts.nth(1)).toContainText('입자 #')
  await expect(opts.nth(0)).toHaveAttribute('aria-selected', 'true')
  await expect(canvas).toHaveAttribute('data-selected', '0/1') // 누름은 평소처럼 규칙의 1번(물체)을 이미 고름
  // 키보드로 둘째 → Enter
  await page.keyboard.press('ArrowDown')
  await expect(opts.nth(1)).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(list).toHaveCount(0)
  await expect(canvas).toHaveAttribute('data-selected', '1/0') // 입자 하나로 바뀜
  await expect(page.getByRole('complementary', { name: '고른 물체' })).toContainText('입자 1개')
  // Esc = 닫기(규칙의 1번 그대로)
  for (let i = 0; i < 80; i++) {
    const a = (i * 2.399963) % (Math.PI * 2), rr = 0.03 + (i % 9) * 0.012
    await canvas.click({ position: { x: box.width * (0.55 + Math.cos(a) * rr), y: box.height * (0.5 + Math.sin(a) * rr * 1.6) } })
    if (await list.isVisible()) break
  }
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(canvas).toHaveAttribute('data-selected', '0/1')
})
