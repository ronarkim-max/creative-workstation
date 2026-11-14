/**
 * PK-10 다른 작품에 이식(e2e — 진짜 Chromium의 실제 결과 바퀴·라이브러리 저장소·조각 작업대·실행 취소, 외부 프로그램 없음).
 * 작품 1(A)에서 3D 표면 법칙만 뜯고(입자·바람·Mapper·발진기는 잘라 바깥 입력으로) → **다른 작품**(입자 → 소리 예제, B)을 열어 →
 * 라이브러리에서 조각을 펼쳐 B의 바람(Mapper)을 Push에, 표면 Energy를 B의 소리 Mod에 잇는다 → 기본 Mapping(관찰 범위 → 받던 범위)이 보이고,
 * 붙이기 전에 기준선(A의 원래 입력) vs B, B가 받는 값의 전·후를 본다 → 붙이고 잇기(구조에 붙인 노드 + 연결 위 범위 바꾸기 식 노드) → 실행 취소 한 번에 모두 사라짐.
 */
import { expect, test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('A에서 뜯은 3D 표면을 다른 작품 B의 바람·소리에 이식: 기본 Mapping · 기준선 vs B 미리 보기 · 붙이고 잇기 · 실행 취소 한 번', async ({ page }) => {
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

  // 다른 작품 B(입자 → 소리) — 라이브러리는 작품과 별개로 이 컴퓨터에 남음
  await page.goto('/?start=sim')
  await recordedAtLeast(page, 2)
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('complementary', { name: '라이브러리' }).locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: /조각 펼쳐서 고치기/ }).click()
  const bench = page.getByTestId('fragment-bench'), asm = bench.getByTestId('bench-port')
  await expect(asm).toContainText('A에서 받던 범위')
  await asm.getByLabel('Push 받을 곳').selectOption('node-mapper.out')
  await asm.getByLabel('3D 형태 (실제 표면 계산) · Energy 보낼 곳').selectOption('node-audio-fm.mod')
  await expect(asm.getByTestId('bench-map').first()).toHaveAttribute('data-basis', 'MAP-02')
  await expect(asm.getByRole('checkbox', { name: /3D 형태/ })).toBeChecked() // 붙일 때 상태 기본 = 뜯은 순간 상태(STATE-DEFAULT-01, 사용자 2026-11-09)
  await asm.getByRole('button', { name: '전체 작품에서 미리 돌려 보기' }).click()
  const pv = bench.getByTestId('bench-port-preview')
  await expect(pv).toContainText('기준선: A 기록')
  await expect(pv.locator('.bench-port-targets li').first()).toHaveAttribute('data-diverged', 'true') // B의 소리 Mod가 받는 값이 바뀜
  await expect(pv.locator('.bench-port-outputs li[data-key="node-form3d"]')).toHaveAttribute('data-ran', 'true')
  await pv.scrollIntoViewIfNeeded(); await page.screenshot({ path: 'test-results/pk10-port-preview.png' })
  await asm.getByRole('button', { name: '이렇게 붙이고 잇기' }).click()
  await expect(page.getByRole('status').filter({ hasText: '조각을 붙이고 이었어요' })).toBeVisible()
  await page.getByRole('button', { name: '라이브러리', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.locator('.react-flow__node', { hasText: '3D 형태 (실제 표면 계산) · 붙임' })).toHaveCount(1)
  await expect(page.locator('.react-flow__node', { hasText: '범위 바꾸기' })).toHaveCount(2) // 연결 위에 보이는 Mapping(MAP-01) — 보통 식 노드
  await page.screenshot({ path: 'test-results/pk10-port-structure.png' })
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(page.locator('.react-flow__node', { hasText: '· 붙임' })).toHaveCount(0)
  await expect(page.locator('.react-flow__node', { hasText: '범위 바꾸기' })).toHaveCount(0)
})
