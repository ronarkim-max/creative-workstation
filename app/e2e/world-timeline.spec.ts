/**
 * WORLD-TIME-01(사용자 2026-11-21 15:27 "타임라인이 없거든. 그 시간축 기반의 편집도 가능하게 타임라인도 만들어주고 … 모든 워크스테이션에서 다 호환이 되는
 * 그 월드 타임라인이 있어야 되고 우리 프로그램 안에 있는 시퀀서랑 연동이 돼야 돼"): 월드 타임라인 칸.
 * ① 재생 막대가 소리 시계를 따라 감 · 멈추면 그 자리 · 눈금자 키보드로 옮기기 · 처음으로 — 시퀀서(음악 재생기)와 같은 시계.
 * ② 값 레인: 노드 값에 레인을 더하고 점을 찍으면 그 값이 시간에 따라 바뀜(자리마다 다른 값 · 재생 중에도) · 편집마다 실행 취소 한 칸 · 작품에 저장됨.
 * ③ 앱 안 Blender: 타임라인을 옮기면 장면 프레임이 따라감(가짜 사이드카가 받은 frame 요청 · 따라감 줄).
 * 등급: e2e(진짜 Chromium · 진짜 앱 화면·명령·Undo·진짜 음악 재생기) — ③은 가짜 데스크톱·**가짜 사이드카**(진짜 Blender 아님).
 * TD·Max(OSC)·Pd로 보내는 값은 단위(src/app/world-clock-run.test.ts — 가짜 다리) · 진짜 Blender frame_set은 integrations/tests/test_blender_world_frame.py.
 */
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures.ts'
import { installFakeBlend } from '../src/test/fake-blend-sidecar.ts'

const tl = (page: Page) => page.getByRole('region', { name: '월드 타임라인' })
const beat = async (page: Page) => Number(await tl(page).getAttribute('data-beat'))

test('WORLD-TIME-01 ① 재생 막대가 시계를 따라가고, 멈추면 그 자리에 · 옮기기 · 처음으로 — 위 막대 단추·Alt+5로 여닫음', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await expect(tl(page)).toHaveCount(0)
  await page.getByRole('button', { name: '타임라인', exact: true }).click()
  await expect(tl(page)).toBeVisible()
  await expect(tl(page)).toHaveAttribute('data-playing', 'false')
  expect(await beat(page)).toBe(0)
  await expect(page.getByTestId('world-pos')).toContainText('1.1 · 0:00.00')
  // 재생: 소리 시계가 가는 만큼 자리가 감(시퀀서와 같은 재생기)
  await tl(page).getByRole('button', { name: '타임라인 재생' }).click()
  await expect(tl(page)).toHaveAttribute('data-playing', 'true')
  await expect.poll(() => beat(page), { timeout: 15_000 }).toBeGreaterThan(1)
  const a = await beat(page); await page.waitForTimeout(700); expect(await beat(page)).toBeGreaterThan(a)
  await page.screenshot({ path: 'test-results/world-timeline-playing.png' })
  // 멈추기: 그 자리에 머묾(처음으로 돌아가지 않음)
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).click()
  await expect(tl(page)).toHaveAttribute('data-playing', 'false')
  const held = await beat(page); expect(held).toBeGreaterThan(1)
  await page.waitForTimeout(400); expect(await beat(page)).toBe(held)
  // 옮기기(키보드): → 한 박 · Shift+→ 한 마디 · Home 처음
  const ruler = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await ruler.focus(); await page.keyboard.press('Home'); expect(await beat(page)).toBe(0)
  await page.keyboard.press('ArrowRight'); expect(await beat(page)).toBe(1)
  await page.keyboard.press('Shift+ArrowRight'); expect(await beat(page)).toBe(5)
  await expect(page.getByTestId('world-pos')).toContainText('2.2')
  // 옮긴 자리부터 재생
  await tl(page).getByRole('button', { name: '타임라인 재생' }).click()
  await expect.poll(() => beat(page), { timeout: 15_000 }).toBeGreaterThan(5.5)
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).click()
  await tl(page).getByRole('button', { name: '⏮ 처음' }).click(); expect(await beat(page)).toBe(0)
  // 닫기 · Alt+5
  await tl(page).getByRole('button', { name: '타임라인 닫기' }).click(); await expect(tl(page)).toHaveCount(0)
  await page.keyboard.press('Alt+5'); await expect(tl(page)).toBeVisible()
  expect(errors).toEqual([])
})

