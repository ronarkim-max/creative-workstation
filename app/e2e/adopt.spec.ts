/**
 * PK-11 부분 채택(E2 browser-e2e, 진짜 Chromium): 결과에서 뜯기 → 여기서부터 다시(버전) → 버전에서 값 하나 고침 → 버전 화면에서 물체 고르기 →
 * "채택 전후 비교"(같은 seed · 결과 화면 기록) → 버전이 낸 궤적 구간을 기록 재료로 함께 → 원래 작품으로 가져오기 → 원래에서 실행 취소 1번에 모두 되돌림.
 */
import { test, expect } from './fixtures.ts'
import { appRuns, recordedAtLeast } from './wait.ts'

async function dragPick(page: import('@playwright/test').Page, from = [40, 40], to = [260, 220]) {
  const box = (await page.getByTestId('clean-result-canvas').boundingBox())!
  await page.mouse.move(box.x + from[0]!, box.y + from[1]!); await page.mouse.down()
  await page.mouse.move(box.x + (from[0]! + to[0]!) / 2, box.y + (from[1]! + to[1]!) / 2, { steps: 4 })
  await page.mouse.move(box.x + to[0]!, box.y + to[1]!, { steps: 4 }); await page.mouse.up()
}

test('부분 채택: 버전의 값 하나 + 그 버전이 낸 궤적 구간만 원래로 · 채택 전후를 같은 시간축으로 비교(고르지 않은 것은 안 바뀜) · 실행 취소 1번', async ({ page }) => {
  await page.goto('/?start=sim') // 실제 입자 시뮬레이션 예제(?start=example은 MOCK 입자)
  const stage = page.getByRole('region', { name: '결과 전용 화면' })
  await recordedAtLeast(page, 2.5)
  await dragPick(page)
  const panel = page.getByRole('complementary', { name: '고른 물체' })
  await panel.getByRole('button', { name: /^뜯기/ }).click()
  await expect(page.getByRole('status').filter({ hasText: '뜯었어요' })).toBeVisible()
  await page.keyboard.press('Escape')
  await stage.focus(); await page.keyboard.press('l')
  const library = page.getByRole('complementary', { name: '라이브러리' })
  await library.locator('.library-item').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: '여기서부터 다시 (새 버전)' }).click()
  const bar = page.getByRole('navigation', { name: '버전 비교' })
  await bar.getByRole('button', { name: '다시', exact: true }).click()
  if (await library.isVisible()) await library.getByRole('button', { name: '라이브러리 닫기' }).click()
  // 버전에서 Mapper Amount 0.6 → 0.15
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await amount.fill('0.15'); await amount.press('Enter')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await appRuns(page, 1.2)
  await dragPick(page)
  const bringBox = panel.getByRole('region', { name: '원래 작품으로 이것만 가져오기' })
  await expect(bringBox).toContainText('Mapper · Amount')
  // 채택 전후 비교 — 같은 seed로 처음부터
  await bringBox.getByText('채택 전후 비교').click()
  await bringBox.getByRole('button', { name: '고른 것으로 비교하기' }).click()
  const res = bringBox.getByTestId('adopt-result')
  await expect(res).toHaveAttribute('data-mode', 'same-seed')
  await expect(res).toHaveAttribute('data-unexpected', '0')
  const simRow = res.locator('li[data-key="node-particles-sim"]')
  await expect(simRow).toHaveAttribute('data-verdict', 'like-version')
  await expect(simRow).toHaveAttribute('data-vs-before', 'DIVERGED')
  await expect(res.locator('[data-kind="fm"]')).toHaveAttribute('data-vs-version', 'UNVERIFIED')
  await page.screenshot({ path: 'test-results/pk11-adopt-same-seed.png' })
  // 결과 화면 기록으로(실제로 돈 바퀴·출발 상태 = 체크포인트)
  await bringBox.getByLabel('결과 화면 기록으로').check()
  await bringBox.getByRole('button', { name: '고른 것으로 비교하기' }).click()
  await expect(res).toHaveAttribute('data-mode', 'recorded')
  await expect(res).toContainText('결과 화면 기록')
  await expect(res).toContainText('체크포인트')
  await expect(simRow).toHaveAttribute('data-vs-version', 'EXACT')
  // 버전이 낸 구간을 기록 재료로 함께
  await bringBox.getByLabel('구간 시작(초)').fill('0.5'); await bringBox.getByLabel('구간 끝(초)').fill('1.5')
  await simRow.getByRole('button', { name: '버전의 이 구간을 기록으로 넣기' }).click()
  await expect(bringBox.locator('li[data-kind="segment"]')).toContainText('궤적 구간')
  await page.screenshot({ path: 'test-results/pk11-adopt-recorded.png' })
  await bringBox.getByRole('button', { name: /원래 작품으로 가져오기 \(2개\)/ }).click()
  await expect(bringBox.getByRole('status')).toContainText('원래 작품으로 가져왔어요 · 2개')
  // 원래 작품: 값 0.15 + 기록 노드 · 실행 취소 1번 → 0.6, 기록 노드 없음
  await panel.getByRole('button', { name: '고르기 지우기' }).click()
  await bar.getByRole('button', { name: '원래' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: /^기록: / })).toHaveCount(1)
  await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await expect(amount).toHaveValue('0.15')
  await expect(page.getByRole('button', { name: '실행 취소' })).toHaveAttribute('title', /이것만 가져오기/)
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(amount).toHaveValue('0.6')
  await expect(page.getByRole('button', { name: /^기록: / })).toHaveCount(0)
})
