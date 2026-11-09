/**
 * PK-09 mount (총괄 통합 2026-11-09, 요청 PK-09-mount): 결과 화면 장부(SimLive)에 궤적 기록기가 붙어, 결과에서 고른 물체를 뜯으면
 * 그때의 원래 입력·상태·출력 궤적이 조각과 함께 라이브러리에 담기고, 조각 작업대 "돌려 보기"가 원래와 같은지 구간마다 말한다.
 * 등급: e2e(브라우저 실제 결과 바퀴 — 외부 프로그램 없음).
 */
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('결과에서 3D 표면을 뜯으면 궤적이 함께 담기고 → 작업대 돌려 보기가 "원래와 같은가"를 구간마다 보인다', async ({ page }) => {
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 3)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리' }).click()
  const drawer = page.getByRole('complementary', { name: '라이브러리' })
  await drawer.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench')
  await expect(bench.getByTestId('bench-fidelity-none')).toHaveCount(0) // 기록이 붙었으면 "기록 없음 — 미검증"이 아님
  await bench.getByRole('button', { name: /^돌려 보기/ }).click()
  const fid = bench.getByTestId('bench-fidelity')
  await expect(fid).toBeVisible()
  const worst = await fid.locator('li[data-worst]').evaluateAll((els) => els.map((e) => { const d = (e as unknown as { dataset: Record<string, string> }).dataset; return [d.key, d.worst] }))
  expect(worst.length).toBeGreaterThan(0)
  // 표면은 다시 계산해도 같은 값이어야 함(PK-09: 출발 상태·입력이 같으면 비트 단위로 같음 — 다르면 EXACT라고 하지 않음)
  expect(worst.find(([k]) => k === 'node-form3d')?.[1]).toBe('EXACT')
  await fid.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/pk09-mounted-bench.png' })
})
