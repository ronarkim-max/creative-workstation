import { test, expect } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'
import { tearSomething } from './loop-helpers.ts'

// PICK-AMBIG-01(사용자 결정 11-16 · 요청표 24 · CW-501): 겹친 후보가 둘 이상이고 화면 거리가 비슷할 때만 작은 목록 — 평소 한 번 클릭은 그대로
test('PICK-AMBIG-01: 3D 물체 위 입자 점을 누르면 겹친 것 목록 → 둘째(입자)를 고르면 선택·고른 물체 칸이 그것 · 겹치지 않은 곳은 목록 없음', async ({ page }) => {
  test.setTimeout(120_000) // 입자가 움직여서 물체 위 입자 점에 걸릴 때까지 여러 번 누름
  await page.clock.install() // 아래에서 시간을 멈춰 입자를 세움 — 움직이는 입자를 운으로 맞히지 않게(결정적인 훑기)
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
  // 겹치지 않은 곳: 물체 원판 밖(구석·오른쪽 가장자리) — 입자만 있거나 아무것도 없음 → 목록 없음(평소 클릭)
  // (오른쪽 위 구석은 TD 상태 칩 단추 자리라 그림이 아님 — PC 8판부터. 같은 오른쪽 가장자리의 아래쪽에서 잼)
  for (const [x, y] of [[0.04, 0.06], [0.06, 0.94], [0.97, 0.3]] as const) {
    await canvas.click({ position: { x: box.width * x, y: box.height * y } })
    await expect(list).toHaveCount(0)
  }
  // 시간을 멈춰 입자를 세운 뒤, 물체 원판 둘레를 촘촘한 격자로 훑어 입자 점과 물체가 겹친 자리를 찾음(움직이지 않으니 운에 기대지 않음)
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
  await page.waitForTimeout(150)
  const spots: [number, number][] = []
  for (let gy = 0.36; gy <= 0.64; gy += 7 / box.height) for (let gx = 0.45; gx <= 0.65; gx += 7 / box.width) spots.push([gx, gy])
  const near = (p: [number, number]) => Math.hypot(p[0] - 0.55, (p[1] - 0.5) / 1.6) // 가운데부터
  spots.sort((a, b) => near(a) - near(b))
  let opened = false
  for (const [gx, gy] of spots) {
    await canvas.click({ position: { x: box.width * gx, y: box.height * gy } })
    if ((opened = await list.isVisible())) break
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
  // Esc = 닫기(규칙의 1번 그대로) — 시간은 멈춘 채라 같은 자리가 다시 겹침
  for (const [gx, gy] of spots) {
    await canvas.click({ position: { x: box.width * gx, y: box.height * gy } })
    if (await list.isVisible()) break
  }
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(canvas).toHaveAttribute('data-selected', '0/1')
})
