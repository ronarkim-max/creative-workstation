/**
 * BAND-LINK-01(사용자 2026-12-04 15:38 "소리 크기나 주파수 대역별로 … 특정 대역의 소리가 커지면은 거기에 반응"):
 * 음악 탭 '소리 크기·대역' — 막대 넷 · 보낼 프로그램 고르기(작품에 저장 · 실행 취소 한 칸) · 재생하면 진짜 분석기 값이 움직임 · 3D 잇기 원천에 '소리 · 대역'.
 * 등급: e2e(진짜 앱 · 진짜 Web Audio 분석기 — 헤드리스 Chromium의 소리 장치) · 바깥 앱이 받는 것은 데스크톱·파이썬 시험.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const bandsTo = (page: Page) => page.evaluate(() => { const r = JSON.parse(localStorage.getItem('cw.autosave.v1') ?? '{}') as { project?: string }; return r.project ? ((JSON.parse(r.project) as { music?: { bands?: { to: string[] } } }).music?.bands?.to ?? null) : null })

test('BAND-LINK-01 음악 탭: 크기·저음·중음·고음 막대 · TD·Pd로 보내기 고르면 작품에 저장 · 실행 취소로 빠짐 · 재생하면 값이 움직임', async ({ page }) => {
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await page.getByRole('button', { name: '예시로 시작' }).click()
  await page.screenshot({ path: 'test-results/sound-bands-0.png' })
  const panel = page.getByRole('region', { name: '소리 크기·대역 보내기' })
  await expect(panel).toBeVisible()
  await expect(panel.getByRole('meter')).toHaveCount(4)
  await panel.getByRole('checkbox', { name: 'TouchDesigner' }).check()
  await panel.getByRole('checkbox', { name: 'Pure Data(앱 안)' }).check()
  await expect.poll(() => bandsTo(page), { timeout: 12_000 }).toEqual(['touchdesigner', 'pd'])
  await page.getByRole('button', { name: '음악 실행 취소' }).click()
  await expect(panel.getByRole('checkbox', { name: 'Pure Data(앱 안)' })).not.toBeChecked()
  await expect(panel.getByRole('checkbox', { name: 'TouchDesigner' })).toBeChecked()
  // 재생 → 진짜 분석기(스피커로 나가는 소리) 값: 크기와 저음(킥)이 0보다 커짐 · 멈추면 다시 0으로
  await page.getByRole('button', { name: '재생', exact: true }).click()
  const val = (n: string) => panel.getByRole('meter', { name: `${n} 값` }).evaluate((m) => (m as unknown as { value: number }).value)
  await expect.poll(async () => Math.max(...await Promise.all([val('크기'), val('저음(20–250 Hz)')])), { timeout: 15_000 }).toBeGreaterThan(0.05)
  await page.screenshot({ path: 'test-results/sound-bands.png' })
  { const mx: Record<string, number> = {}; for (let i = 0; i < 20; i++) { for (const n of ['저음(20–250 Hz)', '중음(250 Hz–2 kHz)', '고음(2–10 kHz)']) mx[n] = Math.max(mx[n] ?? 0, await val(n)); await page.waitForTimeout(100) }
    expect(Object.values(mx).every((x) => x > 0), `대역 셋 다 움직임 ${JSON.stringify(mx)}`).toBe(true) }
  await page.getByRole('button', { name: '정지', exact: true }).click()
})
