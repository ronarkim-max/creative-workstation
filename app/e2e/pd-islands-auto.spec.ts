/**
 * RUE P3 자동 섬 나누기 · 분할 경계 지정 화면(사용자 12-03 21:52 · 등급: e2e — 진짜 Chromium · 앱 묶음 검증 스레드(Worker) · libpd wasm · 실제 장치 소리는 확인 못 함).
 * 트랙 '자동 섬 나누기: 허용' → 스레드 검증 통과 → 작품 명령 한 칸(자동 적용 기록) → 실행 취소 → 같은 글로 다시 안 넣음 → 경계 지정(지킴 · 적용 불가 + 대안).
 */
import { expect, test } from './fixtures.ts'
import type { Page } from '@playwright/test'

type Pd = { patch: string; plan?: { islands: string[][]; auto?: { cause: string } }; islandAuto?: boolean; islandCut?: string[][] }
type T = { transport: { current: { tracks: { name: string; pd?: Pd }[] } | null } }
const pd = (page: Page) => page.evaluate(() => (globalThis as unknown as { __cwMusic: T }).__cwMusic.transport.current?.tracks.find((x) => x.name === 'FM 베이스')?.pd ?? null)
const TWO = 'obj 10 10 osc~ 220;\nobj 10 40 *~ 0.2;\nobj 10 70 dac~;\nconnect 0 0 1 0;\nconnect 1 0 2 0;\nconnect 1 0 2 1;\nobj 200 10 phasor~ 3;\nobj 200 40 *~ 0.05;\nobj 200 70 dac~;\nconnect 3 0 4 0;\nconnect 4 0 5 0;\n'

test('자동 섬 나누기: 허용 → 스레드 검증 → 한 칸으로 적용(기록) → 실행 취소 뒤 다시 안 넣음 · 분할 경계 지정 원인·대안', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByLabel('새 트랙 종류').selectOption({ label: 'FM 베이스' }); await page.getByRole('button', { name: '트랙 추가' }).click()
  await page.getByRole('button', { name: 'FM 베이스 Pure Data' }).click()
  const panel = page.getByRole('region', { name: 'FM 베이스 Pd 구조' })
  await panel.getByLabel('FM 베이스 Pd 패치 글').fill(TWO)
  await panel.getByRole('button', { name: '패치 고치기(실행 취소 한 칸)' }).click()
  const box = panel.getByRole('group', { name: 'FM 베이스 실행 섬 계획' })
  await expect(box.getByRole('status', { name: '섬 계획 상태' })).toHaveText('섬 나눔 제안 · 섬 2개(적용 안 함)')
  expect((await pd(page))!.plan).toBeUndefined() // 기본: 제안만
  await box.getByLabel('이 트랙 자동 섬 나누기').selectOption('on')
  await expect(box.getByRole('status', { name: '자동 섬 나누기 상태' })).toContainText('검증 통과로 적용', { timeout: 20_000 })
  await expect.poll(async () => (await pd(page))!.plan?.auto?.cause ?? '').toContain('자동 허용')
  await expect(box.getByLabel('자동 적용 기록')).toContainText('원래 계획(track) → 섬 2개')
  expect(await page.evaluate(() => (globalThis as unknown as { __cwIslandAuto: { dropped: number } }).__cwIslandAuto.dropped)).toBe(0)
  expect(await page.evaluate(() => (globalThis as unknown as { __cwIslandAutoWhere: () => string }).__cwIslandAutoWhere())).toBe('worker') // 메인이 아니라 검증 스레드
  // 실행 취소 한 칸 = 자동 적용만 되돌림 · 같은 글로 다시 넣지 않음
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.press('Control+z')
  await expect.poll(async () => (await pd(page))!.plan).toBeUndefined()
  await page.waitForTimeout(800)
  expect((await pd(page))!.plan).toBeUndefined(); expect((await pd(page))!.islandAuto).toBe(true)
  // 분할 경계 지정: 지킬 수 있는 것 · 의미와 부딪치는 것(원인 + 대안)
  await box.getByLabel('나눌 두 상자 번호').fill('0 3'); await box.getByRole('button', { name: '나누기(고정)' }).click()
  await box.getByLabel('나눌 두 상자 번호').fill('0 2'); await box.getByRole('button', { name: '나누기(고정)' }).click()
  const cuts = box.getByRole('list', { name: '지정한 분할 경계' })
  await expect(cuts.locator('li').nth(0)).toContainText('지킴(서로 다른 섬)')
  await expect(cuts.locator('li').nth(1)).toContainText('적용 불가 — 의미 보존이 먼저')
  await expect(cuts.locator('li').nth(1)).toContainText('대안:')
  expect((await pd(page))!.islandCut).toEqual([['0', '3'], ['0', '2']])
  await page.screenshot({ path: 'test-results/pd-islands-auto.png' })
  await page.keyboard.press('Control+z'); await expect.poll(async () => (await pd(page))!.islandCut).toEqual([['0', '3']]) // 지정도 한 칸
})
