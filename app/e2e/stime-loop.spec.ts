/**
 * STIME-01(가이드 P0-02 · 상태표 후보 6): 되풀이 구간은 작품에 하나 — 월드 타임라인에서 켠 구간이 편곡에 그대로 보이고, 편곡에서 끄면 타임라인도 꺼짐 ·
 * 한 번의 편집 = 실행 취소 한 칸 · 재생하면 음악 재생기가 그 구간을 넘김(보고 loops — 화면이 재생기를 다시 켜지 않음).
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo · 진짜 음악 재생기 AudioWorklet — 가짜 소리 장치). 이음매의 샘플 정확도는 단위(src/loop/stime.test.ts — 진짜 엔진).
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'

const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
const probe = (page: Page) => page.evaluate(() => {
  const t = (globalThis as unknown as { __cwMusic: { transport: { state: string; current: { loop?: { from: number; to: number } } | null; report: { loops?: number } | null } } }).__cwMusic.transport
  return { state: t.state, loop: t.current?.loop ?? null, loops: t.report?.loops ?? 0 }
})

test('@realtime STIME-01 되풀이 구간 하나: 타임라인에서 켜면 편곡에 · 편곡에서 끄면 타임라인도 · 실행 취소 한 칸 · 재생기가 그 구간을 넘김', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '타임라인', exact: true }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  const arrLoop = page.getByRole('button', { name: '되풀이 구간' })
  await expect(arrLoop).toHaveAttribute('aria-pressed', 'false')
  // 타임라인에서 켜고 한 마디로 → 편곡 단추가 눌림 · 편곡 눈금자에 같은 구간 · 재생기가 받는 음악에 같은 구간(틱)
  await tl(page).getByRole('checkbox', { name: '반복' }).check()
  await tl(page).getByRole('spinbutton', { name: '반복 길이(마디)' }).fill('1')
  await expect(tl(page)).toHaveAttribute('data-loop', '0:4')
  await expect(arrLoop).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('arr-loop')).toBeVisible()
  await expect.poll(async () => (await probe(page)).loop).toEqual({ from: 0, to: 4 * 3840 })
  // 편곡에서 끄기 → 타임라인도 꺼짐(같은 구간) · 실행 취소 한 칸 → 둘 다 다시
  await arrLoop.click()
  await expect(tl(page).getByRole('checkbox', { name: '반복' })).not.toBeChecked()
  await expect(tl(page)).toHaveAttribute('data-loop', '')
  await page.keyboard.press('Control+z')
  await expect(tl(page).getByRole('checkbox', { name: '반복' })).toBeChecked()
  await expect(arrLoop).toHaveAttribute('aria-pressed', 'true')
  // 재생: 한 마디(2초) 구간을 재생기가 넘김 — 월드 자리는 구간 안에 머묾
  await tl(page).getByRole('button', { name: '타임라인 재생' }).click()
  await expect.poll(async () => (await probe(page)).loops, { timeout: 20_000 }).toBeGreaterThan(0)
  const b = Number(await tl(page).getAttribute('data-beat'))
  expect(b).toBeGreaterThanOrEqual(0); expect(b).toBeLessThan(4.01)
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).click()
  await page.screenshot({ path: 'test-results/stime-loop.png' })
  expect(errors).toEqual([])
})
