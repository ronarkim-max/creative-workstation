/**
 * GRAPH-NAV-01(P1-09): 명령 검색에서 노드 찾기 → 그 노드로 이동·선택 · 고른 노드에서 나란히 보기로 · 구조 자동 정리(겹침 없음 · 실행 취소 한 칸).
 * 등급: e2e(진짜 앱 화면·진짜 작품 기록 — 바깥 프로그램 없음).
 */
import { expect, test, type Page } from '@playwright/test'

const palette = async (page: Page, text: string, item: RegExp) => {
  await page.getByRole('button', { name: '명령 검색' }).click()
  await page.getByRole('combobox', { name: '명령 검색' }).fill(text)
  await page.getByRole('option', { name: item }).first().click()
}
const boxes = (page: Page) => page.locator('.structure-view .react-flow__node, [data-panel-id="structure"] .react-flow__node').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-id'), x: r.x, y: r.y, w: r.width, h: r.height } }))

test('노드 찾기 → 이동·선택 · 나란히로 바로 가기 · 자동 정리 = 겹침 없음 + 실행 취소 한 칸', async ({ page }) => {
  await page.goto('/?start=work1')
  await expect(page.locator('main.workstation')).toHaveAttribute('data-started', 'true')
  await palette(page, 'Mapper', /^Mapper · /)
  await expect(page.locator('main.workstation')).toHaveAttribute('data-view', 'structure')
  const mapper = page.locator('.react-flow__node[aria-label^="Mapper"]').first()
  await expect(mapper).toHaveClass(/selected/)
  await expect(page.getByRole('button', { name: 'Mapper', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await palette(page, '결과와 나란히', /Mapper · 결과와 나란히 보기/)
  await expect(page.locator('main.workstation')).toHaveAttribute('data-view', 'split')

  await page.getByRole('button', { name: '구조', exact: true }).click()
  const before = await boxes(page)
  expect(before.length).toBeGreaterThan(2)
  await palette(page, '자동 정리', /구조 자동 정리/)
  await expect(page.getByRole('status').filter({ hasText: '구조 자동 정리' }).first()).toBeVisible()
  await page.waitForTimeout(300)
  const after = await boxes(page)
  let hits = 0
  for (let i = 0; i < after.length; i++) for (let j = i + 1; j < after.length; j++) { const a = after[i]!, b = after[j]!; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) hits++ }
  expect(hits).toBe(0)
  await page.screenshot({ path: 'test-results/graph-nav-tidy.png' })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => JSON.stringify((await boxes(page)).map((b) => [b.id, Math.round(b.x), Math.round(b.y)]))).toBe(JSON.stringify(before.map((b) => [b.id, Math.round(b.x), Math.round(b.y)])))
})