test('WORLD-TIME-01 ② 값 레인: 점을 찍으면 노드 값이 시간에 따라 바뀜 · 편집마다 실행 취소 한 칸 · 반복 구간 · 저장된 작품에 남음', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example&timeline=1')
  await expect(tl(page)).toHaveAttribute('data-lanes', '0')
  await tl(page).getByRole('button', { name: '레인 더하기' }).click()
  await expect(tl(page)).toHaveAttribute('data-lanes', '1')
  const lane = tl(page).locator('.wt-lane')
  await expect(lane).toHaveAttribute('data-points', '1') // 처음 점 = 지금 값(결과가 갑자기 바뀌지 않음)
  const v0 = Number(await lane.getAttribute('data-now'))
  // 둘째 마디 첫 박(4박)에 점을 더하고(키보드 N) 값을 올림 → 그 사이는 직선으로 이어짐
  const ruler = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await ruler.focus(); await page.keyboard.press('Shift+ArrowRight'); expect(await beat(page)).toBe(4)
  await lane.getByRole('group').focus(); await page.keyboard.press('n')
  await expect(lane).toHaveAttribute('data-points', '2')
  const p2 = lane.locator('.wt-point[data-beat="4"]')
  const up = Number(await p2.getAttribute('data-value')) < 0.5 ? 'ArrowUp' : 'ArrowDown'
  for (let i = 0; i < 6; i++) { await lane.locator('.wt-point[data-beat="4"]').focus(); await page.keyboard.press(up) }
  const v4 = Number(await lane.getAttribute('data-now'))
  expect(Math.abs(v4 - v0)).toBeGreaterThan(0)
  // 자리마다 값이 다름: 2박 = 가운데(직선) · 0박 = 처음 값
  await ruler.focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); expect(await beat(page)).toBe(2)
  const v2 = Number(await lane.getAttribute('data-now'))
  expect(v2).toBeCloseTo((v0 + v4) / 2, 2)
  await page.keyboard.press('Home'); expect(Number(await lane.getAttribute('data-now'))).toBeCloseTo(v0, 3)
  await page.screenshot({ path: 'test-results/world-timeline-lane.png' })
  // 재생 중에 값이 움직임(시간에 따라)
  await tl(page).getByRole('button', { name: '타임라인 재생' }).click()
  await expect.poll(async () => Math.abs(Number(await lane.getAttribute('data-now')) - v0), { timeout: 15_000 }).toBeGreaterThan(Math.abs(v4 - v0) * 0.2)
  await tl(page).getByRole('button', { name: '타임라인 멈추기' }).click()
  // 실행 취소: 한 번에 편집 하나씩(값 올리기 6번 + 점 더하기 1번 = 7번 → 점 하나) → 한 번 더 = 레인 없음 · 다시 실행으로 돌아옴
  await page.getByRole('region', { name: '결과 전용 화면' }).click({ position: { x: 5, y: 5 } }).catch(() => undefined)
  for (let i = 0; i < 7; i++) await page.keyboard.press('Control+z')
  await expect(lane).toHaveAttribute('data-points', '1')
  await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z')
  await expect(tl(page)).toHaveAttribute('data-lanes', '0')
  for (let i = 0; i < 9; i++) await page.keyboard.press('Control+Shift+z')
  await expect(tl(page)).toHaveAttribute('data-lanes', '1'); await expect(lane).toHaveAttribute('data-points', '2')
  // 반복 구간: 켜면 작품에(눈금자에 띠)
  await tl(page).getByRole('checkbox', { name: '반복' }).check()
  await expect(tl(page).locator('.wt-loop-region')).toHaveCount(1)
  await expect(tl(page).getByRole('spinbutton', { name: '반복 길이(마디)' })).toHaveValue('4')
  expect(errors).toEqual([])
})

