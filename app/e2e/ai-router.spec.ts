/**
 * AI-ROUTER-01 진짜 Chromium: 음악 트랙 넣기 → AI 요청 "여러 가지 막 해 봐" → 규칙 라우터(Laya 아님)가 MAP-Elites를 고름 →
 * 실제 렌더로 탐색 → 후보를 제안으로 → 검토 칸에서 적용 → 음악 칸이 바뀜 → 실행 취소로 되돌아감. LLM은 부르지 않음(비LLM 도구).
 */
import { expect, test } from './fixtures.ts'

test('라우터 → MAP-Elites 후보 → 제안 → 적용 → 실행 취소', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  for (const i of [1, 5, 9, 13]) await page.getByRole('button', { name: `FM 베이스 ${i}번 스텝: 끔` }).click()
  await page.getByRole('button', { name: '음악 편집 닫기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'AI 요청', exact: true }).click()
  await page.getByLabel('AI에게 요청할 변경').fill('이 베이스로 여러 가지 버전 막 해 봐')
  await page.getByRole('button', { name: '라우터로 도구 고르기' }).click()
  const status = page.getByRole('status').filter({ hasText: '도구:' })
  await expect(status).toContainText('MAP-Elites 탐색')
  await expect(status).toContainText('규칙 라우터 · Laya 아님')
  await page.getByRole('button', { name: '탐색 실행' }).click()
  const region = page.getByLabel('MAP-Elites 후보')
  await expect(region).toContainText('잰 횟수 48', { timeout: 60_000 })
  await expect(region).toContainText('점수로 거르지 않음')
  await region.getByRole('button', { name: /값 [1-9]\d*개 → 제안으로/ }).first().click()
  await page.getByRole('button', { name: '변경 검토', exact: true }).click()
  const review = page.locator('.proposal-review').first()
  await expect(review).toContainText('MAP-Elites 후보')
  await review.getByRole('button', { name: '적용', exact: true }).click()
  await expect(review).toContainText('적용했습니다')
  const undo = page.getByRole('button', { name: '실행 취소' })
  await expect(undo).toHaveAttribute('title', /MAP-Elites 후보/) // 한 번의 실행 취소 = 이 후보 통째로
  await undo.click()
  await expect(undo).not.toHaveAttribute('title', /MAP-Elites 후보/)
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('button', { name: /^FM 베이스 \d+번 스텝: 켬/ })).toHaveCount(4) // 스텝(사람이 찍은 것)은 그대로
})
