/**
 * PK-05 "결과 클릭의 실제 owner ID와 근거 등급이 검사 가능 · 잘못된 매체가 클릭되지 않음" — 화면 배율·비율을 바꿔도 같은가.
 * 등급: e2e-흉내(Chromium의 deviceScaleFactor·viewport — 실제 retina·ultrawide 모니터가 아님. 실기기는 요청 표에 남음).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

async function pickSurface(page: Page) {
  await page.goto('/?start=work1'); await recordedAtLeast(page, 1.5)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  return { c, box, panel }
}

for (const [name, viewport, deviceScaleFactor] of [['retina 2배(1440×900)', { width: 1440, height: 900 }, 2], ['ultrawide 21:9(2560×1080)', { width: 2560, height: 1080 }, 1], ['좁고 3배(900×700)', { width: 900, height: 700 }, 3]] as const) {
  test.describe(name, () => {
    test.use({ viewport, deviceScaleFactor })
    test(`PK-05 ${name}: 결과 가운데를 누르면 3D 표면 — 주인 = 앱 그림(WebGL) · 실제 노드 · 다른 매체로 잘못 잡지 않음`, async ({ page }) => {
      test.setTimeout(90_000)
      const { panel } = await pickSurface(page)
      await expect(panel).toContainText('3D 형태의 한 자리')
      await expect(panel).toContainText('앱 그림(WebGL)')
      await expect(panel).toContainText('3D 형태 (실제 표면 계산)')
      expect(await page.evaluate(() => (globalThis as unknown as { devicePixelRatio: number }).devicePixelRatio)).toBe(deviceScaleFactor)
    })
  })
}
