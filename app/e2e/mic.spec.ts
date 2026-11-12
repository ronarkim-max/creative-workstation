/**
 * MIC-INPUT-01 마이크 입력. 등급: e2e(진짜 브라우저 · 가짜 마이크 `?fakeMic=1` — 진짜 장치·권한 창 안 씀. 진짜 마이크는 실기기 확인: REAL_APP_CHECKLIST).
 * 구조에서 조절 입력 우클릭 → "마이크 세기로 움직이기" → 마이크 노드가 그 입력에 이어짐 → 세기 숫자가 실제 소리의 변조 지수를 움직임 → 실행 취소 한 칸.
 */
import { expect } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

test('MIC-INPUT-01: 조절 입력 우클릭 → 마이크 세기로 움직이기 → 이어짐(가짜라고 보임) → 세기가 실제 소리 변조를 움직임 → 실행 취소 한 칸', async ({ page }) => {
  await page.goto('/?start=sim&fakeMic=1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const nodes = page.getByTestId('structure-canvas').locator('.react-flow__node')
  await expect(nodes.first()).toBeVisible()
  const n0 = await nodes.count()
  await expect(page.getByTestId('mic-status')).toHaveAttribute('data-mic', 'fake')
  // MIC-LINE-OVERLAP: 계속 보이는 마이크 줄은 제 줄을 차지한다 — 구조 그림·탭 위에 떠서 덮지 않는다(실제 Windows에서 'Max 실제 구조' 탭을 덮었던 결함)
  const line = (await page.getByTestId('mic-status').boundingBox())!, canvasBox = (await page.getByTestId('structure-canvas').boundingBox())!
  expect(line.y + line.height).toBeLessThanOrEqual(canvasBox.y + 1)
  expect(await page.getByTestId('mic-status').evaluate((el) => getComputedStyle(el).position)).toBe('static')
  await expect(page.getByTestId('mic-status')).toContainText('소리는 파일로 저장하거나 전송하지 않고, 메모리에서 세기·음높이 숫자만 뽑아 써요')
  await nodes.filter({ hasText: 'Audio FM' }).locator('.port-row', { hasText: 'Mod' }).click({ button: 'right' })
  const menu = page.getByRole('menu', { name: '단자 메뉴' })
  await expect(menu.getByRole('menuitem', { name: /마이크 켜기|마이크 끄기/ })).toHaveCount(0) // 가짜 마이크에서는 진짜 장치 단추가 없다
  await menu.getByRole('menuitem', { name: '마이크 세기로 움직이기' }).click()
  await expect(nodes).toHaveCount(n0 + 1)
  await expect(nodes.filter({ hasText: '가짜 마이크(시험) 세기' })).toHaveCount(1)
  await expect(page.locator('.edge-list')).toContainText(/가짜 마이크\(시험\) 세기.*→ Audio FM/)
  const push = (level: number, pitch: number | null) => page.evaluate(([l, p]) => (globalThis as unknown as { cwFakeMic: { push(l: number, p: number | null): void } }).cwFakeMic.push(l as number, p), [level, pitch] as const)
  await push(0.3, 220)
  await expect(page.getByTestId('mic-status')).toContainText('세기 0.30 · 음높이 220Hz')
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('region', { name: '결과 전용 화면' }).hover(); await page.getByRole('button', { name: '소리 켜기' }).click()
  const meter = page.getByTestId('audio-plug-meter')
  await expect(meter).toHaveAttribute('data-audio-state', 'sounding')
  const index = async () => Number(await meter.getAttribute('data-audio-index'))
  await expect.poll(index).toBeGreaterThan(0.5)
  const loud = await index()
  await push(0.03, null) // 조용해짐(세기 0.1배) — 변조 지수가 따라 내려감
  await expect.poll(index).toBeLessThan(loud * 0.3)
  await push(0.3, null)
  await expect.poll(index).toBeGreaterThan(loud * 0.8)
  await page.getByRole('button', { name: '소리 끄기' }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await expect(page.getByRole('button', { name: '실행 취소', exact: true })).toHaveAttribute('title', /마이크 세기 → Audio FM/)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(nodes).toHaveCount(n0)
  await expect(page.locator('.edge-list')).not.toContainText('마이크')
})
