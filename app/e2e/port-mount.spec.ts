/**
 * PK-10 요청 반영(I2 통합 도우미 2026-11-09) — e2e(진짜 Chromium의 실제 결과 바퀴, 외부 프로그램 없음).
 *  - PK-10-mount: 결과 화면 장부의 궤적 기록기가 App → 라이브러리 서랍 → 조각 작업대로 넘어가, 작품 B에서 이식 범위·미리 보기가
 *    **B 결과 화면이 실제로 돈 바퀴**(시각·간격·바깥 입력 받은 그대로)로 잰다 — 작업대가 "작품 B의 결과 화면 기록 …초"라고 말한다.
 *  - PK-10-plan-form-reach: 붙인 표면을 소리에만 이으면(Energy → B 소리 Mod) 표면은 실제로 돈다 → 그 Push 앞 범위 바꾸기 노드에
 *    "결과에 아직 반영 안 됨" 배지가 붙지 않는다(전에는 거짓으로 붙음).
 * 흐름은 port.spec.ts(작업자 D3)와 같음 — 그 파일은 고치지 않고 붙인 것만 따로 확인.
 */
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('B 결과 화면 기록으로 이식 범위를 재고, 소리로만 닿는 붙인 표면의 Push 앞 노드는 "반영 안 됨"이 아님', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 3)
  const c = page.getByTestId('clean-result-canvas'), box = (await c.boundingBox())!, panel = page.getByRole('complementary', { name: '고른 물체' })
  for (const [dx, dy] of [[0, 0], [8, 6], [-9, 7], [6, -10], [-12, -6]]) {
    await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height * 0.52 + dy)
    if (await panel.isVisible() && /3D 형태의 한 자리/.test(await panel.innerText())) break
  }
  await expect(panel).toContainText('3D 형태의 한 자리')
  await panel.getByText('어디서 자를까 · 상태 담기').click()
  const cut = panel.locator('details.object-cut')
  for (const name of ['Particles (실제 시뮬레이션)', '결합 발진기(박동)', 'Mapper', 'Sensor/Noise']) await cut.getByRole('checkbox', { name, exact: true }).uncheck()
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()

  // 작품 B — 결과 화면이 2초 이상 돌아 기록이 쌓인 뒤 작업대를 연다
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 2)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench'), asm = bench.getByTestId('bench-port')
  // mount: 범위를 B 결과 화면 기록으로 잼(앱 안에서 다시 돌린 것이 아님)
  await expect(asm).toContainText('작품 B의 결과 화면 기록')
  await expect(asm).not.toContainText('B를 앱 안에서 미리 돌림')
  await asm.getByLabel('Push 받을 곳').selectOption('node-mapper.out')
  await asm.getByLabel('3D 형태 (실제 표면 계산) · Energy 보낼 곳').selectOption('node-audio-fm.mod')
  await asm.getByRole('button', { name: '전체 작품에서 미리 돌려 보기' }).click()
  const pv = bench.getByTestId('bench-port-preview')
  await expect(pv).toContainText('기준선: A 기록')
  await expect(pv.locator('.bench-port-outputs li[data-key="node-form3d"]')).toHaveAttribute('data-ran', 'true')
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()

  // plan-form-reach: 붙인 표면은 그림이 아니라 소리로 결과에 닿음 → 표면과 그 Push 앞 범위 바꾸기 모두 배지 없음
  const pasted = page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산) · 붙임' })
  await expect(pasted).toHaveCount(1)
  await expect(pasted.locator('.coverage-badge')).toHaveCount(0)
  const toPush = page.locator('.react-flow__node', { hasText: '범위 바꾸기' }).filter({ hasText: /Push/ })
  await expect(toPush).toHaveCount(1)
  await expect(toPush.locator('.coverage-badge')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/pk10-port-mount-structure.png' })
})
