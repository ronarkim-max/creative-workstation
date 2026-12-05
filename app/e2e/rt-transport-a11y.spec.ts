/**
 * RT-PC-A11Y-01(PC P36 · 접근성 자동화 agent-desktop으로 조작 — 키·마우스 없이 이름 붙은 단추·값 넣기만): 전체 화면 내장 Blender 장면 위에서
 * 월드 타임라인을 열고 재생·멈추기·옮기기가 이름 붙은 조작(단추 · 범위 입력)으로 되고, 열린 칸이 장면 도구를 덮지 않고, 재생 중 fps·품질 단계가 머리글 **글**에 있음.
 * 등급: e2e(진짜 Chromium · 진짜 앱 · 소프트웨어 WebGL) + 가짜 사이드카. 진짜 Windows UIA는 PC 확인 절차(RT_VIEW_CONTRACT "PC 확인 절차").
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const stage = (page: Page) => page.locator('section.blend-stage')
const what = (page: Page) => page.getByTestId('blend-picture-kind')
const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
const frameOf = (beats: number) => 1 + Math.round(beats / 2 * 24) // 120 BPM · 24 fps
async function open(page: Page, opts: Record<string, unknown>) {
  await page.addInitScript(installFakeBlend, opts)
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const row = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await row.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await row.click()
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await expect(stage(page)).toHaveAttribute('data-blend-state', 'ready')
  await expect(stage(page)).toHaveClass(/\bbig\b/)
}
/** 그 조작의 가운데 점에서 맨 위 요소가 그 조작(또는 그 안) — 다른 칸에 덮이지 않음 */
const onTop = (l: Locator) => l.evaluate((el) => { const r = el.getBoundingClientRect(), t = el.ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (t === el || el.contains(t)) })

test('RT-PC-A11Y-01 전체 화면 장면 위 타임라인: 이름 붙은 단추로 열기·재생·멈추기 · 범위 입력으로 옮기기 · 장면 도구 안 덮음 · 재생 중 fps·품질 단계 글', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await open(page, { two: true, anim: true, geoDelayMs: 20, rtScene: true })
  await expect(what(page)).toHaveAttribute('data-rt-tracks', 'ready', { timeout: 15_000 })
  const openBtn = page.getByRole('button', { name: '타임라인', exact: true })
  expect(await openBtn.getAttribute('aria-pressed')).toBeNull() // UIA Invoke 되는 보통 단추(눌림 단추는 Toggle만)
  await openBtn.click()
  await expect(tl(page)).toBeVisible()
  await expect(openBtn).toHaveAttribute('data-open', 'true')
  const play = tl(page).getByRole('button', { name: '타임라인 재생' }), seekBar = tl(page).getByRole('slider', { name: '재생 자리(박)' })
  await expect(play).toBeVisible(); await expect(seekBar).toBeVisible()
  expect(await onTop(play)).toBe(true); expect(await onTop(seekBar)).toBe(true)
  // 열린 칸이 장면 도구(시점·물체 고르기)·머리글을 덮지 않음
  const top = (await tl(page).boundingBox())!.y
  for (const l of [stage(page).locator('.blend-stage-tools'), what(page)]) {
    await expect(l).toBeVisible()
    expect((await l.boundingBox())!.y + (await l.boundingBox())!.height).toBeLessThanOrEqual(top + 0.5)
    expect(await onTop(l)).toBe(true)
  }
  await page.screenshot({ path: 'test-results/rt-a11y-open.png' })
  // 재생 → 머리글 글에 fps(+ 렌더러가 재면 품질 단계)
  await play.click()
  await expect(tl(page)).toHaveAttribute('data-playing', 'true', { timeout: 10_000 })
  await expect(what(page)).toContainText(/실시간\(근사\) · \d+ fps/, { timeout: 10_000 })
  await expect(stage(page).locator('[data-rt="on"]')).toHaveCount(1, { timeout: 10_000 }) // 장면 빛 렌더러가 잼
  await expect(what(page)).toContainText(/ \d+ fps · (높음|중간|낮음)( · GPU [\d.]+ ms)? · 지오메트리 프레임 \d+/, { timeout: 5_000 })
  await page.screenshot({ path: 'test-results/rt-a11y-play.png' })
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).click()
  await expect(tl(page)).toHaveAttribute('data-playing', 'false')
  await expect(what(page)).toContainText('실시간(근사) · 멈춤')
  // 값 넣기(UIA RangeValue.SetValue와 같은 input 이벤트) → 그 프레임 · 화살표(키보드) → 한 박
  await seekBar.fill('8')
  await expect(what(page)).toHaveAttribute('data-rt-frame', String(frameOf(8)), { timeout: 3_000 })
  await expect(what(page)).toHaveAttribute('data-rt-geo-frame', String(frameOf(8)), { timeout: 5_000 })
  await expect(what(page)).toContainText(`지오메트리 프레임 ${frameOf(8)}`)
  await seekBar.focus(); await page.keyboard.press('ArrowRight')
  await expect(what(page)).toHaveAttribute('data-rt-frame', String(frameOf(9)), { timeout: 3_000 })
  await expect(seekBar).toHaveAttribute('aria-valuetext', /^3\.2 · /)
  expect(errors).toEqual([])
})

test('RT-PC-A11Y-01 타임라인 열기 단추: 한 번 누름이 두 번 들어와도(자동화 Toggle + 기본 동작) 열린 채 · 천천히 다시 누르면 닫힘 · 닫으면 작업 화면 높이 그대로', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page, { two: true, anim: true })
  const h0 = await page.locator('.workstation').evaluate((e) => e.getBoundingClientRect().height)
  const openBtn = page.getByRole('button', { name: '타임라인', exact: true })
  await openBtn.evaluate((b) => { const c = b as unknown as { click(): void }; c.click(); c.click() })
  await expect(tl(page)).toBeVisible()
  await page.waitForTimeout(300); await expect(tl(page)).toBeVisible()
  const h1 = await page.locator('.workstation').evaluate((e) => e.getBoundingClientRect().height)
  const th = (await tl(page).boundingBox())!.height
  expect(Math.abs(h0 - th - h1)).toBeLessThan(2) // 열린 칸 높이만큼 줄어듦
  await page.waitForTimeout(400)
  await openBtn.click()
  await expect(tl(page)).toHaveCount(0)
  await expect.poll(() => page.locator('.workstation').evaluate((e) => e.getBoundingClientRect().height)).toBeCloseTo(h0, 0)
})
