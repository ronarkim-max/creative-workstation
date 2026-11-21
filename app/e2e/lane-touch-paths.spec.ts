/**
 * R4_REMAINING 7번 — WORLD-LANE-TOUCH(ASSUMPTION · 사용자 확인 전 권장안)를 속성 노브 밖의 세 길에도: 타임라인 레인이 잡은 값을
 * ① 장면 막대 '이 값을 작품에 남기기' ② 끌기 조작기(XY) ③ AI 값 바꾸기(모의 제안 → 적용)로 고치면 재생 막대 자리에 점 — 값 + 점 = 실행 취소 한 칸.
 * 고치기 전: 값만 바뀌고 점이 안 생겨, 결과·노브는 레인 값 그대로(고친 것이 말없이 사라짐).
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo). 확인 못 함: 실제 AI(로컬 AI 다리) 답 — 같은 applyProposal 길(alsoOps)이라 단위 시험(lane-touch-paths.test.ts)이 봄.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { recordedAtLeast } from './wait.ts'

const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
const ruler = (page: Page) => tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
/** 둘째 마디 첫 박(4박)으로 — 레인의 첫 점(0박)과 다른 자리 */
const toBar2 = async (page: Page) => { await ruler(page).focus(); await page.keyboard.press('Home'); await page.keyboard.press('Shift+ArrowRight'); await expect.poll(async () => Number(await tl(page).getAttribute('data-beat'))).toBe(4) }
const addLane = async (page: Page, label: string) => {
  await tl(page).getByLabel('레인으로 움직일 노드 값').selectOption({ label })
  await tl(page).getByRole('button', { name: '레인 더하기' }).click()
}
/** 타임라인 칸 열기/닫기(아래 칸이 다른 칸을 가리지 않게 — 자리는 그대로) */
const toggleTl = async (page: Page, open?: boolean) => {
  const b = page.getByRole('button', { name: '타임라인', exact: true })
  const now = (await b.getAttribute('aria-pressed')) === 'true'
  if (open === undefined || open !== now) await b.click()
}
const laneOf = (page: Page, label: string) => tl(page).locator('.wt-lane', { hasText: label })

test('R4-7 끌기 조작기(XY)가 타임라인이 잡은 값을 고치면 그 자리에 점 — 노브·결과가 끈 값 · 실행 취소 한 칸', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=sim&timeline=1')
  await recordedAtLeast(page, 1)
  await addLane(page, 'Particles (실제 시뮬레이션) · Coupling')
  const lane = laneOf(page, 'Coupling')
  await expect(lane).toHaveAttribute('data-points', '1')
  await toBar2(page)
  const canvas = page.getByTestId('clean-result-canvas'), box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 5 }); await page.mouse.up()
  await page.getByRole('button', { name: '끌어서 조절하기 만들기' }).first().click()
  await expect(canvas).toHaveAttribute('data-control-drag', 'on')
  // 오른쪽으로 30%(Coupling 0.1 → 0.4) · 위로 20%(Noise — 레인 없음 → 값만)
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.6); await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4, { steps: 6 }); await page.mouse.up()
  await expect(lane).toHaveAttribute('data-points', '2') // 고치기 전: 1(점이 안 생김)
  await expect(lane.locator('.wt-point[data-beat="4"]')).toHaveCount(1)
  expect(Number(await lane.getAttribute('data-now'))).toBeCloseTo(0.4, 2)
  await page.screenshot({ path: 'test-results/r4-7-xy-lane-point.png' })
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: 'Particles (실제 시뮬레이션)', exact: true }).first().click()
  await page.getByLabel('Inspector').getByText('상세 매개변수', { exact: true }).click()
  await expect(page.getByRole('spinbutton', { name: 'Coupling 값' })).toHaveValue('0.4') // 레인이 잡은 값 = 끈 값(고치기 전: 0.1)
  await expect(page.getByRole('spinbutton', { name: 'Noise 값' })).toHaveValue('0.7')
  // 실행 취소 한 번 = 값 + 점
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(lane).toHaveAttribute('data-points', '1')
  await expect(page.getByRole('spinbutton', { name: 'Coupling 값' })).toHaveValue('0.1')
  expect(errors).toEqual([])
})

