/**
 * D1 화면(등급: e2e — 진짜 Chromium · 앱이 쓰는 처리기 · Pd는 앱 묶음 안 libpd wasm · 데스크톱은 없음).
 * 기존 Pd 구조 칸 안: 하위 패치 만들기(한 칸) → 접힌 모듈 → 인라인 펼침 → 같은 그래프 하위 canvas 열기 → 상자 글 직접 고치기(한 칸)
 * → 정본(.pd) 글 칸 → 실행 취소 차례대로. 실제 Windows·사람 조작은 확인 못 함.
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type T = { transport: { current: { tracks: { id: string; name: string; pd?: { patch: string; source?: string } }[] } | null } }
const track = (page: Page, name: string) => page.evaluate((n) => (globalThis as unknown as { __cwMusic: T }).__cwMusic.transport.current?.tracks.find((x) => x.name === n)?.pd ?? null, name)

test('D1 Pd 계층: 하위 패치 만들기 → 펼침 → 열기 → 안쪽 상자 글 고치기 → 실행 취소 한 칸씩', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await expect(panel).toContainText('상자 91개')
  // 작게: 패치 글을 세 상자로(한 칸)
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill('obj 10 10 osc~ 220;\nobj 10 40 *~ 0.2;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n')
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  await expect(panel).toContainText('상자 3개')
  const tree = panel.getByRole('group', { name: 'FM 베이스 Pd 계층' })
  await expect(tree).toContainText('평평한 글')
  // 하위 패치 만들기 → .pd 정본으로
  await tree.getByLabel('하위 패치 이름').fill('fx')
  await tree.getByRole('button', { name: '하위 패치 만들기(한 칸)' }).click()
  await expect(tree).toContainText('.pd 정본')
  await expect.poll(async () => (await track(page, 'FM 베이스'))?.source ?? '').toMatch(/#X restore \d+ \d+ pd fx;/)
  await expect(panel.getByLabel('FM 베이스 Pd 패치 글')).toHaveValue(/#N canvas 0 50 450 300 fx 0;/)
  // 앱 안 Pd가 실행 글을 실제로 지음(맨 위 상자 4개 = osc~ *~ dac~ [pd fx])
  await expect(panel).toContainText('상자 4개')
  // 열기 → 하위 canvas 안에 상자 둘 + 선
  await tree.getByRole('button', { name: '3 열기' }).click()
  await tree.getByLabel('하위 패치 이름').fill('inner')
  await tree.getByRole('button', { name: '하위 패치 만들기(한 칸)' }).click()
  await expect(tree.getByRole('list', { name: '캔버스 3 상자' })).toContainText('pd inner')
  // 맨 위로 → 접힌 모듈 [pd fx] → 인라인 펼침(안쪽 [pd inner]가 보임)
  await tree.getByRole('button', { name: '맨 위' }).click()
  await expect(tree.getByRole('button', { name: '3 펼치기' })).toHaveAttribute('aria-expanded', 'false')
  await tree.getByRole('button', { name: '3 펼치기' }).click()
  await expect(tree.getByRole('list', { name: '캔버스 3 상자' })).toContainText('pd inner')
  // 안쪽 상자 글 직접 고치기(하위 패치 이름 바꿈) — 한 칸
  await tree.getByRole('button', { name: '상자 3/0 글 고치기' }).click()
  await tree.getByLabel('상자 3/0 글').fill('pd deep')
  await tree.getByRole('button', { name: '넣기(한 칸)' }).click()
  await expect.poll(async () => (await track(page, 'FM 베이스'))?.source ?? '').toMatch(/#X restore \d+ \d+ pd deep;/)
  await page.waitForTimeout(300)
  await panel.screenshot({ path: 'test-results/pd-d1-tree.png' })
  // 실행 취소: 이름 바꿈 → inner 만듦 → fx 만듦(평평한 글로 바이트 그대로) 한 칸씩
  const undo = () => page.keyboard.press('Control+z')
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await undo(); await expect.poll(async () => (await track(page, 'FM 베이스'))?.source ?? '').toMatch(/pd inner;/)
  await undo(); await expect.poll(async () => (await track(page, 'FM 베이스'))?.source ?? '').not.toMatch(/inner/)
  await undo(); await expect.poll(async () => (await track(page, 'FM 베이스'))?.source ?? null).toBeNull()
  expect((await track(page, 'FM 베이스'))!.patch).toBe('obj 10 10 osc~ 220;\nobj 10 40 *~ 0.2;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\n')
})