test('WORLD-TIME-01 ③ 앱 안 Blender가 따라감: 타임라인을 옮기면 장면 프레임 = 1 + 초 × 24(가짜 사이드카) · 따라감 줄에 프레임', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(installFakeBlend, {})
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '구조', exact: true }).click()
  const imp = page.getByRole('button', { name: 'Blender 장면 가져오기(.blend)' })
  if (!(await imp.isVisible())) await page.getByText('외부 프로그램 연결 · Max / TouchDesigner / Blender').click()
  await imp.click()
  await expect(page.getByText(/가져왔어요/)).toBeVisible()
  await expect(page.locator('section.blend-stage')).toHaveAttribute('data-blend-state', 'ready')
  await page.getByRole('button', { name: '타임라인', exact: true }).click()
  const ruler = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await ruler.focus(); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight') // 8박 = 4초(120 BPM)
  expect(await beat(page)).toBe(8)
  const frames = () => page.evaluate(() => ((globalThis as unknown as { __fakeBlend: { log: { type: string; seconds?: number }[] } }).__fakeBlend.log).filter((r) => r.type === 'frame').map((r) => r.seconds))
  await expect.poll(frames, { timeout: 15_000 }).toContain(4)
  const row = tl(page).locator('[data-follow="blender"]')
  await expect(row).toHaveAttribute('data-state', 'following')
  await expect(row).toContainText('장면 프레임 97')
  // TD·Max는 이어져 있지 않으니 정직하게 '안 따라감'
  await expect(tl(page).locator('[data-follow="td"]')).toHaveAttribute('data-state', 'off')
  await expect(tl(page).locator('[data-follow="max"]')).toHaveAttribute('data-state', 'off')
  await page.screenshot({ path: 'test-results/world-timeline-blender.png' })
  expect(errors).toEqual([])
})

test('WORLD-TIME-01 ④ 편곡(ARRANGE-01)과 같은 시계: 편곡 눈금자를 옮기면 월드 재생 선 · 타임라인을 옮기면 편곡 시작 자리 · 편곡의 되풀이 구간이 타임라인에 보임 · 시퀀서 정지는 시작 자리로', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/?start=example')
  await page.getByRole('button', { name: '타임라인', exact: true }).click()
  await page.getByRole('button', { name: '음악', exact: true }).click()
  await expect(page.getByRole('region', { name: '음악 편집' })).toBeVisible()
  await page.getByLabel('새 트랙 종류').selectOption({ label: '킥(원샷)' })
  await page.getByRole('button', { name: '트랙 추가' }).click()
  const ruler = page.getByRole('slider', { name: '시간 눈금자' })
  // 편곡 눈금자 → 월드 재생 선(같은 수: 틱 = 박 × 3840)
  await ruler.focus(); await page.keyboard.press('ArrowRight')
  const arr = Number(await ruler.getAttribute('aria-valuenow'))
  expect(arr).toBeGreaterThan(0); expect(await beat(page)).toBe(arr)
  // 월드 타임라인 → 편곡 시작 자리
  const wr = tl(page).getByRole('slider', { name: '타임라인 자리(박)' })
  await wr.focus(); await page.keyboard.press('Home'); await page.keyboard.press('Shift+ArrowRight'); await page.keyboard.press('Shift+ArrowRight')
  expect(await beat(page)).toBe(8); await expect(ruler).toHaveAttribute('aria-valuenow', '8')
  // 시퀀서 화면에서 재생 → 같은 시계가 감 · 시퀀서 정지 → 시작 자리(8박)로 돌아감
  await page.getByRole('button', { name: '재생', exact: true }).first().click()
  await expect(tl(page)).toHaveAttribute('data-playing', 'true')
  await expect.poll(() => beat(page), { timeout: 15_000 }).toBeGreaterThan(8.5)
  await page.getByRole('button', { name: '정지', exact: true }).first().click()
  await expect(tl(page)).toHaveAttribute('data-playing', 'false')
  expect(await beat(page)).toBe(8); await expect(ruler).toHaveAttribute('aria-valuenow', '8')
  // 편곡의 되풀이 구간 → 타임라인의 반복 구간
  await page.getByRole('button', { name: '되풀이 구간' }).click()
  await expect(page.getByTestId('arr-loop')).toBeVisible()
  await expect(tl(page)).toHaveAttribute('data-loop', /^8:/)
  await page.screenshot({ path: 'test-results/world-timeline-arrange.png' })
  expect(errors).toEqual([])
})