test('R4-7 AI 값 바꾸기(제안 → 적용)가 타임라인이 잡은 값을 고치면 그 자리에 점 — 노브가 AI 값 · 실행 취소 한 칸', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example&timeline=1')
  await addLane(page, 'Mapper · Amount')
  const lane = laneOf(page, 'Amount')
  await expect(lane).toHaveAttribute('data-points', '1')
  await toBar2(page)
  await toggleTl(page) // 아래 칸이 AI 칸을 가리지 않게(자리는 그대로)
  await page.getByRole('button', { name: '구조', exact: true }).click(); await page.getByRole('button', { name: 'Mapper', exact: true }).click()
  await page.getByText('모의 제안 시험', { exact: true }).click()
  const amount = page.getByRole('spinbutton', { name: 'Amount 값' })
  await expect(amount).toHaveValue('0.6')
  await page.getByRole('button', { name: '선택 대상에 제안 만들기' }).click()
  await page.getByRole('button', { name: '적용', exact: true }).click()
  await toggleTl(page)
  await expect(lane).toHaveAttribute('data-points', '2') // 고치기 전: 1
  await expect(amount).toHaveValue('0.7') // 고치기 전: 0.6(레인 값이 AI 값을 덮음)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect(lane).toHaveAttribute('data-points', '1')
  await expect(amount).toHaveValue('0.6')
  expect(errors).toEqual([])
})

test('R4-7 장면 막대 "이 값을 작품에 남기기"가 타임라인이 잡은 값을 고치면 그 자리에 점 — 실행 취소 한 칸', async ({ page }) => {
  test.setTimeout(90000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=work1')
  await recordedAtLeast(page, 0.5)
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await page.getByRole('button', { name: '법칙이 다른 후보 만들기' }).click()
  await expect(page.locator('.loop-toast')).toContainText('를 버전으로 만들었어요(원래 작품 그대로)')
  // 후보를 만들면 그 버전을 보고 있음 → 원래 작품으로(장면 막대가 값을 남기는 곳 = 원래 작품의 타임라인)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '원래', exact: true }).click()
  await page.getByRole('button', { name: '구조', exact: true }).click()
  await toggleTl(page, true)
  // 모든 노드 값에 레인(어느 값이 장면에서 다를지 미리 모름 — 다른 것만 점이 생겨야 함)
  const add = tl(page).getByRole('button', { name: '레인 더하기' })
  while (await add.isEnabled()) await add.click()
  const lanes = tl(page).locator('.wt-lane'), n = await lanes.count()
  expect(n).toBeGreaterThan(1)
  const points = async () => { let s = 0; for (const p of await lanes.evaluateAll((ls) => ls.map((l) => Number(l.getAttribute('data-points'))))) s += p; return s }
  expect(await points()).toBe(n)
  await toBar2(page)
  await toggleTl(page, false)
  await page.getByRole('button', { name: '결과', exact: true }).click()
  await page.getByRole('navigation', { name: '버전 비교' }).getByRole('button', { name: '장면' }).click()
  const bar = page.getByRole('region', { name: '장면' }), status = bar.getByRole('status')
  const target = bar.getByLabel('넘어갈 장면')
  const names = await target.locator('option').allTextContents()
  await target.selectOption({ label: names.find((x) => /^값/.test(x)) ?? names[1]! })
  await bar.getByRole('group', { name: '전환' }).getByRole('button', { name: '즉시' }).click()
  await bar.getByRole('button', { name: '넘어가기' }).click()
  await expect(status).toContainText('지금 장면', { timeout: 8000 })
  await bar.getByRole('button', { name: '이 값을 작품에 남기기' }).click()
  await expect(status).toContainText('원래 작품')
  await page.getByRole('button', { name: '구조', exact: true }).click() // 결과 보기에서는 위쪽 도구가 숨어 있음
  await toggleTl(page, true)
  await expect.poll(points).toBeGreaterThan(n) // 다른 값마다 4박 자리에 점(고치기 전: n 그대로)
  const added = await points() - n
  expect(await tl(page).locator('.wt-point[data-beat="4"]').count()).toBe(added)
  await page.getByRole('button', { name: '실행 취소', exact: true }).click()
  await expect.poll(points).toBe(n)
  expect(errors).toEqual([])
})
