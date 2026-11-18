/**
 * PRINCIPLE-MAP-01 — 화면 길: 구조 보기 → 도구 → "원리 지도"를 펼쳐 이 작품의 역할(입력·처리·출력·상태·시간)·조각·바깥 것 판정을 보고,
 * 조각 하나를 따로 돌려 본다(작품은 그대로 — 실행 취소 기록이 늘지 않음). 등급: e2e(진짜 앱 · 진짜 분석기 · 진짜 조각 실행 함수).
 */
import { expect, test } from './fixtures.ts'

test('원리 지도: 지금 작품의 역할·조각·독립 실행 판정 → 조각만 따로 돌려 보기(작품은 안 바뀜)', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const tools = page.getByRole('region', { name: '도구' })
  const map = tools.locator('details.principle-map')
  await expect(map).toHaveAttribute('data-principle-map', 'renat')
  await map.locator('summary').click()
  await expect(map.locator('summary')).toContainText(/입력 \d+/)
  expect(await map.locator('table.principle-map-roles tbody tr').count()).toBeGreaterThan(2)
  await expect(map.locator('tr[data-role="output"]')).toHaveCount(1)
  const undo = page.getByRole('button', { name: '실행 취소', exact: true }), was = await undo.isDisabled()
  const piece = map.locator('li[data-piece]').filter({ has: page.getByRole('button', { name: '이 조각만 따로 돌려 보기' }) }).first()
  await piece.getByRole('button', { name: '이 조각만 따로 돌려 보기' }).click()
  await expect(piece.getByRole('status')).toContainText(/따로 돌림 — 노드 \d+/)
  await expect(map.getByRole('heading', { name: /바깥에 기대는 것/ })).toBeVisible()
  expect(await undo.isDisabled()).toBe(was) // 읽기·따로 돌리기는 작품을 바꾸지 않음(실행 취소 칸이 늘지 않음)
})
